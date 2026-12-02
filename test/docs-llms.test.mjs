import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildDocsSite } from '../scripts/build-docs.mjs';
import { renderLlmsFiles, renderPageMarkdown } from '../site/render-llms.mjs';
import { PAGES } from '../site/registry.mjs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

describe('llms.txt / llms-full.txt rendering', () => {
  let outDir = '';
  let llms = '';
  let full = '';

  before(() => {
    outDir = mkdtempSync(join(tmpdir(), 'agy-docs-llms-'));
    buildDocsSite({ outDir, siteUrl: 'https://example.test/kit' });
    llms = readFileSync(join(outDir, 'llms.txt'), 'utf8');
    full = readFileSync(join(outDir, 'llms-full.txt'), 'utf8');
  });
  after(() => rmSync(outDir, { recursive: true, force: true }));

  it('states the package version under both H1s', () => {
    const note = `> Documents antigravity-sidecar-kit@${pkg.version}.`;
    assert.ok(llms.split('\n').slice(0, 6).includes(note));
    assert.ok(full.split('\n').slice(0, 4).includes(note));
  });

  it('has no empty block between the top `---` rules', () => {
    assert.doesNotMatch(full, /^---\n\n+---/m);
    assert.match(full, /^# Antigravity Sidecar Kit: Complete Reference \(llms-full\.txt\)\n\n> Documents .*\n\n---\n\n# /);
  });

  it('keeps file labels on section code blocks', () => {
    assert.match(full, /File: `server\.mjs`\n```js/);
    assert.match(full, /File: `ui\/index\.html`\n```html/);
  });

  it('points component pages at window.AgyUI and shell page at window.AgyShell', () => {
    const tabs = full.slice(full.indexOf('URL: https://example.test/kit/components/tabs/'));
    const header = tabs.slice(0, tabs.indexOf('\n\n'));
    assert.match(header, /Browser API: `window\.AgyUI` .*modules: tabs, tab-drag(, [a-z-]+)*\)/);
    assert.doesNotMatch(header, /Subpaths:/);
    assert.match(tabs, /- Browser globals: window\.AgyUI\.\{[^}]*reconcileTabStrip/);
    assert.match(full, /CLI: `npx antigravity-sidecar-kit` \(bin entry point, not an import subpath\)/);
    const shell = full.slice(full.indexOf('URL: https://example.test/kit/sdk/shell/'));
    const shellHeader = shell.slice(0, shell.indexOf('\n\n'));
    assert.match(shellHeader, /Browser API: `window\.AgyShell` \(loaded by `<script src="\/shell\.js">`\)/);
    const shellHtml = readFileSync(join(outDir, 'sdk/shell/index.html'), 'utf8');
    assert.match(shellHtml, />window\.AgyShell</);
  });

  it('emits Exports lines from coveredExports for every covered subpath', () => {
    for (const page of PAGES) {
      for (const [subpath, names] of Object.entries(page.coveredExports || {})) {
        const spec = `antigravity-sidecar-kit${subpath === '.' ? '' : subpath.slice(1)}`;
        assert.ok(full.includes(`- Exports (\`${spec}\`): ${names.join(', ')}`), `${page.route} ${subpath}`);
      }
    }
  });

  it('renders table headings, CommonMark callouts (with and without titles), backticked code cells, and clean attributes', () => {
    const { llmsFullTxt } = renderLlmsFiles(
      [
        {
          route: '/x/',
          title: 'X',
          description: 'd',
          sections: [
            {
              heading: 'S',
              blocks: [
                { type: 'callout', variant: 'warn', title: 'Careful', text: 'body' },
                { type: 'callout', title: 'FYI', text: 'body' },
                { type: 'callout', text: 'untitled body' },
                { type: 'table', heading: 'Comparison', columns: ['Symbol', 'Type'], rows: [['sash', '<agy-split-sash> | null']] },
              ],
            },
          ],
        },
      ],
      'https://example.test'
    );
    assert.match(llmsFullTxt, /> \*\*Warning: Careful:\*\* body/);
    assert.match(llmsFullTxt, /> \*\*Note: FYI:\*\* body/);
    assert.match(llmsFullTxt, /> \*\*Note:\*\* untitled body/);
    assert.match(llmsFullTxt, /### Comparison\n\n\| Symbol \| Type \|\n\| --- \| --- \|\n\| `sash` \| `<agy-split-sash> \\\| null` \|/);
    assert.doesNotMatch(full, /> \*\*[^*\n]*\s\*\*/, 'no trailing space before closing ** in any callout');

    const mdWithTabsAndInlineDemo = renderPageMarkdown(
      {
        route: '/quick/',
        title: 'Quick',
        description: 'desc',
        demos: [
          {
            id: 'inline-d',
            inlineOnly: true,
            heading: 'Starter Preview',
            snippets: [{ label: 'UI', lang: 'html', code: '<div>preview</div>' }],
          },
        ],
        sections: [
          {
            heading: 'Step 1',
            blocks: [
              {
                type: 'code-tabs',
                tabs: [
                  { label: 'Sidecar', lang: 'bash', code: 'npm create agy p -- -y' },
                  { label: 'Plugin', lang: 'bash', code: 'npm create agy p -- -a plugin -y' },
                ],
              },
              { type: 'demo', id: 'inline-d' },
            ],
          },
        ],
      },
      'https://example.test'
    );
    assert.match(mdWithTabsAndInlineDemo, /#### Sidecar\n```bash\nnpm create agy p -- -y\n```/);
    assert.match(mdWithTabsAndInlineDemo, /### Starter Preview/);
    assert.equal((mdWithTabsAndInlineDemo.match(/Starter Preview/g) || []).length, 1, 'inlineOnly demo rendered once');

    // SDK overview table links all 18 library subpaths (including ./manifest-validator) and resolves URLs in llms-full.txt
    const sdkOverviewHtml = readFileSync(join(outDir, 'sdk/overview/index.html'), 'utf8');
    assert.match(sdkOverviewHtml, /href="\.\.\/server\/index\.html"[^>]*><code[^>]*>\.\/server<\/code><\/a>/);
    assert.match(sdkOverviewHtml, /href="\.\.\/validator\/index\.html"[^>]*><code[^>]*>\.\/manifest-validator<\/code><\/a>/);
    assert.ok(full.includes('[`./server`](https://example.test/kit/sdk/server/)'));
    assert.doesNotMatch(full, /\]\(\.\.?\//, 'llms-full.txt must resolve all relative ../ and ./ links against siteUrl');
    assert.ok(full.includes('[`llms.txt`](https://example.test/kit/llms.txt)'));
    assert.ok(full.includes('[`./index.md`](https://example.test/kit/getting-started/llms/index.md)'));

    // No raw markdown backticks in <meta name="description"> or role="tablist" aria-label across rendered HTML
    for (const page of PAGES) {
      const rel = page.route === '/' ? 'index.html' : `${page.route.replace(/^\/+|\/+$/g, '')}/index.html`;
      const html = readFileSync(join(outDir, rel), 'utf8');
      assert.doesNotMatch(html, /<meta name="description" content="[^"]*`/, `raw backtick in meta description on ${page.route}`);
      assert.doesNotMatch(html, /role="tablist" aria-label="[^"]*`/, `raw backtick in tablist aria-label on ${page.route}`);
    }
  });

  it('links ui module badges to the module-selection section', () => {
    const html = readFileSync(join(outDir, 'components/tabs/index.html'), 'utf8');
    assert.match(html, /<a class="agy-badge ok" href="\.\.\/\.\.\/ui\/setup\/index\.html#choosing-modules"[^>]*>ui module: tabs<\/a>/);
    assert.doesNotMatch(html, /<span class="agy-badge accent">antigravity-sidecar-kit\/ui<\/span>/);
    const setup = readFileSync(join(outDir, 'ui/setup/index.html'), 'utf8');
    assert.match(setup, /id="choosing-modules"/);
  });
});
