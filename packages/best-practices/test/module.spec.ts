import fs from 'node:fs';
import path from 'node:path';
import { expect } from 'chai';
import { QualWeb } from '@qualweb/core';
import { BestPractices } from '../src';

describe('Module in core', () => {
  it('Runs an evaluation via @qualweb/core', async function () {
    this.timeout(0);

    const qw = new QualWeb();

    await qw.start({}, {
      // headless: false,
    });

    const bpInstance = new BestPractices();

    // Local copy of a homepage, so the test does not depend on a live site.
    const html = fs.readFileSync(path.resolve(__dirname, 'fixtures/pages/homepage.html'), 'utf-8');

    const allReports = await qw.evaluate({
      html,
      modules: [bpInstance],
    });

    await qw.stop();

    // Reports for HTML input are keyed 'customHtml' (see @qualweb/core).
    const urlReport = allReports['customHtml'];

    // TODO: write a more comprehensive set of assertions.
    expect(urlReport).to.not.be.undefined;
    expect(urlReport.metadata.failed).to.be.greaterThanOrEqual(0);
    expect(urlReport.metadata.inapplicable).to.be.greaterThanOrEqual(0);
    expect(urlReport.metadata.passed).to.be.greaterThanOrEqual(0);
    expect(urlReport.metadata.warning).to.be.greaterThanOrEqual(0);
  });
});