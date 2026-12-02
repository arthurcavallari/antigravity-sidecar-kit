import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseHTML } from 'linkedom';
import { ARCHETYPES } from '../lib/scaffolder.mjs';
import { BUILT_IN_THEMES } from '../lib/theme.mjs';
import { attachAgyUI } from '../lib/ui.mjs';
import { buildDocsSite } from '../scripts/build-docs.mjs';
import { attachDocsDemos } from '../site/demos/index.mjs';
import { NAV_SECTIONS, PAGES } from '../site/registry.mjs';

describe('Task 2: Getting Started & UI System pages, 5-section IA, and live demos', () => {
  it('organizes sidebar into 5 sections and builds all 8 Getting Started + UI System routes including standalone Quick Start and custom-CSS guidance', () => {
    const outDir = mkdtempSync(join(tmpdir(), 'agy-docs-foundations-'));
    try {
      assert.deepEqual(NAV_SECTIONS, [
        'Getting Started',
        'UI System',
        'UI Components',
        'Sidecar SDK',
        'Plugin & Tooling SDK',
      ]);
      for (const page of PAGES) {
        assert.ok(
          NAV_SECTIONS.includes(page.section),
          `Page ${page.route} has unrecognized section "${page.section}"`
        );
      }
      for (const sec of NAV_SECTIONS) {
        assert.ok(
          PAGES.filter((p) => p.section === sec).length >= 4,
          `Section "${sec}" must contain at least 4 pages`
        );
      }

      buildDocsSite({ outDir });
      const expectedRoutes = [
        ['index.html', '/'],
        ['getting-started/quick-start/index.html', '/getting-started/quick-start/'],
        ['getting-started/archetypes/index.html', '/getting-started/archetypes/'],
        ['getting-started/cli/index.html', '/getting-started/cli/'],
        ['getting-started/llms/index.html', '/getting-started/llms/'],
        ['ui/setup/index.html', '/ui/setup/'],
        ['ui/themes/index.html', '/ui/themes/'],
        ['ui/icons/index.html', '/ui/icons/'],
        ['ui/tagged-jsx/index.html', '/ui/tagged-jsx/'],
      ];
      for (const page of PAGES) {
        assert.ok(page.sourcePath?.startsWith('site/pages/'), `Page ${page.route} missing sourcePath`);
      }
      for (const [relFile, route] of expectedRoutes) {
        assert.ok(PAGES.some((p) => p.route === route), `PAGES includes ${route}`);
        const html = readFileSync(join(outDir, relFile), 'utf8');
        assert.ok(html.length > 500, `${relFile} non-empty`);
      }

      const rootHtml = readFileSync(join(outDir, 'index.html'), 'utf8');
      assert.doesNotMatch(rootHtml, /docs-demo-card/, 'Overview page avoids demo-card chrome');
      assert.match(rootHtml, /<title>Overview — Antigravity Sidecar Kit<\/title>/);
      assert.match(rootHtml, /id="mental-model"/);
      assert.match(rootHtml, /id="architecture-layers"/);
      assert.match(rootHtml, /id="component-catalog"/);
      assert.match(rootHtml, /id="sdk-modules"/);
      assert.match(rootHtml, /href="\.\/getting-started\/quick-start\/index\.html"/);
      assert.match(rootHtml, /<article class="agy-card docs-gallery-card">/);
      assert.match(rootHtml, /<a class="docs-card-link" href="\.\/components\/tabs\/index\.html">/);

      const quickStartHtml = readFileSync(join(outDir, 'getting-started/quick-start/index.html'), 'utf8');
      assert.match(quickStartHtml, /<title>Quick Start — Antigravity Sidecar Kit<\/title>/);
      assert.match(quickStartHtml, /npm create agy/);
      assert.match(quickStartHtml, /127\.0\.0\.1/);
      assert.match(quickStartHtml, /npm run setup/);
      assert.match(quickStartHtml, /agy plugin install/);
      assert.match(quickStartHtml, /lint --strict/);
      assert.match(quickStartHtml, /pack-smoke/);
      assert.match(quickStartHtml, /data-sync-key="target-kind"/);
      assert.match(quickStartHtml, /data-demo-mount="quickstart-starter-panel"/);

      const llmsGuideHtml = readFileSync(join(outDir, 'getting-started/llms/index.html'), 'utf8');
      assert.match(llmsGuideHtml, /href="\.\.\/\.\.\/llms\.txt"/);
      assert.match(llmsGuideHtml, /href="\.\.\/\.\.\/llms-full\.txt"/);

      const uiSetupHtml = readFileSync(join(outDir, 'ui/setup/index.html'), 'utf8');
      assert.match(uiSetupHtml, /id="standalone-shell-only"/);
      assert.match(uiSetupHtml, /registerUi:\s*false|<span[^>]*>registerUi<\/span>/);

      const themesHtmlCheck = readFileSync(join(outDir, 'ui/themes/index.html'), 'utf8');
      assert.match(themesHtmlCheck, /id="standalone-custom-css"/);
      assert.match(themesHtmlCheck, /color-scheme/);

      const archHtml = readFileSync(join(outDir, 'getting-started/archetypes/index.html'), 'utf8');
      for (const arch of ARCHETYPES) {
        assert.ok(archHtml.includes(arch), `archetype ${arch} documented`);
      }

      const cliHtml = readFileSync(join(outDir, 'getting-started/cli/index.html'), 'utf8');
      for (const cmd of ['init', 'lint', 'build-plugin', 'pack-smoke', 'registry-entry']) {
        assert.ok(cliHtml.includes(cmd), `CLI command ${cmd} documented`);
      }

      const themesHtml = readFileSync(join(outDir, 'ui/themes/index.html'), 'utf8');
      for (const mode of ['dark', 'light']) {
        for (const preset of Object.keys(BUILT_IN_THEMES[mode])) {
          assert.ok(themesHtml.includes(preset), `theme preset ${preset} documented`);
        }
      }

      const { window: win } = parseHTML('<!DOCTYPE html><html><body></body></html>');
      const ui = attachAgyUI(win);
      const iconsPage = PAGES.find((p) => p.route === '/ui/icons/');
      const iconsHtml = readFileSync(join(outDir, 'ui/icons/index.html'), 'utf8');
      for (const iconName of Object.keys(ui.ICONS)) {
        assert.ok(iconsPage.coveredIcons?.includes(iconName), `coveredIcons includes ${iconName}`);
        assert.ok(iconsHtml.includes(iconName), `icons page renders ${iconName}`);
      }

      const coreGlobals = [
        'ICONS',
        'registerIcons',
        'iconSvg',
        'iconEl',
        'escHtml',
        'esc',
        'clear',
        'el',
        'h',
        'html',
        'VISIBILITY_MESSAGE_TYPE',
        'apiCall',
        'readHostVisibility',
        'enabledModules',
      ];
      const allFoundationGlobals = PAGES.flatMap((p) => p.coveredBrowserGlobals?.AgyUI || []);
      for (const sym of coreGlobals) {
        assert.ok(allFoundationGlobals.includes(sym), `core AgyUI symbol ${sym} covered`);
      }
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it('mounts mosaic, themes-and-tokens, icons, and tagged-jsx live demos in linkedom with working interactions', () => {
    const { window: win, document: doc } = parseHTML('<!DOCTYPE html><html><body></body></html>');
    const ui = attachAgyUI(win);
    const demos = attachDocsDemos(win);
    let appliedPreset = null;
    const ctx = {
      AgyUI: ui,
      AgyShell: {},
      getPrefs: () => ({ mode: 'dark', preset: 'Default Dark', contrast: 'normal' }),
      applyPrefs: (next) => {
        appliedPreset = next;
      },
    };

    for (const demoId of ['quickstart-starter-panel', 'themes-matrix', 'themes-tokens-live', 'icons-gallery', 'jsx-reactive-list']) {
      assert.equal(typeof demos[demoId], 'function', `demo ${demoId} registered`);
      const stage = doc.createElement('div');
      doc.body.appendChild(stage);
      demos[demoId](stage, ctx);
      assert.ok(stage.childNodes.length > 0, `demo ${demoId} rendered DOM children`);
    }

    const addEventBtn = doc.querySelector('[data-quickstart-add]');
    assert.ok(addEventBtn, 'quickstart starter preview renders interactive add button');
    addEventBtn.click();

    const gallery = win.AgyDocsGallery || {};
    const expectedGalleryIds = [
      'preview-tabs',
      'preview-toggle-group',
      'preview-buttons',
      'preview-switch',
      'preview-inputs',
      'preview-cards',
      'preview-badges',
      'preview-empty-state',
      'preview-context-menu',
      'preview-toast',
      'preview-modal',
      'preview-banners',
      'preview-layout',
      'preview-icons',
    ];
    for (const gid of expectedGalleryIds) {
      assert.equal(typeof gallery[gid], 'function', `gallery preview ${gid} registered`);
      const previewEl = doc.createElement('div');
      doc.body.appendChild(previewEl);
      gallery[gid](previewEl, ctx);
      assert.ok(previewEl.childNodes.length > 0, `gallery preview ${gid} rendered live AgyUI DOM`);
      assert.doesNotMatch(previewEl.innerHTML, /\[object [A-Z]/, `gallery preview ${gid} has no object stringification`);
    }

    // Clicking a theme swatch calls applyPrefs
    const swatch = doc.querySelector('[data-theme-swatch]');
    assert.ok(swatch, 'theme swatch button rendered');
    swatch.click();
    assert.ok(appliedPreset && appliedPreset.preset, 'clicking theme swatch updates site theme');

    // Filtering icons updates visible cards and reveals empty state on zero matches
    const iconSearch = doc.querySelector('[data-icon-filter]');
    assert.ok(iconSearch, 'icon filter input rendered');
    iconSearch.value = 'terminal';
    iconSearch.dispatchEvent(new win.Event('input', { bubbles: true }));
    const visibleIcons = Array.from(doc.querySelectorAll('[data-icon-card]')).filter((el) => !el.hasAttribute('hidden'));
    assert.equal(visibleIcons.length, 1);
    assert.equal(visibleIcons[0].getAttribute('data-icon-card'), 'terminal');

    iconSearch.value = 'zzzznonexistent999';
    iconSearch.dispatchEvent(new win.Event('input', { bubbles: true }));
    const zeroIcons = Array.from(doc.querySelectorAll('[data-icon-card]')).filter((el) => !el.hasAttribute('hidden'));
    assert.equal(zeroIcons.length, 0);
    const iconEmpty = doc.querySelector('[data-icon-empty]');
    assert.ok(iconEmpty && !iconEmpty.hasAttribute('hidden'), 'zero-match icon filter shows empty state');
  });
});
