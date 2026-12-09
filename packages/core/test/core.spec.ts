import { expect } from 'chai';
import { QualWeb } from '../src';
import DummyModule from './lib/DummyModule';
import { canRunContainers } from './lib/docker';
import { Site, startSite } from './lib/siteContainer';

describe('Core', function () {
  this.timeout(60000);

  let site: Site;
  let qualweb: QualWeb;

  before(async function () {
    if (!canRunContainers()) this.skip();
    this.timeout(300000);
    site = await startSite();
  });

  after(async () => {
    await site?.stop();
  });

  beforeEach(async () => {
    // The adblock plugin is left out: it downloads its filter lists from the internet.
    qualweb = new QualWeb({ stealth: true });
    await qualweb.start(undefined, { headless: true, args: ['--no-sandbox'] });
  });

  afterEach(async () => {
    await qualweb.stop();
  });

  it('evaluates one url and describes the page in the report', async () => {
    const url = site.url('/');

    const reports = await qualweb.evaluate({ url, modules: [] });

    expect(Object.keys(reports)).to.deep.equal([url]);
    const { system } = reports[url];
    expect(system.url?.completeUrl).to.equal(url);
    expect(system.page.dom.title).to.equal('Home');
    // Since the qw-page scripts are awaited, the captured DOM carries qw-selector attributes,
    // whose values contain ">" (escaped as &gt; only by newer Chrome versions).
    expect(system.page.dom.html).to.match(/<h1\b[\s\S]*?>Home<\/h1>/);
    expect(system.page.dom.elementCount).to.be.greaterThan(5);
    expect(system.page.viewport).to.deep.include({ mobile: false, resolution: { width: 1366, height: 768 } });
  });

  it('runs a module on the loaded page and includes its report', async () => {
    const url = site.url('/forms.html');
    const moduleReport = DummyModule.emptyReport();
    moduleReport.metadata.passed = 1;
    let label: string | null | undefined;
    const module = new DummyModule(undefined, async (page) => {
      label = await page.evaluate(() => document.querySelector('label')?.textContent);
      return moduleReport;
    });

    const reports = await qualweb.evaluate({ url, modules: [module] });

    expect(label).to.equal('Nome');
    expect(reports[url].modules['act-rules']?.metadata.passed).to.equal(1);
  });
});
