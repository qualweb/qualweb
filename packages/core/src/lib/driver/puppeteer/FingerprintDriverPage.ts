import type { Page } from 'puppeteer';
import { DEFAULT_DESKTOP_USER_AGENT, DEFAULT_MOBILE_USER_AGENT } from '../../constants';
import type { DriverResponse, DriverViewport, NavigationOptions } from '../types';
import { PuppeteerDriverPage } from './PuppeteerDriverPage';

export type FingerprintRequest = {
  mobile: boolean;
  /** Replaces the user agent of the generated fingerprint. */
  userAgent?: string;
  /** Viewport the page will be given, which the fingerprint's window must fit. */
  viewport?: DriverViewport;
};

/** Injects a fingerprint into a page. */
export type ApplyFingerprint = (page: Page, request: FingerprintRequest) => Promise<void>;

/**
 * {@link PuppeteerDriverPage} that presents a browser fingerprint.
 *
 * Whether to use a mobile fingerprint is only known once QualWeb has set the
 * user agent and viewport, so both are recorded and the fingerprint is injected
 * right before the first navigation, with the caller's choices applied on top.
 */
export class FingerprintDriverPage extends PuppeteerDriverPage {
  /** A plain HTTP request would not carry the fingerprint and could be blocked. */
  public readonly sourceFromNavigation = true;

  private requestedUserAgent?: string;
  private requestedViewport?: DriverViewport;
  private prepared?: Promise<void>;

  constructor(
    private readonly puppeteerPage: Page,
    private readonly applyFingerprint: ApplyFingerprint
  ) {
    super(puppeteerPage);
  }

  public override async setUserAgent(userAgent: string): Promise<void> {
    if (this.prepared) await super.setUserAgent(userAgent);
    else this.requestedUserAgent = userAgent;
  }

  public override async setViewport(viewport: DriverViewport): Promise<void> {
    if (this.prepared) await super.setViewport(viewport);
    else this.requestedViewport = viewport;
  }

  public override viewport(): DriverViewport | null {
    return this.prepared ? super.viewport() : (this.requestedViewport ?? super.viewport());
  }

  public override async goto(url: string, options?: NavigationOptions): Promise<DriverResponse | null> {
    await this.prepare();
    return super.goto(url, options);
  }

  public override async setContent(html: string, options?: NavigationOptions): Promise<void> {
    await this.prepare();
    await super.setContent(html, options);
  }

  private prepare(): Promise<void> {
    this.prepared ??= this.inject();
    return this.prepared;
  }

  private async inject(): Promise<void> {
    const userAgent = this.requestedUserAgent;
    const mobile = Boolean(this.requestedViewport?.isMobile) || userAgent === DEFAULT_MOBILE_USER_AGENT;

    // QualWeb's default user agents are replaced by the fingerprint's; any other one was asked for.
    const isDefault = userAgent === DEFAULT_DESKTOP_USER_AGENT || userAgent === DEFAULT_MOBILE_USER_AGENT;

    await this.applyFingerprint(this.puppeteerPage, {
      mobile,
      userAgent: isDefault ? undefined : userAgent,
      viewport: this.requestedViewport,
    });

    // Injecting also resizes the page, so the requested viewport goes on top.
    if (this.requestedViewport) await super.setViewport(this.requestedViewport);
  }
}
