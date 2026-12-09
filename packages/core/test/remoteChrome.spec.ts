import { expect } from 'chai';
import { createServer } from 'net';
import type { AddressInfo } from 'net';
import puppeteer, { Browser, Page } from 'puppeteer';
import { QualWeb } from '../src';
import { PuppeteerDriver } from '../src/lib/driver/puppeteer/PuppeteerDriver';

function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const server = createServer().listen(0, () => {
      const { port } = server.address() as AddressInfo;
      server.close(() => resolve(port));
    });
  });
}

describe('Remote Chrome and sessions', function () {
  this.timeout(60000);

  let port: number;
  let remote: Browser;
  const launchRemote = () => puppeteer.launch({ args: [`--remote-debugging-port=${port}`] });
  const driver = () => new PuppeteerDriver({ browserEndpoint: `http://127.0.0.1:${port}` });

  beforeEach(async () => {
    port = await freePort();
    remote = await launchRemote();
  });

  afterEach(async () => {
    await remote.close();
  });

  const custom = () => new PuppeteerDriver({ launchOptions: { args: ['--user-agent=FromDriver'] } });

  async function userAgentOf(page: { getBrowserUserAgent(): Promise<string> }, into: string[]) {
    into.push(await page.getBrowserUserAgent());
  }

  it('replaces the launch options with the ones given to the pool, as before', async () => {
    const seen: string[] = [];
    for (const override of [undefined, { args: [] }]) {
      const pool = await custom().launchPool(undefined, override);
      await pool.task((page) => userAgentOf(page, seen));
      pool.queue({ html: 'x' });
      await pool.idle();
      await pool.close();
    }

    expect(seen[0]).to.equal('FromDriver');
    expect(seen[1]).to.not.equal('FromDriver');
  });

  it('merges the launch options of a session', async () => {
    const seen: string[] = [];
    const session = await custom().launchSession(undefined, { headless: true });
    await session.run({}, (page) => userAgentOf(page, seen));
    await session.close();

    expect(seen).to.deep.equal(['FromDriver']);
  });

  it('leaves the remote browser running after a session is closed', async () => {
    const session = await driver().launchSession();
    await session.run({}, async (page) => {
      await page.setContent('<p>ok</p>');
    });
    await session.close();

    expect(await remote.version()).to.be.a('string');
  });

  it('reconnects a session after the remote browser is restarted', async () => {
    const session = await driver().launchSession();
    await remote.close();
    remote = await launchRemote();

    let content = '';
    await session.run({}, async (page) => {
      await page.setContent('<p>back</p>');
      content = await page.content();
    });
    await session.close();

    expect(content).to.include('back');
  });

  it('opens a new local browser after a crash, shared by concurrent runs', async () => {
    const session = await new PuppeteerDriver().launchSession();
    const browsers: Browser[] = [];
    const record = () =>
      session.run({}, async (page) => {
        browsers.push((page.nativePage as Page).browser());
      });

    await record();
    const crashed = new Promise((resolve) => browsers[0].once('disconnected', resolve));
    browsers[0].process()?.kill('SIGKILL');
    await crashed;
    await Promise.all([record(), record()]);
    await session.close();

    expect(browsers[1]).to.not.equal(browsers[0]);
    expect(browsers[2]).to.equal(browsers[1]);
  });

  it('applies the timeout to a run and stays usable', async () => {
    const session = await driver().launchSession({ timeout: 500 });
    let error: Error | undefined;
    await session.run({}, () => new Promise<void>(() => undefined)).catch((caught) => (error = caught));
    await session.run({}, async () => undefined);
    await session.close();

    expect(error?.message).to.include('timed out');
  });

  it('evaluates through start() and evaluate() in single mode', async () => {
    const qualweb = new QualWeb(undefined, driver());
    await qualweb.start({ mode: 'single' });
    const html = '<!DOCTYPE html><html><head><title>x</title></head><body></body></html>';
    const message = (promise: Promise<unknown>) => promise.then(() => '', (error: Error) => error.message);

    expect(Object.keys(await qualweb.evaluate({ html, modules: [] }))).to.deep.equal(['customHtml']);
    expect(await message(qualweb.evaluate({ urls: ['http://a'], modules: [] }))).to.include('Invalid input');
    expect(await message(qualweb.evaluate({ url: 'http://a', html, modules: [] }))).to.include('Invalid input');
    expect(await message(qualweb.evaluate({ modules: [] }))).to.include('Invalid input');

    await qualweb.stop();
    expect(await remote.version()).to.be.a('string');
  });
});
