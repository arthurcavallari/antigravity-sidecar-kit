import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { attachAgyUI } from '../lib/ui.mjs';

function createDomEnv() {
  const { window: win, document: doc } = parseHTML('<!DOCTYPE html><html><head></head><body></body></html>');
  win.innerWidth = 800;
  win.innerHeight = 600;
  return { win, doc, ui: attachAgyUI(win) };
}

function stubRect(el, rect) {
  el.getBoundingClientRect = () => ({ left: 0, top: 0, right: rect.width, bottom: rect.height, ...rect });
}

describe('ui regressions (linkedom)', () => {
  it('<agy-split-sash> rebinds listeners after being moved or re-inserted', () => {
    const { win, doc, ui } = createDomEnv();
    const box = doc.createElement('div');
    stubRect(box, { width: 200, height: 200 });
    const sash = ui.html`<agy-split-sash direction="vertical" min-ratio="0.1" max-ratio="0.9"></agy-split-sash>`;
    box.appendChild(sash);
    doc.body.appendChild(box);
    assert.equal(sash._sashBound, true);

    const ratios = [];
    sash.addEventListener('split-resize', (e) => ratios.push(e.detail.ratio));
    sash.remove();
    assert.equal(sash._sashBound, false, 'disconnect resets the bound flag');

    box.appendChild(sash);
    assert.equal(sash._sashBound, true, 're-insert binds again');
    sash.dispatchEvent(new win.PointerEvent('pointerdown', { button: 0, pointerId: 1 }));
    sash.dispatchEvent(new win.PointerEvent('pointermove', { clientX: 100, clientY: 100 }));
    sash.dispatchEvent(new win.PointerEvent('pointerup', {}));
    assert.deepEqual(ratios, [0.5], 'exactly one resize event after re-insert');
  });

  it('<agy-tab-strip> rebinds scroll handling after re-insert without duplicating wheel listeners', () => {
    const { win, doc, ui } = createDomEnv();
    const strip = doc.createElement('agy-tab-strip');
    strip.tabs = [
      { id: 'a', label: 'Alpha', active: true },
      { id: 'b', label: 'Beta' },
    ];
    doc.body.appendChild(strip);
    assert.equal(strip._scrollBound, true);
    strip.remove();
    assert.equal(strip._scrollBound, false);
    doc.body.appendChild(strip);
    assert.equal(strip._scrollBound, true);

    strip.scrollLeft = 0;
    const wheel = new win.Event('wheel', { cancelable: true });
    wheel.deltaY = 30;
    wheel.deltaX = 0;
    strip.dispatchEvent(wheel);
    assert.equal(strip.scrollLeft, 30, 'one wheel listener after re-insert, not two');
    assert.equal(typeof ui.setupStripScroll, 'function');

    // Empty <agy-tab-strip> connected first, then populated via .tabs and .options (P1-3)
    const lateStrip = doc.createElement('agy-tab-strip');
    doc.body.appendChild(lateStrip);
    assert.equal(Boolean(lateStrip._scrollBound), false, 'unbound while empty');
    lateStrip.tabs = [
      { id: 'one', label: 'One', active: true },
      { id: 'two', label: 'Two' },
    ];
    assert.equal(lateStrip._scrollBound, true, 'setting .tabs after connect binds scroll handlers');
    lateStrip.scrollLeft = 0;
    const lateWheel = new win.Event('wheel', { cancelable: true });
    lateWheel.deltaY = 24;
    lateWheel.deltaX = 0;
    lateStrip.dispatchEvent(lateWheel);
    assert.equal(lateStrip.scrollLeft, 24, 'wheel scrolling works when .tabs is set after connect');

    const overflowBtn = doc.createElement('button');
    const popoverEl = doc.createElement('div');
    doc.body.appendChild(overflowBtn);
    doc.body.appendChild(popoverEl);
    lateStrip.options = { overflowBtn, popoverEl };
    assert.equal(overflowBtn._overflowBound, true, 'setting .options after .tabs binds overflowBtn');
    overflowBtn.click();
    assert.equal(popoverEl.querySelectorAll('.agy-tab-overflow-item').length, 2, 'overflow popover renders tabs');
  });

  it('context menu navigation and activation keys only fire when focus is inside the menu, while Escape still closes globally (P2-1)', () => {
    const { win, doc, ui } = createDomEnv();
    const clicked = [];
    const outside = doc.createElement('input');
    doc.body.appendChild(outside);
    const menu = ui.openContextMenu({ clientX: 10, clientY: 10, target: outside }, [
      { id: 'one', label: 'One', onClick: () => clicked.push('one') },
      { id: 'two', label: 'Two', onClick: () => clicked.push('two') },
    ]);
    let active = outside;
    Object.defineProperty(doc, 'activeElement', { configurable: true, get: () => active });

    for (const key of ['Enter', ' ', 'ArrowDown', 'ArrowUp', 'Home', 'End']) {
      const ev = new win.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      doc.dispatchEvent(ev);
      assert.equal(ev.defaultPrevented, false, `${JSON.stringify(key)} outside the menu does not preventDefault`);
      assert.equal(ev._agyMenuKeyHandled, undefined, `${JSON.stringify(key)} outside the menu is left alone`);
    }
    assert.deepEqual(clicked, []);
    assert.ok(doc.body.contains(menu), 'menu stays open');

    active = menu.querySelector('[data-menu-id="one"]');
    doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    assert.deepEqual(clicked, ['one']);

    // Reopen and verify Escape still dismisses globally even when focus is on outside input
    const menu2 = ui.openContextMenu({ clientX: 10, clientY: 10, target: outside }, [
      { id: 'one', label: 'One', onClick: () => {} },
    ]);
    active = outside;
    assert.ok(doc.body.contains(menu2));
    doc.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    assert.equal(doc.body.contains(menu2), false, 'Escape closes open context menu even when focus is outside');
  });

  it('toggle-group radios carry aria-checked only, with no aria-selected', () => {
    const { doc, ui } = createDomEnv();
    const host = doc.createElement('div');
    doc.body.appendChild(host);
    ui.createToggleGroup(host, [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], { activeId: 'b' });
    const radios = Array.from(host.querySelectorAll('.agy-toggle-item'));
    assert.deepEqual(radios.map((b) => b.getAttribute('role')), ['radio', 'radio']);
    assert.deepEqual(radios.map((b) => b.getAttribute('aria-checked')), ['false', 'true']);
    assert.deepEqual(radios.map((b) => b.getAttribute('aria-selected')), [null, null]);

    const el = doc.createElement('agy-toggle-group');
    el.items = [{ id: 'x', label: 'X' }, { id: 'y', label: 'Y' }];
    el.value = 'x';
    doc.body.appendChild(el);
    assert.deepEqual(
      Array.from(el.querySelectorAll('.agy-toggle-item')).map((b) => b.hasAttribute('aria-selected')),
      [false, false]
    );
  });

  it('.agy-card-title ellipsizes its text child, not the flex container', () => {
    const css = readFileSync(new URL('../lib/ui/surfaces/surfaces.css', import.meta.url), 'utf8');
    const container = css.match(/\.agy-card-title\s*\{([^}]*)\}/)[1];
    assert.doesNotMatch(container, /overflow|text-overflow|white-space/);
    assert.match(container, /min-width:\s*0/);
    const child = css.match(
      /\.agy-card-title\s*>\s*span:not\(\.agy-badge, \.agy-status-dot, \.agy-count-pill, \.agy-tab-icon\)\s*\{([^}]*)\}/
    )[1];
    for (const decl of ['min-width: 0', 'overflow: hidden', 'text-overflow: ellipsis', 'white-space: nowrap']) {
      assert.ok(child.includes(decl), `child rule has ${decl}`);
    }
  });
});
