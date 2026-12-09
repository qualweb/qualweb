import fs from 'node:fs';
import path from 'node:path';
import { expect } from 'chai';
import { usePuppeteer } from './util';

describe('General tests', function () {
  const proxy = usePuppeteer();

  it('Evaluates a page', async function () {
    this.timeout(0);

    // Local copy of a homepage, so the test does not depend on a live site.
    const html = fs.readFileSync(path.resolve(__dirname, 'fixtures/pages/homepage.html'), 'utf-8');

    const page = proxy.page;
    await page.setContent(html);

    await page.addScriptTag({
      path: require.resolve('@qualweb/qw-page')
    });

    await page.addScriptTag({
      path: require.resolve('@qualweb/util')
    });

    await proxy.page.addScriptTag({
      path: require.resolve('@qualweb/locale')
    });

    await page.addScriptTag({
      path: require.resolve('../dist/__webpack/bp.bundle.js')
    });

    const report = await page.evaluate(() => {
      // @ts-expect-error: BestPractices will be defined within the executing context (see above).
      const bp = new BestPracticesRunner({}, 'en');
      return bp.test().getReport();
    });

    expect(report.type).to.equal('best-practices');
    expect(Object.keys(report.assertions)).to.not.be.empty;
    expect(report.metadata.passed + report.metadata.failed + report.metadata.warning + report.metadata.inapplicable)
      .to.equal(Object.keys(report.assertions).length);
  });
});
