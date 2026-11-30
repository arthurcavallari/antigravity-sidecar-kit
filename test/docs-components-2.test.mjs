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

describe('Task 4: Surfaces & Overlays component pages and live demos', () => {
  it('builds all 7 surface and overlay routes covering all remaining AgyUI browser globals', () => {
    const outDir = mkdtempSync(join(tmpdir(), 'agy-docs-comp2-'));
    try {
      buildDocsSite({ outDir });
      const routes = [
        ['components/cards/index.html', '/components/cards/'],
        ['components/badges/index.html', '/components/badges/'],
        ['components/empty-state/index.html', '/components/empty-state/'],
        ['components/context-menu/index.html', '/components/context-menu/'],
        ['components/toast/index.html', '/components/toast/'],
        ['components/modal/index.html', '/components/modal/'],
        ['components/banners/index.html', '/components/banners/'],
      ];
      for (const [relFile, route] of routes) {
        assert.ok(PAGES.some((p) => p.route === route), `PAGES includes ${route}`);
        const html = readFileSync(join(outDir, relFile), 'utf8');
        // Toast documents only AgyUI.showToast: its markup is generated (position: fixed, no dismiss wiring) and not hand-authorable.
        if (route !== '/components/toast/') assert.match(html, />HTML</, 'snippet tab labelled HTML');
        assert.match(html, /AgyUI\.[a-zA-Z]+/, 'page references the AgyUI helper it documents');
      }

      const expectedGlobals = [
        'formatStatusBadge',
        'formatBadgeLabel',
        'renderCountPill',
        'renderEmptyState',
        'openContextMenu',
        'closeContextMenu',
        'showToast',
        'openDownloadModal',
      ];
      const allGlobals = PAGES.flatMap((p) => p.coveredBrowserGlobals?.AgyUI || []);
      for (const sym of expectedGlobals) {
        assert.ok(allGlobals.includes(sym), `AgyUI.${sym} covered`);
      }
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it('mounts all Task 4 demos without locking document.body inert and fires live overlays on button click', () => {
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
    const ui = attachAgyUI(win);
    const demos = attachDocsDemos(win);
    const ctx = { AgyUI: ui, AgyShell: {}, getPrefs: () => ({}), applyPrefs: () => {} };

    const demoIds = [
      'cards-standard-and-pulse',
      'cards-section-list',
      'badges-all-states',
      'empty-state-cta',
      'context-menu-live',
      'toast-live-and-specimen',
      'modal-download-specimen',
      'banners-all-variants',
      'consent-bar-demo',
    ];

    const host = doc.getElementById('host');
    for (const id of demoIds) {
      assert.equal(typeof demos[id], 'function', `demo ${id} registered`);
      const stage = doc.createElement('div');
      stage.dataset.demoId = id;
      host.appendChild(stage);
      demos[id](stage, ctx);
      assert.ok(stage.childNodes.length > 0, `demo ${id} rendered DOM`);
    }

    // Static modal specimen must not leak <h3> into page heading outline
    const modalStage = host.querySelector('[data-demo-id="modal-download-specimen"]');
    assert.equal(modalStage.querySelector('h3'), null, 'modal specimen avoids h3 heading pollution');

    // Clicking empty-state CTA triggers live toast while preserving static toast specimens
    const toastStage = host.querySelector('[data-demo-id="toast-live-and-specimen"]');
    assert.equal(toastStage.querySelectorAll('.agy-toast').length, 2);
    host.querySelector('[data-empty-cta]').click();
    assert.equal(toastStage.querySelectorAll('.agy-toast').length, 2, 'live toast does not delete static toast specimens');

    // Initial mount must NOT lock #host inert
    assert.equal(host.hasAttribute('inert'), false, '#host is not locked inert on initial mount');

    // Live trigger buttons open real overlays and clean up
    const modalBtn = doc.querySelector('[data-trigger-download-modal]');
    assert.ok(modalBtn, 'live download modal trigger rendered');
    modalBtn.click();
    const liveModal = doc.querySelector('.agy-modal-backdrop [role="dialog"]');
    assert.ok(liveModal, 'live openDownloadModal mounted in document.body');
    assert.equal(host.hasAttribute('inert'), true, 'live modal sets sibling inert while open');
    liveModal.close();
    assert.equal(host.hasAttribute('inert'), false, 'closing modal removes sibling inert');
  });
});
