import { expect } from 'chai';
import { usePuppeteer } from './util';

describe('ANameTest', function () {
  this.timeout(30 * 1000); // 30 second timeout for all tests in this suite
  const proxy = usePuppeteer();

  /**
   * Helper function to test accessible name computation
   * @param html - HTML string to test
   * @param elementId - ID of the element to test
   * @param expectedAccessibleName - Expected accessible name
   * @returns true if computed accessible name matches expected name
   */
  async function testAccessibleName(html: string, elementId: string, expectedAccessibleName: string): Promise<boolean> {
    const page = proxy.page;

    await page.setContent(html);

    await page.addScriptTag({
      path: require.resolve('@qualweb/qw-page')
    });

    await page.addScriptTag({
      path: require.resolve('../dist/__webpack/util.bundle.js')
    });

    const computedName = await page.evaluate((id: string) => {
      const element = document.getElementById(id);
      if (!element) {
        return null;
      }
      const qwElement = (window as any).qwPage.createQWElement(element as HTMLElement);
      return (window as any).AccessibilityUtils.getAccessibleName(qwElement);
    }, elementId);

    return computedName === expectedAccessibleName;
  }

  it('Calculates accessible name from aria-label', async function () {
    const html = `
      <!DOCTYPE html>
      <html lang="en">
      <body>
        <button id="test-button" aria-label="Close dialog">X</button>
      </body>
      </html>
    `;

    const result = await testAccessibleName(html, 'test-button', 'Close dialog');
    expect(result).to.be.true;
  });

  it('Calculates accessible name from text content', async function () {
    const html = `
      <!DOCTYPE html>
      <html lang="en">
      <body>
        <button id="test-button">Submit Form</button>
      </body>
      </html>
    `;

    const result = await testAccessibleName(html, 'test-button', 'Submit Form');
    expect(result).to.be.true;
  });

  it('Calculates accessible name from aria-labelledby', async function () {
    const html = `
      <!DOCTYPE html>
      <html lang="en">
      <body>
        <span id="label-text">User Name</span>
        <input id="test-input" type="text" aria-labelledby="label-text">
      </body>
      </html>
    `;

    const result = await testAccessibleName(html, 'test-input', 'User Name');
    expect(result).to.be.true;
  });

  it('Calculates accessible name from label element', async function () {
    const html = `
      <!DOCTYPE html>
      <html lang="en">
      <body>
        <label for="test-input">Email Address</label>
        <input id="test-input" type="email">
      </body>
      </html>
    `;

    const result = await testAccessibleName(html, 'test-input', 'Email Address');
    expect(result).to.be.true;
  });

  it('Calculates accessible name from alt attribute', async function () {
    const html = `
      <!DOCTYPE html>
      <html lang="en">
      <body>
        <img id="test-img" src="logo.png" alt="Company Logo">
      </body>
      </html>
    `;

    const result = await testAccessibleName(html, 'test-img', 'Company Logo');
    expect(result).to.be.true;
  });

  it('Calculates accessible name from table caption', async function () {
    const html = `
      <!DOCTYPE html>
      <html lang="en">
      <body>
        <table id="test-tbl">
          <caption>November</caption>
          <tr><td>Data 1</td></tr>
          <tr><td>Data 2</td></tr>
        </table>
      </body>
      </html>
    `;

    const result = await testAccessibleName(html, 'test-tbl', 'November');
    expect(result).to.be.true;
  });

  it('Calculates accessible name from table aria-label', async function () {
    const html = `
      <!DOCTYPE html>
      <html lang="en">
      <body>
        <table id="test-tbl" aria-label="November">
          <tr><td>Data 1</td></tr>
          <tr><td>Data 2</td></tr>
        </table>
      </body>
      </html>
    `;

    const result = await testAccessibleName(html, 'test-tbl', 'November');
    expect(result).to.be.true;
  });

  it('Calculates accessible name from table aria-labelledby', async function () {
    const html = `
      <!DOCTYPE html>
      <html lang="en">
      <body>
        <p id="label-id">November</p>
        <table id="test-tbl" aria-labelledby="label-id">
          <tr><td>Data 1</td></tr>
          <tr><td>Data 2</td></tr>
        </table>
      </body>
      </html>
    `;

    const result = await testAccessibleName(html, 'test-tbl', 'November');
    expect(result).to.be.true;
  });

  it('Calculates accessible name from hidden label', async function () {
    const html = `
      <!DOCTYPE html>
      <html lang="en">
      <body>
        <p>
          <label for="name2" hidden>Nome</label>
          <input type="text" id="name2">
        </p>
      </body>
      </html>
    `;

    const result = await testAccessibleName(html, 'name2', 'Nome');
    expect(result).to.be.true;
  });

  // Regression tests for https://github.com/qualweb/qualweb/issues/355
  for (const role of ['presentation', 'none']) {
    describe(`role="${role}"`, function () {
      const cases: Array<[title: string, body: string, expected: string]> = [
        [
          'keeps the text of a child',
          `<a id="t" href="/"><span role="${role}">Example link</span></a>`,
          'Example link'
        ],
        [
          'keeps nested text',
          `<a id="t" href="/"><span role="${role}"><span>Example link</span></span></a>`,
          'Example link'
        ],
        [
          'keeps the alt of a nested image',
          `<a id="t" href="/"><span role="${role}">Example <img src="x" alt="link"></span></a>`,
          'Example link'
        ],
        [
          'keeps the text of a referenced label',
          `<button id="t" aria-labelledby="l"></button><span id="l" role="${role}">Save</span>`,
          'Save'
        ],
        ['ignores a hidden child', `<a id="t" href="/"><span role="${role}" hidden>Example link</span></a>`, ''],
        [
          'ignores a hidden descendant',
          `<a id="t" href="/"><span role="${role}">Example <span aria-hidden="true">x</span> link</span></a>`,
          'Example link'
        ],
        ['ignores the alt of an image', `<a id="t" href="/"><img src="x" alt="icon" role="${role}">Home</a>`, 'Home'],
        [
          'ignores the title of an svg',
          `<a id="t" href="/"><svg role="${role}"><title>icon</title></svg>Home</a>`,
          'Home'
        ],
        [
          'ignores the fallback content of a progress bar',
          `<a id="t" href="/"><progress role="${role}">70%</progress>Home</a>`,
          'Home'
        ],
        ['keeps the content of a canvas', `<a id="t" href="/"><canvas role="${role}">Chart</canvas></a>`, 'Chart'],
        [
          'keeps the text of a list',
          `<a id="t" href="/"><ul role="${role}"><li>Example link</li></ul></a>`,
          'Example link'
        ],
        [
          'keeps the text of a table',
          `<button id="t"><table role="${role}"><tr><td>Save</td></tr></table></button>`,
          'Save'
        ],
        [
          'keeps the text of a referenced list',
          `<button id="t" aria-labelledby="l"></button><ul id="l" role="${role}"><li>Save</li></ul>`,
          'Save'
        ],
        [
          'keeps the text of a referenced table',
          `<button id="t" aria-labelledby="l"></button><table id="l" role="${role}"><tr><td>Save</td></tr></table>`,
          'Save'
        ],
        [
          'uses the title of a referenced element',
          `<button id="t" aria-labelledby="l"></button><span id="l" role="${role}" title="Tooltip"></span>`,
          'Tooltip'
        ],
        [
          'uses the alt of a referenced image',
          `<button id="t" aria-labelledby="l"></button><img id="l" src="x" alt="Icon" role="${role}">`,
          'Icon'
        ],
        [
          'uses the title of a referenced progress bar, not its fallback content',
          `<button id="t" aria-labelledby="l"></button><progress id="l" role="${role}" title="Tooltip">70%</progress>`,
          'Tooltip'
        ],
        [
          'uses the title of a focusable child',
          `<a id="t" href="/"><span role="${role}" tabindex="0" title="Help"></span></a>`,
          'Help'
        ],
        [
          'uses the aria-label of a child',
          `<a id="t" href="/"><span role="${role}" aria-label="Home">x</span></a>`,
          'Home'
        ],
        [
          'uses the aria-labelledby of a child',
          `<a id="t" href="/"><span role="${role}" aria-labelledby="l">x</span></a><span id="l">Home</span>`,
          'Home'
        ]
      ];

      for (const [title, body, expected] of cases) {
        it(title, async function () {
          const html = `<!DOCTYPE html><html lang="en"><body>${body}</body></html>`;
          expect(await testAccessibleName(html, 't', expected)).to.be.true;
        });
      }

      for (const [assigned, expected] of [
        ['<span>Slotted</span>', 'Slotted'],
        ['<span></span>', '']
      ]) {
        it(`uses the content assigned to a slot, not its fallback content: "${expected}"`, async function () {
          const page = proxy.page;
          await page.setContent(`<!DOCTYPE html><html lang="en"><body><div id="host">${assigned}</div></body></html>`);
          await page.addScriptTag({ path: require.resolve('@qualweb/qw-page') });
          await page.addScriptTag({ path: require.resolve('../dist/__webpack/util.bundle.js') });

          const name = await page.evaluate((slotRole: string) => {
            const root = document.getElementById('host')!.attachShadow({ mode: 'open' });
            root.innerHTML = `<a href="/"><slot role="${slotRole}">fallback</slot></a>`;
            const qw = window as unknown as {
              qwPage: { createQWElement(element: Element | null): unknown };
              AccessibilityUtils: { getAccessibleName(element: unknown): string | undefined };
            };
            return qw.AccessibilityUtils.getAccessibleName(qw.qwPage.createQWElement(root.querySelector('a')));
          }, role);

          expect((name ?? '').trim()).to.equal(expected);
        });
      }

      it('does not name a standalone element from its content', async function () {
        const html = `<!DOCTYPE html><html lang="en"><body><div id="t" role="${role}">Text</div></body></html>`;
        expect(await testAccessibleName(html, 't', 'Text')).to.be.false;
      });
    });
  }
});
