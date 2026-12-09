import { expect } from 'chai';
import { createServer, Server } from 'http';
import type { AddressInfo } from 'net';
import { PuppeteerFingerprintDriver } from '../src/lib/driver/puppeteer/PuppeteerFingerprintDriver';
import puppeteer from 'puppeteer';
import { QualWeb } from '../src';
import { PluginManager } from '../src/lib';
import { QualwebPage } from '../src/lib/QualwebPage.object';
import type { PageOptions } from '../src/lib/PageOptions';

describe('PuppeteerFingerprintDriver', function () {
  this.timeout(60000);

  let server: Server;
  let url: string;
  let userAgents: string[] = [];

  before((done) => {
    server = createServer((request, response) => {
      if (request.url === '/') userAgents.push(request.headers['user-agent'] ?? '');
      response.setHeader('content-type', 'text/html');
      response.end('<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width"></head><body></body></html>');
    });
    server.listen(0, () => {
      url = `http://localhost:${(server.address() as AddressInfo).port}/`;
      done();
    });
  });

  after((done) => {
    server.close(done);
  });

  async function load(viewport?: PageOptions) {
    userAgents = [];
    const session = await new PuppeteerFingerprintDriver().launchSession();
    let seen = { userAgent: '', width: 0, webdriver: true as unknown, source: '' };
    await session.run({ url }, async (page) => {
      const data = await new QualwebPage(new PluginManager(), page, url).getTestingData({ viewport, modules: [] });
      const inPage = await page.evaluate(() => ({
        userAgent: navigator.userAgent,
        width: window.innerWidth,
        webdriver: navigator.webdriver as unknown,
      }));
      seen = { ...(inPage as typeof seen), source: data.sourceHtml ?? '' };
    });
    await session.close();
    return seen;
  }

  it('sends only browser requests, with a current desktop user agent', async () => {
    const seen = await load();
    expect(userAgents).to.have.length(1);
    expect(userAgents[0]).to.include('Windows').and.not.include('Headless').and.not.include('Chrome/89');
    expect(seen.userAgent).to.equal(userAgents[0]);
    expect(seen.width).to.equal(1366);
    expect(seen.webdriver).to.not.equal(true);
    expect(seen.source).to.include('<!DOCTYPE html>');
  });

  it('uses a mobile fingerprint and the requested viewport when mobile', async () => {
    const seen = await load({ mobile: true, resolution: { width: 400, height: 800 } });
    expect(userAgents[0]).to.include('Android').and.not.include('Googlebot');
    expect(seen.width).to.equal(400);
  });

  for (const [width, height] of [
    [1366, 768],
    [2560, 1440],
  ]) {
    it(`keeps window and screen consistent at ${width}x${height}, also after a resize`, async () => {
      const session = await new PuppeteerFingerprintDriver().launchSession();
      const read = () => ({
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        outerWidth: window.outerWidth,
        outerHeight: window.outerHeight,
        screenWidth: window.screen.width,
        screenHeight: window.screen.height,
      });
      let loaded = read as unknown as ReturnType<typeof read>;
      let resized = loaded;
      let navigated = loaded;
      let dark = true;
      await session.run({ url }, async (page) => {
        const qwPage = new QualwebPage(new PluginManager(), page, url);
        await qwPage.getTestingData({ viewport: { resolution: { width, height } }, modules: [] });
        loaded = await page.evaluate(read);
        await qwPage.setViewport({ resolution: { width: 640, height: 512 } });
        resized = await page.evaluate(read);
        await page.goto(`${url}another`);
        navigated = await page.evaluate(read);
        dark = await page.evaluate(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
      });
      await session.close();

      expect(loaded).to.include({ innerWidth: width, innerHeight: height, outerWidth: width });
      expect(loaded.outerHeight).to.be.greaterThan(height);
      expect(loaded.screenWidth).to.be.at.least(width);
      expect(loaded.screenHeight).to.be.at.least(loaded.outerHeight);
      expect(resized).to.include({ innerWidth: 640, innerHeight: 512, outerWidth: width });
      expect(navigated).to.include({ innerWidth: 640, innerHeight: 512 });
      expect(dark).to.equal(false);
    });
  }

  for (const mode of ['pool', 'single'] as const) {
    it(`reports the real browser user agent in report.system (${mode})`, async () => {
      const browser = await puppeteer.launch();
      const realUserAgent = await browser.userAgent();
      await browser.close();

      userAgents = [];
      const qualweb = new QualWeb(undefined, new PuppeteerFingerprintDriver());
      await qualweb.start({ mode });
      const report = (await qualweb.evaluate({ url, modules: [] }))[url];
      await qualweb.stop();

      const reported = report.system.page.viewport.userAgent;
      expect(reported).to.equal(realUserAgent);
      // The site still received the fingerprint's one.
      expect(userAgents).to.have.length(1);
      expect(userAgents[0]).to.not.equal(reported);
    });
  }

  it('honours an explicit user agent', async () => {
    const seen = await load({ userAgent: 'CustomAgent/1.0' });
    expect(userAgents[0]).to.equal('CustomAgent/1.0');
    expect(seen.userAgent).to.equal('CustomAgent/1.0');
  });
});
