import type { Page } from 'puppeteer';
import { FingerprintGenerator } from 'fingerprint-generator';
import { FingerprintInjector } from 'fingerprint-injector';
import type { ClusterOptions } from '../../ClusterOptions';
import { DEFAULT_DESKTOP_PAGE_VIEWPORT_HEIGHT, DEFAULT_DESKTOP_PAGE_VIEWPORT_WIDTH } from '../../constants';
import type {
  DriverContext,
  DriverPool,
  DriverSession,
  DriverViewport,
  EvaluationHandler,
  SessionOptions,
} from '../types';
import { FingerprintDriverPage, FingerprintRequest } from './FingerprintDriverPage';
import { PuppeteerDriver } from './PuppeteerDriver';
import type { PuppeteerDriverOptions } from './PuppeteerDriverOptions';

/** Generated headers that depend on each request, so cannot be set for the whole page. */
const PER_REQUEST_HEADERS = [
  'accept-encoding',
  'accept',
  'cache-control',
  'pragma',
  'sec-fetch-dest',
  'sec-fetch-mode',
  'sec-fetch-site',
  'sec-fetch-user',
  'upgrade-insecure-requests',
  'te',
];

/** Used when the generated profile has no data about the browser's own bars. */
const DESKTOP_TOOLBAR_HEIGHT = 85;

type GeneratorOptions = ConstructorParameters<typeof FingerprintGenerator>[0];
type GeneratedFingerprint = ReturnType<FingerprintGenerator['getFingerprint']>;
type Fingerprint = GeneratedFingerprint['fingerprint'];

/**
 * {@link PuppeteerDriver} whose pages present a generated browser fingerprint.
 * Puppeteer-extra plugins are not used.
 */
export class PuppeteerFingerprintDriver extends PuppeteerDriver {
  private readonly desktopGenerator: FingerprintGenerator;
  private readonly mobileGenerator: FingerprintGenerator;
  private readonly injector = new FingerprintInjector();

  constructor(options?: PuppeteerDriverOptions, fingerprintOptions?: GeneratorOptions) {
    super({ ...options, plugins: undefined });

    const base: GeneratorOptions = { browsers: [{ name: 'chrome', minVersion: 120 }], ...fingerprintOptions };

    this.desktopGenerator = new FingerprintGenerator({
      devices: ['desktop'],
      operatingSystems: ['windows'],
      ...base,
    });
    this.mobileGenerator = new FingerprintGenerator({
      ...base,
      devices: ['mobile'],
      operatingSystems: ['android'],
    });
  }

  private async apply(page: Page, { mobile, userAgent, viewport }: FingerprintRequest): Promise<void> {
    const generator = mobile ? this.mobileGenerator : this.desktopGenerator;
    const { fingerprint, headers } = generator.getFingerprint();

    this.fitWindow(fingerprint.screen, mobile, viewport);

    if (userAgent) {
      fingerprint.navigator.userAgent = userAgent;
      headers['user-agent'] = userAgent;
    }

    await this.inject(page, { fingerprint, headers });
  }

  /**
   * Replaces the injector's `attachFingerprintToPuppeteer`, which also overrides
   * the viewport (coming back on each new url) and forces the dark color scheme.
   * Both would change the accessibility results.
   */
  private async inject(page: Page, generated: GeneratedFingerprint): Promise<void> {
    await page.setUserAgent(generated.fingerprint.navigator.userAgent);
    await page.setExtraHTTPHeaders(
      Object.fromEntries(Object.entries(generated.headers).filter(([name]) => !PER_REQUEST_HEADERS.includes(name)))
    );
    await page.evaluateOnNewDocument(this.injector.getInjectableScript(generated));
  }

  /**
   * Makes the fingerprint's window and screen consistent with the viewport.
   * The injector pins these values with a script, but skips zeros.
   */
  private fitWindow(screen: Fingerprint['screen'], mobile: boolean, viewport?: DriverViewport): void {
    // Height of the browser's own bars. A desktop window with none looks headless.
    const generated = screen.innerHeight > 0 ? Math.max(0, screen.outerHeight - screen.innerHeight) : 0;
    const toolbar = generated || (mobile ? 0 : DESKTOP_TOOLBAR_HEIGHT);
    const outerWidth = viewport?.width ?? 0;
    const outerHeight = viewport ? viewport.height + toolbar : 0;

    // innerWidth/innerHeight stay native: rules resize the viewport during an
    // evaluation, and pinned values would make the results wrong.
    Object.assign(screen, {
      innerWidth: 0,
      innerHeight: 0,
      outerWidth,
      outerHeight,
      width: Math.max(screen.width, outerWidth),
      height: Math.max(screen.height, outerHeight),
      availWidth: Math.max(screen.availWidth, outerWidth),
      availHeight: Math.max(screen.availHeight, outerHeight),
    });
  }

  override async launchPool(clusterOptions?: ClusterOptions, browserOptions?: unknown): Promise<DriverPool> {
    const pool = await super.launchPool(clusterOptions, browserOptions);

    return {
      task: (handler) => pool.task(this.withFingerprint(handler)),
      queue: (data) => pool.queue(data),
      idle: () => pool.idle(),
      close: () => pool.close(),
      onTaskError: (handler) => pool.onTaskError(handler),
    };
  }

  override async launchSession(options?: SessionOptions, browserOptions?: unknown): Promise<DriverSession> {
    const session = await super.launchSession(options, browserOptions);

    return {
      run: (data, handler) => session.run(data, this.withFingerprint(handler)),
      close: () => session.close(),
    };
  }

  private withFingerprint(handler: EvaluationHandler): EvaluationHandler {
    return (page, data) =>
      handler(
        new FingerprintDriverPage(page.nativePage as Page, (nativePage, request) => this.apply(nativePage, request)),
        data
      );
  }

  /** Applies a desktop fingerprint to the pages used by the crawler. */
  override async launchContext(): Promise<DriverContext> {
    const context = await super.launchContext();

    return {
      newPage: async () => {
        const page = await context.newPage();
        const viewport = { width: DEFAULT_DESKTOP_PAGE_VIEWPORT_WIDTH, height: DEFAULT_DESKTOP_PAGE_VIEWPORT_HEIGHT };
        await page.setViewport(viewport);
        await this.apply(page as unknown as Page, { mobile: false, viewport });
        return page;
      },
      close: () => context.close(),
    };
  }
}
