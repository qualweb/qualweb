import { expect } from 'chai';
import { createServer, Server } from 'http';
import type { AddressInfo } from 'net';
import { GenericContainer, StartedTestContainer, TestContainers, Wait } from 'testcontainers';
import { QualWeb, QualwebOptions } from '../src';
import { PuppeteerDriver } from '../src/lib/driver/puppeteer/PuppeteerDriver';
import DummyModule from './lib/DummyModule';
import { canRunContainers } from './lib/docker';

type RemoteBrowser = {
  name: string;
  image: string;
  command?: string[];
};

/**
 * Small containers speaking CDP, pinned by digest. Browsers that do not speak it,
 * such as Firefox and WebKit, cannot be reached through `browserEndpoint`.
 */
const REMOTE_BROWSERS: RemoteBrowser[] = [
  {
    // Same Chrome release as the one Puppeteer launches locally: update both together.
    name: 'headless-shell 127',
    image:
      'chromedp/headless-shell:127.0.6533.89@sha256:c120bcbbbe40917b011f38cc692f6ec86ea8e444f71fee4bb595d5157a05f45a',
  },
  {
    // An older Chromium than Puppeteer's, built for Alpine.
    name: 'alpine-chrome 124',
    image: 'zenika/alpine-chrome:124@sha256:eb3378c1ed0079f94db054a5fe1aaa790a254ec0d6bbc67eda052420d86a179d',
    command: ['--no-sandbox', '--remote-debugging-address=0.0.0.0', '--remote-debugging-port=9222', 'about:blank'],
  },
];
const CDP_PORT = 9222;
/** Resolves to the machine running the tests, from inside a container. */
const HOST_FROM_CONTAINER = 'host.testcontainers.internal';
/** Nothing listens here, so navigating to it fails. */
const UNREACHABLE_PATH = '/drop';

describe('QualWeb evaluations: pool (local) and single (local and remote browsers)', function () {
  this.timeout(60000);

  let server: Server;
  let port: number;

  before((done) => {
    server = createServer((request, response) => {
      if (request.url === UNREACHABLE_PATH) {
        request.socket.destroy();
        return;
      }
      response.setHeader('content-type', 'text/html');
      response.end(`<!DOCTYPE html><html lang="en"><head><title>Page ${request.url}</title></head><body></body></html>`);
    });
    server.listen(0, () => {
      port = (server.address() as AddressInfo).port;
      done();
    });
  });

  after((done) => {
    server.closeAllConnections();
    server.close(done);
  });

  /** Set once the container of a remote browser has started. */
  let browserEndpoint: string;
  const remoteEndpoint = () => ({ host: HOST_FROM_CONTAINER, browserEndpoint });

  /** The two ways of evaluating, reduced to what both can do. */
  const modes = {
    pool: {
      start: (qualweb: QualWeb) => qualweb.start({ maxConcurrency: 2 }),
      evaluate: (qualweb: QualWeb, options: QualwebOptions) => qualweb.evaluate(options),
    },
    single: {
      start: (qualweb: QualWeb) => qualweb.start({ mode: 'single' }),
      /** One call per page, concurrency being the caller's business. */
      evaluate: async (qualweb: QualWeb, { url, urls, html, ...options }: QualwebOptions) => {
        const inputs = html ? [{ html }] : (urls ?? [url as string]).map((one) => ({ url: one }));
        const reports = await Promise.all(inputs.map((input) => qualweb.evaluate({ ...options, ...input })));
        return Object.assign({}, ...reports) as Record<string, unknown>;
      },
    },
  };

  function suite(mode: keyof typeof modes, endpoint: () => { host: string; browserEndpoint?: string }) {
    let qualweb: QualWeb;
    let titles: string[];

    const url = (path: string) => `http://${endpoint().host}:${port}${path}`;
    const evaluate = (options: QualwebOptions) => modes[mode].evaluate(qualweb, options);

    /** Records the title read inside each evaluated page. */
    const modules = () => [
      new DummyModule(undefined, async (page) => {
        titles.push(await page.evaluate(() => document.title));
        return DummyModule.emptyReport();
      }),
    ];

    async function start(): Promise<QualWeb> {
      const driver = new PuppeteerDriver({
        browserEndpoint: endpoint().browserEndpoint,
        launchOptions: { args: ['--no-sandbox'] },
      });
      const instance = new QualWeb(undefined, driver);
      await modes[mode].start(instance);
      return instance;
    }
    beforeEach(async () => {
      titles = [];
      qualweb = await start();
    });

    afterEach(async () => {
      await qualweb.stop();
    });

    it('evaluates a url', async () => {
      const reports = await evaluate({ url: url('/one'), modules: modules() });

      expect(Object.keys(reports)).to.deep.equal([url('/one')]);
      expect(titles).to.deep.equal(['Page /one']);
    });

    it('evaluates raw html', async () => {
      const html = '<!DOCTYPE html><html><head><title>Raw</title></head><body></body></html>';
      const reports = await evaluate({ html, modules: modules() });

      expect(Object.keys(reports)).to.deep.equal(['customHtml']);
      expect(titles).to.deep.equal(['Raw']);
    });

    it('evaluates several urls', async () => {
      const urls = ['/a', '/b', '/c', '/d'].map(url);
      const reports = await evaluate({ urls, modules: modules() });

      expect(Object.keys(reports)).to.have.members(urls);
      expect(titles).to.have.members(['Page /a', 'Page /b', 'Page /c', 'Page /d']);
    });

    it('keeps working after a url fails', async () => {
      let error: Error | undefined;
      const failed = await evaluate({ url: url(UNREACHABLE_PATH), modules: modules() })
        .catch((caught: Error) => {
          error = caught;
          return {};
        });

      // The pool logs task errors; the single mode hands them to the caller.
      expect(Boolean(error)).to.equal(mode === 'single');
      expect(failed).to.deep.equal({});

      const reports = await evaluate({ url: url('/after'), modules: modules() });
      expect(Object.keys(reports)).to.deep.equal([url('/after')]);
    });

    it('stops cleanly right after a url fails', async () => {
      await evaluate({ url: url(UNREACHABLE_PATH), modules: modules() }).catch(() => undefined);

      await qualweb.stop();
    });

    /** Only meaningful for a remote Chrome, so registered for it alone. */
    const itRemote = endpoint === remoteEndpoint ? it : () => undefined;

    itRemote('does not close a remote browser on stop', async () => {
      const { browserEndpoint } = endpoint();
      // The id changes if the browser is restarted, and the request fails if it is gone.
      const browserId = async () => (await (await fetch(`${browserEndpoint}/json/version`)).json()).webSocketDebuggerUrl;
      const before = await browserId();

      await evaluate({ url: url('/shared'), modules: modules() });
      await qualweb.stop();

      expect(await browserId()).to.equal(before);
    });

    it('can be stopped and replaced by a new instance', async () => {
      await evaluate({ url: url('/first'), modules: modules() });
      await qualweb.stop();
      qualweb = await start();
      await evaluate({ url: url('/second'), modules: modules() });

      expect(titles).to.deep.equal(['Page /first', 'Page /second']);
    });
  }

  describe('local Chrome', () => {
    describe('pool', () => suite('pool', () => ({ host: 'localhost' })));
    describe('single', () => suite('single', () => ({ host: 'localhost' })));
  });

  for (const remote of REMOTE_BROWSERS) {
    describe(`remote ${remote.name}`, () => {
      let container: StartedTestContainer;

      before(async function () {
        if (!canRunContainers()) this.skip();
        this.timeout(300000);

        await TestContainers.exposeHostPorts(port);
        let definition = new GenericContainer(remote.image)
          .withExposedPorts(CDP_PORT)
          .withWaitStrategy(Wait.forHttp('/json/version', CDP_PORT));
        if (remote.command) definition = definition.withCommand(remote.command);

        container = await definition.start();
        browserEndpoint = `http://${container.getHost()}:${container.getMappedPort(CDP_PORT)}`;
      });

      after(async () => {
        await container?.stop();
      });

      describe('single', () => suite('single', remoteEndpoint));
    });
  }
});
