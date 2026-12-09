import type { LaunchOptions, BrowserLaunchArgumentOptions, ConnectOptions } from 'puppeteer';
import type { PuppeteerPlugins } from '../../PuppeteerPlugins';

export type PuppeteerLaunchOptions = LaunchOptions &
  BrowserLaunchArgumentOptions &
  ConnectOptions & {
    /**
     * WebSocket endpoint URL for connecting to a remote Chrome instance.
     * 
     * @example 'ws://browserless:3000'
     */
    browserWSEndpoint?: string;
    /**
     * HTTP URL for connecting to a remote Chrome instance with remote debugging enabled.
     * 
     * @example 'http://chrome:9222'
     */
    browserURL?: string;
    /** Same as {@link PuppeteerDriverOptions.browserEndpoint}, which it replaces. */
    browserEndpoint?: string;
  };

export interface PuppeteerDriverOptions {
  /**
   * Puppeteer-extra plugins to enable for browser automation.
   * 
   * Supports stealth and adblock plugins.
   */
  plugins?: PuppeteerPlugins;
  /**
   * Puppeteer launch and connection options. Options given to `QualWeb.start()`
   * replace them, except in `single` mode, where they are merged.
   *
   * `browserWSEndpoint` and `browserURL` are only supported in `single` mode.
   */
  launchOptions?: PuppeteerLaunchOptions;
  /**
   * Address of a remote browser for the `single` mode; ignored by the pool and
   * `crawl()`. Any server speaking the Chrome DevTools Protocol works, such as
   * Chrome or Chromium with remote debugging, headless-shell or Browserless.
   * Playwright and Selenium servers do not.
   *
   * - `ws://` or `wss://`: used as is, including path and query (e.g. a token)
   * - `http://`, `https://` or no scheme: the browser is discovered through
   *   `/json/version`, and any path or query is dropped
   *   (use `ws` if the server advertises there an address you cannot reach)
   *
   * For authentication headers, use `launchOptions.headers` with a `ws` address.
   *
   * It can also be given in `launchOptions` or in the options of `QualWeb.start()`.
   */
  browserEndpoint?: string;
}
