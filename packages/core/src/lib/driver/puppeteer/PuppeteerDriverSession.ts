import type { Browser } from 'puppeteer';
import type { DriverSession, EvaluationHandler, EvaluationJobData } from '../types';
import { openBrowser, releaseBrowser } from './browser/browserLifecycle';
import type { ResolvedBrowser } from './browser/resolveBrowser';
import { PuppeteerDriverPage } from './PuppeteerDriverPage';

/**
 * {@link DriverSession} on a Puppeteer browser, local or remote. A browser that
 * crashed or lost its connection is replaced on the next run.
 */
export class PuppeteerDriverSession implements DriverSession {
  private browser?: Promise<Browser>;
  private closed = false;

  constructor(
    private readonly chrome: ResolvedBrowser,
    private readonly timeout: number
  ) {}

  /** Opens the browser now, so that configuration errors surface early. */
  public async connect(): Promise<void> {
    await this.connectedBrowser();
  }

  public async run(data: EvaluationJobData, handler: EvaluationHandler): Promise<void> {
    const browser = await this.connectedBrowser();
    const context = await browser.createBrowserContext();
    let timer: NodeJS.Timeout | undefined;

    try {
      const page = await context.newPage();
      const task = handler(new PuppeteerDriverPage(page), data);
      // Prevent an unhandled rejection if the page closes after the timeout wins the race.
      task.catch(() => undefined);

      await Promise.race([
        task,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`Task timed out after ${this.timeout}ms`)), this.timeout);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
      await context.close().catch(() => undefined);
    }
  }

  /** Closes a local browser, or only disconnects from a remote one. */
  public async close(): Promise<void> {
    this.closed = true;
    const browser = await this.browser?.catch(() => undefined);
    this.browser = undefined;
    if (browser?.connected) await releaseBrowser(browser, this.chrome.remote);
  }

  private async connectedBrowser(): Promise<Browser> {
    const current = this.browser;
    const browser = await current?.catch(() => undefined);

    if (this.closed) throw new Error('The session is closed.');
    if (browser?.connected) return browser;

    // Concurrent runs must share the replacement instead of each opening one.
    if (this.browser === current) this.browser = openBrowser(this.chrome);
    return this.browser as Promise<Browser>;
  }
}
