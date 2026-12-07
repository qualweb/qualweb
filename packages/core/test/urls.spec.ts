import { expect } from 'chai';
import { QualWeb } from '../src';
import { canRunContainers } from './lib/docker';
import { PAGES, Site, startSite } from './lib/siteContainer';

/** Nothing listens on this port, so the evaluation of the url fails. */
const UNREACHABLE = 'http://localhost:1/';

describe('Core input method: urls', function () {
  this.timeout(120000);

  let site: Site;

  before(async function () {
    if (!canRunContainers()) this.skip();
    this.timeout(300000);
    site = await startSite();
  });

  after(async () => {
    await site?.stop();
  });

  it('evaluates every reachable url, and only those', async () => {
    const urls = [...PAGES.map(({ path }) => site.url(path)), site.url('/does-not-exist'), UNREACHABLE];

    const qualweb = new QualWeb();
    await qualweb.start({ maxConcurrency: 4 });
    const reports = await qualweb.evaluate({ urls, modules: [] });
    await qualweb.stop();

    // Reports are keyed by the decoded url. An error page is still a page to evaluate.
    const expected = urls.filter((url) => url !== UNREACHABLE).map((url) => decodeURIComponent(url));
    expect(Object.keys(reports)).to.have.members(expected);
    for (const { path, title } of PAGES) {
      expect(reports[decodeURIComponent(site.url(path))].system.page.dom.title, path).to.equal(title);
    }
    expect(reports[site.url('/does-not-exist')].system.page.dom.title).to.equal('404 Not Found');
    expect(reports[site.url('/script.html')].system.page.dom.html).to.include('gerado');
  });
});
