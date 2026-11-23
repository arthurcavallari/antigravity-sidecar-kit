import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';
import { highlightCode } from '../scripts/highlight.mjs';
import { slugifyHeading } from '../site/render-page.mjs';
import { buildDocsSite } from '../scripts/build-docs.mjs';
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
        columns: ['Name', 'Type', 'Default', 'Description'],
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
      assert.equal(res.themesCount, 36);

      const rootHtml = readFileSync(join(outDir, 'index.html'), 'utf8');
      const tabsHtml = readFileSync(join(outDir, 'components', 'tabs', 'index.html'), 'utf8');
      assert.match(rootHtml, /data-root-prefix="\.\//);
      assert.match(tabsHtml, /data-root-prefix="\.\.\/\.\.\//);
      assert.match(rootHtml, /<meta name="color-scheme" content="light dark">/);
      assert.match(rootHtml, /<body[^>]*data-newux-theme="onyx"/);
      assert.match(rootHtml, /<dialog[^>]*id="docs-search-dialog"[^>]*closedby="any"/);
      assert.match(rootHtml, /id="docs-search-input"/);
      assert.match(rootHtml, /<title>Overview \(agy-kit\) — Antigravity Sidecar Kit<\/title>/);
      assert.doesNotMatch(rootHtml, /class="docs-nav-link"[^>]*>[^<]*`/);
      assert.doesNotMatch(rootHtml, /class="docs-toc-link"[^>]*>[^<]*`/);
      assert.match(rootHtml, /<h1 class="docs-h1">Overview \(<code class="docs-inline-code">agy-kit<\/code>\)<\/h1>/);
      assert.doesNotMatch(rootHtml, /<dialog[^>]*role="dialog"/);
      assert.doesNotMatch(rootHtml, /<dialog[^>]*aria-modal=/);
      assert.match(rootHtml, /<div tabindex="0" role="region" aria-labelledby="agy-tab-strip-api"/);
      assert.match(rootHtml, /id="options"/);
      assert.match(rootHtml, /id="options-2"/);
      assert.match(tabsHtml, /aria-current="page"[^>]*>Tabs &amp; Tab Strip</);
      assert.equal(tabsHtml.includes('<script>alert(1)</script>'), false);

      const searchIdx = JSON.parse(readFileSync(join(outDir, 'assets', 'search-index.json'), 'utf8'));
      assert.ok(searchIdx.some((e) => e.route === '/sdk/rpc/' && e.hash === '#call-ls-rpc'));

      const llms = readFileSync(join(outDir, 'llms.txt'), 'utf8');
      const llmsFull = readFileSync(join(outDir, 'llms-full.txt'), 'utf8');
      assert.match(llms, /https:\/\/arthurcavallari\.github\.io\/antigravity-sidecar-kit\/components\/tabs\//);
      assert.match(llmsFull, /Tabs & Tab Strip/);
      assert.ok(existsSync(join(outDir, 'assets', 'themes.js')));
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
      Object.defineProperty(win, 'localStorage', { get: securityErr });
      Object.defineProperty(win, 'sessionStorage', { get: securityErr });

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

      const inlineScripts = Array.from(doc.querySelectorAll('script:not([src])')).map((s) => s.textContent);
      const ctx = {
        window: win,
        document: doc,
        navigator: mockNav,
        HTMLElement: win.HTMLElement,
        HTMLDialogElement: win.HTMLDialogElement || class {},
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

      // Theme & contrast & Onyx controls work without storage and clear stale Onyx inline vars
      assert.equal(doc.documentElement.style.getPropertyValue('--onyx-frame'), '#0D0D11');
      assert.equal(doc.documentElement.style.getPropertyValue('--nux-radius-pill'), '9999px');
      const themeSelect = doc.querySelector('[data-docs-theme-select]');
      for (const opt of themeSelect.querySelectorAll('option')) {
        if (opt.getAttribute('value') === 'light::Catppuccin') opt.setAttribute('selected', '');
        else opt.removeAttribute('selected');
      }
      themeSelect.dispatchEvent(new win.Event('change', { bubbles: true }));
      assert.equal(doc.documentElement.getAttribute('data-theme'), 'light');
      assert.equal(doc.documentElement.style.getPropertyValue('--onyx-frame'), '');
      assert.equal(doc.querySelector('meta[name="color-scheme"]').getAttribute('content'), 'light');

      const hcBtn = doc.querySelector('[data-docs-contrast-toggle]');
      hcBtn.click();
      assert.equal(hcBtn.getAttribute('aria-pressed'), 'true');

      const onyxBtn = doc.querySelector('[data-docs-onyx-toggle]');
      onyxBtn.click();
      assert.equal(doc.body.hasAttribute('data-newux-theme'), false);
      assert.equal(doc.documentElement.style.getPropertyValue('--nux-radius-pill'), '');

      // Width toggle updates demo viewport data-width
      const auxBtn = doc.querySelector('[data-demo-width="aux"]');
      auxBtn.click();
      assert.equal(doc.querySelector('.docs-demo-viewport').getAttribute('data-width'), 'aux');

      // Snippet tab switch & raw unescaped Copy
      const jsxTab = doc.querySelector('[data-snippet-tab="1"]');
      assert.ok(jsxTab, 'jsxTab exists');
      jsxTab.click();
      const copyBtn = doc.querySelector('[data-snippet-copy]');
      assert.equal(decodeURIComponent(copyBtn.getAttribute('data-raw-code')), 'const raw = "<script>alert(1)</script> & more";');
      copyBtn.click();
      await new Promise((r) => realSetTimeout(r, 10));
      assert.equal(copiedText, 'const raw = "<script>alert(1)</script> & more";');

      // Subpath-safe search URL resolution from /components/tabs/ (../../)
      const resolvedHref = win.AgyDocsClient.resolveRouteHref('/sdk/rpc/', '#call-ls-rpc');
      assert.equal(resolvedHref, '../../sdk/rpc/index.html#call-ls-rpc');
      assert.equal(win.AgyDocsClient.resolveRouteHref('/', ''), '../../index.html');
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

      const sse = await rawGet(srv.port, '/__docs_events');
      assert.equal(sse.status, 200);
      assert.match(sse.headers['content-type'], /text\/event-stream/);

      const trav1 = await rawGet(srv.port, '/../../package.json');
      assert.ok(trav1.status === 403 || trav1.status === 404);

      const trav2 = await rawGet(srv.port, '/%2e%2e/%2e%2e/package.json');
      assert.ok(trav2.status === 403 || trav2.status === 404);
    } finally {
      if (srv) await srv.close();
      rmSync(outDir, { recursive: true, force: true });
    }
  });
});
