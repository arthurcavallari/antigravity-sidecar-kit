import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';
import { normalizeHookEnvelope } from '../lib/hooks.mjs';
import { ARCHETYPES } from '../lib/scaffolder.mjs';
import { AGY_CLIENT_JS, AGY_SHELL_CSS } from '../lib/shell.mjs';
import { BUILT_IN_THEMES } from '../lib/theme.mjs';
import { AGY_UI_CSS, ALL_AGY_UI_MODULES, attachAgyUI } from '../lib/ui.mjs';
import { buildDocsSite } from '../scripts/build-docs.mjs';
import { attachDocsDemos } from '../site/demos/index.mjs';
import { PAGES } from '../site/registry.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

function routeToRelHtml(route) {
  const clean = String(route || '/').replace(/^\/+|\/+$/g, '');
  return clean ? `${clean}/index.html` : 'index.html';
}

function walkFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

describe('Task 7: Full-surface drift gate, demo mounters, link/anchor integrity, modularity, and CI/README sync', () => {
  let outDir = '';
  let buildRes = null;

  before(() => {
    outDir = mkdtempSync(join(tmpdir(), 'agy-docs-full-'));
    buildRes = buildDocsSite({
      outDir,
      siteUrl: 'https://arthurcavallari.github.io/antigravity-sidecar-kit',
    });
  });

  after(() => {
    if (outDir) rmSync(outDir, { recursive: true, force: true });
  });

  it('enforces 100% render-backed coverage of package.json exports, browser globals, UI modules, elements, icons, themes, archetypes, and CLI commands', async () => {
    assert.equal(buildRes.pagesBuilt, PAGES.length);
    assert.equal(buildRes.themesCount, 38);

    assert.ok(PAGES.some((p) => p.subpaths?.includes('./cli')), './cli covered in PAGES');
    const cliPage = readFileSync(join(outDir, 'getting-started/cli/index.html'), 'utf8');
    assert.match(cliPage, /CLI: npx antigravity-sidecar-kit/);
    assert.doesNotMatch(cliPage, /<span class="agy-badge accent">antigravity-sidecar-kit\/cli<\/span>/, './cli is a bin, not an import subpath badge');
    const importableSubpaths = Object.keys(pkg.exports).filter((s) => s !== './cli');
    assert.equal(importableSubpaths.length, 20);

    const allExportedSymbols = new Set();
    for (const subpath of importableSubpaths) {
      const modUrl = pathToFileURL(join(ROOT, pkg.exports[subpath])).href;
      const mod = await import(modUrl);
      for (const sym of Object.keys(mod)) {
        allExportedSymbols.add(sym);
        const owner = PAGES.find((p) => p.coveredExports?.[subpath]?.includes(sym));
        assert.ok(owner, `Missing coveredExports[${subpath}] declaration for "${sym}"`);
        const html = readFileSync(join(outDir, routeToRelHtml(owner.route)), 'utf8');
        assert.match(
          html,
          new RegExp(`>[^<]*\\b${sym}\\b[^<]*<`),
          `${owner.route} must visibly render exported symbol "${sym}"`
        );
      }
    }

    const { window: win, document: doc } = parseHTML('<!DOCTYPE html><html><body></body></html>');
    vm.runInNewContext(AGY_CLIENT_JS, {
      window: win,
      document: doc,
      URLSearchParams,
      URL,
      setTimeout,
      clearTimeout,
    });
    const ui = attachAgyUI(win);
    assert.ok(Object.keys(win.AgyShell).length >= 22);
    assert.ok(Object.keys(ui).length >= 39);

    for (const key of Object.keys(win.AgyShell)) {
      allExportedSymbols.add(key);
      const owner = PAGES.find((p) => p.coveredBrowserGlobals?.AgyShell?.includes(key));
      assert.ok(owner, `Missing coveredBrowserGlobals.AgyShell declaration for "${key}"`);
      const html = readFileSync(join(outDir, routeToRelHtml(owner.route)), 'utf8');
      assert.match(html, new RegExp(`>[^<]*\\b${key}\\b[^<]*<`), `${owner.route} renders AgyShell.${key}`);
    }

    for (const key of Object.keys(ui)) {
      allExportedSymbols.add(key);
      const owner = PAGES.find((p) => p.coveredBrowserGlobals?.AgyUI?.includes(key));
      assert.ok(owner, `Missing coveredBrowserGlobals.AgyUI declaration for "${key}"`);
      const html = readFileSync(join(outDir, routeToRelHtml(owner.route)), 'utf8');
      assert.match(html, new RegExp(`>[^<]*\\b${key}\\b[^<]*<`), `${owner.route} renders AgyUI.${key}`);
    }

    const uiSetupHtml = readFileSync(join(outDir, 'ui/setup/index.html'), 'utf8');
    for (const modName of ALL_AGY_UI_MODULES) {
      assert.ok(PAGES.some((p) => p.uiModules?.includes(modName)), `uiModules includes ${modName}`);
      assert.match(uiSetupHtml, new RegExp(`>[^<]*${modName}[^<]*<`));
    }

    const customTags = ['agy-tab', 'agy-tab-strip', 'agy-toggle-group', 'agy-split-sash', 'agy-switch'];
    for (const tag of customTags) {
      assert.ok(win.customElements.get(tag), `Custom element <${tag}> defined`);
      const owner = PAGES.find((p) => p.coveredElements?.includes(tag));
      assert.ok(owner, `Missing coveredElements declaration for <${tag}>`);
      const html = readFileSync(join(outDir, routeToRelHtml(owner.route)), 'utf8');
      assert.ok(html.includes(tag), `${owner.route} renders ${tag}`);
    }

    const iconsPage = PAGES.find((p) => p.route === '/ui/icons/');
    const iconsHtml = readFileSync(join(outDir, 'ui/icons/index.html'), 'utf8');
    for (const iconName of Object.keys(ui.ICONS)) {
      assert.ok(iconsPage.coveredIcons?.includes(iconName), `coveredIcons includes ${iconName}`);
      assert.ok(iconsHtml.includes(iconName), `/ui/icons/ renders ${iconName}`);
    }

    const themesJs = readFileSync(join(outDir, 'assets/themes.js'), 'utf8');
    const rootHtml = readFileSync(join(outDir, 'index.html'), 'utf8');
    for (const mode of ['dark', 'light']) {
      for (const preset of Object.keys(BUILT_IN_THEMES[mode])) {
        assert.ok(themesJs.includes(`${mode}::${preset}::normal`), `themes.js has ${mode}::${preset}::normal`);
        assert.ok(themesJs.includes(`${mode}::${preset}::high`), `themes.js has ${mode}::${preset}::high`);
        assert.ok(rootHtml.includes(`${mode}::${preset}`), `index.html theme picker lists ${mode}::${preset}`);
      }
    }

    const archHtml = readFileSync(join(outDir, 'getting-started/archetypes/index.html'), 'utf8');
    for (const arch of ARCHETYPES) assert.ok(archHtml.includes(arch));

    const cliHtml = readFileSync(join(outDir, 'getting-started/cli/index.html'), 'utf8');
    for (const cmd of ['init', 'lint', 'build-plugin', 'pack-smoke', 'registry-entry']) {
      assert.ok(cliHtml.includes(cmd));
    }

    // Forbid Windows-broken `new URL(..., import.meta.url).pathname` across all docs pages & README
    for (const pageFile of walkFiles(join(ROOT, 'site/pages'))) {
      const src = readFileSync(pageFile, 'utf8');
      assert.doesNotMatch(src, /import\.meta\.url\)\.pathname/, `Windows-unsafe URL.pathname in ${pageFile}`);
    }

    // Ground every `.agy-*` CSS class, `fn()` call, AgyShell API count, and badge parity across READMEs
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
    const combinedCss = `${AGY_SHELL_CSS}\n${AGY_UI_CSS}`;
    for (const m of readme.matchAll(/`(\.agy-[a-z0-9-]+)`/g)) {
      assert.ok(combinedCss.includes(m[1]), `README.md references non-existent CSS class ${m[1]}`);
    }
    for (const m of readme.matchAll(/`([A-Za-z][A-Za-z0-9_]*)\([^`]*\)`/g)) {
      assert.ok(allExportedSymbols.has(m[1]), `README.md references non-existent function ${m[1]}()`);
    }
    const agyShellCount = Object.keys(win.AgyShell).length;
    const shellCountMatch = readme.match(/all (\d+) `window\.AgyShell` browser APIs/);
    assert.ok(shellCountMatch, 'README.md must state the window.AgyShell browser API count');
    assert.equal(
      Number(shellCountMatch[1]),
      agyShellCount,
      `README.md window.AgyShell count (${shellCountMatch[1]}) drifted from runtime (${agyShellCount})`
    );
    const badgeVersions = new Set();
    for (const rel of ['README.md', 'packages/create-agy/README.md', 'packages/create-antigravity-sidecar/README.md']) {
      const md = readFileSync(join(ROOT, rel), 'utf8');
      const urlVer = md.match(/Antigravity-2\.0%E2%80%93(\d+\.\d+\.\d+)/)?.[1];
      const altVer = md.match(/alt="Antigravity 2\.0–(\d+\.\d+\.\d+)"/)?.[1];
      assert.ok(urlVer && altVer, `${rel} must declare an Antigravity 2.0–<ver> badge URL and alt`);
      assert.equal(urlVer, altVer, `${rel} badge URL (${urlVer}) and alt (${altVer}) must match`);
      badgeVersions.add(urlVer);
    }
    assert.equal(badgeVersions.size, 1, `Antigravity badge versions drifted across READMEs: ${[...badgeVersions].join(', ')}`);
    const hooksHtml = readFileSync(join(outDir, 'sdk/hooks/index.html'), 'utf8');
    for (const field of Object.keys(normalizeHookEnvelope({}))) {
      assert.match(hooksHtml, new RegExp(`\\b${field}\\b`), `/sdk/hooks/ must document HookEnvelope.${field}`);
    }
  });

  it('mounts 100% of registered demos in linkedom with zero errors and no lingering inert body lock', () => {
    const themesJs = readFileSync(join(outDir, 'assets/themes.js'), 'utf8');
    const { window: win, document: doc } = parseHTML('<!DOCTYPE html><html><body><main id="host"></main></body></html>');
    const realSetTimeout = globalThis.setTimeout;
    Object.defineProperty(win, 'setTimeout', {
      configurable: true,
      value: (fn, ms) => {
        const t = realSetTimeout(fn, ms);
        t.unref?.();
        return t;
      },
    });
    vm.runInNewContext(themesJs, { window: win });
    vm.runInNewContext(AGY_CLIENT_JS, {
      window: win,
      document: doc,
      URLSearchParams,
      URL,
      setTimeout: win.setTimeout,
      clearTimeout,
    });
    const ui = attachAgyUI(win);
    const demos = attachDocsDemos(win);
    const ctx = {
      AgyUI: ui,
      AgyShell: win.AgyShell,
      getPrefs: () => ({ mode: 'dark', preset: 'Default Dark', contrast: 'normal' }),
      applyPrefs: () => {},
    };

    const pageDemoIds = PAGES.flatMap((p) => (p.demos || []).map((d) => d.id));
    assert.equal(new Set(pageDemoIds).size, pageDemoIds.length, 'No duplicate demo IDs across PAGES');
    assert.deepEqual([...pageDemoIds].sort(), Object.keys(demos).sort(), 'Zero orphan demos');

    const host = doc.getElementById('host');
    for (const id of pageDemoIds) {
      const stage = doc.createElement('div');
      host.appendChild(stage);
      demos[id](stage, ctx);
      assert.ok(stage.childNodes.length > 0, `Demo "${id}" produced non-empty DOM`);
      assert.doesNotMatch(stage.innerHTML, /\[object [A-Z]/, `Demo "${id}" has no [object ...] coercion`);
      assert.equal(host.hasAttribute('inert'), false, `Demo "${id}" must not lock #host inert on mount`);
    }

    const gallery = win.AgyDocsGallery || {};
    for (const [gid, fn] of Object.entries(gallery)) {
      const prev = doc.createElement('div');
      host.appendChild(prev);
      fn(prev, ctx);
      assert.ok(prev.childNodes.length > 0, `Gallery "${gid}" produced non-empty DOM`);
      assert.doesNotMatch(prev.innerHTML, /\[object [A-Z]/, `Gallery "${gid}" has no [object ...] coercion`);
    }
  });

  it('validates 100% of relative links, asset paths, #anchors, search-index hashes, and llms.txt bundles', () => {
    const htmlFiles = walkFiles(outDir).filter((f) => f.endsWith('.html'));
    assert.equal(htmlFiles.length, PAGES.length);

    const idCache = new Map();
    const getIdsForFile = (absHtmlPath) => {
      if (!idCache.has(absHtmlPath)) {
        const { document } = parseHTML(readFileSync(absHtmlPath, 'utf8'));
        idCache.set(absHtmlPath, new Set(Array.from(document.querySelectorAll('[id]')).map((el) => el.getAttribute('id'))));
      }
      return idCache.get(absHtmlPath);
    };

    for (const htmlFile of htmlFiles) {
      const { document } = parseHTML(readFileSync(htmlFile, 'utf8'));
      const fileDir = dirname(htmlFile);

      for (const el of document.querySelectorAll('[href], [src]')) {
        const rawRef = el.getAttribute('href') || el.getAttribute('src') || '';
        if (!rawRef || /^(https?:|mailto:|data:|javascript:)/i.test(rawRef)) continue;
        assert.equal(rawRef.startsWith('/'), false, `Root-absolute URL "${rawRef}" forbidden in ${htmlFile}`);

        const [relPart, hashPart] = rawRef.split('#');
        let targetPath = relPart ? resolve(fileDir, relPart) : htmlFile;
        if (existsSync(targetPath) && statSync(targetPath).isDirectory()) {
          targetPath = join(targetPath, 'index.html');
        }
        assert.equal(existsSync(targetPath), true, `Broken relative ref "${rawRef}" in ${htmlFile}`);

        if (hashPart && targetPath.endsWith('.html')) {
          assert.equal(getIdsForFile(targetPath).has(hashPart), true, `Missing #${hashPart} in ${targetPath}`);
        }
      }
    }

    const searchIdx = JSON.parse(readFileSync(join(outDir, 'assets/search-index.json'), 'utf8'));
    assert.ok(searchIdx.length >= PAGES.length);
    for (const entry of searchIdx) {
      assert.doesNotMatch(entry.summary || '', /\]\(/, `Raw markdown link leaked into search summary on ${entry.route}: ${entry.summary}`);
      const targetHtml = join(outDir, routeToRelHtml(entry.route));
      assert.equal(existsSync(targetHtml), true);
      if (entry.hash) {
        assert.equal(getIdsForFile(targetHtml).has(entry.hash.replace(/^#/, '')), true);
      }
    }

    const quickStartHtml = readFileSync(join(outDir, 'getting-started/quick-start/index.html'), 'utf8');
    assert.doesNotMatch(quickStartHtml, /subscribeStateSyncEvents\(\(\{\s*state\s*\}\)/, 'subscribeStateSyncEvents passes (state, version), not ({ state })');
    const serverSdkHtml = readFileSync(join(outDir, 'sdk/server/index.html'), 'utf8');
    assert.doesNotMatch(serverSdkHtml, /\{\s*&quot;\/&quot;:\s*&quot;index\.html&quot;\s*\}/, 'assets map values must be [relPath, mime] tuples, not bare strings');
    const launcherSdkHtml = readFileSync(join(outDir, 'sdk/launcher/index.html'), 'utf8');
    assert.match(launcherSdkHtml, /process\.cwd\(\)/);
    assert.match(launcherSdkHtml, /maxOutputChars/);

    assert.equal(existsSync(join(outDir, '.nojekyll')), true);
    const llms = readFileSync(join(outDir, 'llms.txt'), 'utf8');
    const llmsFull = readFileSync(join(outDir, 'llms-full.txt'), 'utf8');
    assert.doesNotMatch(llmsFull, /import\.meta\.url\)\.pathname/);
    for (const page of PAGES) {
      assert.ok(llms.includes(page.title));
      assert.ok(llmsFull.includes(page.title));
      assert.ok(page.sourcePath && existsSync(join(ROOT, page.sourcePath)), `Missing sourcePath file for ${page.route}`);
      const pageHtmlPath = join(outDir, routeToRelHtml(page.route));
      assert.ok(existsSync(join(dirname(pageHtmlPath), 'index.md')), `Missing index.md for ${page.route}`);

      // Gate A: Zero unparsed **bold** delimiters outside <code>/<pre>/<script> in rendered HTML
      const { document } = parseHTML(readFileSync(pageHtmlPath, 'utf8'));
      for (const el of document.querySelectorAll('p, li, h1, h2, h3, td, th, .docs-callout-body')) {
        const clone = el.cloneNode(true);
        for (const codeEl of clone.querySelectorAll('code, pre, script')) codeEl.remove();
        assert.doesNotMatch(clone.textContent || '', /\*\*/, `Unparsed ** markdown on ${page.route}: "${clone.textContent}"`);
      }

      // Gate B: Every snippet and code-block line <= 96 chars to prevent desktop horizontal clipping
      const checkCodeLines = (code, ctxLabel) => {
        for (const [i, line] of String(code || '').split(/\r?\n/).entries()) {
          assert.ok(line.length <= 96, `${page.route} (${ctxLabel}:${i + 1}) exceeds 96 chars (${line.length}): ${line}`);
        }
      };
      for (const d of page.demos || []) {
        for (const s of d.snippets || []) checkCodeLines(s.code, `demo:${d.id}:${s.label}`);
      }
      for (const sec of page.sections || []) {
        for (const b of sec.blocks || []) {
          if (b.type === 'code') checkCodeLines(b.code, `sec:${sec.id}:${b.label || 'code'}`);
          if (b.type === 'code-tabs') {
            for (const t of b.tabs || []) checkCodeLines(t.code, `tabs:${sec.id}:${t.label}`);
          }
        }
      }

      // Gate C: Every API table signature/type cell <= 140 chars (options belong in dedicated tables/prose)
      for (const tbl of page.apiTables || []) {
        for (const row of tbl.rows || []) {
          const sig = String(row[1] || '');
          assert.ok(sig.length <= 140, `${page.route} (${tbl.id}:${row[0]}) signature exceeds 140 chars (${sig.length})`);
        }
      }
    }
  });

  it('enforces <= 320 line modularity, anti-golfing CSS formatting, package scripts, Pages CI, and slimmed README index', () => {
    const codeFiles = [
      ...walkFiles(join(ROOT, 'site')),
      join(ROOT, 'scripts/highlight.mjs'),
      join(ROOT, 'scripts/build-docs.mjs'),
      join(ROOT, 'scripts/dev-docs.mjs'),
    ].filter((f) => ['.mjs', '.js', '.css'].includes(extname(f)));

    for (const file of codeFiles) {
      const lines = readFileSync(file, 'utf8').split(/\r?\n/);
      assert.ok(lines.length <= 320, `${file} exceeds 320-line modularity cap (${lines.length})`);
      if (file.endsWith('.css')) {
        for (const [idx, line] of lines.entries()) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('/*') || trimmed.startsWith('*')) continue;
          assert.ok((trimmed.match(/;/g) || []).length <= 2, `CSS golfing at ${file}:${idx + 1}`);
        }
      }
    }

    const livePkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    assert.equal(livePkg.homepage, 'https://arthurcavallari.github.io/antigravity-sidecar-kit/');
    assert.equal(livePkg.scripts.docs, 'node scripts/dev-docs.mjs');
    assert.equal(livePkg.scripts['docs:build'], 'node scripts/build-docs.mjs');
    assert.equal(livePkg.files.includes('site'), false);
    assert.equal(livePkg.files.includes('dist'), false);
    assert.equal(livePkg.dependencies, undefined);
    assert.deepEqual(Object.keys(livePkg.devDependencies || {}), ['linkedom']);

    const wf = readFileSync(join(ROOT, '.github/workflows/docs.yml'), 'utf8');
    assert.match(wf, /pages:\s*write/);
    assert.match(wf, /id-token:\s*write/);
    assert.match(wf, /npm run docs:build/);
    assert.match(wf, /INPUT_REF:\s*\$\{\{\s*inputs\.ref\s*\}\}/);
    assert.match(wf, /\[\s*-n\s*"\$\{INPUT_REF\}"\s*\]/);
    assert.doesNotMatch(wf, /run:\s*\|[\s\S]*?\$\{\{\s*inputs\.ref\s*\}\}/, 'inputs.ref must be passed via env, not interpolated in run:');
    assert.match(wf, /upload-pages-artifact/);
    assert.match(wf, /deploy-pages/);

    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
    assert.ok(readme.split(/\r?\n/).length <= 240);
    const readmeUrls = Array.from(readme.matchAll(/\]\((https:\/\/[^)]+)\)/g), (m) => m[1]);
    assert.ok(readmeUrls.some((u) => u === 'https://arthurcavallari.github.io/antigravity-sidecar-kit/'));
    assert.match(readme, /Snow/);
    assert.match(readme, /Eevee/);
    assert.match(readme, /Merlin/);
    for (const subpath of Object.keys(livePkg.exports)) {
      const spec = subpath === '.' ? 'antigravity-sidecar-kit' : `antigravity-sidecar-kit/${subpath.slice(2)}`;
      assert.match(readme, new RegExp(`\\|\\s*\`${spec}\`\\s*\\|`), `README.md table has dedicated row for ${spec}`);
    }
  });
});
