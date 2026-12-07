import { describe, it } from 'mocha';
import { expect } from 'chai';
import { resolveBrowser } from '../src/lib/driver/puppeteer/browser/resolveBrowser';
  import type { PuppeteerDriverOptions, PuppeteerLaunchOptions } from '../src/lib/driver/puppeteer/PuppeteerDriverOptions';
describe('resolveBrowser', () => {
  describe('local Chrome (launch)', () => {
    it('should return local Chrome when no options provided', () => {
      const result = resolveBrowser(undefined);
      
      expect(result.options).to.deep.equal({});
      expect(result.remote).to.equal(false);
    });

    it('should return local Chrome with base launch options', () => {
      const base: PuppeteerDriverOptions = {
        launchOptions: {
          headless: true,
          args: ['--no-sandbox']
        }
      };
      
      const result = resolveBrowser(base);
      
      expect(result.options).to.deep.equal({
        headless: true,
        args: ['--no-sandbox']
      });
      expect(result.remote).to.equal(false);
    });

    it('should merge base and override launch options', () => {
      const base: PuppeteerDriverOptions = {
        launchOptions: {
          headless: true,
          args: ['--no-sandbox']
        }
      };
      const override: PuppeteerLaunchOptions = {
        headless: false,
        devtools: true
      };
      
      const result = resolveBrowser(base, override);
      
      expect(result.options).to.deep.equal({
        headless: false,
        args: ['--no-sandbox'],
        devtools: true
      });
      expect(result.remote).to.equal(false);
    });

    it('should override base options with override options', () => {
      const base: PuppeteerDriverOptions = {
        launchOptions: {
          headless: true,
          timeout: 30000
        }
      };
      const override: PuppeteerLaunchOptions = {
        timeout: 60000
      };
      
      const result = resolveBrowser(base, override);
      
      expect(result.options.timeout).to.equal(60000);
      expect(result.remote).to.equal(false);
    });
  });

  describe('remote Chrome (connect)', () => {
    it('should detect WebSocket endpoint as remote', () => {
      const base: PuppeteerDriverOptions = {
        launchOptions: {
          browserWSEndpoint: 'ws://localhost:9222'
        }
      };
      
      const result = resolveBrowser(base);
      
      expect(result.options.browserWSEndpoint).to.equal('ws://localhost:9222');
      expect(result.remote).to.equal(true);
    });

    it('should detect browser URL as remote', () => {
      const base: PuppeteerDriverOptions = {
        launchOptions: {
          browserURL: 'http://localhost:9222'
        }
      };
      
      const result = resolveBrowser(base);
      
      expect(result.options.browserURL).to.equal('http://localhost:9222');
      expect(result.remote).to.equal(true);
    });

    it('should convert browserEndpoint with ws:// protocol to browserWSEndpoint', () => {
      const base: PuppeteerDriverOptions = {
        browserEndpoint: 'ws://browserless:3000'
      };
      
      const result = resolveBrowser(base);
      
      expect(result.options.browserWSEndpoint).to.equal('ws://browserless:3000');
      expect(result.options.browserURL).to.be.undefined;
      expect(result.remote).to.equal(true);
    });

    it('should convert browserEndpoint with wss:// protocol to browserWSEndpoint', () => {
      const base: PuppeteerDriverOptions = {
        browserEndpoint: 'wss://secure-browserless:3000'
      };
      
      const result = resolveBrowser(base);
      
      expect(result.options.browserWSEndpoint).to.equal('wss://secure-browserless:3000');
      expect(result.options.browserURL).to.be.undefined;
      expect(result.remote).to.equal(true);
    });

    it('should convert browserEndpoint with http:// protocol to browserURL', () => {
      const base: PuppeteerDriverOptions = {
        browserEndpoint: 'http://localhost:9222'
      };
      
      const result = resolveBrowser(base);
      
      expect(result.options.browserURL).to.equal('http://localhost:9222');
      expect(result.options.browserWSEndpoint).to.be.undefined;
      expect(result.remote).to.equal(true);
    });

    it('should take an address without a scheme as http', () => {
      for (const address of ['localhost:9222', 'chrome:9222', '127.0.0.1:9222']) {
        expect(resolveBrowser({ browserEndpoint: address }).options.browserURL).to.equal(`http://${address}`);
      }
    });

    it('should keep the path and query of a WebSocket endpoint', () => {
      const browserEndpoint = 'wss://grid.example.com/chromium?token=abc';

      expect(resolveBrowser({ browserEndpoint }).options.browserWSEndpoint).to.equal(browserEndpoint);
    });

    it('should reject other protocols', () => {
      expect(() => resolveBrowser({ browserEndpoint: 'ftp://chrome' })).to.throw('Unsupported browser endpoint');
    });

    it('should not override existing browserWSEndpoint with browserEndpoint', () => {
      const base: PuppeteerDriverOptions = {
        browserEndpoint: 'ws://browserless:3000',
        launchOptions: {
          browserWSEndpoint: 'ws://existing:9222'
        }
      };
      
      const result = resolveBrowser(base);
      
      expect(result.options.browserWSEndpoint).to.equal('ws://existing:9222');
      expect(result.remote).to.equal(true);
    });

    it('should not override existing browserURL with browserEndpoint', () => {
      const base: PuppeteerDriverOptions = {
        browserEndpoint: 'http://browserless:3000',
        launchOptions: {
          browserURL: 'http://existing:9222'
        }
      };
      
      const result = resolveBrowser(base);
      
      expect(result.options.browserURL).to.equal('http://existing:9222');
      expect(result.remote).to.equal(true);
    });

    it('should handle override with remote connection', () => {
      const base: PuppeteerDriverOptions = {
        browserEndpoint: 'ws://browserless:3000'
      };
      const override: PuppeteerLaunchOptions = {
        timeout: 60000
      };
      
      const result = resolveBrowser(base, override);
      
      expect(result.options.browserWSEndpoint).to.equal('ws://browserless:3000');
      expect(result.options.timeout).to.equal(60000);
      expect(result.remote).to.equal(true);
    });

    it('should allow override to set remote connection', () => {
      const base: PuppeteerDriverOptions = {
        launchOptions: {
          headless: true
        }
      };
      const override: PuppeteerLaunchOptions = {
        browserWSEndpoint: 'ws://override:9222'
      };
      
      const result = resolveBrowser(base, override);
      
      expect(result.options.browserWSEndpoint).to.equal('ws://override:9222');
      expect(result.options.headless).to.equal(true);
      expect(result.remote).to.equal(true);
    });
  });

  describe('browserEndpoint outside the driver options', () => {
    const browserEndpoint = 'ws://browserless:3000';

    it('should be accepted from start() and from launchOptions', () => {
      for (const result of [
        resolveBrowser(undefined, { browserEndpoint }),
        resolveBrowser({ launchOptions: { browserEndpoint } }),
      ]) {
        expect(result.options).to.deep.equal({ browserWSEndpoint: browserEndpoint });
        expect(result.remote).to.equal(true);
      }
    });

    it('should prefer the one from start() over the driver one', () => {
      const result = resolveBrowser({ browserEndpoint: 'ws://other:3000' }, { browserEndpoint });

      expect(result.options.browserWSEndpoint).to.equal(browserEndpoint);
    });
  });

  describe('edge cases', () => {
    it('should handle empty base options', () => {
      const base: PuppeteerDriverOptions = {};
      
      const result = resolveBrowser(base);
      
      expect(result.options).to.deep.equal({});
      expect(result.remote).to.equal(false);
    });

    it('should handle browserEndpoint with case-insensitive protocol matching', () => {
      const base: PuppeteerDriverOptions = {
        browserEndpoint: 'WS://browserless:3000'
      };
      
      const result = resolveBrowser(base);
      
      expect(result.options.browserWSEndpoint).to.equal('WS://browserless:3000');
      expect(result.remote).to.equal(true);
    });

    it('should handle browserEndpoint with WSS protocol (case-insensitive)', () => {
      const base: PuppeteerDriverOptions = {
        browserEndpoint: 'WSS://browserless:3000'
      };
      
      const result = resolveBrowser(base);
      
      expect(result.options.browserWSEndpoint).to.equal('WSS://browserless:3000');
      expect(result.remote).to.equal(true);
    });

    it('should treat empty string browserEndpoint as non-remote', () => {
      const base: PuppeteerDriverOptions = {
        browserEndpoint: ''
      };
      
      const result = resolveBrowser(base);
      
      expect(result.options.browserWSEndpoint).to.be.undefined;
      expect(result.options.browserURL).to.be.undefined;
      expect(result.remote).to.equal(false);
    });
  });
});
