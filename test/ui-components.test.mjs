import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';
import { AGY_CLIENT_JS } from '../lib/shell.mjs';
import { attachAgyUI } from '../lib/ui.mjs';

function createDomEnv(options = {}) {
  const { window: win, document: doc } = parseHTML('<!DOCTYPE html><html><head></head><body></body></html>');
  win.innerWidth = 800;
  win.innerHeight = 600;
  if (options.withShell) {
    vm.runInNewContext(AGY_CLIENT_JS, {
      window: win,
      document: doc,
      URLSearchParams,
      URL,
      setTimeout,
      clearTimeout,
    });
  }
  const ui = options.withUi === false ? null : attachAgyUI(win);
  return { win, doc, ui, shell: win.AgyShell };
}

function stubRect(el, rect) {
  el.getBoundingClientRect = () => ({ left: 0, top: 0, right: rect.width ?? 0, bottom: rect.height ?? 0, width: 0, height: 0, ...rect });
}

describe('antigravity-sidecar-kit/ui components and Light-DOM Custom Elements (linkedom)', () => {
  it('reconciles tab strips in-place, handles real DOM inline rename, custom iconElement, and overflow popovers', () => {
    const { win, doc, ui } = createDomEnv();
    const stripEl = doc.createElement('nav');
    doc.body.appendChild(stripEl);

    const selected = [];
    const renamed = [];
    let addClicks = 0;

    ui.reconcileTabStrip(stripEl, [], { emptyHint: 'Drop a tab here' });
    assert.equal(stripEl.querySelector('.agy-tab-drop-hint')?.textContent, 'Drop a tab here');

    const opts = {
      addButton: { title: 'New Tab', testId: 'add-tab-btn', onClick: () => addClicks++ },
      onSelect: (id) => selected.push(id),
      onRename: (id, nextTitle) => renamed.push([id, nextTitle]),
    };

    ui.reconcileTabStrip(
      stripEl,
      [
        { id: 't1', label: 'Term 1', icon: 'terminal', active: true, renamable: true, closable: true },
        { id: 't2', label: 'Term 2', icon: 'folder', active: false, renamable: true, closable: true, externalBadge: true },
      ],
      opts
    );

    assert.equal(stripEl.querySelector('.agy-tab-drop-hint'), null);
    const [pill1, pill2] = stripEl.querySelectorAll('.agy-tab');
    assert.equal(pill1.dataset.tabId, 't1');
    assert.equal(pill1.getAttribute('tabindex'), '0', 'active tab has roving tabindex="0"');
    assert.equal(pill2.getAttribute('tabindex'), '-1', 'inactive tab has roving tabindex="-1"');
    assert.equal(pill1.querySelector('.agy-tab-close')?.hasAttribute('tabindex'), false, 'no nested tabindex inside <button role="tab">');
    assert.equal(pill1.querySelector('.agy-tab-close')?.hasAttribute('role'), false, 'no nested role="button" inside <button role="tab">');
    assert.equal(pill1.querySelector('.agy-tab-close svg')?.getAttribute('width'), '13');
    assert.equal(pill1.querySelector('.agy-tab-pin')?.hasAttribute('tabindex'), false);
    assert.equal(pill2.querySelector('.agy-tab-ext-badge')?.title, 'Opened externally');

    // Custom iconElement replacement and icon: null removal without clobbering _opts
    const customImg = doc.createElement('img');
    ui.updateTabPill(pill2, { id: 't2', label: 'Term 2', iconElement: customImg });
    assert.equal(pill2.querySelector('.agy-tab-icon-slot')?.firstChild, customImg);
    ui.updateTabPill(pill2, { id: 't2', label: 'Term 2', icon: null });
    assert.equal(pill2.querySelector('.agy-tab-icon-slot'), null);
    pill2.click();
    assert.deepEqual(selected, ['t2']);

    const addBtn = stripEl.querySelector('[data-testid="add-tab-btn"]');
    assert.equal(addBtn.dataset.role, 'agy-add-tab');
    addBtn.click();
    assert.equal(addClicks, 1);

    // Real DOM inline rename without _replacedBy mock properties
    assert.equal(pill1.querySelector('.agy-tab-close-wrap')?.classList.contains('hidden'), false);
    pill1.dispatchEvent(new win.Event('dblclick', { bubbles: true }));
    assert.equal(pill1._isRenaming, true);
    assert.equal(pill1.classList.contains('is-renaming'), true);
    assert.equal(pill1.querySelector('.agy-tab-close-wrap')?.classList.contains('hidden'), true, 'close button hidden while renaming');
    const input = pill1.querySelector('input.agy-rename-input');
    assert.ok(input, 'input.agy-rename-input mounted inside pill');
    assert.equal(pill1.querySelector('.agy-tab-label'), null, 'labelEl replaced while renaming');

    // Re-reconcile mid-rename preserves exact pill1 node and active input
    ui.reconcileTabStrip(
      stripEl,
      [
        { id: 't1', label: 'Polled Name', icon: 'terminal', active: true, renamable: true },
        { id: 't2', label: 'Term 2 Updated', icon: 'folder', active: false, renamable: true },
      ],
      opts
    );
    assert.equal(stripEl.querySelectorAll('.agy-tab')[0], pill1);
    assert.equal(pill1.querySelector('input.agy-rename-input'), input);

    input.value = 'Custom Server';
    input.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    assert.equal(pill1._isRenaming, false);
    assert.equal(pill1.classList.contains('is-renaming'), false);
    assert.equal(pill1.querySelector('.agy-tab-close-wrap')?.classList.contains('hidden'), false, 'close button restored after rename');
    assert.equal(pill1.querySelector('.agy-tab-label')?.textContent, 'Custom Server');
    assert.deepEqual(renamed, [['t1', 'Custom Server']]);

    // Pre-existing [data-role="add-tab"] button preserved at end of strip
    const legacyStrip = doc.createElement('div');
    const legacyAdd = doc.createElement('button');
    legacyAdd.dataset.role = 'add-tab';
    legacyStrip.appendChild(legacyAdd);
    ui.reconcileTabStrip(legacyStrip, [{ id: 's1', label: 'One' }, { id: 's2', label: 'Two' }]);
    assert.deepEqual(Array.from(legacyStrip.children).map((c) => c.dataset.tabId || c.dataset.role), ['s1', 's2', 'add-tab']);

    // Overflow scroll + hidden tabs restore with grid_view fallback icon
    const overflowBtn = doc.createElement('button');
    const popoverEl = doc.createElement('div');
    doc.body.append(overflowBtn, popoverEl);
    let reopened = null;

    ui.setupStripScroll(stripEl, {
      overflowBtn,
      popoverEl,
      idDatasetKey: 'sidecarId',
      getItems: () => [{ id: 't1', label: 'Tab 1', icon: 'folder', status: 'running', pinned: true }],
      onSelect: (id) => selected.push(id),
      getClosedItems: () => [
        { id: 'closed-1', displayName: 'Hidden Tab' },
        { sidecarId: '__terminal__', displayName: 'Terminal', icon: 'terminal' },
      ],
      onReopenClosed: (id) => (reopened = id),
    });

    assert.equal(overflowBtn.getAttribute('aria-haspopup'), 'menu');
    assert.equal(overflowBtn.getAttribute('aria-expanded'), 'false');
    assert.equal(popoverEl.getAttribute('role'), 'menu');
    assert.equal(overflowBtn.querySelector('.agy-tab-overflow-badge')?.textContent, '2');
    Object.defineProperty(stripEl, 'scrollWidth', { value: 320, configurable: true });
    Object.defineProperty(stripEl, 'clientWidth', { value: 200, configurable: true });
    stripEl._updateScroll();
    assert.equal(stripEl.classList.contains('mask-right'), true);
    let overflowTriggerFocused = false;
    overflowBtn.focus = () => {
      overflowTriggerFocused = true;
    };
    overflowBtn.click();
    assert.equal(overflowBtn.getAttribute('aria-expanded'), 'true');
    const overflowItems = popoverEl.querySelectorAll('.agy-tab-overflow-item');
    assert.equal(overflowItems.length, 3);
    assert.equal(overflowItems[0].getAttribute('role'), 'menuitem');
    assert.equal(overflowItems[1].getAttribute('role'), 'menuitem');
    assert.equal(overflowItems[2].getAttribute('role'), 'menuitem');
    assert.equal(popoverEl._focusIdx, 0, 'First overflow item receives focus on open');
    const focusedOverflowIndices = [];
    overflowItems.forEach((btn, idx) => {
      btn.focus = () => {
        focusedOverflowIndices.push(idx);
      };
    });
    popoverEl.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    assert.equal(popoverEl._focusIdx, 1);
    assert.deepEqual(focusedOverflowIndices, [1]);
    popoverEl.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert.equal(overflowBtn.getAttribute('aria-expanded'), 'false');
    assert.equal(overflowTriggerFocused, true, 'Escape inside overflow popover restores focus to overflowBtn');
    assert.ok(overflowItems[1].querySelector('svg path')?.getAttribute('d')?.includes('M120-520v-320h320'));
    assert.equal(overflowItems[1].querySelector('.agy-tab-overflow-restore')?.textContent, 'Show');
    overflowItems[1].click();
    assert.equal(reopened, 'closed-1');
    overflowItems[2].click();
    assert.equal(reopened, '__terminal__', 'setupStripScroll resolves tab.sidecarId when tab.id/tab.tabId are absent');

    // Global Ctrl+Tab / Ctrl+Shift+Tab & Ctrl+Shift+. / Ctrl+Shift+, visual-order tab cycling + cross-iframe message forwarding
    const cycleStrip = doc.createElement('div');
    doc.body.appendChild(cycleStrip);
    let activeCycleId = 'c1';
    let tabFocused = false;
    const scrollCalls = [];
    const renderCycleTabs = () => {
      ui.reconcileTabStrip(
        cycleStrip,
        [
          { id: 'c1', label: 'First', active: activeCycleId === 'c1' },
          { id: 'c2', label: 'Second', active: activeCycleId === 'c2' },
          { id: 'c3', label: 'Third', active: activeCycleId === 'c3' },
        ],
        {
          onSelect: (id) => {
            activeCycleId = id;
            renderCycleTabs();
          },
        }
      );
      for (const pill of cycleStrip.querySelectorAll('.agy-tab')) {
        pill.scrollIntoView = (arg) => scrollCalls.push([pill.dataset.tabId, arg]);
        pill.focus = () => {
          tabFocused = true;
        };
      }
    };
    renderCycleTabs();

    assert.equal(ui.matchTabCycleShortcut({ key: 'Tab', ctrlKey: true, shiftKey: false }), 1);
    assert.equal(ui.matchTabCycleShortcut({ key: 'Tab', ctrlKey: true, shiftKey: true }), -1);
    assert.equal(ui.matchTabCycleShortcut({ key: 'Tab', ctrlKey: true, altKey: true }), 0);
    assert.equal(ui.matchTabCycleShortcut({ key: 'Tab', ctrlKey: true, metaKey: true }), 0);
    assert.equal(ui.matchTabCycleShortcut({ key: 'Tab', ctrlKey: false }), 0);
    assert.equal(ui.matchTabCycleShortcut({ code: 'Period', key: '>', ctrlKey: true, shiftKey: true }), 1);
    assert.equal(ui.matchTabCycleShortcut({ code: 'Comma', key: '<', ctrlKey: true, shiftKey: true }), -1);

    const cleanupCycle = ui.bindGlobalTabCycleKeydown(() => cycleStrip);
    assert.equal(doc._hasLocalTabCycleHandler, true);

    const textInput = doc.createElement('input');
    doc.body.appendChild(textInput);

    textInput.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Tab', ctrlKey: true, bubbles: true, cancelable: true }));
    assert.equal(activeCycleId, 'c2', 'Ctrl+Tab advances to second tab even when focus is inside an input');
    assert.equal(tabFocused, false, 'Ctrl+Tab must not move DOM focus onto the tab button');
    assert.deepEqual(scrollCalls.at(-1), ['c2', { block: 'nearest', inline: 'nearest' }]);

    // Repeat events are ignored for cycling
    textInput.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Tab', ctrlKey: true, repeat: true, bubbles: true, cancelable: true }));
    assert.equal(activeCycleId, 'c2');

    // Ctrl+Shift+. advances to third tab and scrolls to inline: 'end'
    textInput.dispatchEvent(new win.KeyboardEvent('keydown', { key: '>', code: 'Period', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true }));
    assert.equal(activeCycleId, 'c3');
    assert.deepEqual(scrollCalls.at(-1), ['c3', { block: 'nearest', inline: 'end' }]);

    // Wrap around from last tab to first tab (inline: 'start')
    textInput.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Tab', ctrlKey: true, bubbles: true, cancelable: true }));
    assert.equal(activeCycleId, 'c1');
    assert.deepEqual(scrollCalls.at(-1), ['c1', { block: 'nearest', inline: 'start' }]);

    // Ctrl+Shift+Tab wraps backwards from first tab to last tab
    textInput.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Tab', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true }));
    assert.equal(activeCycleId, 'c3');

    // Forwarded message without source, from win, or from non-iframe source is rejected (VF-06); child iframe source cycles strip
    const untrustedNullEv = new win.Event('message');
    untrustedNullEv.data = { type: 'agy:shortcut-forwarded', dir: -1, repeat: false };
    win.dispatchEvent(untrustedNullEv);
    assert.equal(activeCycleId, 'c3', 'message with null/missing source must be rejected');

    const childIframe = doc.createElement('iframe');
    const childSourceWin = {};
    Object.defineProperty(childIframe, 'contentWindow', { value: childSourceWin, configurable: true });
    doc.body.appendChild(childIframe);

    const unknownSourceEv = Object.assign(new win.Event('message'), {
      source: { unknown: true },
      data: { type: 'agy:shortcut-forwarded', dir: -1, repeat: false },
    });
    win.dispatchEvent(unknownSourceEv);
    assert.equal(activeCycleId, 'c3', 'message from source outside document iframes must be rejected');

    const msgEv = Object.assign(new win.Event('message'), {
      source: childSourceWin,
      data: { type: 'agy:shortcut-forwarded', dir: -1, repeat: false },
    });
    win.dispatchEvent(msgEv);
    assert.equal(activeCycleId, 'c2');
    childIframe.remove();

    cleanupCycle();
    assert.equal(doc._hasLocalTabCycleHandler, false);
  });

  it('handles measureStrip, bindTabDragController (tab + strip level), bindSplitResize, openContextMenu, and showToast', () => {
    const { win, doc, ui } = createDomEnv();
    const dragStrip = doc.createElement('div');
    const pA = doc.createElement('button');
    pA.className = 'agy-tab';
    pA.dataset.sidecarId = 'alpha';
    const pB = doc.createElement('button');
    pB.className = 'agy-tab';
    pB.dataset.sidecarId = 'beta';
    const pAdd = doc.createElement('button');
    pAdd.dataset.role = 'add-tab';
    dragStrip.append(pA, pB, pAdd);
    doc.body.appendChild(dragStrip);

    stubRect(dragStrip, { left: 0, right: 200, top: 0, bottom: 30, width: 200, height: 30 });
    stubRect(pA, { left: 0, right: 60, top: 4, bottom: 26, width: 60, height: 22 });
    stubRect(pB, { left: 64, right: 124, top: 4, bottom: 26, width: 60, height: 22 });

    const m = ui.measureStrip(dragStrip, pA, 15, 15, '[data-sidecar-id], [data-role="add-tab"]');
    assert.equal(m.sourceTabs.length, 2, 'measureStrip excludes pinned add-tab role');
    assert.equal(m.draggedIndex, 0);
    assert.equal(m.step, 64);

    let dropMeta = null;
    let reorderedIds = null;
    let outOfRail = 0;
    ui.bindTabDragController(dragStrip, {
      tabSelector: '[data-sidecar-id]',
      idDatasetKey: 'sidecarId',
      getReorderIds: () => ['alpha', 'beta'],
      onReorder: (ids) => {
        reorderedIds = ids;
      },
      onOutOfRailMove: () => outOfRail++,
      onDrop: (_e, state) => {
        dropMeta = state;
      },
    });

    pA.dispatchEvent(new win.PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 1, clientX: 15, clientY: 15 }));
    win.dispatchEvent(new win.PointerEvent('pointermove', { bubbles: true, buttons: 1, pointerId: 1, clientX: 105, clientY: 15 }));
    assert.equal(pA.classList.contains('is-dragging-source'), true);
    assert.equal(pB.style.transform, 'translateX(-64px)');

    win.dispatchEvent(new win.PointerEvent('pointermove', { bubbles: true, buttons: 1, pointerId: 1, clientX: 105, clientY: 120 }));
    assert.equal(outOfRail, 1);
    assert.equal(pB.style.transform, '');

    win.dispatchEvent(new win.PointerEvent('pointermove', { bubbles: true, buttons: 1, pointerId: 1, clientX: 105, clientY: 15 }));
    win.dispatchEvent(new win.PointerEvent('pointerup', { bubbles: true, pointerId: 1, clientX: 105, clientY: 15 }));
    assert.equal(pA.classList.contains('is-dragging-source'), false);
    assert.ok(dropMeta);
    assert.deepEqual(reorderedIds, ['beta', 'alpha']);

    // Dragging second tab (pB) left to outermost slot 0 (before pA)
    reorderedIds = null;
    pB.dispatchEvent(new win.PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 2, clientX: 90, clientY: 15 }));
    win.dispatchEvent(new win.PointerEvent('pointermove', { bubbles: true, buttons: 1, pointerId: 2, clientX: 10, clientY: 15 }));
    assert.equal(pA.style.transform, 'translateX(64px)');
    win.dispatchEvent(new win.PointerEvent('pointerup', { bubbles: true, pointerId: 2, clientX: 10, clientY: 15 }));
    assert.deepEqual(reorderedIds, ['beta', 'alpha']);

    // Split resize controller
    const container = doc.createElement('div');
    const sash = doc.createElement('div');
    container.appendChild(sash);
    doc.body.appendChild(container);
    stubRect(container, { left: 0, right: 400, top: 0, bottom: 400, width: 400, height: 400 });

    const ratios = [];
    ui.bindSplitResize(sash, {
      direction: 'horizontal',
      containerEl: container,
      minRatio: 0.2,
      maxRatio: 0.8,
      onResize: (r) => ratios.push(r),
    });
    sash.dispatchEvent(new win.PointerEvent('pointerdown', { button: 0, pointerId: 2 }));
    win.dispatchEvent(new win.PointerEvent('pointermove', { clientX: 100, clientY: 50 }));
    win.dispatchEvent(new win.PointerEvent('pointermove', { clientX: 390, clientY: 50 }));
    win.dispatchEvent(new win.PointerEvent('pointerup'));
    assert.deepEqual(ratios, [0.25, 0.8]);
    assert.equal(sash.getAttribute('role'), 'separator');
    assert.equal(sash.getAttribute('tabindex'), '0');
    assert.equal(sash.getAttribute('aria-orientation'), 'vertical');
    assert.equal(sash.getAttribute('aria-valuenow'), '80');

    // Keyboard resizing (ArrowLeft / Home / End) and re-binding without duplicate listeners
    const rebindDeltas = [];
    let rebindStartX = 0;
    ui.bindSplitResize(sash, {
      direction: 'horizontal',
      containerEl: container,
      minRatio: 0.2,
      maxRatio: 0.8,
      onResizeStart: (e) => {
        rebindStartX = e.clientX;
      },
      onResize: (r, e) => {
        ratios.push(r);
        rebindDeltas.push(e.clientX - rebindStartX);
      },
    });
    sash.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    assert.deepEqual(ratios, [0.25, 0.8, 0.75]);
    assert.deepEqual(rebindDeltas, [-20]);
    sash.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
    assert.equal(ratios.at(-1), 0.2);
    assert.equal(sash.getAttribute('aria-valuenow'), '20');
    sash.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }));
    assert.equal(ratios.at(-1), 0.8);
    assert.equal(sash.getAttribute('aria-valuenow'), '80');

    // Context menu keyboard navigation, focus restoration on Escape, innerWidth=0 clamping, & toast
    win.innerWidth = 0;
    let menuClicked = false;
    let triggerRestored = false;
    const menuTrigger = doc.createElement('button');
    menuTrigger.focus = () => {
      triggerRestored = true;
    };
    const menu = ui.openContextMenu({ clientX: 140, clientY: 180, target: menuTrigger }, [
      { id: 'disabled-item', label: 'Disabled', disabled: true },
      { separator: true },
      { id: 'pin', icon: 'keep', label: 'Pin Tab', checked: true, onClick: () => (menuClicked = true) },
    ]);
    assert.equal(menu.style.left, '140px');
    doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert.equal(triggerRestored, true, 'Escape closes context menu and restores focus to trigger');

    const pinMenu = ui.openContextMenu({ clientX: 140, clientY: 180, target: menuTrigger }, [
      { id: 'disabled-item', label: 'Disabled', disabled: true },
      { separator: true },
      { id: 'pin', icon: 'keep', label: 'Pin Tab', checked: true, onClick: () => (menuClicked = true) },
    ]);
    doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    // linkedom does not track focus; mirror what a browser does after the menu focuses its item.
    Object.defineProperty(doc, 'activeElement', { configurable: true, get: () => pinMenu.querySelector('[data-menu-id="pin"]') });
    doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    delete doc.activeElement;
    assert.equal(menuClicked, true);
    win.innerWidth = 800;

    const toast = ui.showToast('Saved layout', { durationMs: 0 });
    assert.equal(toast.querySelector('.agy-toast-title').textContent, 'Saved layout');

    const errToast = ui.showToast('Failed to save', { error: true, durationMs: 0 });
    assert.equal(errToast.className, 'agy-toast error');
    assert.equal(doc.querySelectorAll('.agy-toast').length, 1, 'one toast at a time');
  });

  it('showToast matches Antigravity\'s toast: a title, a description, a close button and a separate live region', async () => {
    const { doc, ui } = createDomEnv();
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const toast = ui.showToast('Reloaded github-mcp', { description: '38 tools', durationMs: 0 });
    assert.equal(toast.className, 'agy-toast');
    assert.equal(toast.hasAttribute('role') || toast.hasAttribute('aria-live'), false, 'the toast holds a button, so it is not the live region');
    assert.equal(toast.querySelector('.agy-toast-title').textContent, 'Reloaded github-mcp');
    assert.equal(toast.querySelector('.agy-toast-description').textContent, '38 tools');
    const close = toast.querySelector('button.agy-toast-close');
    assert.equal(close.getAttribute('type'), 'button');
    assert.equal(close.getAttribute('aria-label'), 'Dismiss notification');
    assert.ok(close.querySelector('svg[aria-hidden="true"]'), 'the close icon is the 16px close glyph');

    const status = doc.getElementById('agy-toast-live-status');
    assert.equal(status.className, 'agy-toast-live');
    assert.equal(status.getAttribute('role'), 'status');
    assert.equal(status.getAttribute('aria-live'), 'polite');
    assert.equal(status.getAttribute('aria-atomic'), 'true');
    await sleep(70);
    assert.equal(status.textContent, 'Reloaded github-mcp. 38 tools');

    const errToast = ui.showToast('Failed to save', { error: true, durationMs: 0 });
    const alertRegion = doc.getElementById('agy-toast-live-alert');
    assert.equal(alertRegion.getAttribute('role'), 'alert');
    assert.equal(alertRegion.getAttribute('aria-live'), 'assertive');
    await sleep(70);
    assert.equal(alertRegion.textContent, 'Failed to save');

    errToast.querySelector('.agy-toast-close').click();
    assert.ok(errToast.hasAttribute('data-ending'), 'closing starts the exit transition');
    await sleep(330);
    assert.equal(doc.querySelector('.agy-toast'), null);
  });

  it('showToast closes on Escape, defaults to 5 seconds, and pauses its timer while hovered', async () => {
    const { win, doc, ui } = createDomEnv();
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    assert.match(ui.showToast.toString(), /opts\.durationMs \?\? 5000/, 'Antigravity\'s default toast timeout');

    const hovered = ui.showToast('Saved', { durationMs: 80 });
    hovered.dispatchEvent(new win.Event('pointerenter'));
    await sleep(150);
    assert.equal(hovered.hasAttribute('data-ending'), false, 'paused while the pointer is on it');
    hovered.dispatchEvent(new win.Event('pointerleave'));
    await sleep(140);
    assert.ok(hovered.hasAttribute('data-ending'), 'resumes when the pointer leaves');

    const focused = ui.showToast('Saved again', { durationMs: 0 });
    focused.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.ok(focused.hasAttribute('data-ending'));
    assert.equal(doc.querySelectorAll('.agy-toast').length, 1);
  });

  it('renderField wires the label and help text to the input, escapes values, and renders a textarea when multiline', () => {
    const { doc, ui } = createDomEnv();
    doc.body.innerHTML = ui.renderField({
      id: 'source', label: 'Source', help: 'A folder or owner/repo@tag', placeholder: 'owner/repo@v1', required: true,
      value: '"><b>x</b>', attrs: 'autocomplete="off"',
    });
    const field = doc.querySelector('.agy-form-field');
    const input = field.querySelector('input.agy-input');
    assert.equal(field.querySelector('label.agy-field-label').getAttribute('for'), 'source');
    assert.equal(input.id, 'source');
    assert.equal(input.getAttribute('type'), 'text');
    assert.equal(input.getAttribute('placeholder'), 'owner/repo@v1');
    assert.equal(input.getAttribute('value'), '"><b>x</b>', 'the value is escaped, not injected');
    assert.equal(doc.querySelector('b'), null);
    assert.equal(input.getAttribute('aria-describedby'), 'source-help');
    assert.equal(input.hasAttribute('required'), true);
    assert.equal(input.getAttribute('autocomplete'), 'off');
    assert.equal(doc.getElementById('source-help').textContent, 'A folder or owner/repo@tag');

    doc.body.innerHTML = ui.renderField({ id: 'notes', multiline: true, value: 'a < b' });
    const area = doc.querySelector('textarea.agy-input');
    // linkedom keeps textarea content as raw text; a browser decodes this to "a < b"
    assert.equal(area.innerHTML, 'a &lt; b', 'the value is escaped');
    assert.equal(area.hasAttribute('aria-describedby'), false, 'no help text, no description');
    assert.equal(doc.querySelector('label'), null, 'no label when none is given');
    assert.throws(() => ui.renderField({}), /needs an id/);
  });

  it('upgrades and dispatches events on Light-DOM Custom Elements (<agy-tab>, <agy-tab-strip>, <agy-toggle-group>, <agy-split-sash>, <agy-switch>)', () => {
    const { win, doc, ui } = createDomEnv();

    // <agy-switch> click + Space/Enter keyboard activation + disabled guard
    const sw = ui.html`<agy-switch checked size="sm"></agy-switch>`;
    doc.body.appendChild(sw);
    assert.equal(sw.checked, true);
    assert.equal(sw.getAttribute('aria-checked'), 'true');
    const switchEvents = [];
    sw.addEventListener('change', (e) => switchEvents.push(e.detail.checked));
    sw.querySelector('button').click();
    sw.dispatchEvent(new win.KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    sw.disabled = true;
    sw.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    assert.deepEqual(switchEvents, [false, true]);

    // <agy-toggle-group> roving tabIndex + keyboard navigation skipping disabled items
    const tg = doc.createElement('agy-toggle-group');
    tg.items = [
      { id: 'all', label: 'All', count: 4 },
      { id: 'disabled', label: 'Disabled', disabled: true },
      { id: 'running', label: 'Running', count: 2 },
    ];
    tg.value = 'all';
    doc.body.appendChild(tg);
    const toggleChanges = [];
    tg.addEventListener('change', (e) => toggleChanges.push(e.detail.value));
    tg.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert.equal(tg.value, 'running');
    assert.deepEqual(
      Array.from(tg.querySelectorAll('.agy-toggle-item')).map((b) => b.tabIndex),
      [-1, -1, 0]
    );
    assert.deepEqual(toggleChanges, ['running']);

    // Pre-rendered <agy-toggle-group> children support click + keyboard + change event
    const preTg = ui.html`<agy-toggle-group>
      <button type="button" class="agy-toggle-item active" data-tab="context">Context</button>
      <button type="button" class="agy-toggle-item" data-tab="mcp">MCP</button>
    </agy-toggle-group>`;
    doc.body.appendChild(preTg);
    const preChanges = [];
    preTg.addEventListener('change', (e) => preChanges.push(e.detail.value));
    assert.equal(preTg.value, 'context');
    assert.deepEqual(
      Array.from(preTg.querySelectorAll('.agy-toggle-item')).map((b) => [b.tabIndex, b.getAttribute('aria-checked'), b.getAttribute('aria-selected')]),
      [
        [0, 'true', null],
        [-1, 'false', null],
      ]
    );
    preTg.querySelector('[data-tab="mcp"]').click();
    assert.equal(preTg.value, 'mcp');
    assert.equal(preTg.querySelector('[data-tab="mcp"]').classList.contains('active'), true);
    assert.equal(preTg.querySelector('[data-tab="mcp"]').getAttribute('aria-checked'), 'true');
    assert.equal(preTg.querySelector('[data-tab="mcp"]').getAttribute('aria-selected'), null);
    assert.deepEqual(preChanges, ['mcp']);
    preTg.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    assert.equal(preTg.value, 'context');
    assert.deepEqual(preChanges, ['mcp', 'context'], 'Arrow key navigation on pre-rendered items must dispatch change exactly once');

    const roleOnlyTg = ui.html`<agy-toggle-group layout="grid">
      <button type="button" class="agy-toggle-item active" data-role="split-dir">H</button>
      <button type="button" class="agy-toggle-item" data-role="split-swap">S</button>
    </agy-toggle-group>`;
    doc.body.appendChild(roleOnlyTg);
    assert.equal(roleOnlyTg.style.getPropertyValue('--agy-toggle-cols'), '2', 'Pre-rendered grid toggle group must set --agy-toggle-cols');
    assert.deepEqual(
      Array.from(roleOnlyTg.querySelectorAll('.agy-toggle-item')).map((b) => b.tabIndex),
      [0, -1],
      'Pre-rendered toggle group without item keys must initialize roving tabIndex'
    );
    const roleChanges = [];
    let roleClicks = 0;
    roleOnlyTg.addEventListener('change', (e) => roleChanges.push(e.detail.value));
    roleOnlyTg.addEventListener('click', () => {
      roleClicks++;
    });
    roleOnlyTg.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert.deepEqual(roleChanges, [], 'data-role buttons without item ids must not dispatch empty change events on keydown');
    assert.equal(roleClicks, 0, 'data-role buttons without item ids must not auto-fire click actions on arrow key navigation');
    assert.deepEqual(
      Array.from(roleOnlyTg.querySelectorAll('.agy-toggle-item')).map((b) => b.tabIndex),
      [-1, 0],
      'ArrowRight on data-role toggle group must advance roving tabIndex to target button'
    );
    roleOnlyTg.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert.deepEqual(
      Array.from(roleOnlyTg.querySelectorAll('.agy-toggle-item')).map((b) => b.tabIndex),
      [0, -1],
      'Second ArrowRight on data-role toggle group must advance from current roving button even when first button keeps .active'
    );

    const dataValTg = ui.html`<agy-toggle-group>
      <button type="button" class="agy-toggle-item active" data-value="v1">V1</button>
      <button type="button" class="agy-toggle-item" data-id="v2">V2</button>
    </agy-toggle-group>`;
    doc.body.appendChild(dataValTg);
    assert.equal(dataValTg.value, 'v1');
    assert.equal(dataValTg.getAttribute('role'), 'radiogroup');
    assert.equal(dataValTg.querySelector('[data-value="v1"]').getAttribute('role'), 'radio');
    dataValTg.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert.equal(dataValTg.value, 'v2');

    const ttlTg = ui.html`<agy-toggle-group>
      <button type="button" class="agy-toggle-item active" data-role="ttl-5" data-ttl="5">5m</button>
      <button type="button" class="agy-toggle-item" data-role="ttl-10" data-ttl="10">10m</button>
    </agy-toggle-group>`;
    doc.body.appendChild(ttlTg);
    let ttlClicked = '';
    ttlTg.querySelector('[data-ttl="10"]').addEventListener('click', () => {
      ttlClicked = '10';
    });
    ttlTg.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert.equal(ttlTg.value, '10');
    assert.equal(ttlClicked, '10');
    ttlTg.querySelector('[data-ttl="10"]').classList.remove('active');
    ttlTg.sync();
    assert.equal(ttlTg.value, '');
    assert.equal(ttlTg.querySelector('[data-ttl="10"]').getAttribute('aria-checked'), 'false');

    const tablistTg = ui.html`<agy-toggle-group role="tablist">
      <button type="button" class="agy-toggle-item active" data-subtab="installed">Installed</button>
      <button type="button" class="agy-toggle-item" data-subtab="discover">Discover</button>
    </agy-toggle-group>`;
    doc.body.appendChild(tablistTg);
    assert.equal(tablistTg.querySelector('[data-subtab="installed"]').getAttribute('role'), 'tab');
    assert.equal(tablistTg.querySelector('[data-subtab="installed"]').getAttribute('aria-selected'), 'true');
    assert.equal(tablistTg.querySelector('[data-subtab="installed"]').getAttribute('aria-checked'), null);

    const multiTg = ui.html`<agy-toggle-group role="group" aria-label="Workspace Scope">
      <button type="button" class="agy-toggle-item" data-role="global-btn">Global (*)</button>
      <button type="button" class="agy-toggle-item active" data-role="add-ws-btn">Workspace</button>
    </agy-toggle-group>`;
    doc.body.appendChild(multiTg);
    assert.equal(multiTg.querySelector('[data-role="global-btn"]').getAttribute('aria-pressed'), 'false');
    assert.equal(multiTg.querySelector('[data-role="add-ws-btn"]').getAttribute('aria-pressed'), 'true');
    assert.equal(multiTg.querySelector('[data-role="global-btn"]').getAttribute('aria-selected'), null);
    multiTg.querySelector('[data-role="add-ws-btn"]').classList.remove('active');
    multiTg.sync();
    assert.equal(multiTg.querySelector('[data-role="add-ws-btn"]').getAttribute('aria-pressed'), 'false');

    // syncSwitchState syncs both outer button[role="switch"] and inner <agy-switch>
    const wrappedSw = ui.html`<button type="button" role="switch" class="agy-switch"><agy-switch></agy-switch></button>`;
    doc.body.appendChild(wrappedSw);
    ui.syncSwitchState(wrappedSw, true, true);
    assert.equal(wrappedSw.classList.contains('on'), true);
    assert.equal(wrappedSw.getAttribute('aria-checked'), 'true');
    assert.equal(wrappedSw.disabled, true);
    assert.equal(wrappedSw.querySelector('agy-switch').checked, true);
    assert.equal(wrappedSw.querySelector('agy-switch').getAttribute('role'), 'presentation');
    assert.equal(wrappedSw.querySelector('agy-switch').getAttribute('aria-checked'), null);

    // <agy-tab> and <agy-tab-strip>
    const strip = doc.createElement('agy-tab-strip');
    strip.tabs = [
      { id: 'a', label: 'Alpha', active: true, renamable: true },
      { id: 'b', label: 'Beta', active: false },
    ];
    doc.body.appendChild(strip);
    assert.equal(strip.querySelectorAll('.agy-tab').length, 2);

    const tabEl = doc.createElement('agy-tab');
    tabEl.tab = { id: 'custom-1', label: 'One', renamable: true };
    doc.body.appendChild(tabEl);
    const tabEvents = [];
    tabEl.addEventListener('tab-select', (e) => tabEvents.push(['select', e.detail.id]));
    tabEl.addEventListener('tab-rename', (e) => tabEvents.push(['rename', e.detail.value]));
    tabEl.click();
    const inp = tabEl.startRename();
    inp.value = 'Renamed One';
    inp.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter' }));
    assert.deepEqual(tabEvents, [
      ['select', 'custom-1'],
      ['rename', 'Renamed One'],
    ]);

    // <agy-split-sash> resize + mid-drag disconnect cleanup
    const splitBox = doc.createElement('div');
    stubRect(splitBox, { left: 0, right: 200, top: 0, bottom: 200, width: 200, height: 200 });
    const sashEl = ui.html`<agy-split-sash direction="vertical" min-ratio="0.1" max-ratio="0.9"></agy-split-sash>`;
    splitBox.appendChild(sashEl);
    doc.body.appendChild(splitBox);
    const splitEvents = [];
    sashEl.addEventListener('split-resize', (e) => splitEvents.push(e.detail.ratio));
    sashEl.dispatchEvent(new win.PointerEvent('pointerdown', { button: 0, pointerId: 1 }));
    sashEl.dispatchEvent(new win.PointerEvent('pointermove', { clientX: 50, clientY: 100 }));
    assert.equal(doc.body.classList.contains('resizing-split'), true);
    sashEl.remove();
    assert.equal(doc.body.classList.contains('resizing-split'), false);
    assert.deepEqual(splitEvents, [0.5]);

    // Horizontal <agy-split-sash direction="horizontal"> toggles body.resizing-split-h for col-resize cursor
    const hSash = ui.html`<agy-split-sash direction="horizontal"></agy-split-sash>`;
    splitBox.appendChild(hSash);
    hSash.dispatchEvent(new win.PointerEvent('pointerdown', { button: 0, pointerId: 3 }));
    assert.equal(doc.body.classList.contains('resizing-split-h'), true);
    hSash.remove();
    assert.equal(doc.body.classList.contains('resizing-split-h'), false);

    // Standalone <agy-tab> is keyboard focusable and activates on Enter/Space
    assert.equal(tabEl.getAttribute('tabindex'), '0');
    tabEl.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    assert.equal(tabEvents.filter((e) => e[0] === 'select').length, 2);

    // isPinned: true sets data-pinned="true", reveals pin icon, and clamps unpinned tab drag reorder
    const pinStrip = doc.createElement('div');
    doc.body.appendChild(pinStrip);
    ui.reconcileTabStrip(pinStrip, [
      { id: 'pin', label: 'Pinned Hub', isPinned: true, active: true },
      { id: 'alpha', label: 'Alpha', active: false },
      { id: 'beta', label: 'Beta', active: false },
    ]);
    const [pinPill, alphaPill, betaPill] = pinStrip.querySelectorAll('.agy-tab');
    assert.equal(pinPill.dataset.pinned, 'true', 'isPinned: true sets dataset.pinned="true"');
    assert.equal(pinPill.querySelector('.agy-tab-pin')?.classList.contains('hidden'), false, 'isPinned: true shows pin icon');
    stubRect(pinStrip, { left: 0, right: 300, top: 0, bottom: 32, width: 300, height: 32 });
    stubRect(pinPill, { left: 0, right: 80, top: 4, bottom: 28, width: 80, height: 24 });
    stubRect(alphaPill, { left: 84, right: 164, top: 4, bottom: 28, width: 80, height: 24 });
    stubRect(betaPill, { left: 168, right: 248, top: 4, bottom: 28, width: 80, height: 24 });
    let clampedOrder = null;
    ui.bindTabDragController(pinStrip, {
      onReorder: (ids) => {
        clampedOrder = ids;
      },
    });
    betaPill.dispatchEvent(new win.PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 9, clientX: 200, clientY: 15 }));
    win.dispatchEvent(new win.PointerEvent('pointermove', { bubbles: true, buttons: 1, pointerId: 9, clientX: 5, clientY: 15 }));
    win.dispatchEvent(new win.PointerEvent('pointerup', { bubbles: true, pointerId: 9, clientX: 5, clientY: 15 }));
    assert.deepEqual(clampedOrder, ['pin', 'beta', 'alpha'], 'unpinned tab cannot reorder ahead of isPinned: true tab');

    // showToast preserves static non-live .agy-toast specimens in document.body
    const specimenWrap = doc.createElement('div');
    specimenWrap.className = 'docs-inline-specimen';
    specimenWrap.innerHTML = '<div class="agy-toast"><div class="agy-toast-title">Static Specimen</div></div>';
    doc.body.insertBefore(specimenWrap, doc.body.firstChild);
    const live1 = ui.showToast('First live', { durationMs: 0 });
    const live2 = ui.showToast('Second live', { durationMs: 0 });
    assert.ok(doc.body.contains(specimenWrap.querySelector('.agy-toast')), 'static .agy-toast specimen preserved');
    assert.equal(doc.body.contains(live1), false, 'previous live toast replaced');
    assert.equal(doc.body.contains(live2), true, 'current live toast mounted');
  });

  it('isDownloadSandboxed detects top-level windows, cross-origin frames, and ancestor sandbox attributes', () => {
    const { win, doc, shell } = createDomEnv({ withShell: true });
    assert.equal(typeof shell.isDownloadSandboxed, 'function');

    // Default linkedom top-level window and explicit self === top
    assert.equal(shell.isDownloadSandboxed(win), false);
    const topWin = {};
    topWin.self = topWin;
    topWin.top = topWin;
    topWin.parent = topWin;
    topWin.frameElement = null;
    assert.equal(shell.isDownloadSandboxed(topWin), false);

    // Cross-origin frameElement === null
    const crossOriginNullWin = {
      top: topWin,
      parent: topWin,
      frameElement: null,
    };
    crossOriginNullWin.self = crossOriginNullWin;
    assert.equal(shell.isDownloadSandboxed(crossOriginNullWin), true);

    // Cross-origin frameElement getter throwing SecurityError
    const crossOriginThrowWin = {
      top: topWin,
      parent: topWin,
    };
    crossOriginThrowWin.self = crossOriginThrowWin;
    Object.defineProperty(crossOriginThrowWin, 'frameElement', {
      get() {
        throw new Error('Blocked a frame with origin from accessing a cross-origin frame.');
      },
    });
    assert.equal(shell.isDownloadSandboxed(crossOriginThrowWin), true);

    // Ancestor <iframe sandbox="allow-scripts"> lacking allow-downloads (including nested child frame)
    const restrictedIframe = doc.createElement('iframe');
    restrictedIframe.setAttribute('sandbox', 'allow-scripts');
    const midWin = {
      top: topWin,
      parent: topWin,
      frameElement: restrictedIframe,
    };
    midWin.self = midWin;
    assert.equal(shell.isDownloadSandboxed(midWin), true);

    const unsandboxedChildIframe = doc.createElement('iframe');
    const nestedChildWin = {
      top: topWin,
      parent: midWin,
      frameElement: unsandboxedChildIframe,
    };
    nestedChildWin.self = nestedChildWin;
    assert.equal(shell.isDownloadSandboxed(nestedChildWin), true, 'walks up to restricted ancestor iframe');

    // Ancestor <iframe sandbox="allow-scripts allow-downloads"> permits downloads
    const allowedIframe = doc.createElement('iframe');
    allowedIframe.setAttribute('sandbox', 'allow-scripts allow-downloads');
    const allowedWin = {
      top: topWin,
      parent: topWin,
      frameElement: allowedIframe,
    };
    allowedWin.self = allowedWin;
    assert.equal(shell.isDownloadSandboxed(allowedWin), false);

    // DOMTokenList-style sandbox.contains('allow-downloads')
    const tokenListWin = {
      top: topWin,
      parent: topWin,
      frameElement: {
        hasAttribute: (name) => name === 'sandbox',
        sandbox: { contains: (token) => token === 'allow-downloads' },
      },
    };
    tokenListWin.self = tokenListWin;
    assert.equal(shell.isDownloadSandboxed(tokenListWin), false);
  });

  it('downloadFile opens popup synchronously before async produce() resolves in sandboxed iframe and triggers <a download>', async () => {
    const { win, doc, shell } = createDomEnv({ withShell: true });
    assert.equal(typeof shell.downloadFile, 'function');

    // Direct (unsandboxed) path clicks temporary <a download> without calling window.open
    let openCalls = 0;
    win.open = () => {
      openCalls++;
      return null;
    };
    const directClicked = [];
    doc.addEventListener('click', (e) => {
      if (e.target?.tagName === 'A') {
        directClicked.push({
          download: e.target.getAttribute('download'),
          href: e.target.getAttribute('href'),
        });
      }
    });
    const directRes = await shell.downloadFile({
      filename: 'notes.txt',
      produce: () => new Uint8Array([104, 105]),
    });
    assert.deepEqual(directRes, { ok: true, mode: 'direct' });
    assert.equal(openCalls, 0);
    assert.equal(directClicked.length, 1);
    assert.equal(directClicked[0].download, 'notes.txt');
    assert.match(directClicked[0].href, /^blob:/);

    // Sandboxed iframe path: window.open('', '_blank') MUST execute synchronously before async produce() resolves
    const topWin = {};
    topWin.self = topWin;
    topWin.top = topWin;
    const iframe = doc.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    win.top = topWin;
    win.parent = topWin;
    win.frameElement = iframe;

    const { window: popupWin, document: popupDoc } = parseHTML('<!DOCTYPE html><html><head></head><body></body></html>');
    popupWin.closed = false;
    popupWin.close = () => {
      popupWin.closed = true;
    };
    const createdPopupUrls = [];
    const revokedPopupUrls = [];
    popupWin.URL = {
      createObjectURL(blob) {
        const u = `blob:popup/${createdPopupUrls.length + 1}-${blob.type}`;
        createdPopupUrls.push({ url: u, blob });
        return u;
      },
      revokeObjectURL(u) {
        revokedPopupUrls.push(u);
      },
    };
    const popupClicks = [];
    popupDoc.addEventListener('click', (e) => {
      if (e.target?.tagName === 'A') {
        popupClicks.push({
          download: e.target.getAttribute('download'),
          href: e.target.getAttribute('href'),
          text: e.target.textContent,
        });
      }
    });

    const events = [];
    win.open = (url, target) => {
      events.push(['window.open', url, target]);
      return popupWin;
    };

    let resolveProduce;
    const downloadPromise = shell.downloadFile({
      filename: 'audit-report.json',
      mimeType: 'application/json',
      metaText: '12 KB JSON bundle',
      produce: () => {
        events.push(['produce:called']);
        return new Promise((resolve) => {
          resolveProduce = resolve;
        });
      },
    });

    // Synchronous assertions BEFORE produce() resolves
    assert.deepEqual(events, [
      ['window.open', '', '_blank'],
      ['produce:called'],
    ]);
    assert.match(popupDoc.body.textContent, /Preparing audit-report\.json/);
    assert.equal(popupClicks.length, 0);

    resolveProduce('{"ok":true}');
    const popupRes = await downloadPromise;
    assert.deepEqual(popupRes, { ok: true, mode: 'popup' });
    assert.equal(createdPopupUrls.length, 1);
    assert.equal(createdPopupUrls[0].blob.type, 'application/json');
    assert.equal(popupClicks.length, 1);
    assert.equal(popupClicks[0].download, 'audit-report.json');
    assert.equal(popupClicks[0].href, createdPopupUrls[0].url);
    assert.match(popupClicks[0].text, /Download audit-report\.json/);

    popupWin.dispatchEvent(new popupWin.Event('pagehide'));
    assert.deepEqual(revokedPopupUrls, [createdPopupUrls[0].url]);
  });

  it('downloadFile closes opened popup when async produce() rejects or returns empty payload', async () => {
    const { win, doc, shell } = createDomEnv({ withShell: true });
    const topWin = {};
    topWin.self = topWin;
    topWin.top = topWin;
    const iframe = doc.createElement('iframe');
    iframe.setAttribute('sandbox', 'allow-scripts');
    win.top = topWin;
    win.parent = topWin;
    win.frameElement = iframe;

    const makePopup = () => {
      const { window: pWin } = parseHTML('<!DOCTYPE html><html><head></head><body></body></html>');
      pWin.closed = false;
      pWin.closeCalls = 0;
      pWin.close = () => {
        pWin.closed = true;
        pWin.closeCalls++;
      };
      return pWin;
    };

    let activePopup = makePopup();
    win.open = () => activePopup;

    let rejectProduce;
    const rejectingPromise = shell.downloadFile({
      filename: 'broken.zip',
      produce: () =>
        new Promise((_resolve, reject) => {
          rejectProduce = reject;
        }),
    });
    assert.equal(activePopup.closed, false, 'popup open while produce() is pending');

    rejectProduce(new Error('Upstream export failed'));
    const failedRes = await rejectingPromise;
    assert.equal(failedRes.ok, false);
    assert.equal(failedRes.mode, 'failed');
    assert.equal(failedRes.error?.message, 'Upstream export failed');
    assert.equal(activePopup.closed, true);
    assert.equal(activePopup.closeCalls, 1);

    // Empty / null payload also closes popup with no leak
    activePopup = makePopup();
    const emptyRes = await shell.downloadFile({
      filename: 'empty.txt',
      produce: async () => '',
    });
    assert.equal(emptyRes.ok, false);
    assert.equal(emptyRes.mode, 'failed');
    assert.equal(activePopup.closed, true);
    assert.equal(activePopup.closeCalls, 1);
  });

  it('downloadFile falls back to AgyUI.openDownloadModal when popup is blocked, supporting Copy, Escape, backdrop, and Close dismissal', async () => {
    const { win, doc, ui, shell } = createDomEnv({ withShell: true });
    assert.equal(typeof ui.openDownloadModal, 'function');

    const topWin = {};
    topWin.self = topWin;
    topWin.top = topWin;
    win.top = topWin;
    win.parent = topWin;
    win.frameElement = null; // cross-origin / sandboxed

    // Blocked popup: window.open returns null
    win.open = () => null;

    const createdUrls = [];
    const revokedUrls = [];
    win.URL = {
      createObjectURL(blob) {
        const u = `blob:modal/${createdUrls.length + 1}`;
        createdUrls.push(u);
        return u;
      },
      revokeObjectURL(u) {
        revokedUrls.push(u);
      },
    };

    const copiedTexts = [];
    Object.defineProperty(win, 'navigator', {
      configurable: true,
      value: {
        clipboard: {
          async writeText(text) {
            copiedTexts.push(text);
          },
        },
      },
    });

    const triggerBtn = doc.createElement('button');
    let triggerFocused = false;
    triggerBtn.focus = () => {
      triggerFocused = true;
    };
    doc.body.appendChild(triggerBtn);

    const fallbackRes = await shell.downloadFile({
      filename: 'session-export.md',
      mimeType: 'text/markdown;charset=utf-8',
      title: 'Export Session Markdown',
      metaText: 'Popup was blocked by host frame.',
      produce: async () => '# Session Export\nAll clear.',
    });

    assert.deepEqual(fallbackRes, { ok: true, mode: 'fallback' });
    const dialog = doc.querySelector('[role="dialog"]');
    assert.ok(dialog, 'modal dialog rendered in document.body');
    assert.equal(dialog.getAttribute('aria-modal'), 'true');
    assert.match(dialog.textContent, /Export Session Markdown/);
    assert.match(dialog.textContent, /Popup was blocked by host frame\./);

    const downloadLink = dialog.querySelector('a[download="session-export.md"]');
    assert.ok(downloadLink);
    assert.equal(downloadLink.getAttribute('href'), 'blob:modal/1');

    const copyBtn = Array.from(dialog.querySelectorAll('button')).find((b) => /Copy/i.test(b.textContent));
    assert.ok(copyBtn, 'Copy text button rendered for text/* payload');
    copyBtn.click();
    await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(copiedTexts, ['# Session Export\nAll clear.']);

    // Escape dismisses modal and revokes object URL
    doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert.equal(doc.querySelector('[role="dialog"]'), null);
    assert.deepEqual(revokedUrls, ['blob:modal/1']);

    // application/json shows Copy text; writeText NotAllowedError falls through to execCommand('copy'),
    // restores copyBtn focus, and false execCommand does NOT falsely display 'Copied'
    Object.defineProperty(win, 'navigator', {
      configurable: true,
      value: {
        clipboard: {
          async writeText() {
            const err = new Error('Write permission denied.');
            err.name = 'NotAllowedError';
            throw err;
          },
        },
      },
    });
    const execCalls = [];
    let execReturn = false;
    doc.execCommand = (cmd) => {
      const ta = doc.querySelector('textarea');
      execCalls.push({ cmd, value: ta?.value ?? null });
      return execReturn;
    };

    const jsonModal = ui.openDownloadModal({
      blob: new Blob(['{"hello":"world"}'], { type: 'application/json' }),
      filename: 'config.json',
    });
    assert.equal(jsonModal.getAttribute('role'), 'dialog');
    assert.equal(jsonModal.getAttribute('aria-modal'), 'true');
    const jsonCopyBtn = Array.from(jsonModal.querySelectorAll('button')).find((b) => b.textContent === 'Copy text');
    assert.ok(jsonCopyBtn);
    let copyBtnFocusCount = 0;
    jsonCopyBtn.focus = () => {
      copyBtnFocusCount++;
    };

    // Attempt 1: writeText rejects AND execCommand('copy') returns false -> label stays 'Copy text', focus restored
    jsonCopyBtn.click();
    await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(execCalls, [{ cmd: 'copy', value: '{"hello":"world"}' }]);
    assert.equal(jsonCopyBtn.textContent, 'Copy text', 'failed copy must not falsely show Copied');
    assert.equal(copyBtnFocusCount, 1, 'copyBtn focus restored after temporary textarea removal');
    assert.equal(doc.querySelector('textarea'), null, 'temporary textarea removed');

    // Attempt 2: writeText rejects AND execCommand('copy') returns true -> label updates to 'Copied', focus restored
    execReturn = true;
    jsonCopyBtn.click();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(execCalls.length, 2);
    assert.equal(jsonCopyBtn.textContent, 'Copied', 'successful execCommand fallback updates label to Copied');
    assert.equal(copyBtnFocusCount, 2, 'copyBtn focus restored after successful execCommand fallback');

    const backdrop = doc.querySelector('.agy-modal-backdrop');
    assert.ok(backdrop);
    backdrop.click();
    assert.equal(doc.querySelector('[role="dialog"]'), null);
    assert.deepEqual(revokedUrls, ['blob:modal/1', 'blob:modal/2']);

    // Binary blob omits Copy text button; replacing an open modal revokes its URL and preserves original focus target
    Object.defineProperty(doc, 'activeElement', { value: triggerBtn, configurable: true });
    const firstModal = ui.openDownloadModal({
      blob: new Blob(['first'], { type: 'text/plain' }),
      filename: 'first.txt',
    });
    Object.defineProperty(doc, 'activeElement', { value: firstModal, configurable: true });
    const binModal = ui.openDownloadModal({
      blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'application/octet-stream' }),
      filename: 'archive.bin',
    });
    assert.equal(doc.querySelectorAll('[role="dialog"]').length, 1, 'replacing open modal leaves only one dialog');
    assert.deepEqual(revokedUrls, ['blob:modal/1', 'blob:modal/2', 'blob:modal/3'], 'replaced modal immediately revokes its blob URL');
    assert.equal(Array.from(binModal.querySelectorAll('button')).some((b) => /Copy/i.test(b.textContent)), false);
    const closeBtn = Array.from(binModal.querySelectorAll('button')).find((b) => b.textContent === 'Close' || b.getAttribute('aria-label') === 'Close dialog');
    assert.ok(closeBtn);
    closeBtn.click();
    assert.equal(doc.querySelector('[role="dialog"]'), null);
    assert.deepEqual(revokedUrls, ['blob:modal/1', 'blob:modal/2', 'blob:modal/3', 'blob:modal/4']);
    assert.equal(triggerFocused, true, 'focus returns to original trigger prior to replaced modal');

    // Custom onFallback overrides default modal; missing UI + no onFallback resolves mode: 'failed'
    let customCtx = null;
    const customRes = await shell.downloadFile({
      filename: 'custom.txt',
      produce: () => 'abc',
      onFallback: (ctx) => {
        customCtx = ctx;
      },
    });
    assert.deepEqual(customRes, { ok: true, mode: 'fallback' });
    assert.equal(customCtx?.filename, 'custom.txt');
    assert.equal(doc.querySelector('[role="dialog"]'), null);

    const { win: bareWin, shell: bareShell } = createDomEnv({ withShell: true, withUi: false });
    bareWin.AgyUI = undefined;
    bareWin.top = topWin;
    bareWin.parent = topWin;
    bareWin.frameElement = null;
    bareWin.open = () => null;
    try {
      const unhandledRes = await bareShell.downloadFile({
        filename: 'orphan.txt',
        produce: () => 'orphan',
      });
      assert.deepEqual(unhandledRes, { ok: false, mode: 'failed' });
    } finally {
      bareWin.AgyUI = ui;
    }
  });

  it('VF-42: <agy-tab-strip> highlights numeric id: 0 in overflow menu and binds overflow popover when tabs is empty and closedTabs is non-empty', () => {
    const { doc } = createDomEnv();

    // Case 1: numeric id: 0 active matching in overflow popover
    const stripZero = doc.createElement('agy-tab-strip');
    const overflowBtnZero = doc.createElement('button');
    const popoverZero = doc.createElement('div');
    doc.body.append(overflowBtnZero, popoverZero);
    stripZero.options = { overflowBtn: overflowBtnZero, popoverEl: popoverZero };
    stripZero.tabs = [
      { id: 0, label: 'Zero Tab' },
      { id: 1, label: 'One Tab' },
    ];
    doc.body.appendChild(stripZero);
    Object.defineProperty(stripZero, 'scrollWidth', { value: 300, configurable: true });
    Object.defineProperty(stripZero, 'clientWidth', { value: 120, configurable: true });
    // Simulate DOM active class on id=0 pill without boolean tab.active on item object
    stripZero.querySelector('[data-tab-id="0"]').classList.add('active');
    overflowBtnZero.click();
    const zeroOverflowItems = popoverZero.querySelectorAll('.agy-tab-overflow-item');
    assert.equal(zeroOverflowItems.length, 2);
    assert.equal(
      zeroOverflowItems[0].classList.contains('active'),
      true,
      'numeric tab id: 0 must match DOM activeId "0" in overflow menu'
    );

    // Case 2: tabs = [] and closedTabs = [{ id: 'hidden-1', label: 'Hidden' }] binds overflow button & renders hidden tabs
    const stripEmpty = doc.createElement('agy-tab-strip');
    const overflowBtnEmpty = doc.createElement('button');
    const popoverEmpty = doc.createElement('div');
    doc.body.append(overflowBtnEmpty, popoverEmpty);
    let reopenedId = null;
    stripEmpty.options = {
      overflowBtn: overflowBtnEmpty,
      popoverEl: popoverEmpty,
      emptyHint: 'No open tabs',
      onReopenClosed: (id) => {
        reopenedId = id;
      },
    };
    stripEmpty.tabs = [];
    stripEmpty.closedTabs = [{ id: 'hidden-1', label: 'Hidden Tab' }];
    doc.body.appendChild(stripEmpty);

    assert.equal(stripEmpty.querySelector('.agy-tab-drop-hint')?.textContent, 'No open tabs');
    assert.equal(overflowBtnEmpty.classList.contains('hidden'), false);
    assert.equal(overflowBtnEmpty.querySelector('.agy-tab-overflow-badge')?.textContent, '1');
    overflowBtnEmpty.click();
    const hiddenItems = popoverEmpty.querySelectorAll('.agy-tab-overflow-item');
    assert.equal(hiddenItems.length, 1);
    hiddenItems[0].click();
    assert.equal(reopenedId, 'hidden-1');
  });
});
