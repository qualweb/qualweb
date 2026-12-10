/**
 * This file builds validation tests for all currently implemented ACT rules.
 * For each implemented rule, the matching W3C/ACT-R test cases are pulled from
 * a local copy of testcases.json. A test suite is then built for the rule. This
 * saves a lot of copy-pasted code for dozens of virtually identical tests.
 */

import { expect } from 'chai';
import fetch from 'node-fetch';
import { launchBrowser } from './util';

import actTestCases from './fixtures/testcases.json';
import type { Browser, BrowserContext } from 'puppeteer';

const mapping: Record<string, string> = {
  'QW-ACT-R1': '2779a5',
  'QW-ACT-R2': 'b5c3f8',
  'QW-ACT-R4': 'bc659a',
  'QW-ACT-R5': 'bf051a',
  'QW-ACT-R6': '59796f',
  'QW-ACT-R7': 'b33eff',
  'QW-ACT-R9': 'b20e66',
  'QW-ACT-R10': '4b1c6c',
  'QW-ACT-R11': '97a4e1',
  'QW-ACT-R12': 'c487ae',
  'QW-ACT-R13': '6cfa84',
  'QW-ACT-R14': 'b4f0c3',
  'QW-ACT-R15': '80f0bf',
  'QW-ACT-R16': 'e086e5',
  'QW-ACT-R17': '23a2a8',
  'QW-ACT-R19': 'cae760',
  'QW-ACT-R20': '674b10',
  'QW-ACT-R21': '7d6734',
  'QW-ACT-R22': 'de46e4',
  'QW-ACT-R23': 'c5a4ea',
  'QW-ACT-R24': '73f2c2',
  'QW-ACT-R25': '5c01ea',
  'QW-ACT-R26': 'eac66b',
  'QW-ACT-R27': '5f99a7',
  'QW-ACT-R28': '4e8ab6',
  'QW-ACT-R29': 'e7aa44',
  'QW-ACT-R30': '2ee8b8',
  'QW-ACT-R31': 'c3232f',
  'QW-ACT-R32': '1ec09b',
  'QW-ACT-R33': 'ff89c9',
  'QW-ACT-R34': '6a7281',
  'QW-ACT-R35': 'ffd0e9',
  'QW-ACT-R36': 'a25f45',
  'QW-ACT-R37': 'afw4f7',
  'QW-ACT-R38': 'bc4a75',
  'QW-ACT-R39': 'd0f69e',
  'QW-ACT-R40': '59br37',
  'QW-ACT-R41': '36b590',
  'QW-ACT-R42': '8fc3b6',
  'QW-ACT-R43': '0ssw9k',
  'QW-ACT-R44': 'fd3a94',
  'QW-ACT-R48': '46ca7f',
  'QW-ACT-R49': 'aaa1bf',
  'QW-ACT-R50': '4c31df',
  'QW-ACT-R51': 'fd26cf',
  'QW-ACT-R53': 'ee13b5',
  'QW-ACT-R54': 'd7ba54',
  'QW-ACT-R55': '1ea59c',
  'QW-ACT-R56': 'ab4d13',
  'QW-ACT-R58': '2eb176',
  'QW-ACT-R59': 'afb423',
  'QW-ACT-R60': 'f51b46',
  'QW-ACT-R61': '1a02b0',
  'QW-ACT-R62': 'oj04fd',
  'QW-ACT-R63': 'b40fd1',
  'QW-ACT-R64': '047fe0',
  'QW-ACT-R65': '307n5z',
  'QW-ACT-R66': 'm6b1q3',
  'QW-ACT-R67': '24afc2',
  'QW-ACT-R68': '78fd32',
  'QW-ACT-R69': '9e45ec',
  'QW-ACT-R70': 'akn7bn',
  'QW-ACT-R71': 'bisz58',
  'QW-ACT-R73': '3e12e1',
  'QW-ACT-R74': 'ye5d6e',
  'QW-ACT-R75': 'cf77f2',
  'QW-ACT-R76': '09o5cg',
  'QW-ACT-R77': 'in6db8'
};

/**
 * Outcome constants.
 */

const PASSED = 'passed';
const FAILED = 'failed';
const INAPPLICABLE = 'inapplicable';
const CANTTELL = 'cantTell';

/**
 * Mappings of testcase outcomes to their acceptable ACT rule outcomes. If an
 * ACT rule returns any of these results, it is considered conformant.
 */

const consistencyMapping = {
  passed: [PASSED, INAPPLICABLE, CANTTELL],
  failed: [FAILED, CANTTELL],
  inapplicable: [PASSED, INAPPLICABLE, CANTTELL]
};

// CI splits the rules over several jobs, e.g. ACT_SHARD=2/4.
const [shard, shards] = (process.env.ACT_SHARD || '1/1').split('/').map(Number);
const rulesToTest = Object.keys(mapping).filter((_, index) => index % shards === shard - 1);

describe('ACT rules', () => {
  for (const ruleToTest of rulesToTest) {
    const ruleId = mapping[ruleToTest];

    describe(`${ruleToTest} (${ruleId})`, function () {
      let browser: Browser;
      let browserContext: BrowserContext;

      // The default of 2s is too short to start and close Chrome on a busy CI runner.
      this.timeout(30000);

      // Fire up Puppeteer before any test runs. All tests are run in their
      // own browser contexts, so restarting puppeteer itself should not be
      // necessary between tests.
      before(async () => browser = await launchBrowser());

      // Close the puppeteer instance once all tests have run.
      after(async () => await browser?.close());

      // Create a unique browser context for each test.
      // FIXME: puppeteer no longer has createIncognitoBrowserContext() - is this a problem?
      beforeEach(async () => browserContext = await browser.createBrowserContext());

      // Make sure the browser contexts are shut down, as well.
      afterEach(async () => await browserContext?.close());

      // Filter the W3C/ACT-R test cases down to just their title, the URL to
      // the test case HTML, and the expected outcome.
      const tests = actTestCases.testcases
        .filter((t) => t.ruleId === ruleId)
        .map((t) => {
          return {
            title: t.testcaseTitle,
            url: t.url,
            outcome: t.expected
          };
        });

      for (const test of tests) {
        it(test.title, async function () {
          this.timeout(0);

          const page = await browserContext.newPage();
          await page.setBypassCSP(true);

          const sourceHtml = (await (await fetch(test.url)).text());

          // Script injection doesn't work on non-HTML pages. Instead, we insert
          // some empty HTML stuff and let the rule take over from there.
          //
          // For HTML pages, navigate Chromium to the real testcase URL but
          // intercept requests. The top-level document is fulfilled with the
          // already node-fetched source (browser navigation can be served an
          // anti-bot verification page, while node-fetch receives the actual
          // testcase HTML). Loading at the real origin means relative asset URLs
          // resolve naturally and same-origin media is not blocked. Other
          // requests to the W3C host are proxied through node-fetch as well,
          // because Cloudflare serves headless Chromium a 403 for media assets
          // that node-fetch retrieves fine. Media-related rules (e.g. QW-ACT-R49,
          // QW-ACT-R50) read runtime properties such as `duration` and decoded
          // audio bytes, which are only populated once the media actually loads.
          if (test.url.endsWith('html')) {
            await page.setRequestInterception(true);
            let mainDocumentServed = false;
            page.on('request', async (request) => {
              try {
                if (
                  !mainDocumentServed &&
                  request.isNavigationRequest() &&
                  request.frame() === page.mainFrame()
                ) {
                  mainDocumentServed = true;
                  return await request.respond({
                    status: 200,
                    contentType: 'text/html; charset=utf-8',
                    body: sourceHtml
                  });
                }

                if (/^https?:\/\/[^/]*\bw3\.org\//.test(request.url())) {
                  const assetResponse = await fetch(request.url());
                  return await request.respond({
                    status: assetResponse.status,
                    contentType: assetResponse.headers.get('content-type') ?? undefined,
                    body: await assetResponse.buffer()
                  });
                }

                return await request.continue();
              } catch {
                try {
                  await request.continue();
                } catch {
                  // Request was already handled or the page is closing.
                }
              }
            });

            await page.goto(test.url, { waitUntil: 'networkidle2' });

            // Give any media elements a chance to load their metadata (and decode
            // enough audio for detection) before the rule reads their properties.
            // NOTE: this evaluated function must not use async/await - it is
            // serialised into the browser, where the transpiler's `__awaiter`
            // helper is undefined. Return a Promise instead.
            await page.evaluate(() => {
              const mediaElements = Array.from(document.querySelectorAll('video, audio'));
              return Promise.all(
                mediaElements.map(
                  (element) =>
                    new Promise<void>((resolve) => {
                      if ((element as HTMLMediaElement).readyState >= 1) {
                        resolve();
                        return;
                      }
                      element.addEventListener('loadedmetadata', () => resolve(), { once: true });
                      setTimeout(() => resolve(), 5000);
                    })
                )
              );
            });
          } else {
            await page.setContent('<!DOCTYPE html><html nonHTMLPage=true><body>Empty</body></html>', { waitUntil: 'networkidle2' });
          }

          // Inject @qualweb/act-rules and its dependencies into the page.

          await page.addScriptTag({
            path: require.resolve('@qualweb/qw-page')
          });

          await page.addScriptTag({
            path: require.resolve('@qualweb/util')
          });

          await page.addScriptTag({
            path: require.resolve('@qualweb/locale')
          });

          await page.addScriptTag({
            path: require.resolve('../dist/__webpack/act.bundle.js')
          });

          if (ruleId === '59br37') {
            await page.setViewport({
              width: 640,
              height: 512
            });
          }

          // Set up ACT rule module and run test for single rule.
          const report = await page.evaluate((ruleToTest, sourceHtml) => {
            // @ts-expect-error - ACTRules is injected via puppeteer.
            const actModule = new ACTRulesRunner({ include: [ruleToTest] }, 'en');
            actModule.configure();
            actModule.test({ sourceHtml });
            actModule.testSpecial();
            return actModule.getReport();
          }, ruleToTest, sourceHtml);

          expect(report.assertions).to.have.property(ruleToTest);

          // TODO: would be useful to check that atomic rules only report their
          // one result, while composite rules report its constituents.
          // expect(Object.keys(report.assertions)).to.have.lengthOf(1);

          // Retrieve the outcome. "warning" is QW-specific, so treat that as "cantTell" for these tests.
          const outcome =
            report.assertions[ruleToTest].metadata.outcome !== 'warning'
              ? report.assertions[ruleToTest].metadata.outcome
              : CANTTELL;

          // These implementation tests pass if the result from the ACT rule
          // falls within a range of acceptable outcomes.
          expect(outcome).to.be.oneOf(consistencyMapping[test.outcome as keyof typeof consistencyMapping]);
        });
      }
    });
  }
});
