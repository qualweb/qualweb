import { expect } from 'chai';
import { createServer, Server } from 'http';
import type { AddressInfo } from 'net';
import { PluginManager } from '../src/lib';
import type { DriverPage } from '../src/lib/driver';
import { PuppeteerDriver } from '../src/lib/driver/puppeteer/PuppeteerDriver';
import { QualwebPage } from '../src/lib/QualwebPage.object';

describe('Source html when the response body is gone', function () {
  this.timeout(60000);

  let server: Server;
  let url: string;
  /** Whether requests made outside the browser are refused, as a WAF would. */
  let refuseOutsideBrowser = false;

  before((done) => {
    server = createServer((request, response) => {
      const outsideBrowser = request.headers['user-agent']?.includes('Chrome/89') ?? false;
      response.statusCode = outsideBrowser && refuseOutsideBrowser ? 403 : 200;
      response.setHeader('content-type', 'text/html');
      response.end('<!DOCTYPE html><html><head><title>Evicted</title></head><body><p>source</p></body></html>');
    });
    server.listen(0, () => {
      url = `http://localhost:${(server.address() as AddressInfo).port}/`;
      done();
    });
  });

  after((done) => {
    server.closeAllConnections();
    server.close(done);
  });

  async function sourceOf(sourceFromNavigation: boolean): Promise<string> {
    const session = await new PuppeteerDriver().launchSession();
    let source = '';
    await session.run({ url }, async (page: DriverPage) => {
      const goto = page.goto.bind(page);
      Object.assign(page, {
        sourceFromNavigation,
        goto: async (...args: Parameters<DriverPage['goto']>) => {
          await goto(...args);
          const evicted = 'Protocol error (Network.getResponseBody): Request content was evicted from inspector cache';
          return { text: () => Promise.reject(new Error(evicted)) };
        },
      });
      const data = await new QualwebPage(new PluginManager(), page, url).getTestingData({ modules: [] });
      source = data.sourceHtml ?? '';
    });
    await session.close();
    return source;
  }

  for (const [name, sourceFromNavigation, refused] of [
    ['default driver', false, false],
    ['fingerprint driver', true, false],
    ['fingerprint driver and a refused second request', true, true],
  ] as const) {
    it(`still evaluates and gets the source: ${name}`, async () => {
      refuseOutsideBrowser = refused;
      expect(await sourceOf(sourceFromNavigation)).to.include('<p>source</p>');
    });
  }
});
