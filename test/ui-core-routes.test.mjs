import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';
import { AGY_CLIENT_JS, AGY_SHELL_CSS } from '../lib/shell.mjs';
import {
  AGY_UI_CSS,
  AGY_UI_CSS_MODULES,
  AGY_UI_JS,
  AGY_UI_JS_MODULES,
  ALL_AGY_UI_MODULES,
  attachAgyUI,
  buildAgyUiCss,
  buildAgyUiJs,
  readModuleCss,
  readModuleJs,
  resolveAgyUiModules,
} from '../lib/ui.mjs';
import {
  createShellClientHandler,
  createShellCssHandler,
  createUiCssHandler,
  createUiJsHandler,
  enforceSidecarToken,
  registerUiRoutes,
} from '../lib/server.mjs';

describe('antigravity-sidecar-kit/ui core routes, modularity, leak guards, and tagged JSX', () => {
  it('serves true per-module CSS and JS payloads and preserves module CSS banners', () => {
    const shellCss = createShellCssHandler()().body;
    const clientJs = createShellClientHandler()().body;
    assert.equal(shellCss.includes('.agy-tab-strip'), false);
    assert.equal(clientJs.includes('reconcileTabStrip'), false);

    for (const mod of ALL_AGY_UI_MODULES) {
      assert.ok(
        AGY_UI_CSS_MODULES[mod].startsWith(`/* AgyUI Module: ${mod} */`),
        `${mod}.css must start with /* AgyUI Module: ${mod} */`
      );
      assert.equal(readModuleCss(mod), AGY_UI_CSS_MODULES[mod]);
      assert.equal(readModuleJs(mod), AGY_UI_JS_MODULES[mod]);
      assert.ok(AGY_UI_CSS.includes(`/* AgyUI Module: ${mod} */`));
    }
    assert.equal(readModuleCss('controls').includes('/* AgyUI Module: core */'), false);
    assert.equal(readModuleJs('controls').includes('compileTemplate'), false);

    assert.deepEqual(resolveAgyUiModules(['controls', 'surfaces']), ['core', 'controls', 'surfaces']);
    const subsetCss = buildAgyUiCss(['controls', 'surfaces']);
    assert.ok(subsetCss.includes('.agy-btn'));
    assert.ok(subsetCss.includes('.agy-card'));
    assert.equal(subsetCss.includes('.agy-tab-strip'), false);

    const subsetJs = buildAgyUiJs(['controls', 'surfaces']);
    assert.ok(subsetJs.includes('renderSwitch'));
    assert.ok(subsetJs.includes('renderCountPill'));
    assert.equal(subsetJs.includes('reconcileTabStrip'), false);
    assert.equal(subsetJs.includes('bindTabDragController'), false);
    assert.equal(subsetJs.includes('bindSplitResize'), false);
    assert.equal(subsetJs.includes('openContextMenu'), false);

    const { window: win } = parseHTML('<!DOCTYPE html><html><body></body></html>');
    const ui = attachAgyUI(win, { modules: ['controls', 'surfaces'] });
    assert.equal(typeof ui.escHtml, 'function');
    assert.equal(typeof ui.renderSwitch, 'function');
    assert.equal(typeof ui.renderCountPill, 'function');
    assert.equal(ui.reconcileTabStrip, undefined);

    const pages = new Map();
    registerUiRoutes({ page: (p, fn) => pages.set(p, fn) }, { modules: ['tabs', 'controls'] });
    assert.equal(pages.has('/ui.css'), true);
    assert.equal(pages.has('/ui.js'), true);
    for (const m of ALL_AGY_UI_MODULES) {
      assert.equal(pages.has(`/ui/${m}.css`), true);
      assert.equal(pages.has(`/ui/${m}.js`), true);
    }
    const controlsRouteCss = pages.get('/ui/controls.css')().body;
    const controlsRouteJs = pages.get('/ui/controls.js')().body;
    assert.equal(controlsRouteCss, AGY_UI_CSS_MODULES.controls);
    assert.equal(controlsRouteCss.includes('/* AgyUI Module: core */'), false);
    assert.equal(controlsRouteJs, AGY_UI_JS_MODULES.controls);
    assert.ok(controlsRouteJs.includes('renderSwitch'));
    assert.equal(controlsRouteJs.includes('reconcileTabStrip'), false);
    assert.ok(createUiCssHandler()().body.includes('.agy-tab'));
    assert.ok(createUiJsHandler()().body.includes('reconcileTabStrip'));

    const tabsCss = readModuleCss('tabs');
    assert.ok(tabsCss.includes('border-radius: var(--nux-radius-pill, var(--agy-radius-lg, 0.5rem));'));
    assert.ok(tabsCss.includes('background: none;'));
    assert.ok(tabsCss.includes('mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent calc(100% - 16px));'));
    assert.ok(tabsCss.includes('mask-image: linear-gradient(to right, #000 calc(100% - 16px), transparent calc(100% - 6px));'));
    assert.ok(tabsCss.includes(':has(> :is(.agy-tab-badge, .agy-tab-ext-badge):not(.hidden))'));
    assert.match(
      tabsCss,
      /\.agy-tab-close\s*\{[^}]*width:\s*19px;[^}]*height:\s*19px;[^}]*min-width:\s*19px;[^}]*min-height:\s*19px;[^}]*padding:\s*0;[^}]*border-radius:\s*9999px;/s
    );
    assert.match(tabsCss, /\.agy-tab-close-wrap\s*\{[^}]*padding-left:\s*12px;[^}]*padding-right:\s*4\.5px;/s);
    assert.ok(tabsCss.includes('mask-image: none;'));
    assert.equal(tabsCss.includes('calc(100% - 14px)'), false);
    assert.equal(tabsCss.includes('linear-gradient(to right, transparent 0%, var(--agy-hover) 25%)'), false);
    assert.equal(tabsCss.includes('linear-gradient(to right, transparent 0%, var(--agy-control) 25%)'), false);
    const tabDragCss = readModuleCss('tab-drag');
    assert.ok(tabDragCss.includes('border-radius: var(--nux-radius-pill, var(--agy-radius-lg, 0.5rem));'));
    assert.equal(tabDragCss.includes('border-radius: var(--radius-lg, 0.5rem);'), false);
    assert.ok(tabsCss.includes('.agy-tab:focus-visible'));
    assert.ok(tabsCss.includes('.agy-tab-pin:focus-visible'));
    assert.ok(tabsCss.includes('.agy-tab-close:focus-visible'));
    assert.ok(tabsCss.includes('.agy-tab-overflow-item:focus-visible'));
    assert.ok(tabsCss.includes('.agy-toggle-item:focus-visible:not(:disabled)'));
    assert.match(tabsCss, /\.agy-tab-strip-sub\s*\{[^}]*height:\s*30px;[^}]*min-height:\s*30px;/s);
    assert.match(
      tabsCss,
      /\.agy-tab-strip-sub \.agy-tab\.active::after\s*\{[^}]*left:\s*8px;[^}]*right:\s*8px;[^}]*height:\s*2px;[^}]*border-radius:\s*0;/s
    );
    assert.match(
      tabsCss,
      /\.agy-tab-strip-sub :is\(\.agy-tab-add, \.agy-tab-add-btn, \.agy-icon-btn\.agy-tab-add, \.agy-icon-btn\.agy-tab-add-btn\)\s*\{[^}]*width:\s*24px;[^}]*height:\s*24px;/s
    );
    const layoutCss = readModuleCss('layout');
    assert.match(
      layoutCss,
      /\.agy-chrome-bar\s*\{[^}]*height:\s*36px;[^}]*min-height:\s*36px;[^}]*background:\s*var\(--agy-canvas\);[^}]*box-shadow:\s*inset 0 -0\.5px 0 0 var\(--agy-card-edge, var\(--agy-rule\)\);/s
    );
    assert.equal(layoutCss.includes('.agy-chrome-bar .agy-tab.active'), false);
    assert.ok(controlsRouteCss.includes('.agy-icon-btn:focus-visible:not(:disabled)'));
    assert.ok(controlsRouteCss.includes('.agy-btn:focus-visible:not(:disabled)'));
    assert.ok(controlsRouteCss.includes('.agy-switch:focus-visible:not(:disabled):not(.disabled)'));
    assert.ok(controlsRouteCss.includes('.agy-select:is(:focus, :focus-visible)'));
    // The select's fill is translucent, so its option list gets an opaque one (else it shows white in dark themes)
    assert.match(controlsRouteCss, /\.agy-select :is\(option, optgroup\)\s*\{[^}]*background-color:\s*var\(--agy-card\);[^}]*color:\s*var\(--agy-ink\);/s);
    // The text field matches Antigravity's: a pill on the host's --muted fill, with its focus ring and placeholder
    assert.match(controlsRouteCss, /\.agy-input\s*\{[^}]*height:\s*32px;[^}]*border-radius:\s*var\(--nux-radius-pill[^}]*background:\s*var\(--agy-sunken\);/s);
    assert.ok(controlsRouteCss.includes('.agy-input:focus-visible'));
    assert.ok(controlsRouteCss.includes('.agy-input::placeholder'));
    assert.match(controlsRouteCss, /textarea\.agy-input\s*\{[^}]*border-radius:\s*var\(--nux-radius-md/s);
    assert.ok(controlsRouteCss.includes('.agy-form-field.is-invalid .agy-input'));
    assert.match(controlsRouteCss, /\.agy-search-box\s*>\s*svg,\s*\.agy-search-icon\s*\{[^}]*top:\s*50%;[^}]*transform:\s*translateY\(-50%\);/s);
    assert.equal(controlsRouteCss.includes('.agy-search-box svg'), false);

    // Components match Antigravity 2.31's own: buttons default to its "sm" size (14px --text-base), with xs/md/lg sizes
    assert.match(controlsRouteCss, /\.agy-btn\s*\{[^}]*height:\s*28px;[^}]*padding:\s*0 10px;[^}]*font-size:\s*var\(--text-base/s);
    assert.match(controlsRouteCss, /\.agy-btn\.agy-btn-xs\s*\{[^}]*height:\s*24px;/s);
    assert.match(controlsRouteCss, /\.agy-btn\.agy-btn-md\s*\{[^}]*height:\s*32px;/s);
    assert.match(controlsRouteCss, /\.agy-btn\.agy-btn-lg\s*\{[^}]*height:\s*36px;/s);
    assert.match(controlsRouteCss, /:is\(\.agy-btn-danger, \.agy-btn\.danger\)\s*\{[^}]*background:\s*var\(--color-red-500, #de5555\);[^}]*color:\s*#ffffff;/s);
    assert.match(controlsRouteCss, /\.agy-search-input\s*\{[^}]*height:\s*32px;[^}]*border-radius:\s*var\(--nux-radius-pill[^}]*background:\s*var\(--agy-sunken\);/s);
    const surfacesCss = readModuleCss('surfaces');
    assert.match(surfacesCss, /\.agy-card\s*\{[^}]*border-radius:\s*var\(--nux-radius-lg[^}]*background:\s*var\(--agy-card\);/s, 'cards: the 16px radius and the card fill');
    assert.match(surfacesCss, /\.agy-badge\s*\{[^}]*font-weight:\s*var\(--font-weight-normal, 400\);[^}]*background:\s*var\(--agy-sunken\);/s);
    assert.match(readModuleCss('overlays'), /\.agy-banner\s*\{[^}]*padding:\s*10px 12px;[^}]*border-radius:\s*var\(--nux-radius-lg[^}]*font-size:\s*var\(--text-base[^}]*background:\s*var\(--agy-card\);/s, 'banners match the callout');
    assert.match(
      readModuleCss('overlays'),
      /\.agy-toast\s*\{[^}]*max-width:\s*24rem;[^}]*padding:\s*12px;[^}]*border-radius:\s*var\(--nux-radius-lg[^}]*background:\s*var\(--glass, var\(--agy-card\)\);[^}]*font-size:\s*var\(--text-base/s,
      'toasts match the native toast',
    );
    assert.match(readModuleCss('tabs'), /\.agy-tab\s*\{[^}]*font-size:\s*var\(--text-compact,\s*0\.8125rem\)/s);
    assert.match(readModuleCss('overlays'), /\.agy-context-menu-item\s*\{[^}]*font-size:\s*var\(--text-compact,\s*0\.8125rem\)/s);
    assert.equal(AGY_UI_CSS.includes('var(--text-sm, 0.875rem)'), false);
    assert.equal(AGY_UI_CSS.includes('var(--text-xs, 0.75rem)'), false);
    assert.ok(readModuleCss('overlays').includes('.agy-context-menu-item:focus-visible:not(:disabled)'));
    assert.ok(readModuleCss('layout').includes(':is(agy-split-sash, .agy-split-sash):focus-visible .sash-line'));
  });

  it('contains zero consumer leaks (Hangar, --cm-*, .is-Connected, hub-add-tab) across shell and ui payloads', () => {
    const combined = [AGY_SHELL_CSS, AGY_CLIENT_JS, AGY_UI_CSS, AGY_UI_JS].join('\n');
    for (const forbidden of [
      'Hangar',
      'hangar',
      '--cm-',
      'is-Connected',
      'is-Reconnecting',
      'is-Disconnected',
      'hub-add-tab',
      '_replacedBy',
      'sidecarId',
      'sidecar-id',
    ]) {
      assert.equal(
        combined.includes(forbidden),
        false,
        `Shared SDK payload must not contain consumer leak: ${forbidden}`
      );
    }
    assert.equal(readModuleJs('core').includes("Object.defineProperty(elProto, 'tabIndex'"), false);
    assert.equal(AGY_UI_JS.includes("Object.defineProperty(elProto, 'tabIndex'"), false);
  });

  it('enforces readable multi-line formatting across all lib/ui CSS and shell CSS modules', () => {
    for (const mod of ALL_AGY_UI_MODULES) {
      const css = readModuleCss(mod);
      const multiPropLines = css
        .split(/\r?\n/)
        .filter((line) => (line.match(/;/g) || []).length >= 3);
      assert.deepEqual(
        multiPropLines,
        [],
        `${mod}.css contains horizontally golfed multi-property lines`
      );
    }
    const shellMultiProp = AGY_SHELL_CSS.split(/\r?\n/).filter(
      (line) => (line.match(/;/g) || []).length >= 3
    );
    assert.deepEqual(
      shellMultiProp,
      [],
      'shell.css contains horizontally golfed multi-property lines'
    );

    const jsBundles = [
      ['shell-client', AGY_CLIENT_JS],
      ...ALL_AGY_UI_MODULES.map((m) => [m, readModuleJs(m)]),
    ];
    for (const [name, js] of jsBundles) {
      const commaDecls = js
        .split(/\r?\n/)
        .filter((l) => /^\s*(let|const)\s+[A-Za-z0-9_$]+\s*=\s*[^,;(]+,\s*[A-Za-z0-9_$]+\s*=/.test(l));
      assert.deepEqual(commaDecls, [], `${name}.js contains comma-chained variable declarations`);
      const multiStmtLines = js
        .split(/\r?\n/)
        .filter((l) => !l.includes('for (') && (l.match(/;/g) || []).length >= 3);
      assert.deepEqual(multiStmtLines, [], `${name}.js contains packed multi-statement single lines`);
    }
  });

  it('compiles AgyUI.html tagged JSX with AST caching, XSS escaping, SVG namespace, and attribute edge cases', () => {
    const { window: win, document: doc } = parseHTML('<!DOCTYPE html><html><body></body></html>');
    const ui = attachAgyUI(win);

    const renderRow = (title, count) => ui.html`<div class="row" data-count="${count}">${title}</div>`;
    const row1 = renderRow('First', 1);
    const row2 = renderRow('Second', 2);
    assert.equal(row1.className, 'row');
    assert.equal(row1.getAttribute('data-count'), '1');
    assert.equal(row2.textContent, 'Second');

    let clicked = 0;
    let ctxClicked = 0;
    const xssPayload = '<img src=x onerror=alert(1)>';
    const nestedBadge = ui.html`<span class="agy-badge ok">Safe</span>`;
    const icon = ui.iconEl('grid_view', 14);
    const card = ui.html`<div
      class="agy-card ${'mod-a'} ${'mod-b'}"
      style="width: ${75}%; height: ${24}px"
      title = "a > b"
      data-lt = "x < y"
      onClick=${() => clicked++}
      onMouseDown=${false}
      onTabContextMenu=${() => ctxClicked++}
      .customMeta=${{ ready: true }}
      ?disabled=${true}
      ?hidden=${false}
    >
      ${xssPayload}
      ${nestedBadge}
      ${icon}
      ${0}${NaN}
    </div>`;

    doc.body.appendChild(card);
    assert.equal(card.querySelector('img'), null, 'Interpolated string must be escaped as a Text node');
    assert.ok(card.textContent.includes(xssPayload));
    assert.equal(card.className, 'agy-card mod-a mod-b');
    assert.equal(card.getAttribute('style'), 'width: 75%; height: 24px');
    assert.equal(card.getAttribute('title'), 'a > b');
    assert.equal(card.getAttribute('data-lt'), 'x < y');
    assert.equal(card.hasAttribute('onmousedown'), false);
    assert.equal(card.querySelector('.agy-badge'), nestedBadge);
    assert.ok(card.querySelector('svg'));
    assert.deepEqual(card.customMeta, { ready: true });
    assert.equal(card.hasAttribute('disabled'), true);
    assert.equal(card.hasAttribute('hidden'), false);

    card.dispatchEvent(new win.Event('click'));
    card.dispatchEvent(new win.CustomEvent('tab-contextmenu', { bubbles: true }));
    assert.equal(clicked, 1);
    assert.equal(ctxClicked, 1);

    // Self-closing boolean attributes & SVG namespace
    const selfClosed = ui.html`<div><input disabled/><input ?disabled=${true}/><input ?disabled=${null}/></div>`;
    const inputs = selfClosed.querySelectorAll('input');
    assert.equal(inputs[0].hasAttribute('disabled'), true);
    assert.equal(inputs[1].hasAttribute('disabled'), true);
    assert.equal(inputs[2].hasAttribute('disabled'), false);

    const svgNode = ui.html`<svg viewBox="0 0 24 24" class="vec"><path d="M0 0"/></svg>`;
    assert.equal(svgNode.namespaceURI, 'http://www.w3.org/2000/svg');
    assert.equal(svgNode.firstElementChild.namespaceURI, 'http://www.w3.org/2000/svg');
    assert.equal(svgNode.getAttribute('class'), 'vec');

    const frag = ui.html`<><span>Alpha</span><span>Beta</span></>`;
    const host = doc.createElement('section');
    host.appendChild(frag);
    assert.equal(host.children.length, 2);

    const mixedAttrEl = ui.html`<div class="btn ${false && 'active'} ${null} ${undefined} ${NaN} ${'ok'}"></div>`;
    assert.equal(mixedAttrEl.className, 'btn ok');
  });

  it('supports createVisibilityPoller and X-Sidecar-Token forwarding in notifyAgent and apiCall', async () => {
    const { window: domWin, document: domDoc } = parseHTML('<!DOCTYPE html><html><body></body></html>');
    const winListeners = {};
    const docListeners = {};
    let ioCallback = null;

    const doc = {
      hidden: false,
      documentElement: domDoc.documentElement,
      addEventListener(ev, fn) {
        (docListeners[ev] = docListeners[ev] || []).push(fn);
      },
      removeEventListener() {},
    };
    const win = {
      parent: null,
      addEventListener(ev, fn) {
        (winListeners[ev] = winListeners[ev] || []).push(fn);
      },
      removeEventListener() {},
    };
    win.parent = win;

    class MockIntersectionObserver {
      constructor(cb) {
        ioCallback = cb;
      }
      observe() {}
      disconnect() {}
    }

    const timers = new Map();
    let nextTimerId = 1;
    vm.runInNewContext(AGY_CLIENT_JS, {
      window: win,
      document: doc,
      IntersectionObserver: MockIntersectionObserver,
      setTimeout(fn, ms) {
        const id = nextTimerId++;
        timers.set(id, { fn, ms });
        return id;
      },
      clearTimeout(id) {
        timers.delete(id);
      },
    });

    assert.equal(win.Hangar, undefined, 'AGY_CLIENT_JS must not pollute window.Hangar');
    let pollCount = 0;
    let hostMessages = 0;
    let resolveInFlight = null;
    const poller = win.AgyShell.createVisibilityPoller({
      onPoll: () => {
        pollCount++;
        if (resolveInFlight) {
          const p = new Promise((r) => {
            resolveInFlight = r;
          });
          return p;
        }
      },
      onHostMessage: () => {
        hostMessages++;
      },
      intervalMs: 2500,
    });
    for (const fn of winListeners.message || []) {
      fn({ source: win.parent, data: { type: 'custom-msg' } });
    }
    assert.equal(hostMessages, 0, 'listeners must not fire before start() when autoStart is false');
    poller.start();
    assert.equal(pollCount, 1);

    for (const fn of winListeners.message || []) {
      fn({ source: win.parent, data: { type: 'sidecar-visibility', payload: { visible: false } } });
    }
    assert.equal(poller.isVisible(), false);
    assert.equal(timers.size, 0);

    for (const fn of winListeners.message || []) {
      fn({ source: win.parent, data: { type: 'sidecar-visibility', payload: { visible: true } } });
    }
    assert.equal(poller.isVisible(), true);
    assert.equal(pollCount, 2);

    ioCallback([{ isIntersecting: false }]);
    assert.equal(poller.isVisible(), false);
    ioCallback([{ isIntersecting: true }]);
    assert.equal(pollCount, 3);

    doc.hidden = true;
    for (const fn of docListeners.visibilitychange || []) fn();
    assert.equal(poller.isVisible(), false);
    doc.hidden = false;
    for (const fn of docListeners.visibilitychange || []) fn();
    assert.equal(pollCount, 4);

    // triggerNow() while a poll is in-flight queues pendingWake
    resolveInFlight = true;
    const inflightPromise = poller.triggerNow();
    assert.equal(pollCount, 5);
    poller.triggerNow();
    const finishFirst = resolveInFlight;
    resolveInFlight = null;
    finishFirst();
    await inflightPromise;
    assert.equal(pollCount, 6, 'triggerNow during inFlight must queue a pendingWake tick upon completion');
    poller.stop();

    const captured = [];
    domWin.location = {
      href: 'http://127.0.0.1:52000/?token=direct-tok-777&conversationId=conv-9',
      search: '?token=direct-tok-777&conversationId=conv-9',
    };
    domWin.fetch = async (url, init) => {
      captured.push({ url, init });
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    };
    vm.runInNewContext(AGY_CLIENT_JS, {
      window: domWin,
      document: domDoc,
      fetch: domWin.fetch,
      URLSearchParams,
      URL,
      setTimeout,
      clearTimeout,
    });
    await domWin.AgyShell.notifyAgent('hello from direct iframe');
    assert.equal(captured[0].init.headers['X-Sidecar-Token'], 'direct-tok-777');

    // KIT-04: notifyAgent awaits window.sidecar.getWorkspaceUris() and prefers it over stale window.sidecar.workspace
    domWin.sidecar = {
      conversationId: '_new',
      workspace: 'file:///stale-legacy-prop',
      getWorkspaceUris: async () => ['file:///workspace/from-bridge'],
    };
    await domWin.AgyShell.notifyAgent('hello from _new pane', '_new', 'Alert');
    const newBody = JSON.parse(captured[1].init.body);
    assert.equal(newBody.conversationId, '_new');
    assert.equal(newBody.workspace, 'file:///workspace/from-bridge');
    delete domWin.sidecar;

    const iframeUi = attachAgyUI(domWin);
    await iframeUi.apiCall('/api/mutate', { a: 1 });
    assert.equal(captured[2].init.headers['X-Sidecar-Token'], 'direct-tok-777');

    assert.equal(enforceSidecarToken({ headers: { 'X-Sidecar-Token': ['direct-tok-777'] } }, 'direct-tok-777'), true);
    assert.equal(enforceSidecarToken({ req: { url: '/page?token=direct-tok-777', headers: {} } }, 'direct-tok-777'), true);
    assert.equal(enforceSidecarToken({ req: { url: 'http://[invalid', headers: {} } }, 'direct-tok-777'), false);

    // Child iframe forwards Ctrl+Tab / Ctrl+Shift+Tab to window.parent when no local tab cycle handler is bound
    const forwardedToParent = [];
    domWin.parent = {
      postMessage(msg, targetOrigin) {
        forwardedToParent.push({ msg, targetOrigin });
      },
    };
    domWin.AgyShell.bindParentShortcutForwarder({ root: domDoc.documentElement });
    domDoc.documentElement.dispatchEvent(
      new domWin.KeyboardEvent('keydown', { key: 'Tab', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true })
    );
    assert.deepEqual(JSON.parse(JSON.stringify(forwardedToParent)), [
      { msg: { type: 'agy:shortcut-forwarded', dir: -1, repeat: false }, targetOrigin: '*' },
    ]);

    // KIT-12: In native Antigravity Aux Pane (top-level iframe on plugin://, window.parent === window.top),
    // tab-cycle chords must NOT stopPropagation so preload.js on window emits sidecar-key-event
    const nativeWindowBubbled = [];
    domWin.top = domWin.parent;
    domWin.location = {
      href: 'plugin://context-monitor-52000/?token=direct-tok-777',
      search: '?token=direct-tok-777',
      protocol: 'plugin:',
    };
    domWin.addEventListener('keydown', (e) => {
      nativeWindowBubbled.push({ key: e.key, defaultPrevented: e.defaultPrevented });
    });
    domDoc.documentElement.dispatchEvent(
      new domWin.KeyboardEvent('keydown', { key: 'Tab', ctrlKey: true, shiftKey: false, bubbles: true, cancelable: true })
    );
    assert.equal(forwardedToParent.length, 1, 'native Aux Pane must not intercept with agy:shortcut-forwarded');
    assert.deepEqual(nativeWindowBubbled, [{ key: 'Tab', defaultPrevented: false }]);

    // KIT-17 & 2.33.0 SDK: Host bridge wrappers on AgyShell (toggleAuxPane, toggleConversation { split }, addArtifactComment, requestCredentialRefresh)
    domWin.AgyShell.toggleAuxPane({ open: true });
    domWin.AgyShell.toggleConversation('conv-99', { split: true });
    domWin.AgyShell.addArtifactComment({ uri: 'file:///a.md', comment: 'nit', pageTitle: 'Doc' });
    assert.equal(domWin.AgyShell.requestCredentialRefresh(), true);
    assert.deepEqual(JSON.parse(JSON.stringify(forwardedToParent.slice(1))), [
      { msg: { type: 'toggle-aux-pane', payload: { open: true } }, targetOrigin: '*' },
      { msg: { type: 'toggle-conversation', payload: { conversationId: 'conv-99', split: true } }, targetOrigin: '*' },
      {
        msg: {
          type: 'add-artifact-comment',
          payload: { uri: 'file:///a.md', comment: 'nit', pageTitle: 'Doc' },
        },
        targetOrigin: '*',
      },
      { msg: { type: 'request-credential-refresh' }, targetOrigin: '*' },
    ]);
  });

  it('validates subpaths in sanitizeSyncSubpath, bridges urlSync/history without echo loops, and forwards 2.34.0 newConversation & toggleAuxPane fields', async () => {
    const { window: domWin, document: domDoc } = parseHTML('<!DOCTYPE html><html><body></body></html>');
    const posted = [];
    domWin.parent = {
      postMessage(msg, targetOrigin) {
        posted.push({ msg, targetOrigin });
      },
    };
    domWin.location = {
      href: 'http://127.0.0.1:52000/?urlSync=1&initSubpath=extensions%2Fdiscover',
      search: '?urlSync=1&initSubpath=extensions%2Fdiscover',
    };

    vm.runInNewContext(AGY_CLIENT_JS, {
      window: domWin,
      document: domDoc,
      URLSearchParams,
      URL,
      setTimeout,
      clearTimeout,
      fetch: (...args) => domWin.fetch(...args),
    });

    const { sanitizeSyncSubpath, createUrlSyncBridge, newConversation, toggleAuxPane } = domWin.AgyShell;
    assert.equal(typeof sanitizeSyncSubpath, 'function');
    assert.equal(typeof createUrlSyncBridge, 'function');
    assert.equal(typeof newConversation, 'function');

    // sanitizeSyncSubpath (WLc parity)
    assert.equal(sanitizeSyncSubpath('tab/agy-plugin-porter%2Fcockpit'), 'tab/agy-plugin-porter%2Fcockpit');
    assert.equal(sanitizeSyncSubpath('extensions/discover'), 'extensions/discover');
    assert.equal(sanitizeSyncSubpath('/terminal/'), 'terminal');
    assert.equal(sanitizeSyncSubpath(''), '');
    assert.equal(sanitizeSyncSubpath('/'), '');
    assert.equal(sanitizeSyncSubpath('extensions/~q=sort=popular&q=lint'), 'extensions/~q=sort=popular&q=lint');
    assert.equal(sanitizeSyncSubpath('x'.repeat(8192)), 'x'.repeat(8192));

    assert.equal(sanitizeSyncSubpath('../secret'), undefined);
    assert.equal(sanitizeSyncSubpath('tab/%2e%2e/x'), undefined);
    assert.equal(sanitizeSyncSubpath('tab/foo%2F..%2Fbar'), undefined);
    assert.equal(sanitizeSyncSubpath('tab/.'), undefined);
    assert.equal(sanitizeSyncSubpath('a//b'), undefined);
    assert.equal(sanitizeSyncSubpath('a?b=1'), undefined);
    assert.equal(sanitizeSyncSubpath('a#frag'), undefined);
    assert.equal(sanitizeSyncSubpath('a\\b'), undefined);
    assert.equal(sanitizeSyncSubpath('a\x00b'), undefined);
    assert.equal(sanitizeSyncSubpath('a\x7fb'), undefined);
    assert.equal(sanitizeSyncSubpath('tab/%5Cevil'), undefined);
    assert.equal(sanitizeSyncSubpath('tab/%E0%A4%A'), undefined);
    assert.equal(sanitizeSyncSubpath('~q=token=abc'), undefined);
    assert.equal(sanitizeSyncSubpath('~q=entrypoint=sidebar'), undefined);
    assert.equal(sanitizeSyncSubpath('~q=conversationId=c1'), undefined);
    assert.equal(sanitizeSyncSubpath('~q=urlSync=1'), undefined);
    assert.equal(sanitizeSyncSubpath('~q=initSubpath=foo'), undefined);
    assert.equal(sanitizeSyncSubpath('~q=tok%2565n=abc'), undefined);
    assert.equal(sanitizeSyncSubpath('%7Eq=token=abc'), undefined);
    assert.equal(sanitizeSyncSubpath('x'.repeat(8193)), undefined);
    assert.equal(sanitizeSyncSubpath(null), undefined);

    // createUrlSyncBridge when ?urlSync=1 is active
    const receivedSubpaths = [];
    let echoReturn = null;
    const bridge = createUrlSyncBridge({
      onSubpathChange(subpath) {
        receivedSubpaths.push(subpath);
        echoReturn = bridge.pushSubpath(subpath);
      },
    });
    assert.equal(bridge.enabled, true);
    assert.equal(bridge.getInitialSubpath(), 'extensions/discover');

    assert.equal(bridge.pushSubpath('/tab/agy-plugin-porter%2Fcockpit/'), true);
    assert.equal(bridge.pushSubpath('extensions/installed', { replace: true }), true);
    assert.equal(bridge.pushSubpath('../secret'), false);
    assert.equal(bridge.stepHistory(99), true);
    assert.equal(bridge.stepHistory(-99.8), true);
    assert.equal(bridge.stepHistory(0), false);
    assert.equal(bridge.stepHistory(0.4), false);
    assert.equal(bridge.stepHistory(NaN), false);

    assert.deepEqual(JSON.parse(JSON.stringify(posted)), [
      {
        msg: {
          type: 'sidecar-url-change',
          payload: { subpath: 'tab/agy-plugin-porter%2Fcockpit', replace: false },
        },
        targetOrigin: '*',
      },
      {
        msg: {
          type: 'sidecar-url-change',
          payload: { subpath: 'extensions/installed', replace: true },
        },
        targetOrigin: '*',
      },
      { msg: { type: 'sidecar-history-step', payload: { delta: 50 } }, targetOrigin: '*' },
      { msg: { type: 'sidecar-history-step', payload: { delta: -50 } }, targetOrigin: '*' },
    ]);

    posted.length = 0;
    const dispatchHostMsg = (data, source = domWin.parent) => {
      domWin.dispatchEvent(Object.assign(new domWin.Event('message'), { data, source }));
    };

    // Host-driven subpath change invokes callback, suppresses synchronous pushSubpath echo, and deduplicates repeats
    dispatchHostMsg({ type: 'host-url-change', payload: { subpath: '/settings/general/' } });
    assert.deepEqual(receivedSubpaths, ['settings/general']);
    assert.equal(echoReturn, false);
    assert.deepEqual(posted, [], 'onSubpathChange synchronous pushSubpath must not echo sidecar-url-change');

    dispatchHostMsg({ type: 'host-url-change', payload: { subpath: 'settings/general' } });
    assert.deepEqual(receivedSubpaths, ['settings/general'], 'duplicate consecutive subpath must be ignored');

    dispatchHostMsg({ type: 'host-url-change', payload: { subpath: 'spoofed/path' } }, { otherWindow: true });
    dispatchHostMsg({ type: 'host-url-change', payload: { subpath: 'null-source/path' } }, null);
    dispatchHostMsg({ type: 'host-url-change', payload: { subpath: '../secret' } });
    assert.deepEqual(receivedSubpaths, ['settings/general']);

    // Standalone top-level mode (window.parent === window) must also reject host-url-change
    const savedParent = domWin.parent;
    domWin.parent = domWin;
    try {
      dispatchHostMsg({ type: 'host-url-change', payload: { subpath: 'standalone/path' } }, domWin);
      assert.deepEqual(receivedSubpaths, ['settings/general']);
    } finally {
      domWin.parent = savedParent;
    }

    bridge.destroy();
    dispatchHostMsg({ type: 'host-url-change', payload: { subpath: 'after/destroy' } });
    assert.deepEqual(receivedSubpaths, ['settings/general']);
    assert.equal(bridge.pushSubpath('after/destroy'), false);
    assert.equal(bridge.stepHistory(1), false);
    assert.deepEqual(posted, []);

    // createUrlSyncBridge when urlSync=1 is absent
    domWin.location = {
      href: 'http://127.0.0.1:52000/?token=t1',
      search: '?token=t1',
    };
    const disabledBridge = createUrlSyncBridge();
    assert.equal(disabledBridge.enabled, false);
    assert.equal(disabledBridge.getInitialSubpath(), '');
    assert.equal(disabledBridge.pushSubpath('extensions/discover'), false);
    assert.equal(disabledBridge.stepHistory(-1), false);
    assert.deepEqual(posted, []);

    // newConversation & 2.34.0 toggleAuxPane fields
    assert.equal(newConversation(), true);
    assert.equal(
      toggleAuxPane({
        tabType: 'fileView',
        uri: 'file:///a.js',
        targetConversationId: 'c1',
        keepOpen: true,
        background: true,
      }),
      true
    );
    assert.deepEqual(JSON.parse(JSON.stringify(posted)), [
      { msg: { type: 'new-conversation' }, targetOrigin: '*' },
      {
        msg: {
          type: 'toggle-aux-pane',
          payload: {
            tabType: 'fileView',
            uri: 'file:///a.js',
            targetConversationId: 'c1',
            keepOpen: true,
            background: true,
          },
        },
        targetOrigin: '*',
      },
    ]);

    let delegatedNewConv = 0;
    let delegatedTitle = undefined;
    let delegatedComment = null;
    domWin.sidecar = {
      ui: {
        newConversation: () => { delegatedNewConv++; },
        setTabTitle: (t) => { delegatedTitle = t; },
        addArtifactComment: (c) => { delegatedComment = c; },
      },
    };
    assert.equal(newConversation(), true);
    assert.equal(delegatedNewConv, 1);
    assert.equal(posted.length, 2);

    // 2.38.0 setTabTitle & sidecarViewLink delegation + fallback postMessage
    assert.equal(domWin.AgyShell.setTabTitle('Custom View'), true);
    assert.equal(delegatedTitle, 'Custom View');
    assert.equal(domWin.AgyShell.setTabTitle(null), true);
    assert.equal(delegatedTitle, null);
    assert.equal(
      domWin.AgyShell.addArtifactComment({
        uri: 'file:///b.md',
        comment: 'see pane',
        selection: { content: 'pane text' },
        sidecarViewLink: 'sidecar://pane/1',
      }),
      true
    );
    assert.equal(delegatedComment.sidecarViewLink, 'sidecar://pane/1');

    delete domWin.sidecar;
    posted.length = 0;
    assert.equal(domWin.AgyShell.setTabTitle('Fallback Title'), true);
    assert.equal(domWin.AgyShell.setTabTitle(undefined), true);
    assert.equal(
      domWin.AgyShell.addArtifactComment({
        uri: 'file:///b.md',
        comment: 'fallback',
        selection: { content: 'fallback line' },
        pageTitle: 'B',
        sidecarViewLink: 'sidecar://pane/2',
      }),
      true
    );
    assert.deepEqual(JSON.parse(JSON.stringify(posted)), [
      { msg: { type: 'set-tab-title', payload: { title: 'Fallback Title' } }, targetOrigin: '*' },
      { msg: { type: 'set-tab-title', payload: { title: null } }, targetOrigin: '*' },
      {
        msg: {
          type: 'add-artifact-comment',
          payload: {
            uri: 'file:///b.md',
            comment: 'fallback',
            selection: { content: 'fallback line' },
            pageTitle: 'B',
            sidecarViewLink: 'sidecar://pane/2',
          },
        },
        targetOrigin: '*',
      },
    ]);

    // 2.38.0 SafeContentFrame blob: bootstrap globals (__ANTIGRAVITY_SIDECAR_CONFIG__ & __ANTIGRAVITY_SIDECAR_SEARCH__)
    delete domWin.__AGY_TOKEN__;
    domWin.__ANTIGRAVITY_SIDECAR_CONFIG__ = {
      token: 'blob-safe-tok-238',
      conversationId: 'conv-blob-238',
      remoteHost: true,
    };
    domWin.__ANTIGRAVITY_SIDECAR_SEARCH__ = '?workspace=file%3A%2F%2F%2Fws%2Fblob';
    assert.equal(domWin.AgyShell.getUiToken(), 'blob-safe-tok-238');
    let seenNotify = null;
    domWin.fetch = async (url, init) => {
      seenNotify = { url, headers: init.headers, body: JSON.parse(init.body) };
      return { ok: true, json: async () => ({ ok: true }) };
    };
    await domWin.AgyShell.notifyAgent('ping from blob');
    assert.equal(seenNotify.headers['X-Sidecar-Token'], 'blob-safe-tok-238');
    assert.equal(seenNotify.body.conversationId, 'conv-blob-238');
    assert.equal(seenNotify.body.workspace, 'file:///ws/blob');

    // createUrlSyncBridge & subscribeStateSyncEvents inside blob: SafeContentFrame
    const blobDoc = parseHTML('<!doctype html><html><body></body></html>');
    const blobWin = blobDoc.window;
    Object.defineProperty(blobWin, 'location', {
      value: {
        href: 'blob:https://abc.scf.usercontent.goog/550e8400-e29b-41d4-a716-446655440000',
        origin: 'https://abc.scf.usercontent.goog',
        protocol: 'blob:',
        search: '',
      },
      configurable: true,
    });
    blobWin.__ANTIGRAVITY_SIDECAR_CONFIG__ = {
      token: 'blob-sse-tok',
      conversationId: 'conv-blob-sse',
      remoteHost: false,
    };
    blobWin.__ANTIGRAVITY_SIDECAR_SEARCH__ = '?urlSync=1&initSubpath=extensions%2Fdiscover&host=hangar';
    const seenSseUrls = [];
    const seenCloseCalls = [];
    blobWin.EventSource = class {
      constructor(u) {
        seenSseUrls.push(u);
      }
      close() {}
    };
    blobWin.fetch = async (u, init) => {
      seenCloseCalls.push({ url: u, init });
      return { ok: true, json: async () => ({}) };
    };
    const throwingStorageCtx = {
      window: blobWin,
      document: blobWin.document,
      location: blobWin.location,
      URL,
      URLSearchParams,
      EventSource: blobWin.EventSource,
      fetch: blobWin.fetch,
      setTimeout,
      clearTimeout,
    };
    Object.defineProperty(throwingStorageCtx, 'sessionStorage', {
      get() {
        throw new Error('SecurityError: opaque sandboxed document');
      },
    });
    vm.runInNewContext(AGY_CLIENT_JS, throwingStorageCtx);
    Object.defineProperty(blobWin.document, 'readyState', { value: 'complete', configurable: true });
    const blobBridge = blobWin.AgyShell.createUrlSyncBridge();
    assert.equal(blobBridge.enabled, true);
    assert.equal(blobBridge.getInitialSubpath(), 'extensions/discover');
    const sub = blobWin.AgyShell.subscribeStateSyncEvents({
      url: './api/events',
      immediate: true,
      pauseWhenHidden: false,
      onStateEvent() {},
    });
    assert.equal(seenSseUrls.length, 1);
    assert.match(seenSseUrls[0], /^\.\/api\/events\?.*token=blob-sse-tok/);
    assert.match(seenSseUrls[0], /conversationId=conv-blob-sse/);
    sub.close();
    assert.equal(seenCloseCalls[0]?.url, './api/events/close');

    // 2.38.0 SafeContentFrame PatchedES (readyState === 2): falls back to ?format=json polling without POST /close,
    // and AgyUI.apiCall attaches X-Sidecar-Token from __ANTIGRAVITY_SIDECAR_CONFIG__
    const { StateSync } = await import('../lib/state-sync.mjs');
    const { resolveNodeLoaderArgs, buildDiagnosticPageHtml } = await import('../lib/launcher.mjs');
    const pollTmp = mkdtempSync(join(tmpdir(), 'kit-238-poll-'));
    try {
      const sync = new StateSync(pollTmp, null, {
        sidecarId: 'notes',
        uiAuthToken: 'blob-sse-tok',
        initialState: { items: ['polled-238'] },
      });
      const jsonOut = sync.handleEvents(
        { format: 'json', token: 'blob-sse-tok' },
        { query: { format: 'json', token: 'blob-sse-tok' }, headers: {} }
      );
      assert.deepEqual(jsonOut.state, { items: ['polled-238'] });

      let closeHits = 0;
      let polledState = null;
      blobWin.EventSource = function PatchedES() {
        return { readyState: 2, close() {}, addEventListener() {} };
      };
      blobWin.fetch = async (u, init) => {
        if (String(u).includes('/close')) closeHits++;
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json; charset=utf-8' },
          json: async () => ({ ...jsonOut, headersEcho: init?.headers }),
        };
      };
      throwingStorageCtx.EventSource = blobWin.EventSource;
      throwingStorageCtx.fetch = blobWin.fetch;
      vm.runInNewContext(AGY_CLIENT_JS, throwingStorageCtx);
      vm.runInNewContext(buildAgyUiJs('all'), throwingStorageCtx);

      const subPatched = blobWin.AgyShell.subscribeStateSyncEvents({
        url: './api/events',
        immediate: true,
        pauseWhenHidden: false,
        onStateEvent: (st) => {
          polledState = st;
        },
      });
      await new Promise((r) => setTimeout(r, 25));
      subPatched.close();
      assert.equal(closeHits, 0);
      assert.deepEqual(polledState, { items: ['polled-238'] });

      const apiRes = await blobWin.AgyUI.apiCall('/api/ping', { ok: 1 });
      assert.equal(apiRes.headersEcho?.['X-Sidecar-Token'], 'blob-sse-tok');

      mkdirSync(join(pollTmp, 'lib', 'node_modules', 'sidecar_sdk'), { recursive: true });
      writeFileSync(join(pollTmp, 'lib', 'node_modules', 'sidecar_sdk', 'register_loader.js'), '// loader\n');
      const loaderArgs = resolveNodeLoaderArgs([], { env: { ANTIGRAVITY_SIDECAR_APP_DATA_DIR: pollTmp } });
      assert.ok(loaderArgs.some((a) => a.includes('sidecar_sdk')));
      assert.match(buildDiagnosticPageHtml('not-installed', { title: 'Notes' }), /__ANTIGRAVITY_SIDECAR_CONFIG__/);
    } finally {
      rmSync(pollTmp, { recursive: true, force: true });
    }
  });

  it('VF-06, VF-10, VF-28: visibility watcher rejects null source, JSON polling sends X-Sidecar-Background-Poll, preserves #fragment, delivers mutated version:1 state + disconnect reset + 500 backoff, and AgyUI.apiCall falls back to tokenized <script> tags', async () => {
    const { window: win } = parseHTML(
      '<!doctype html><html><head><script src="/ui.js?token=script-tag-tok-28&v=1"></script></head><body></body></html>'
    );
    delete win.__ANTIGRAVITY_SIDECAR_CONFIG__;
    delete win.__ANTIGRAVITY_SIDECAR_SEARCH__;
    delete win.__AGY_TOKEN__;
    delete win.AgyShell;
    Object.defineProperty(win, 'location', {
      value: {
        href: 'blob:https://abc.scf.usercontent.goog/9999',
        protocol: 'blob:',
        search: '',
      },
      configurable: true,
    });

    try {
      // VF-28: AgyUI.apiCall without AgyShell or bootstrap config discovers token from <script src="...?token=...">
      const apiFetches = [];
      win.fetch = async (u, init) => {
        apiFetches.push({ url: u, init });
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      };
      const standaloneUi = attachAgyUI(win);
      await standaloneUi.apiCall('/api/ping', { hello: 1 });
      assert.equal(apiFetches[0]?.init?.headers?.['X-Sidecar-Token'], 'script-tag-tok-28');

      // Also test AgyUI.apiCall normalizing bare __ANTIGRAVITY_SIDECAR_SEARCH__ without leading '?'
      delete win.__AGY_TOKEN__;
      win.__ANTIGRAVITY_SIDECAR_SEARCH__ = 'token=bare-search-tok-28';
      await standaloneUi.apiCall('/api/ping', { hello: 2 });
      assert.equal(apiFetches[1]?.init?.headers?.['X-Sidecar-Token'], 'bare-search-tok-28');
    } finally {
      delete win.__ANTIGRAVITY_SIDECAR_CONFIG__;
      delete win.__ANTIGRAVITY_SIDECAR_SEARCH__;
      delete win.__AGY_TOKEN__;
    }

    // VF-06 & VF-10: subscribeStateSyncEvents in PatchedES polling mode
    const winListeners = {};
    const timers = new Map();
    let nextId = 1;
    const parentWin = {};
    const pollWin = {
      parent: parentWin,
      document: {
        readyState: 'complete',
        hidden: false,
        documentElement: { dataset: {}, style: {} },
        addEventListener() {},
        removeEventListener() {},
      },
      location: {
        href: 'blob:https://abc.scf.usercontent.goog/8888',
        protocol: 'blob:',
        search: '',
      },
      __ANTIGRAVITY_SIDECAR_CONFIG__: { token: 'poll-tok-10', conversationId: 'conv-p10' },
      EventSource: function PatchedES() {
        return { readyState: 2, close() {}, addEventListener() {} };
      },
      addEventListener(ev, fn) {
        (winListeners[ev] = winListeners[ev] || []).push(fn);
      },
      removeEventListener(ev, fn) {
        winListeners[ev] = (winListeners[ev] || []).filter((f) => f !== fn);
      },
    };

    const pollCalls = [];
    let currentPayload = { ok: true, version: 1, state: { note: 'first-v1' } };
    let nextStatus = 200;
    pollWin.fetch = async (u, init) => {
      pollCalls.push({ url: u, headers: init?.headers || {} });
      if (nextStatus !== 200) {
        return {
          ok: false,
          status: nextStatus,
          headers: { get: () => 'application/json' },
          json: async () => ({ error: 'fail' }),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => currentPayload,
      };
    };

    vm.runInNewContext(AGY_CLIENT_JS, {
      window: pollWin,
      document: pollWin.document,
      location: pollWin.location,
      EventSource: pollWin.EventSource,
      fetch: pollWin.fetch,
      URL,
      URLSearchParams,
      setTimeout(fn, ms) {
        const id = nextId++;
        timers.set(id, { fn, ms });
        return id;
      },
      clearTimeout(id) {
        timers.delete(id);
      },
    });

    const flushMicrotasks = () => new Promise((r) => setImmediate(r));
    const runNextTimer = async () => {
      const firstEntry = timers.entries().next().value;
      assert.ok(firstEntry, 'expected a scheduled poll timer');
      const [id, { fn, ms }] = firstEntry;
      timers.delete(id);
      fn();
      await flushMicrotasks();
      return ms;
    };

    const states = [];
    const sub = pollWin.AgyShell.subscribeStateSyncEvents({
      url: './api/events#stream',
      immediate: true,
      pollIntervalMs: 1500,
      onStateEvent: (st, ver) => states.push({ st, ver }),
    });
    try {
      await flushMicrotasks();

      // 1. Query inserted BEFORE #stream fragment and X-Sidecar-Background-Poll: 1 header sent
      assert.equal(pollCalls.length, 1);
      assert.match(pollCalls[0].url, /^\.\/api\/events\?[^#]*format=json[^#]*#stream$/);
      assert.equal(pollCalls[0].headers['X-Sidecar-Background-Poll'], '1');
      assert.deepEqual(JSON.parse(JSON.stringify(states)), [{ st: { note: 'first-v1' }, ver: 1 }]);

      // VF-06: sidecar-visibility message with source: null MUST NOT hide the watcher
      for (const fn of winListeners.message || []) {
        fn({ source: null, data: { type: 'sidecar-visibility', payload: { visible: false } } });
      }
      assert.equal(sub.isVisible(), true, 'null source must not flip hostVisible to false');

      // 2. Server restarts or evicts entry and reloads new disk state still at version: 1 -> delivered via lastPollJson check!
      currentPayload = { ok: true, version: 1, state: { note: 'reloaded-v1-changed' } };
      const normalDelay = await runNextTimer();
      assert.equal(normalDelay, 1500);
      assert.deepEqual(JSON.parse(JSON.stringify(states)), [
        { st: { note: 'first-v1' }, ver: 1 },
        { st: { note: 'reloaded-v1-changed' }, ver: 1 },
      ]);

      // 3. Hiding and re-showing calls disconnect(), resetting lastPollKey & lastPollJson so current state re-emits on wake
      for (const fn of winListeners.message || []) {
        fn({ source: parentWin, data: { type: 'sidecar-visibility', payload: { visible: false } } });
      }
      assert.equal(sub.isVisible(), false);
      for (const fn of winListeners.message || []) {
        fn({ source: parentWin, data: { type: 'sidecar-visibility', payload: { visible: true } } });
      }
      await flushMicrotasks();
      assert.equal(states.length, 3, 'reconnect after disconnect() must re-emit current snapshot');

      // 4. HTTP 500 applies exponential backoff (1000ms -> 2000ms) and resets to pollIntervalMs (1500ms) on recovery
      nextStatus = 500;
      await runNextTimer(); // triggers first 500 -> schedules 1000ms backoff
      const firstBackoff = [...timers.values()][0]?.ms;
      assert.equal(firstBackoff, 1000);
      await runNextTimer(); // triggers second 500 -> schedules 2000ms backoff
      const secondBackoff = [...timers.values()][0]?.ms;
      assert.equal(secondBackoff, 2000);

      nextStatus = 200;
      await runNextTimer(); // succeeds -> schedules normal 1500ms interval
      assert.equal([...timers.values()][0]?.ms, 1500);
    } finally {
      sub.close();
    }
  });

  it('handles bare-VM contexts without setTimeout, missing EventSource, and synchronously throwing EventSource with permanent polling fallback', async () => {
    const flushMicrotasks = () => new Promise((r) => setImmediate(r));

    // 1. Bare VM without global/window setTimeout connects synchronously on boot and survives throwing EventSource without ReferenceError
    let bareConstructCalls = 0;
    let bareShouldThrow = true;
    const bareListeners = new Map();
    const bareParent = {};
    const bareDoc = {
      readyState: 'complete',
      hidden: false,
      addEventListener() {},
      removeEventListener() {},
    };
    const bareWin = {
      parent: bareParent,
      document: bareDoc,
      location: { href: 'http://127.0.0.1:52000/?token=bare-tok', search: '?token=bare-tok' },
      addEventListener(type, fn) {
        if (!bareListeners.has(type)) bareListeners.set(type, new Set());
        bareListeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        bareListeners.get(type)?.delete(fn);
      },
      EventSource: function BareES() {
        bareConstructCalls++;
        if (bareShouldThrow) throw new Error('SafeContentFrame blocked EventSource');
        this.readyState = 1;
        this.close = () => {};
        this.addEventListener = () => {};
      },
    };
    const bareCtx = vm.createContext({
      window: bareWin,
      document: bareDoc,
      EventSource: bareWin.EventSource,
      URL,
      URLSearchParams,
    });
    vm.runInContext(AGY_CLIENT_JS, bareCtx);

    const threwSub = bareWin.AgyShell.subscribeStateSyncEvents({ onStateEvent() {} });
    assert.equal(bareConstructCalls, 1, 'bare VM without setTimeout must connect synchronously even without immediate: true');
    for (const fn of [...(bareListeners.get('message') || [])]) {
      fn({ source: bareParent, data: { type: 'sidecar-visibility', payload: { visible: false } } });
      fn({ source: bareParent, data: { type: 'sidecar-visibility', payload: { visible: true } } });
    }
    assert.equal(
      bareConstructCalls,
      1,
      'synchronously throwing EventSource must permanently switch to pollingMode and never re-invoke new EventSource on visibility toggle'
    );
    threwSub.close();

    bareShouldThrow = false;
    const okSub = bareWin.AgyShell.subscribeStateSyncEvents({ onStateEvent() {} });
    assert.equal(bareConstructCalls, 2);
    okSub.close();

    // 2. Missing EventSource (typeof EventSource !== 'function') and throwing EventSource both poll ?format=json via doFetch
    for (const mode of ['missing', 'throw']) {
      const pollUrls = [];
      const delivered = [];
      let esCalls = 0;
      const msgHandlers = new Set();
      const pWin = {};
      const timers = [];
      const doc = { readyState: 'complete', hidden: false, addEventListener() {}, removeEventListener() {} };
      const win = {
        parent: pWin,
        document: doc,
        __ANTIGRAVITY_SIDECAR_CONFIG__: { token: 'poll-tok-238', conversationId: 'conv-poll-238' },
        location: { href: 'blob:https://scf.usercontent.goog/1234', protocol: 'blob:', search: '' },
        addEventListener(type, fn) {
          if (type === 'message') msgHandlers.add(fn);
        },
        removeEventListener(type, fn) {
          if (type === 'message') msgHandlers.delete(fn);
        },
        EventSource:
          mode === 'missing'
            ? undefined
            : function ThrowingES() {
                esCalls++;
                throw new Error('EventSource constructor threw');
              },
        fetch: async (u) => {
          pollUrls.push(String(u));
          return {
            ok: true,
            status: 200,
            headers: { get: () => 'application/json' },
            json: async () => ({ state: { mode, ok: true }, version: 1 }),
          };
        },
      };
      const ctx = vm.createContext({
        window: win,
        document: doc,
        EventSource: win.EventSource,
        fetch: win.fetch,
        URL,
        URLSearchParams,
        setTimeout: (fn, ms) => {
          const handle = {
            id: timers.length + 1,
            unrefCalled: false,
            unref() {
              this.unrefCalled = true;
            },
          };
          timers.push({ fn, ms, handle });
          return handle;
        },
        clearTimeout() {},
      });
      vm.runInContext(AGY_CLIENT_JS, ctx);
      const subMode = win.AgyShell.subscribeStateSyncEvents({
        url: './api/events',
        immediate: true,
        onStateEvent: (st, ver) => delivered.push({ st, ver }),
      });
      await flushMicrotasks();
      assert.equal(pollUrls.length, 1, `expected JSON poll in mode=${mode}`);
      assert.match(pollUrls[0], /format=json/);
      assert.deepEqual(delivered, [{ st: { mode, ok: true }, ver: 1 }]);
      assert.equal(timers[0]?.handle?.unrefCalled, true, 'background poll timer must unref Node Timeout handles so Linkedom tests exit cleanly');
      if (mode === 'throw') {
        assert.equal(esCalls, 1);
        for (const fn of [...msgHandlers]) {
          fn({ source: pWin, data: { type: 'sidecar-visibility', payload: { visible: false } } });
          fn({ source: pWin, data: { type: 'sidecar-visibility', payload: { visible: true } } });
        }
        await flushMicrotasks();
        assert.equal(esCalls, 1, 'must stay in pollingMode across visibility toggles');
        assert.equal(pollUrls.length, 2, 'must resume JSON polling when visible again');
      }
      subMode.close();
    }
  });

  it('2.39.0 AgyShell bridge: closeConversation, addArtifactComment { id, fallbackConversationId }, replaceArtifactComment, and onArtifactCommentRemoved', () => {
    const { window: domWin, document: domDoc } = parseHTML('<!DOCTYPE html><html><body></body></html>');
    const posted = [];
    const msgListeners = new Set();
    const parentWin = {
      postMessage(msg, targetOrigin) {
        posted.push({ msg, targetOrigin });
      },
    };
    domWin.parent = parentWin;
    const origAdd = domWin.addEventListener.bind(domWin);
    const origRemove = domWin.removeEventListener.bind(domWin);
    domWin.addEventListener = (type, fn, opts) => {
      if (type === 'message') msgListeners.add(fn);
      return origAdd(type, fn, opts);
    };
    domWin.removeEventListener = (type, fn, opts) => {
      if (type === 'message') msgListeners.delete(fn);
      return origRemove(type, fn, opts);
    };
    vm.runInNewContext(AGY_CLIENT_JS, {
      window: domWin,
      document: domDoc,
      URLSearchParams,
      URL,
      setTimeout,
      clearTimeout,
    });

    assert.equal(domWin.AgyShell.closeConversation(), true);
    assert.equal(
      domWin.AgyShell.addArtifactComment({
        id: 'notes:1',
        uri: 'file:///pad.md',
        comment: 'draft',
        selection: { content: 'line 1', startLine: 1, endLine: 1 },
        pageTitle: 'Pad',
        sidecarViewLink: 'sidecar://notes/pad',
        fallbackConversationId: 'conv-fallback-1',
      }),
      true
    );
    assert.equal(
      domWin.AgyShell.replaceArtifactComment({
        id: 'notes:1',
        uri: 'file:///pad.md',
        comment: 'updated draft',
        selection: { content: 'line 1', startLine: 1, endLine: 1 },
        pageTitle: 'Pad',
      }),
      true
    );

    const removed = [];
    const unsub = domWin.AgyShell.onArtifactCommentRemoved((id) => removed.push(id));
    for (const fn of [...msgListeners]) {
      fn({ source: {}, data: { type: 'artifact-comment-removed', payload: { id: 'spoofed' } } });
      fn({ source: parentWin, data: { type: 'artifact-comment-removed', payload: { id: 'notes:1' } } });
    }
    unsub();
    for (const fn of [...msgListeners]) {
      fn({ source: parentWin, data: { type: 'artifact-comment-removed', payload: { id: 'notes:2' } } });
    }

    assert.deepEqual(removed, ['notes:1']);
    assert.deepEqual(JSON.parse(JSON.stringify(posted)), [
      { msg: { type: 'close-conversation' }, targetOrigin: '*' },
      {
        msg: {
          type: 'add-artifact-comment',
          payload: {
            id: 'notes:1',
            uri: 'file:///pad.md',
            comment: 'draft',
            selection: { content: 'line 1', startLine: 1, endLine: 1 },
            pageTitle: 'Pad',
            sidecarViewLink: 'sidecar://notes/pad',
            fallbackConversationId: 'conv-fallback-1',
          },
        },
        targetOrigin: '*',
      },
      {
        msg: {
          type: 'replace-artifact-comment',
          payload: {
            id: 'notes:1',
            uri: 'file:///pad.md',
            comment: 'updated draft',
            selection: { content: 'line 1', startLine: 1, endLine: 1 },
            pageTitle: 'Pad',
          },
        },
        targetOrigin: '*',
      },
    ]);
  });
});
