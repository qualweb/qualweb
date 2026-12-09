import axios from 'axios';
import type { HTMLValidationReport, TestingData } from '../lib/evaluation';
import type { QualwebOptions } from './QualwebOptions';
import type { DriverPage, DriverResponse, DriverViewport, EvaluateFunction } from './driver/types';
import { PageOptions } from './PageOptions';
import { PluginManager } from './PluginManager.object';
import {
  DEFAULT_MOBILE_USER_AGENT,
  DEFAULT_DESKTOP_USER_AGENT,
  DEFAULT_DESKTOP_PAGE_VIEWPORT_WIDTH,
  DEFAULT_DESKTOP_PAGE_VIEWPORT_HEIGHT,
  DEFAULT_MOBILE_PAGE_VIEWPORT_WIDTH,
  DEFAULT_MOBILE_PAGE_VIEWPORT_HEIGHT,
} from './constants';

export class QualwebPage {
  private readonly pluginManager: PluginManager;
  public readonly page: DriverPage;
  private readonly url?: string;
  private readonly html?: string;

  constructor(pluginManager: PluginManager, page: DriverPage, url?: string, html?: string) {
    if (!url && !html) {
      throw new Error('Neither a url nor html content was provided.');
    }
    this.pluginManager = pluginManager;
    this.page = page;
    this.url = url;
    this.html = html;
  }

  public getInputUrl(): string | undefined {
    return this.url;
  }

  public getFinalUrl(): string {
    return this.page.url();
  }

  public getTitle(): Promise<string> {
    return this.page.title();
  }

  public getNumberOfHTMLElements(): Promise<number> {
    return this.page.countElements('*');
  }

  public getOuterHTML(): Promise<string> {
    return this.page.evaluate(() => document.documentElement.outerHTML);
  }

  public getUserAgent(): Promise<string> {
    return this.page.getBrowserUserAgent();
  }

  public async getTestingData(options: QualwebOptions): Promise<TestingData> {
    await this.page.setBypassCSP(true);
    await this.setViewport(options.viewport);

    await this.pluginManager.executeBeforePageLoad(this.page, this.url);

    const testingData: TestingData = {};

    if (this.url) {
      const [response, validation, sourceHtml] = await Promise.all([
        this.navigateToPage(options),
        this.getValidatorResult(options.validator),
        this.page.sourceFromNavigation ? undefined : this.getSourceHtml(options.viewport)
      ]);

      testingData.validation = validation;
      const sourceHTMLPuppeteer = await this.readResponse(response);
      testingData.sourceHtml =
        sourceHtml ?? sourceHTMLPuppeteer?.trim() ?? (await this.recoverSourceHtml(options.viewport));

      if (!this.isHtmlDocument(sourceHTMLPuppeteer)) {
        await this.page.goBack();
        await this.page.setContent('<!DOCTYPE html><html nonHTMLPage=true><body></body></html>', {
          timeout: options.timeout
        });
      }
    } else if (this.html) {
      await this.page.setContent(this.html, {
        timeout: options.timeout ?? 60 * 1000,
        waitUntil: options.waitUntil ?? 'load'
      });

      testingData.sourceHtml = await this.page.content();
    }

    testingData.newTabWasOpen = await this.page.closeExtraTabs();

    await this.pluginManager.executeAfterPageLoad(this.page);

    await this.addNecessaryScripts();

    return testingData;
  }

  private async addNecessaryScripts(): Promise<void> {
    await this.page.addScriptTag({
      path: require.resolve('@qualweb/qw-page'),
      type: 'text/javascript'
    });
    await this.page.addScriptTag({
      path: require.resolve('@qualweb/util'),
      type: 'text/javascript'
    });
    await this.page.addScriptTag({
      path: require.resolve('@qualweb/locale'),
      type: 'text/javascript'
    });
  }

  public async addEvaluationScript(module: string): Promise<void> {
    await this.page.addScriptTag({
      path: require.resolve(module),
      type: 'text/javascript'
    });
  }

  public evaluate<Params extends unknown[], Func extends EvaluateFunction<Params> = EvaluateFunction<Params>>(
    pageFunction: Func | string,
    ...args: Params
  ): Promise<Awaited<ReturnType<Func>>> {
    return this.page.evaluate(pageFunction, ...args);
  }

  /**
   * The browser may have discarded the body by the time the page finished
   * loading (heavy pages, client side redirects), which must not fail the
   * evaluation.
   */
  private async readResponse(response: DriverResponse | null): Promise<string | undefined> {
    try {
      return await response?.text();
    } catch (e) {
      return undefined;
    }
  }

  /** Requests the source again, falling back to the rendered document. */
  private async recoverSourceHtml(options?: PageOptions): Promise<string> {
    return (await this.getSourceHtml(options)) || this.page.content();
  }

  private navigateToPage(options: QualwebOptions): Promise<DriverResponse | null> {
    this.page.dismissDialogs();

    return this.page.goto(this.url ?? '', {
      timeout: options.timeout ?? 240 * 1000,
      waitUntil: options.waitUntil ?? 'load'
    });
  }

  public getViewport(): DriverViewport | null {
    return this.page.viewport();
  }

  public async setViewport(options?: PageOptions): Promise<void> {
    if (options) {
      if (options.userAgent) {
        await this.page.setUserAgent(options.userAgent);
      } else if (options.mobile) {
        await this.page.setUserAgent(DEFAULT_MOBILE_USER_AGENT);
      } else {
        await this.page.setUserAgent(DEFAULT_DESKTOP_USER_AGENT);
      }

      await this.page.setViewport(this.createViewportObject(options));
    } else {
      await this.page.setViewport({
        width: DEFAULT_DESKTOP_PAGE_VIEWPORT_WIDTH,
        height: DEFAULT_DESKTOP_PAGE_VIEWPORT_HEIGHT,
        isMobile: false,
        hasTouch: false,
        isLandscape: true
      });
    }
  }

  private createViewportObject(options: PageOptions): DriverViewport {
    const viewport: DriverViewport = {
      width: options.mobile ? DEFAULT_MOBILE_PAGE_VIEWPORT_WIDTH : DEFAULT_DESKTOP_PAGE_VIEWPORT_WIDTH,
      height: options.mobile ? DEFAULT_MOBILE_PAGE_VIEWPORT_HEIGHT : DEFAULT_DESKTOP_PAGE_VIEWPORT_HEIGHT
    };

    if (options.resolution?.width) {
      viewport.width = options.resolution.width;
    }
    if (options.resolution?.height) {
      viewport.height = options.resolution.height;
    }

    viewport.isMobile = !!options.mobile;
    viewport.isLandscape = options.landscape ?? viewport.width > viewport.height;
    viewport.hasTouch = !!options.mobile;

    return viewport;
  }

  private async getSourceHtml(options?: PageOptions): Promise<string> {
    try {
      const fetchOptions = {
        headers: {
          'User-Agent': options
            ? options.userAgent
              ? options.userAgent
              : options.mobile
                ? DEFAULT_MOBILE_USER_AGENT
                : DEFAULT_DESKTOP_USER_AGENT
            : DEFAULT_DESKTOP_USER_AGENT
        }
      };
      const response = await axios.get(this.url ?? '', fetchOptions);
      return response.data.trim();
    } catch (e) {
      return '';
    }
  }

  private async getValidatorResult(endpoint?: string): Promise<HTMLValidationReport | undefined> {
    if (endpoint) {
      const validationUrl = endpoint + encodeURIComponent(this.url ?? '');
      try {
        const response = await axios.get(validationUrl, { timeout: 10 * 1000 });
        if (response && response.status === 200) {
          return <HTMLValidationReport>response.data;
        }
      } catch (e) {
        console.error('Error fetching HTML Validation: ' + e);
      }
    }

    return undefined;
  }

  private isHtmlDocument(content?: string): boolean {
    if (this.url && (this.url.endsWith('.svg') || this.url.endsWith('.xml') || this.url.endsWith('.xhtml'))) {
      return false;
    }

    return !(
      (content?.trim().startsWith('<math') || content?.trim().startsWith('<svg')) &&
      !content?.includes('<html')
    );
  }
}
