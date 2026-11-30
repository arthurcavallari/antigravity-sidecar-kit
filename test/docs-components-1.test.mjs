import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseHTML } from 'linkedom';
import { attachAgyUI } from '../lib/ui.mjs';
import { buildDocsSite } from '../scripts/build-docs.mjs';
import { attachDocsDemos } from '../site/demos/index.mjs';
import { PAGES } from '../site/registry.mjs';

describe('Task 3: Navigation, Controls & Layout component pages and live demos', () => {
  it('builds all 6 component routes with HTML + AgyUI.html snippet tabs, covering all 5 Custom Elements and their AgyUI helpers', () => {
    const outDir = mkdtempSync(join(tmpdir(), 'agy-docs-comp1-'));
    try {
      buildDocsSite({ outDir });
      const routes = [
        ['components/tabs/index.html', '/components/tabs/', true],
        ['components/toggle-group/index.html', '/components/toggle-group/', true],
        ['components/buttons/index.html', '/components/buttons/', false],
        ['components/switch/index.html', '/components/switch/', true],
        ['components/inputs/index.html', '/components/inputs/', false],
        ['components/layout/index.html', '/components/layout/', true],
      ];
      for (const [relFile, route, hasCustomElement] of routes) {
        const page = PAGES.find((p) => p.route === route);
        assert.ok(page, `PAGES includes ${route}`);
        const html = readFileSync(join(outDir, relFile), 'utf8');
        if (hasCustomElement) {
          assert.match(html, />HTML \/ Custom Element</);
        } else {
          assert.match(html, />HTML</);
          assert.doesNotMatch(html, /HTML \/ Custom Element/);
        }
        assert.match(html, />AgyUI\.html</);
        assert.doesNotMatch(html, /AgyUI\.html \(JSX\)/);
      }

      const coveredEls = PAGES.flatMap((p) => p.coveredElements || []);
      for (const tag of ['agy-tab-strip', 'agy-tab', 'agy-toggle-group', 'agy-switch', 'agy-split-sash']) {
        assert.ok(coveredEls.includes(tag), `Custom Element <${tag}> covered`);
      }

      const expectedGlobals = [
        'reconcileTabStrip',
        'createTabPill',
        'updateTabPill',
        'startInlineRename',
        'setupStripScroll',
        'matchTabCycleShortcut',
        'cycleTabStrip',
        'bindGlobalTabCycleKeydown',
        'measureStrip',
        'bindTabDragController',
        'setTabShift',
        'getUnshiftedRect',
        'createToggleGroup',
        'renderSwitch',
        'syncSwitchState',
        'renderField',
        'bindSplitResize',
      ];
      const allGlobals = PAGES.flatMap((p) => p.coveredBrowserGlobals?.AgyUI || []);
      for (const sym of expectedGlobals) {
        assert.ok(allGlobals.includes(sym), `AgyUI.${sym} covered`);
      }
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it('mounts all Task 3 demos in linkedom and exercises interactive tabs, switches, and split sashes', () => {
    const { window: win, document: doc } = parseHTML('<!DOCTYPE html><html><body></body></html>');
    const ui = attachAgyUI(win);
    const demos = attachDocsDemos(win);
    const ctx = { AgyUI: ui, AgyShell: {}, getPrefs: () => ({}), applyPrefs: () => {} };

    const demoIds = [
      'tabs-pill-strip',
      'tabs-sub-underline',
      'tabs-rename-overflow',
      'tabs-drag-reorder',
      'toggle-inline-counts',
      'toggle-grid-multi',
      'buttons-variants',
      'buttons-sizes-icons',
      'switch-sizes-states',
      'inputs-search-select',
      'inputs-form-fields',
      'layout-chrome-toolbar',
      'layout-split-sash',
    ];

    for (const id of demoIds) {
      assert.equal(typeof demos[id], 'function', `demo ${id} registered`);
      const stage = doc.createElement('div');
      stage.dataset.demoId = id;
      doc.body.appendChild(stage);
      demos[id](stage, ctx);
      assert.ok(stage.childNodes.length > 0, `demo ${id} rendered DOM`);
    }

    const dragStage = doc.querySelector('[data-demo-id="tabs-drag-reorder"]');
    const pinnedHub = dragStage.querySelector('[data-tab-id="pin"]');
    assert.equal(pinnedHub.dataset.pinned, 'true', 'tabs-drag-reorder marks Pinned Hub data-pinned="true"');
  });
});
