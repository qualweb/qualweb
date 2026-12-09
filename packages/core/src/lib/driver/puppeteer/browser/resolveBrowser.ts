import type { PuppeteerDriverOptions, PuppeteerLaunchOptions } from '../PuppeteerDriverOptions';
 
export interface ResolvedBrowser {
  options: PuppeteerLaunchOptions;
  /** Indicates whether the options point to a remote browser (WebSocket endpoint or browser URL). */
  remote: boolean;
}
 
/**
 * Merges driver options with per-call overrides and determines whether a
 * browser should be launched locally or connected to remotely.
 */
export function resolveBrowser(
  base: PuppeteerDriverOptions | undefined,
  override?: PuppeteerLaunchOptions
): ResolvedBrowser {
  const { browserEndpoint, ...options }: PuppeteerLaunchOptions = { ...base?.launchOptions, ...override };
 
  const url = browserEndpoint ?? base?.browserEndpoint;
  if (url && !options.browserWSEndpoint && !options.browserURL) {
    // An address without a scheme, such as `chrome:9222`, is taken as http.
    const endpoint = url.includes('://') ? url : `http://${url}`;

    if (/^wss?:\/\//i.test(endpoint)) options.browserWSEndpoint = endpoint;
    else if (/^https?:\/\//i.test(endpoint)) options.browserURL = endpoint;
    else throw new Error(`Unsupported browser endpoint "${url}": use ws, wss, http or https.`);
  }
 
  return { options, remote: Boolean(options.browserWSEndpoint || options.browserURL) };
}
