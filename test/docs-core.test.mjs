import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';
import { highlightCode } from '../scripts/highlight.mjs';
import {
  formatInlineText,
  renderDemoCard,
  renderSectionBlocksWithMeta,
  stripBackticks,
} from '../site/render-blocks.mjs';
import { slugifyHeading } from '../site/render-page.mjs';
import { buildDocsSite, parseBuildDocsArgs } from '../scripts/build-docs.mjs';
import { startDocsDevServer } from '../scripts/dev-docs.mjs';
import { AGY_CLIENT_JS } from '../lib/shell.mjs';
import { attachAgyUI } from '../lib/ui.mjs';

const SAMPLE_PAGES = [
  {
    id: 'overview',
    route: '/',
    sourcePath: 'site/pages/getting-started/overview.mjs',
    section: 'Getting Started',
    title: 'Overview (`agy-kit`)',
    description: 'Zero-dependency SDK and UI toolkit.',
    sections: [
      {
        id: 'options',
        heading: 'Options (`--yes`)',
        blocks: [
          { type: 'p', text: 'First options section.' },
          { type: 'code', lang: 'bash', label: 'Terminal', code: 'npm create agy' },
          { type: 'table', heading: 'Option Flags', columns: ['Flag', 'Default'], rows: [['--yes', 'false']] },
        ],
      },
      {
        heading: 'Options',
        blocks: [{ type: 'p', text: 'Second options section with duplicate heading.' }],
      },
    ],
    apiTables: [
      {
        heading: '<agy-tab-strip> API',
        columns: ['Name', 'Type', 'Default', "Caller's Description"],
        rows: [['tabs', 'TabItem[]', '[]', 'Ordered tab descriptors.']],
      },
    ],
  },
  {
    id: 'components-tabs',
    route: '/components/tabs/',
    section: 'UI Components',
    title: 'Tabs & Tab Strip',
    description: 'Pill and underline tab strips.',
    uiModules: ['tabs', 'tab-drag'],
    subpaths: ['./ui'],
    demos: [
      {
        id: 'sample-xss-demo',
        heading: 'Live Demo',
        description: 'Tests viewport width and raw snippet copy.',
        defaultWidth: 'full',
        snippets: [
          {
            label: 'HTML / Custom Element',
            lang: 'html',
            code: '<agy-tab-strip></agy-tab-strip>\n<!-- <script>alert(1)</script> & "</pre>" -->',
          },
          {
            label: 'AgyUI.html (JSX)',
            lang: 'js',
            code: 'const raw = "<script>alert(1)</script> & more";',
          },
        ],
      },
    ],
    a11y: ['ArrowLeft and ArrowRight move focus across tabs.'],
  },
  {
    id: 'sdk-rpc',
    route: '/sdk/rpc/',
    section: 'Sidecar SDK',
    title: 'Connect RPC Client',
    description: 'Language Server RPC helpers.',
    subpaths: ['./rpc'],
    sections: [
      {
        id: 'call-ls-rpc',
        heading: 'callLsRpc',
        blocks: [{ type: 'p', text: 'Calls LanguageServerService methods.' }],
      },
    ],
  },
];

function rawGet(port, pathStr) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: pathStr, method: 'GET' }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
        if (res.headers['content-type']?.includes('text/event-stream')) {
          req.destroy();
          resolve({ status: res.statusCode, headers: res.headers, body });
        }
      });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', (err) => {
      if (err.code === 'ECONNRESET') return;
      reject(err);
    });
    req.end();
  });
}

describe('docs core compiler, syntax highlighter, shell interactivity, and dev server', () => {
  it('escapes HTML/script payloads in highlightCode across languages while emitting token spans', () => {
    const malicious = 'const x = "<script>alert(1)</script> & </pre>"; // comment';
    const out = highlightCode(malicious, 'js');
    assert.equal(out.includes('<script>'), false);
    assert.equal(out.includes('</pre>'), false);
    assert.ok(out.includes('&lt;script&gt;'));
    assert.ok(out.includes('&amp;'));
    assert.ok(out.includes('class="tok-'));

    const htmlOut = highlightCode('<div class="agy-card" disabled>&amp;</div>', 'html');
    assert.equal(htmlOut.includes('<div'), false);
    assert.ok(htmlOut.includes('tok-'));
  });

  it('strips angle brackets and deduplicates colliding anchors in slugifyHeading', () => {
    const seen = new Map();
    assert.equal(slugifyHeading('<agy-tab-strip> API', seen), 'agy-tab-strip-api');
    assert.equal(slugifyHeading('Options', seen), 'options');
    assert.equal(slugifyHeading('Options', seen), 'options-2');
    assert.equal(slugifyHeading('Options', seen), 'options-3');
  });

  it('parses **bold** inline text without mangling backticked `**` globs, and renders code-tabs, SVG callouts, collapsible demos, and h3 metadata', () => {
    assert.equal(
      stripBackticks('Split across **Sidecar SDK** and `<root>/**/runtime.json` (`**`)'),
      'Split across Sidecar SDK and <root>/**/runtime.json (**)'
    );
    assert.equal(
      stripBackticks('API: [`./server`](../server/index.html) and **Sidecars (`sidecar.json`)** with **`<root>/**/data`**'),
      'API: ./server and Sidecars (sidecar.json) with <root>/**/data'
    );
    const t0 = performance.now();
    const unmatchedOut = formatInlineText(`**${'`a`'.repeat(22)} unmatched`);
    assert.ok(performance.now() - t0 < 80, 'unmatched ** with repeated code spans must run in linear O(N) time');
    assert.match(unmatchedOut, /^\*\*<code class="docs-inline-code">a<\/code>/);
    const formatted = formatInlineText(
      'Use **UI System (`./theme`)** with `<root>/**/data/runtime.json` and `**` globs.'
    );
    assert.equal(
      formatted,
      'Use <strong>UI System (<code class="docs-inline-code">./theme</code>)</strong> with <code class="docs-inline-code">&lt;root&gt;/**/data/runtime.json</code> and <code class="docs-inline-code">**</code> globs.'
    );

    const collapsedCard = renderDemoCard(
      {
        id: 'tabs-demo',
        heading: 'Tabs Demo',
        snippets: [{ label: 'HTML', lang: 'html', code: '<agy-tab-strip></agy-tab-strip>' }],
      },
      'tabs-demo',
      { collapseCode: true }
    );
    assert.match(collapsedCard, /data-demo-reset="tabs-demo"/);
    assert.match(collapsedCard, /data-demo-code-toggle[^>]*aria-expanded="false"[^>]*>Expand code<\/button>/);
    assert.match(collapsedCard, /class="docs-demo-code-body"[^>]*data-demo-code-body[^>]*hidden="until-found"/);

    const openCard = renderDemoCard(
      {
        id: 'switch-demo',
        heading: 'Switch Demo',
        snippets: [{ label: 'HTML', lang: 'html', code: '<agy-switch></agy-switch>' }],
      },
      'switch-demo',
      { collapseCode: false }
    );
    assert.match(openCard, /data-demo-reset="switch-demo"/);
    assert.doesNotMatch(openCard, /data-demo-code-toggle/);

    const inlineMap = new Map([
      [
        'inline-preview',
        {
          id: 'inline-preview',
          heading: 'Starter Preview (`aux`)',
          defaultWidth: 'aux',
          snippets: [{ label: 'HTML', lang: 'html', code: '<div>Hi</div>' }],
        },
      ],
    ]);
    const seen = new Map();
    const { html: blocksHtml, subHeadings } = renderSectionBlocksWithMeta(
      [
        { type: 'callout', variant: 'warn', title: 'Flags', text: 'Pass `--` before **flags**.' },
        {
          type: 'code-tabs',
          label: 'Scaffold',
          syncKey: 'target-kind',
          tabs: [
            { label: 'Sidecar', syncId: 'sidecar', lang: 'bash', code: 'npm create agy my-panel -- -y' },
            { label: 'Plugin', syncId: 'plugin', lang: 'bash', code: 'npm create agy my-plug -- -a plugin -y' },
          ],
        },
        { type: 'table', heading: 'Generated Files', columns: ['Target', 'Files'], rows: [['a', 'b']] },
        { type: 'demo', id: 'inline-preview' },
      ],
      'scaffold-sec',
      './',
      { inlineDemosMap: inlineMap, seenSlugs: seen }
    );
    assert.match(blocksHtml, /class="agy-banner docs-callout warn"[\s\S]*<svg[^>]*class="[^"]*docs-callout-icon"/);
    assert.match(blocksHtml, /<strong>Flags:<\/strong> Pass <code class="docs-inline-code">--<\/code> before <strong>flags<\/strong>\./);
    assert.match(blocksHtml, /data-snippet-group[^>]*data-sync-key="target-kind"/);
    assert.doesNotMatch(blocksHtml, /role="tab"[^>]*aria-controls=/);
    assert.match(blocksHtml, /data-sync-id="plugin"/);
    assert.match(blocksHtml, /<h3 class="docs-h2"><a class="docs-anchor" href="#inline-preview">/);
    assert.deepEqual(subHeadings, [
      { id: 'scaffold-sec-tbl-3', text: 'Generated Files', level: 3 },
      { id: 'inline-preview', text: 'Starter Preview (`aux`)', level: 3 },
    ]);
  });

  it('builds depth-relative multi-page HTML, 36-state theme matrix, search index, and llms.txt bundles', () => {
    const outDir = mkdtempSync(join(tmpdir(), 'agy-docs-core-'));
    try {
      const res = buildDocsSite({
        outDir,
        pages: SAMPLE_PAGES,
        siteUrl: 'https://arthurcavallari.github.io/antigravity-sidecar-kit',
      });
      assert.equal(res.pagesBuilt, 3);
      assert.equal(res.themesCount, 38);

      const rootHtml = readFileSync(join(outDir, 'index.html'), 'utf8');
      const tabsHtml = readFileSync(join(outDir, 'components', 'tabs', 'index.html'), 'utf8');
      assert.match(rootHtml, /data-root-prefix="\.\//);
      assert.match(tabsHtml, /data-root-prefix="\.\.\/\.\.\//);
      assert.match(rootHtml, /<a class="docs-skip-link" href="#main-content">Skip to main content<\/a>/);
      assert.match(rootHtml, /data-docs-drawer-open[^>]*aria-expanded="false"/);
      assert.match(rootHtml, /value="dark::Default Dark"[^>]*>Default Dark \(Onyx\)<\/option>/);
      assert.match(rootHtml, /<details class="docs-toc-inline">/);
      assert.match(tabsHtml, /role="tabpanel"/);
      assert.doesNotMatch(tabsHtml, /role="tab"[^>]*aria-controls=/);
      assert.match(rootHtml, /<meta name="color-scheme" content="light dark">/);
      assert.match(rootHtml, /<meta name="text-scale" content="scale">/);
      assert.match(rootHtml, /class="docs-font-chooser"[^>]*role="group"[^>]*aria-label="Documentation font size"/);
      assert.match(rootHtml, /data-docs-font-step="-1"/);
      assert.match(rootHtml, /data-docs-font-reset[^>]*>100%<\/button>/);
      assert.match(rootHtml, /data-docs-font-step="1"/);
      const docsCssOut = readFileSync(join(outDir, 'assets', 'docs.css'), 'utf8');
      assert.match(docsCssOut, /--docs-font-scale:\s*1/);
      assert.match(docsCssOut, /calc\(1rem\s*\*\s*var\(--docs-font-scale,\s*1\)\)/);
      assert.doesNotMatch(docsCssOut, /font-size:\s*[0-9.]+px/i, 'docs.css must use rem/em, never px font-size');
      assert.match(rootHtml, /<body[^>]*data-newux-theme="onyx"/);
      assert.doesNotMatch(rootHtml, /data-docs-onyx-toggle/);
      assert.match(rootHtml, /data-docs-contrast-toggle[^>]*>High Contrast<\/button>/);
      assert.match(rootHtml, /<dialog[^>]*id="docs-search-dialog"[^>]*closedby="any"/);
      assert.match(rootHtml, /id="docs-search-input"/);
      assert.match(rootHtml, /<title>Overview \(agy-kit\) — Antigravity Sidecar Kit<\/title>/);
      assert.doesNotMatch(rootHtml, /class="docs-nav-link"[^>]*>[^<]*`/);
      assert.doesNotMatch(rootHtml, /class="docs-toc-link"[^>]*>[^<]*`/);
      assert.match(rootHtml, /<h1 class="docs-h1">Overview \(<code class="docs-inline-code">agy-kit<\/code>\)<\/h1>/);
      assert.doesNotMatch(rootHtml, /<dialog[^>]*role="dialog"/);
      assert.doesNotMatch(rootHtml, /<dialog[^>]*aria-modal=/);
      assert.match(rootHtml, /<div tabindex="0" role="region" aria-labelledby="agy-tab-strip-api"/);
      assert.match(rootHtml, /<table class="docs-table" style="--col-1: &quot;Name&quot;; --col-2: &quot;Type&quot;; --col-3: &quot;Default&quot;; --col-4: &quot;Caller&#39;s Description&quot;">/);
      assert.match(rootHtml, /id="options"/);
      assert.match(rootHtml, /id="options-2"/);
      assert.match(tabsHtml, /aria-current="page"[^>]*>Tabs &amp; Tab Strip</);
      assert.equal(tabsHtml.includes('<script>alert(1)</script>'), false);

      // Task 2: Collapsible sidebar buttons, unique sidebar/drawer IDs, 2-level TOC, Copy Markdown, footer & index.md
      assert.match(rootHtml, /data-nav-toggle[^>]*aria-expanded="true"[^>]*aria-controls="sidebar-nav-getting-started"/);
      assert.match(rootHtml, /data-nav-toggle[^>]*aria-expanded="false"[^>]*aria-controls="sidebar-nav-sidecar-sdk"/);
      assert.match(rootHtml, /aria-controls="drawer-nav-sidecar-sdk"/);
      assert.doesNotMatch(rootHtml, /docs-nav-count/);
      assert.match(rootHtml, /class="docs-toc-link is-sub" href="#options-tbl-3">Option Flags<\/a>/);
      assert.match(rootHtml, /data-copy-page-md="\.\/index\.md"[^>]*>Copy Markdown<\/button>/);
      assert.match(rootHtml, /class="docs-search-footer"/);
      assert.equal(rootHtml.match(/data-docs-theme-select/g)?.length, 2, 'theme select rendered in header and drawer');
      assert.match(rootHtml, /class="docs-footer"[\s\S]*blob\/main\/site\/pages\/getting-started\/overview\.mjs[^>]*>Edit this page on GitHub<\/a>/);
      assert.match(rootHtml, /class="docs-footer"[\s\S]*href="\.\/index\.md"[^>]*>Raw \.md<\/a>/);
      assert.match(tabsHtml, /href="\.\.\/\.\.\/llms\.txt"/);
      assert.ok(existsSync(join(outDir, 'index.md')));
      assert.ok(existsSync(join(outDir, 'components', 'tabs', 'index.md')));

      const searchIdx = JSON.parse(readFileSync(join(outDir, 'assets', 'search-index.json'), 'utf8'));
      assert.ok(searchIdx.some((e) => e.route === '/sdk/rpc/' && e.hash === '#call-ls-rpc'));
      const apiHit = searchIdx.find((e) => e.route === '/' && e.hash === '#agy-tab-strip-api');
      assert.match(apiHit.summary, /\btabs\b/);

      const llms = readFileSync(join(outDir, 'llms.txt'), 'utf8');
      const llmsFull = readFileSync(join(outDir, 'llms-full.txt'), 'utf8');
      const llmsUrls = Array.from(llms.matchAll(/\]\((https:\/\/[^)]+)\)/g), (m) => m[1]);
      assert.ok(llmsUrls.some((u) => u === 'https://arthurcavallari.github.io/antigravity-sidecar-kit/components/tabs/'));
      assert.match(llmsFull, /Tabs & Tab Strip/);
      assert.ok(existsSync(join(outDir, 'assets', 'themes.js')));
      const themesCtx = { window: {} };
      vm.runInNewContext(readFileSync(join(outDir, 'assets', 'themes.js'), 'utf8'), themesCtx);
      const catDark = themesCtx.window.AGY_DOCS_THEMES['dark::Catppuccin::normal'].cssVariables;
      assert.equal(catDark['--primary-foreground'], '#ffffff', 'native AgyUI --primary-foreground stays 1:1 untouched');
      assert.equal(catDark['--docs-skip-fg'], '#24273A', 'docs-only skip-link foreground enforces WCAG contrast');
      const solHc = themesCtx.window.AGY_DOCS_THEMES['light::Solarized Light::high'].cssVariables;
      assert.equal(solHc['--border'], 'rgba(0, 0, 0, 0.12)', 'native AgyUI --border stays 1:1 untouched');
      assert.ok(Boolean(solHc['--docs-border'] && solHc['--docs-muted']), 'docs-only WCAG tokens emitted on AGY_DOCS_THEMES');
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it('hydrates client theme/width/copy/search cleanly even when storage throws SecurityError', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'agy-docs-dom-'));
    try {
      buildDocsSite({ outDir, pages: SAMPLE_PAGES });
      const tabsHtml = readFileSync(join(outDir, 'components', 'tabs', 'index.html'), 'utf8');
      const themesJs = readFileSync(join(outDir, 'assets', 'themes.js'), 'utf8');
      const clientJs = readFileSync(join(outDir, 'assets', 'docs-client.js'), 'utf8');
      const searchIdx = JSON.parse(readFileSync(join(outDir, 'assets', 'search-index.json'), 'utf8'));

      const { window: win, document: doc } = parseHTML(tabsHtml);
      const securityErr = () => {
        const err = new Error('Blocked');
        err.name = 'SecurityError';
        throw err;
      };
      const prevLocal = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
      const prevSession = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
      Object.defineProperty(win, 'localStorage', { configurable: true, get: securityErr });
      Object.defineProperty(win, 'sessionStorage', { configurable: true, get: securityErr });

      let copiedText = '';
      const mockNav = {
        userAgent: 'linkedom',
        clipboard: {
          writeText: async (txt) => {
            copiedText = txt;
          },
        },
      };
      const realSetTimeout = globalThis.setTimeout;
      Object.defineProperty(win, 'setTimeout', {
        configurable: true,
        value: (fn, ms) => {
          const t = realSetTimeout(fn, ms);
          t.unref?.();
          return t;
        },
      });
      Object.defineProperty(win, 'clearTimeout', { configurable: true, value: clearTimeout });
      win.matchMedia = () => ({ matches: false, addEventListener() {} });
      win.fetch = async () => ({ ok: true, json: async () => searchIdx });

      let moCallback = null;
      class MockMutationObserver {
        constructor(cb) {
          moCallback = cb;
        }
        observe() {}
        disconnect() {}
      }
      const origSetProp = doc.documentElement.style.setProperty.bind(doc.documentElement.style);
      doc.documentElement.style.setProperty = (k, v) => {
        origSetProp(k, v);
        if (moCallback) Promise.resolve().then(() => moCallback([{ attributeName: 'style' }]));
      };

      const inlineScripts = Array.from(doc.querySelectorAll('script:not([src])')).map((s) => s.textContent);
      const ctx = {
        window: win,
        document: doc,
        navigator: mockNav,
        HTMLElement: win.HTMLElement,
        HTMLDialogElement: win.HTMLDialogElement || class {},
        MutationObserver: MockMutationObserver,
        customElements: win.customElements,
        CustomEvent: win.CustomEvent,
        Event: win.Event,
        URL,
        URLSearchParams,
        setTimeout: win.setTimeout,
        clearTimeout,
        fetch: win.fetch,
      };
      vm.runInNewContext(themesJs, ctx);
      for (const code of inlineScripts) {
        vm.runInNewContext(code, ctx);
      }
      vm.runInNewContext(AGY_CLIENT_JS, ctx);
      attachAgyUI(win);
      win.AgyDocsDemos = {
        'sample-xss-demo': (stageEl, { AgyUI }) => {
          stageEl.appendChild(AgyUI.el('span', { className: 'mounted-marker' }, 'Mounted OK'));
        },
      };
      vm.runInNewContext(clientJs, ctx);

      assert.ok(doc.querySelector('.mounted-marker'), 'demo mounter executed');

      // Theme & High Contrast controls auto-sync Onyx geometry from preset without a separate Onyx button
      assert.equal(Boolean(doc.querySelector('[data-docs-onyx-toggle]')), false);
      assert.equal(doc.body.getAttribute('data-newux-theme'), 'onyx');
      assert.equal(doc.documentElement.style.getPropertyValue('--onyx-frame'), '#0D0D11');
      assert.equal(doc.documentElement.style.getPropertyValue('--nux-radius-pill'), '9999px');
      const themeSelect = doc.querySelector('[data-docs-theme-select]');
      for (const opt of themeSelect.querySelectorAll('option')) {
        if (opt.getAttribute('value') === 'light::Catppuccin') opt.setAttribute('selected', '');
        else opt.removeAttribute('selected');
      }
      themeSelect.dispatchEvent(new win.Event('change', { bubbles: true }));
      if (moCallback) moCallback([{ attributeName: 'style' }]);
      assert.equal(doc.documentElement.getAttribute('data-theme'), 'light');
      assert.equal(doc.body.hasAttribute('data-newux-theme'), false, 'non-Onyx preset keeps data-newux-theme removed after shell.js MutationObserver microtask');
      assert.equal(doc.documentElement.style.getPropertyValue('--onyx-frame'), '');
      assert.equal(doc.documentElement.style.getPropertyValue('--nux-radius-pill'), '');
      assert.equal(doc.querySelector('meta[name="color-scheme"]').getAttribute('content'), 'light');

      for (const opt of themeSelect.querySelectorAll('option')) {
        if (opt.getAttribute('value') === 'light::Default Light') opt.setAttribute('selected', '');
        else opt.removeAttribute('selected');
      }
      themeSelect.dispatchEvent(new win.Event('change', { bubbles: true }));
      assert.equal(doc.body.getAttribute('data-newux-theme'), 'onyx', 'Default Light restores data-newux-theme');
      assert.equal(doc.documentElement.style.getPropertyValue('--nux-radius-pill'), '9999px');

      const hcBtn = doc.querySelector('[data-docs-contrast-toggle]');
      hcBtn.click();
      assert.equal(hcBtn.getAttribute('aria-pressed'), 'true');

      // Width toggle updates demo viewport data-width
      const auxBtn = doc.querySelector('[data-demo-width="aux"]');
      auxBtn.click();
      assert.equal(doc.querySelector('.docs-demo-viewport').getAttribute('data-width'), 'aux');

      // Snippet tab switch (click + ArrowRight roving tabindex) & raw unescaped Copy with inline Copied state
      const htmlTab = doc.querySelector('[data-snippet-tab="0"]');
      const jsxTab = doc.querySelector('[data-snippet-tab="1"]');
      assert.ok(jsxTab, 'jsxTab exists');
      assert.equal(htmlTab.getAttribute('tabindex'), '0');
      assert.equal(jsxTab.getAttribute('tabindex'), '-1');
      htmlTab.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
      assert.equal(jsxTab.getAttribute('aria-selected'), 'true', 'ArrowRight selects next snippet tab');
      assert.equal(jsxTab.getAttribute('tabindex'), '0');
      assert.equal(htmlTab.getAttribute('tabindex'), '-1');
      const copyBtn = doc.querySelector('[data-snippet-copy]');
      assert.equal(decodeURIComponent(copyBtn.getAttribute('data-raw-code')), 'const raw = "<script>alert(1)</script> & more";');
      copyBtn.click();
      await new Promise((r) => realSetTimeout(r, 10));
      assert.equal(copiedText, 'const raw = "<script>alert(1)</script> & more";');
      assert.equal(copyBtn.textContent, 'Copied', 'Copy button swaps inline label to Copied');

      // Subpath-safe search URL resolution from /components/tabs/ (../../)
      const resolvedHref = win.AgyDocsClient.resolveRouteHref('/sdk/rpc/', '#call-ls-rpc');
      assert.equal(resolvedHref, '../../sdk/rpc/index.html#call-ls-rpc');
      assert.equal(win.AgyDocsClient.resolveRouteHref('/', ''), '../../index.html');
      if (prevLocal) Object.defineProperty(globalThis, 'localStorage', prevLocal);
      else delete globalThis.localStorage;
      if (prevSession) Object.defineProperty(globalThis, 'sessionStorage', prevSession);
      else delete globalThis.sessionStorage;
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it('serves static directory routes + SSE reload and blocks path traversal in startDocsDevServer', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'agy-docs-dev-'));
    let srv = null;
    try {
      buildDocsSite({ outDir, pages: SAMPLE_PAGES, devReload: true });
      srv = await startDocsDevServer({ outDir, port: 0, watch: false });

      const okRoot = await rawGet(srv.port, '/');
      assert.equal(okRoot.status, 200);
      assert.match(okRoot.body, /__docs_events/);

      const okNested = await rawGet(srv.port, '/components/tabs/');
      assert.equal(okNested.status, 200);
      assert.match(okNested.body, /Tabs &amp; Tab Strip/);

      const okMd = await rawGet(srv.port, '/components/tabs/index.md');
      assert.equal(okMd.status, 200);
      assert.match(okMd.headers['content-type'], /text\/markdown/);

      const redirectNoSlash = await rawGet(srv.port, '/components/tabs');
      assert.equal(redirectNoSlash.status, 302);
      assert.equal(redirectNoSlash.headers.location, '/components/tabs/');

      const sse = await rawGet(srv.port, '/__docs_events');
      assert.equal(sse.status, 200);
      assert.match(sse.headers['content-type'], /text\/event-stream/);

      const trav1 = await rawGet(srv.port, '/../../package.json');
      assert.ok(trav1.status === 403 || trav1.status === 404);

      const trav2 = await rawGet(srv.port, '/%2e%2e/%2e%2e/package.json');
      assert.ok(trav2.status === 403 || trav2.status === 404);

      await srv.close();
      srv = await startDocsDevServer({
        outDir,
        port: 0,
        watch: false,
        basePath: '/antigravity-sidecar-kit',
      });
      assert.equal(srv.url, `http://127.0.0.1:${srv.port}/antigravity-sidecar-kit/`);
      const redirRoot = await rawGet(srv.port, '/');
      assert.equal(redirRoot.status, 302);
      assert.equal(redirRoot.headers.location, '/antigravity-sidecar-kit/');
      const okSubRoot = await rawGet(srv.port, '/antigravity-sidecar-kit/');
      assert.equal(okSubRoot.status, 200);
      const redirSubDir = await rawGet(srv.port, '/antigravity-sidecar-kit/components/tabs');
      assert.equal(redirSubDir.status, 302);
      assert.equal(redirSubDir.headers.location, '/antigravity-sidecar-kit/components/tabs/');
      const okSubNested = await rawGet(srv.port, '/antigravity-sidecar-kit/components/tabs/');
      assert.equal(okSubNested.status, 200);
      const escapedAsset = await rawGet(srv.port, '/index.html');
      assert.equal(escapedAsset.status, 404, 'root-escaped requests must 404 under basePath');
    } finally {
      if (srv) await srv.close();
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it('guards buildDocsSite outDir against repo/git deletion, closes search dialog on navigation, and tracks OS theme when unpinned', async () => {
    const fakeRepo = mkdtempSync(join(tmpdir(), 'agy-fake-repo-'));
    const outDir = mkdtempSync(join(tmpdir(), 'agy-docs-reg-'));
    try {
      mkdirSync(join(fakeRepo, '.git'));
      writeFileSync(join(fakeRepo, 'package.json'), '{}');
      assert.throws(() => buildDocsSite({ outDir: fakeRepo, pages: SAMPLE_PAGES }), /Refusing to wipe/);
      assert.equal(existsSync(join(fakeRepo, 'package.json')), true);
      assert.throws(() => parseBuildDocsArgs(['--out']), /--out/);
      assert.throws(() => parseBuildDocsArgs(['--out', '--dev']), /--out/);

      buildDocsSite({ outDir, pages: SAMPLE_PAGES });
      const tabsHtml = readFileSync(join(outDir, 'components', 'tabs', 'index.html'), 'utf8');
      const themesJs = readFileSync(join(outDir, 'assets', 'themes.js'), 'utf8');
      const clientJs = readFileSync(join(outDir, 'assets', 'docs-client.js'), 'utf8');

      // 1. Unpinned saved prefs ({ contrast: 'high', pinned: false }) follow OS light mode
      const { window: win, document: doc } = parseHTML(tabsHtml);
      const memStore = new Map([
        [
          'agy-docs-prefs',
          JSON.stringify({ mode: 'dark', preset: 'Onyx Dark', contrast: 'high', fontScale: 1.25, onyx: true, pinned: false }),
        ],
      ]);
      Object.defineProperty(win, 'localStorage', {
        configurable: true,
        value: {
          getItem: (k) => memStore.get(k) ?? null,
          setItem: (k, v) => memStore.set(k, String(v)),
        },
      });
      win.matchMedia = () => ({ matches: true, addEventListener() {} }); // prefers-color-scheme: light
      win.fetch = async () => ({
        ok: true,
        json: async () => [{ title: '<script>x</script>', section: 'Components', route: '/components/tabs/', hash: '#live-demo', summary: '', tokens: '' }],
      });
      win.location = { href: '' };

      const dlg = doc.getElementById('docs-search-dialog');
      dlg.showModal = () => dlg.setAttribute('open', '');
      dlg.close = () => dlg.removeAttribute('open');

      const ctx = {
        window: win,
        document: doc,
        HTMLElement: win.HTMLElement,
        HTMLDialogElement: win.HTMLDialogElement || class {},
        CustomEvent: win.CustomEvent,
        Event: win.Event,
        URL,
        URLSearchParams,
        setTimeout,
        clearTimeout,
        fetch: win.fetch,
      };
      vm.runInNewContext(themesJs, ctx);
      for (const s of doc.querySelectorAll('script:not([src])')) {
        vm.runInNewContext(s.textContent, ctx);
      }
      assert.equal(
        doc.documentElement.style.getPropertyValue('--docs-font-scale'),
        '1.25',
        'HEAD_BOOTSTRAP_JS restores --docs-font-scale before first paint'
      );
      // Deliberately omit attachAgyUI(win) to test search HTML-escaping fallback without AgyUI
      vm.runInNewContext(clientJs, ctx);

      assert.equal(doc.documentElement.getAttribute('data-theme'), 'light', 'unpinned prefs follow OS light mode');
      assert.equal(doc.querySelector('[data-docs-contrast-toggle]').getAttribute('aria-pressed'), 'true');

      // Font chooser syncs header & drawer controls, steps up/down, clamps bounds, and resets to 100%
      const resetBtns = Array.from(doc.querySelectorAll('[data-docs-font-reset]'));
      const incBtns = Array.from(doc.querySelectorAll('[data-docs-font-step="1"]'));
      const decBtns = Array.from(doc.querySelectorAll('[data-docs-font-step="-1"]'));
      assert.equal(resetBtns.length, 2, 'font chooser rendered in header and mobile drawer');
      assert.equal(resetBtns[0].textContent, '125%');
      assert.equal(resetBtns[1].textContent, '125%');

      incBtns[0].click(); // 1.25 -> 1.4 (max)
      assert.equal(doc.documentElement.style.getPropertyValue('--docs-font-scale'), '1.4');
      assert.equal(resetBtns[0].textContent, '140%');
      assert.equal(resetBtns[1].textContent, '140%');
      assert.equal(incBtns[0].hasAttribute('disabled'), true, 'A+ disables at maximum step');

      resetBtns[0].click(); // reset -> 1 (100%)
      assert.equal(doc.documentElement.style.getPropertyValue('--docs-font-scale'), '1');
      assert.equal(resetBtns[0].textContent, '100%');
      assert.equal(incBtns[0].hasAttribute('disabled'), false);

      decBtns[1].click(); // drawer A- -> 0.9 (min)
      assert.equal(doc.documentElement.style.getPropertyValue('--docs-font-scale'), '0.9');
      assert.equal(resetBtns[0].textContent, '90%');
      assert.equal(decBtns[0].hasAttribute('disabled'), true, 'A- disables at minimum step');
      assert.equal(JSON.parse(memStore.get('agy-docs-prefs')).fontScale, 0.9);
      assert.equal(JSON.parse(memStore.get('agy-docs-prefs')).pinned, false, 'changing font size does not pin color-scheme');

      await win.AgyDocsClient.openSearch();
      assert.equal(dlg.hasAttribute('open'), true);
      const listHtml = doc.querySelector('[data-docs-search-results]').innerHTML;
      assert.equal(listHtml.includes('<script>'), false, 'search fallback escapes HTML');
      doc.querySelector('.docs-search-item').click();
      assert.equal(dlg.hasAttribute('open'), false, 'clicking search hit closes modal dialog');

      // Zero-match query renders empty-state message and first Escape closes search modal
      await win.AgyDocsClient.openSearch();
      const searchInput = doc.querySelector('[data-docs-search-input]');
      searchInput.value = 'zzzznotfound';
      searchInput.dispatchEvent(new win.Event('input', { bubbles: true }));
      assert.match(doc.querySelector('[data-docs-search-results]').textContent, /No matching/i);
      searchInput.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      assert.equal(dlg.hasAttribute('open'), false, 'Escape closes search dialog immediately even when input is non-empty');
    } finally {
      rmSync(fakeRepo, { recursive: true, force: true });
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it('wires synced code-tabs, collapsible demo code + beforematch + Reset, Copy Markdown, collapsible sidebar groups, and drawer theme sync', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'agy-docs-interact-'));
    try {
      const richPages = [
        {
          id: 'quick',
          route: '/',
          section: 'Getting Started',
          title: 'Quick Start',
          description: 'Starter guide.',
          demos: [
            {
              id: 'demo-a',
              heading: 'Demo A',
              snippets: [{ label: 'HTML', lang: 'html', code: '<div>A</div>' }],
            },
            {
              id: 'demo-b',
              heading: 'Demo B',
              snippets: [{ label: 'HTML', lang: 'html', code: '<div>B</div>' }],
            },
          ],
          sections: [
            {
              id: 'step-1',
              heading: 'Step 1',
              blocks: [
                {
                  type: 'code-tabs',
                  syncKey: 'kind',
                  tabs: [
                    { label: 'Sidecar', syncId: 'sidecar', lang: 'bash', code: 'cmd-sidecar-1' },
                    { label: 'Plugin', syncId: 'plugin', lang: 'bash', code: 'cmd-plugin-1' },
                  ],
                },
                {
                  type: 'code-tabs',
                  syncKey: 'kind',
                  tabs: [
                    { label: 'Sidecar', syncId: 'sidecar', lang: 'bash', code: 'cmd-sidecar-2' },
                    { label: 'Plugin', syncId: 'plugin', lang: 'bash', code: 'cmd-plugin-2' },
                  ],
                },
              ],
            },
          ],
        },
        SAMPLE_PAGES[2],
      ];

      buildDocsSite({ outDir, pages: richPages, navSections: ['Getting Started', 'Sidecar SDK'] });
      const rootHtml = readFileSync(join(outDir, 'index.html'), 'utf8');
      const docsCss = readFileSync(join(outDir, 'assets', 'docs.css'), 'utf8');
      assert.match(docsCss, /html\[data-js\]\s+\.docs-nav-heading\[aria-expanded=['"]false['"]\]\s*\+\s*\.docs-nav-list/);
      assert.match(docsCss, /html\[data-js\]\s+\.docs-nav-heading\[aria-expanded=['"]false['"]\]\s+\.docs-nav-chevron/);
      assert.match(docsCss, /\.docs-search-group-label\s*\{[^}]*color:\s*var\(--docs-muted/);
      assert.match(docsCss, /@media\s*\(max-width:\s*640px\)[\s\S]*\.docs-header-right\s*\{\s*display:\s*none;/);
      assert.match(rootHtml, /class="docs-search-label-short"[^>]*>Search<\/span>/);
      assert.match(docsCss, /\.docs-toc-link\.is-sub/);
      assert.doesNotMatch(docsCss, /font-size:\s*[0-9.]+px/i);

      const { window: win, document: doc } = parseHTML(rootHtml);
      const sessionMap = new Map([
        ['agy-docs-nav-groups', JSON.stringify({ 'sidecar-sdk': true })],
        ['agy-docs-sidebar-scroll', '140'],
        ['agy-docs-tab-sync:kind', 'x"], [data-snippet-tab="1'],
      ]);
      Object.defineProperty(win, 'sessionStorage', {
        configurable: true,
        value: {
          getItem: (k) => sessionMap.get(k) ?? null,
          setItem: (k, v) => sessionMap.set(k, String(v)),
        },
      });
      let copied = '';
      const mockNav = {
        clipboard: {
          writeText: async (txt) => {
            copied = txt;
          },
        },
      };
      const realSetTimeout = globalThis.setTimeout;
      win.setTimeout = (fn, ms) => {
        const t = realSetTimeout(fn, ms);
        t.unref?.();
        return t;
      };
      win.matchMedia = () => ({ matches: false, addEventListener() {} });
      const mdBody = readFileSync(join(outDir, 'index.md'), 'utf8');
      win.fetch = async (url) => {
        if (String(url).endsWith('index.md')) return { ok: true, text: async () => mdBody };
        return { ok: true, json: async () => [] };
      };

      let mountCountA = 0;
      let cleanedUpA = 0;
      let disconnectedStrip = 0;
      let closedCtxMenu = 0;
      let lastToast = null;
      let failIndexOnce = true;
      win.fetch = async (url) => {
        if (String(url).endsWith('index.md')) return { ok: true, text: async () => mdBody };
        if (String(url).endsWith('bad.md')) return { ok: false, status: 404 };
        if (failIndexOnce) {
          failIndexOnce = false;
          throw new Error('transient rebuild');
        }
        return {
          ok: true,
          json: async () => [
            { title: 'Alpha', section: 'Getting Started', route: '/', hash: '' },
            { title: 'Beta', section: 'Sidecar SDK', route: '/sdk/rpc/', hash: '#call-ls-rpc' },
          ],
        };
      };
      win.AgyUI = {
        closeContextMenu: () => {
          closedCtxMenu += 1;
        },
        showToast: (msg, opts) => {
          lastToast = { msg, opts };
        },
      };
      const ctx = {
        window: win,
        document: doc,
        navigator: mockNav,
        HTMLElement: win.HTMLElement,
        HTMLDialogElement: win.HTMLDialogElement || class {},
        CustomEvent: win.CustomEvent,
        Event: win.Event,
        URL,
        URLSearchParams,
        setTimeout: win.setTimeout,
        clearTimeout,
        fetch: win.fetch,
      };
      vm.runInNewContext(readFileSync(join(outDir, 'assets', 'themes.js'), 'utf8'), ctx);
      for (const s of doc.querySelectorAll('script:not([src])')) vm.runInNewContext(s.textContent, ctx);

      // Pre-paint inline sidebar bootstrap must apply sessionStorage BEFORE deferred docs-client.js runs
      assert.equal(
        doc.querySelector('.docs-sidebar [data-nav-group="sidecar-sdk"] [data-nav-toggle]').getAttribute('aria-expanded'),
        'true',
        'pre-paint inline bootstrap restores saved sessionStorage nav state before deferred scripts'
      );
      assert.equal(doc.querySelector('.docs-sidebar').scrollTop, 140, 'pre-paint inline bootstrap restores scrollTop');

      win.AgyDocsDemos = {
        'demo-a': (el) => {
          mountCountA += 1;
          const strip = doc.createElement('div');
          strip.className = 'agy-tab-strip';
          strip._disconnectScroll = () => {
            disconnectedStrip += 1;
          };
          el.appendChild(strip);
          el.appendChild(doc.createTextNode(`Run ${mountCountA}`));
          return () => {
            cleanedUpA += 1;
          };
        },
        'demo-b': (el) => {
          el.textContent = 'Run B';
        },
      };
      vm.runInNewContext(readFileSync(join(outDir, 'assets', 'docs-client.js'), 'utf8'), ctx);

      // Selector-injection payload in sessionStorage must NOT select tab 1
      const syncGroupsCheck = Array.from(doc.querySelectorAll('[data-sync-key="kind"]'));
      assert.equal(syncGroupsCheck[0].querySelector('[data-snippet-tab="1"]').getAttribute('aria-selected'), 'false');

      // 1. Multi-demo page starts collapsed; Expand code + beforematch + Reset work
      const cardA = doc.getElementById('demo-a');
      const codeBodyA = cardA.querySelector('[data-demo-code-body]');
      const toggleBtnA = cardA.querySelector('[data-demo-code-toggle]');
      assert.equal(codeBodyA.getAttribute('hidden'), 'until-found');
      assert.equal(toggleBtnA.getAttribute('aria-expanded'), 'false');
      toggleBtnA.click();
      assert.equal(codeBodyA.hasAttribute('hidden'), false);
      assert.equal(toggleBtnA.getAttribute('aria-expanded'), 'true');
      assert.equal(toggleBtnA.textContent, 'Collapse code');
      toggleBtnA.click();
      assert.equal(codeBodyA.getAttribute('hidden'), 'until-found');

      // beforematch (Ctrl+F) expands collapsed demo code automatically
      codeBodyA.dispatchEvent(new win.Event('beforematch', { bubbles: true }));
      assert.equal(codeBodyA.hasAttribute('hidden'), false);
      assert.equal(toggleBtnA.getAttribute('aria-expanded'), 'true');

      // Reset demo invokes cleanup, disconnects plain-div tab strip observers, closes context menu, and re-mounts
      const stageA = cardA.querySelector('[data-demo-mount="demo-a"]');
      cardA.querySelector('[data-demo-reset="demo-a"]').click();
      assert.equal(cleanedUpA, 1, 'Reset calls demo cleanup callback');
      assert.equal(disconnectedStrip, 1, 'Reset calls _disconnectScroll on inner .agy-tab-strip');
      assert.equal(closedCtxMenu, 1, 'Reset closes any open context menu');
      assert.match(stageA.textContent, /Run 2/);

      // 2. Synced code-tabs update all matching syncKey blocks + Copy payload
      const syncGroups = Array.from(doc.querySelectorAll('[data-sync-key="kind"]'));
      assert.equal(syncGroups.length, 2);
      syncGroups[0].querySelector('[data-sync-id="plugin"]').click();
      assert.equal(syncGroups[1].querySelector('[data-sync-id="plugin"]').getAttribute('aria-selected'), 'true');
      assert.equal(
        decodeURIComponent(syncGroups[1].querySelector('[data-snippet-copy]').getAttribute('data-raw-code')),
        'cmd-plugin-2'
      );

      // 3. Copy Markdown fetches ./index.md and writes to clipboard; error surfaces error toast
      const copyMdBtn = doc.querySelector('[data-copy-page-md]');
      copyMdBtn.click();
      await new Promise((r) => realSetTimeout(r, 15));
      assert.match(copied, /# Quick Start/);
      assert.equal(copyMdBtn.textContent, 'Copied');

      copyMdBtn._cachedMd = '';
      copyMdBtn.setAttribute('data-copy-page-md', './bad.md');
      copyMdBtn.click();
      await new Promise((r) => realSetTimeout(r, 15));
      assert.equal(Boolean(lastToast?.opts?.error), true, 'failed Copy Markdown shows error toast');

      // Search retries after transient fetch failure and omits role="presentation" on group labels
      await win.AgyDocsClient.openSearch(); // 1st call fails transiently
      await win.AgyDocsClient.openSearch(); // 2nd call must retry and succeed
      const resultsHtml = doc.querySelector('[data-docs-search-results]').innerHTML;
      assert.match(resultsHtml, /Alpha/);
      assert.doesNotMatch(resultsHtml, /role="presentation"/);

      // 4. Collapsible sidebar toggles desktop + drawer in sync and persists in sessionStorage
      const sdkToggle = doc.querySelector('.docs-sidebar [data-nav-group="sidecar-sdk"] [data-nav-toggle]');
      const drawerSdkToggle = doc.querySelector('#docs-mobile-drawer [data-nav-group="sidecar-sdk"] [data-nav-toggle]');
      assert.equal(sdkToggle.getAttribute('aria-expanded'), 'true');
      sdkToggle.click();
      assert.equal(sdkToggle.getAttribute('aria-expanded'), 'false');
      assert.equal(drawerSdkToggle.getAttribute('aria-expanded'), 'false');
      assert.match(sessionMap.get('agy-docs-nav-groups') || '', /"sidecar-sdk":false/);

      // 5. Changing drawer theme select syncs header theme select
      const selects = Array.from(doc.querySelectorAll('[data-docs-theme-select]'));
      assert.equal(selects.length, 2);
      for (const opt of selects[1].querySelectorAll('option')) {
        if (opt.getAttribute('value') === 'light::Solarized Light') opt.setAttribute('selected', '');
        else opt.removeAttribute('selected');
      }
      selects[1].dispatchEvent(new win.Event('change', { bubbles: true }));
      assert.equal(doc.documentElement.getAttribute('data-theme'), 'light');
      assert.equal(selects[0].value, 'light::Solarized Light');
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });
});
