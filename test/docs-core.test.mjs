import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';
import { highlightCode } from '../scripts/highlight.mjs';
import { slugifyHeading } from '../site/render-page.mjs';
import { buildDocsSite, parseBuildDocsArgs } from '../scripts/build-docs.mjs';
import { startDocsDevServer } from '../scripts/dev-docs.mjs';
import { AGY_CLIENT_JS } from '../lib/shell.mjs';
import { attachAgyUI } from '../lib/ui.mjs';

const SAMPLE_PAGES = [
  {
    id: 'overview',
    route: '/',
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
    section: 'Components',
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
    section: 'Backend & Plugin SDK',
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

      const searchIdx = JSON.parse(readFileSync(join(outDir, 'assets', 'search-index.json'), 'utf8'));
      assert.ok(searchIdx.some((e) => e.route === '/sdk/rpc/' && e.hash === '#call-ls-rpc'));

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
});
