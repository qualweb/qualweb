import { expect } from 'chai';
import { mkdtemp, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import path from 'path';
import { QualWeb } from '../src';
import { canRunContainers } from './lib/docker';
import { PAGES, Site, startSite } from './lib/siteContainer';

describe('Core input method: file', function () {
  this.timeout(120000);

  let site: Site;
  let folder: string;

  before(async function () {
    if (!canRunContainers()) this.skip();
    this.timeout(300000);
    site = await startSite();
    folder = await mkdtemp(path.join(tmpdir(), 'qualweb-urls-'));
  });

  after(async () => {
    await site?.stop();
    if (folder) await rm(folder, { recursive: true, force: true });
  });

  for (const [name, lineBreak] of [
    ['LF', '\n'],
    ['CRLF', '\r\n'],
  ]) {
    it(`evaluates all urls of a file with ${name} line breaks and blank lines`, async () => {
      const urls = PAGES.map(({ path }) => site.url(path));
      const file = path.join(folder, `urls-${name}.txt`);
      await writeFile(file, `${urls.join(lineBreak)}${lineBreak}${lineBreak}`);

      const qualweb = new QualWeb({ adBlock: false, stealth: false });
      await qualweb.start({ maxConcurrency: 4 });
      const reports = await qualweb.evaluate({ file, modules: [] });
      await qualweb.stop();

      expect(Object.keys(reports)).to.have.members(urls.map((url) => decodeURIComponent(url)));
      expect(Object.values(reports).map((report) => report.system.page.dom.title)).to.have.members(
        PAGES.map(({ title }) => title)
      );
    });
  }
});
