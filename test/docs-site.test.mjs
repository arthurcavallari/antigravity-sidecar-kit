import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';
import { ARCHETYPES } from '../lib/scaffolder.mjs';
import { AGY_CLIENT_JS } from '../lib/shell.mjs';
import { BUILT_IN_THEMES } from '../lib/theme.mjs';
import { ALL_AGY_UI_MODULES, attachAgyUI } from '../lib/ui.mjs';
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
  it('enforces 100% render-backed coverage of package.json exports, browser globals, UI modules, elements, icons, themes, archetypes, and CLI commands', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'agy-docs-full-'));
    try {
      const buildRes = buildDocsSite({
        outDir,
        siteUrl: 'https://arthurcavallari.github.io/antigravity-sidecar-kit',
      });
      assert.equal(buildRes.pagesBuilt, PAGES.length);
      assert.equal(buildRes.themesCount, 36);

      // 1. 100% Node ESM subpath exports (all 19 importable subpaths + ./cli route coverage)
      assert.ok(PAGES.some((p) => p.subpaths?.includes('./cli')), './cli covered in PAGES');
      const importableSubpaths = Object.keys(pkg.exports).filter((s) => s !== './cli');
      assert.equal(importableSubpaths.length, 19);

      for (const subpath of importableSubpaths) {
        const modUrl = pathToFileURL(join(ROOT, pkg.exports[subpath])).href;
        const mod = await import(modUrl);
        for (const sym of Object.keys(mod)) {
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

      // 2. 100% window.AgyShell (22) & window.AgyUI (39) browser globals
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
        const owner = PAGES.find((p) => p.coveredBrowserGlobals?.AgyShell?.includes(key));
        assert.ok(owner, `Missing coveredBrowserGlobals.AgyShell declaration for "${key}"`);
        const html = readFileSync(join(outDir, routeToRelHtml(owner.route)), 'utf8');
        assert.match(
          html,
          new RegExp(`>[^<]*\\b${key}\\b[^<]*<`),
          `${owner.route} must visibly render AgyShell.${key}`
        );
      }

      for (const key of Object.keys(ui)) {
        const owner = PAGES.find((p) => p.coveredBrowserGlobals?.AgyUI?.includes(key));
        assert.ok(owner, `Missing coveredBrowserGlobals.AgyUI declaration for "${key}"`);
        const html = readFileSync(join(outDir, routeToRelHtml(owner.route)), 'utf8');
        assert.match(
          html,
          new RegExp(`>[^<]*\\b${key}\\b[^<]*<`),
          `${owner.route} must visibly render AgyUI.${key}`
        );
      }

      // 3. 100% UI modules (7), Custom Elements (5), Icons (31), Themes (18), Archetypes (4), CLI (5)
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
      for (const arch of ARCHETYPES) {
        assert.ok(archHtml.includes(arch), `archetypes page renders ${arch}`);
      }

      const cliHtml = readFileSync(join(outDir, 'getting-started/cli/index.html'), 'utf8');
      for (const cmd of ['init', 'lint', 'build-plugin', 'pack-smoke', 'registry-entry']) {
        assert.ok(cliHtml.includes(cmd), `CLI page renders ${cmd}`);
      }
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it('mounts 100% of registered demos in linkedom with zero errors and no lingering inert body lock', () => {
    const outDir = mkdtempSync(join(tmpdir(), 'agy-docs-demos-'));
    try {
      buildDocsSite({ outDir });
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
        getPrefs: () => ({ mode: 'dark', preset: 'Antigravity Dark', contrast: 1, onyx: true }),
        applyPrefs: () => {},
      };

      const pageDemoIds = PAGES.flatMap((p) => (p.demos || []).map((d) => d.id));
      assert.equal(new Set(pageDemoIds).size, pageDemoIds.length, 'No duplicate demo IDs across PAGES');
      assert.deepEqual(
        [...pageDemoIds].sort(),
        Object.keys(demos).sort(),
        'Every PAGES demo ID matches attachDocsDemos with zero orphan demos'
      );

      const host = doc.getElementById('host');
      for (const id of pageDemoIds) {
        const stage = doc.createElement('div');
        host.appendChild(stage);
        demos[id](stage, ctx);
        assert.ok(stage.childNodes.length > 0, `Demo "${id}" produced non-empty DOM`);
        assert.equal(host.hasAttribute('inert'), false, `Demo "${id}" must not lock #host inert on mount`);
      }
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it('validates 100% of relative links, asset paths, #anchors, search-index hashes, and llms.txt bundles', () => {
    const outDir = mkdtempSync(join(tmpdir(), 'agy-docs-links-'));
    try {
      buildDocsSite({
        outDir,
        siteUrl: 'https://arthurcavallari.github.io/antigravity-sidecar-kit',
      });

      const htmlFiles = walkFiles(outDir).filter((f) => f.endsWith('.html'));
      assert.equal(htmlFiles.length, PAGES.length);

      const idCache = new Map();
      const getIdsForFile = (absHtmlPath) => {
        if (!idCache.has(absHtmlPath)) {
          const { document } = parseHTML(readFileSync(absHtmlPath, 'utf8'));
          const ids = new Set(Array.from(document.querySelectorAll('[id]')).map((el) => el.getAttribute('id')));
          idCache.set(absHtmlPath, ids);
        }
        return idCache.get(absHtmlPath);
      };

      for (const htmlFile of htmlFiles) {
        const rawHtml = readFileSync(htmlFile, 'utf8');
        const { document } = parseHTML(rawHtml);
        const fileDir = dirname(htmlFile);

        for (const el of document.querySelectorAll('[href], [src]')) {
          const rawRef = el.getAttribute('href') || el.getAttribute('src') || '';
          if (!rawRef || /^(https?:|mailto:|data:|javascript:)/i.test(rawRef)) continue;

          assert.equal(
            rawRef.startsWith('/'),
            false,
            `Root-absolute URL "${rawRef}" forbidden in ${htmlFile} (breaks GitHub Pages subpath)`
          );

          const [relPart, hashPart] = rawRef.split('#');
          let targetPath = relPart ? resolve(fileDir, relPart) : htmlFile;
          if (existsSync(targetPath) && statSync(targetPath).isDirectory()) {
            targetPath = join(targetPath, 'index.html');
          }
          assert.equal(existsSync(targetPath), true, `Broken relative ref "${rawRef}" in ${htmlFile}`);

          if (hashPart && targetPath.endsWith('.html')) {
            const ids = getIdsForFile(targetPath);
            assert.equal(
              ids.has(hashPart),
              true,
              `Missing anchor #${hashPart} in ${targetPath} (referenced from ${htmlFile})`
            );
          }
        }
      }

      // Validate search-index.json routes & hashes
      const searchIdx = JSON.parse(readFileSync(join(outDir, 'assets/search-index.json'), 'utf8'));
      assert.ok(searchIdx.length >= PAGES.length);
      for (const entry of searchIdx) {
        const targetHtml = join(outDir, routeToRelHtml(entry.route));
        assert.equal(existsSync(targetHtml), true, `Search entry route missing: ${entry.route}`);
        if (entry.hash) {
          const frag = entry.hash.replace(/^#/, '');
          assert.equal(
            getIdsForFile(targetHtml).has(frag),
            true,
            `Search entry hash ${entry.hash} missing on ${entry.route}`
          );
        }
      }

      // Validate agent bundles & .nojekyll
      assert.equal(existsSync(join(outDir, '.nojekyll')), true);
      const llms = readFileSync(join(outDir, 'llms.txt'), 'utf8');
      const llmsFull = readFileSync(join(outDir, 'llms-full.txt'), 'utf8');
      assert.ok(llms.length > 500);
      assert.ok(llmsFull.length > 5000);
      for (const page of PAGES) {
        assert.ok(llms.includes(page.title), `llms.txt lists ${page.title}`);
        assert.ok(llmsFull.includes(page.title), `llms-full.txt includes ${page.title}`);
      }
    } finally {
      rmSync(outDir, { recursive: true, force: true });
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
      assert.ok(
        lines.length <= 320,
        `${file} exceeds 320-line modularity cap (${lines.length} lines)`
      );
      if (file.endsWith('.css')) {
        for (const [idx, line] of lines.entries()) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('/*') || trimmed.startsWith('*')) continue;
          const semis = (trimmed.match(/;/g) || []).length;
          assert.ok(semis <= 2, `CSS golfing (>2 semicolons) at ${file}:${idx + 1}: ${trimmed}`);
        }
      }
    }

    // package.json scripts, homepage, & zero-runtime-dep contract
    const livePkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    assert.equal(livePkg.homepage, 'https://arthurcavallari.github.io/antigravity-sidecar-kit/');
    assert.equal(livePkg.scripts.docs, 'node scripts/dev-docs.mjs');
    assert.equal(livePkg.scripts['docs:build'], 'node scripts/build-docs.mjs');
    assert.equal(livePkg.files.includes('site'), false);
    assert.equal(livePkg.files.includes('dist'), false);
    assert.equal(livePkg.dependencies, undefined);
    assert.deepEqual(Object.keys(livePkg.devDependencies || {}), ['linkedom']);

    // GitHub Pages workflow
    const wfPath = join(ROOT, '.github/workflows/docs.yml');
    assert.equal(existsSync(wfPath), true, '.github/workflows/docs.yml exists');
    const wf = readFileSync(wfPath, 'utf8');
    assert.match(wf, /pages:\s*write/);
    assert.match(wf, /id-token:\s*write/);
    assert.match(wf, /npm run docs:build/);
    assert.match(wf, /upload-pages-artifact/);
    assert.match(wf, /deploy-pages/);

    // Slimmed README.md with Live Docs links and complete 20-export index
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
    const readmeLines = readme.split(/\r?\n/);
    assert.ok(readmeLines.length <= 240, `README.md should be slimmed <= 240 lines (got ${readmeLines.length})`);
    assert.match(readme, /https:\/\/arthurcavallari\.github\.io\/antigravity-sidecar-kit\//);
    assert.match(readme, /Snow/);
    assert.match(readme, /Eevee/);
    assert.match(readme, /Merlin/);
    for (const subpath of Object.keys(livePkg.exports)) {
      const spec = subpath === '.' ? 'antigravity-sidecar-kit' : `antigravity-sidecar-kit/${subpath.slice(2)}`;
      assert.ok(readme.includes(spec), `README.md index mentions ${spec}`);
    }
  });
});
