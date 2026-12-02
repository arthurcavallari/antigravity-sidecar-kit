export default {
  id: 'ui-setup',
  route: '/ui/setup/',
  section: 'UI System',
  title: 'UI Route & Asset Setup',
  description:
    'Serve the host stylesheet, shell runtime and `AgyUI` bundles from a sidecar server and load them in `ui/index.html` (`setupSidecarServer`).',
  uiModules: ['core', 'tabs', 'tab-drag', 'layout', 'overlays', 'controls', 'surfaces'],
  subpaths: ['./server', './ui', './shell'],
  coveredBrowserGlobals: {
    AgyUI: ['enabledModules'],
  },
  sections: [
    {
      id: 'server-route-registration',
      heading: 'Server Route Registration (`setupSidecarServer` & `registerUiRoutes`)',
      blocks: [
        {
          type: 'p',
          text: '`setupSidecarServer(app, options)` registers `/compiled_tailwind.css` (host CSS wrapped in `@layer agy-host`, also served as `/agy.css`), `/shell.css`, `/shell.js`, `/ui.css`, `/ui.js`, and individual `/ui/<module>.(css|js)` routes. Pass `uiModules` to ship only the `AgyUI` modules your sidecar uses (`core` is always included). It serves only the files you list in `assets`, from `uiDir`:',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'server.mjs',
          code: `import { fileURLToPath } from 'node:url';
import { createSidecarApp, setupSidecarServer } from 'antigravity-sidecar-kit/server';

const app = createSidecarApp();
setupSidecarServer(app, {
  uiDir: fileURLToPath(new URL('./ui', import.meta.url)),
  uiModules: ['core', 'controls', 'surfaces', 'overlays'], // or 'all' (default)
  // List every static file in ui/ that index.html loads:
  assets: {
    '/': ['index.html', 'text/html; charset=utf-8'],
    '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
    '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  },
  stateSyncOptions: { sidecarId: 'my-sidecar' },
});

await app.run();`,
        },
        {
          type: 'callout',
          variant: 'info',
          title: 'Trimming AgyUI vs. Bringing Custom CSS',
          text: 'Pass `uiModules: [...]` to trim unused `AgyUI` widgets, or pass `registerUi: false` when you only want `--agy-*` tokens and `window.AgyShell` without loading `/ui.css` or `/ui.js`.',
        },
        {
          type: 'p',
          text: '`stateSyncOptions` also registers the state-sync routes (`/api/events`, `/api/events/close`, `/api/mutate`, `/api/notify`, `/mcp`); see State Sync. `registerUiRoutes(app, { modules })` registers only the `/ui.css`, `/ui.js` and `/ui/<module>.*` routes. `setupSidecarServer` calls it for you, so call it yourself only if you set `registerUi: false` or wire routes without `setupSidecarServer`. A request such as `/ui.js?modules=core,tabs` overrides `uiModules` for that request.',
        },
        {
          type: 'p',
          text: 'The `/compiled_tailwind.css` stylesheet is fetched from the Antigravity Language Server at `ANTIGRAVITY_LS_ADDRESS`. In a standalone browser (no Language Server) the route returns an empty stylesheet, and `/shell.css` falls back to its built-in light/dark palette.',
        },
        {
          type: 'p',
          text: 'At runtime in the browser, `window.AgyUI.enabledModules` holds the array of module names compiled into `/ui.js` (for example `["core", "controls", "surfaces", "overlays"]`). Treat it as read-only.',
        },
      ],
    },
    {
      id: 'choosing-modules',
      heading: 'Choosing Modules',
      blocks: [
        {
          type: 'p',
          text: 'Each component page lists the UI modules it needs. Pass the union of those lists as `uiModules`, or omit `uiModules` to serve all seven. `core` is always added.',
        },
        {
          type: 'p',
          text: 'The `/ui/<module>.css|js` routes exist for all seven modules regardless of `uiModules`. They serve the raw module without the `enabledModules` stamp. Load `/ui/core.js` before any other module file. Prefer `/ui.js`, which bundles the selected modules in the correct order.',
        },
      ],
    },
    {
      id: 'html-load-order',
      heading: 'Recommended `ui/index.html` Load Order',
      blocks: [
        {
          type: 'p',
          text: 'Load `/preload.js` first so `window.sidecar` and host `theme-change` listeners attach immediately. Then load the stylesheets, `/shell.js` without `defer` (it re-applies the cached host theme when it runs, so a deferred load can paint first), and `/ui.js`. Every `/styles.css` or `/app.js` URL must appear in the `assets` map above:',
        },
        {
          type: 'code',
          lang: 'html',
          label: 'ui/index.html',
          code: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <title>My Sidecar</title>
  <script src="/preload.js"></script>
  <link rel="stylesheet" href="/compiled_tailwind.css" />
  <link rel="stylesheet" href="/shell.css" />
  <link rel="stylesheet" href="/ui.css" />
  <link rel="stylesheet" href="/styles.css" />
  <script src="/shell.js"></script>
  <script defer src="/ui.js"></script>
</head>
<body>
  <main id="app"></main>
  <script type="module" src="/app.js"></script>
</body>
</html>`,
        },
      ],
    },
    {
      id: 'standalone-shell-only',
      heading: 'Using the UI System Without `AgyUI` Components',
      blocks: [
        {
          type: 'p',
          text: 'If your sidecar uses custom CSS or another component library and only needs Antigravity theme tokens (`--agy-*`, `--text-*`), host `postMessage` sync, URL/visibility helpers, and sandboxed downloads (`window.AgyShell`), pass `registerUi: false` to `setupSidecarServer()` and omit `/ui.css` and `/ui.js`:',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'server.mjs (shell-only)',
          code: `import { fileURLToPath } from 'node:url';
import { createSidecarApp, setupSidecarServer } from 'antigravity-sidecar-kit/server';

const app = createSidecarApp();
setupSidecarServer(app, {
  uiDir: fileURLToPath(new URL('./ui', import.meta.url)),
  registerUi: false,
  assets: {
    '/': ['index.html', 'text/html; charset=utf-8'],
    '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
    '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  },
});

await app.run();`,
        },
        {
          type: 'code',
          lang: 'html',
          label: 'ui/index.html (shell-only)',
          code: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <title>Custom-Styled Sidecar</title>
  <script src="/preload.js"></script>
  <link rel="stylesheet" href="/compiled_tailwind.css" />
  <link rel="stylesheet" href="/shell.css" />
  <link rel="stylesheet" href="/styles.css" />
  <script src="/shell.js"></script>
</head>
<body>
  <main id="app"></main>
  <script type="module" src="/app.js"></script>
</body>
</html>`,
        },
      ],
    },
    {
      id: 'running-outside-antigravity',
      heading: 'Running Outside Antigravity',
      blocks: [
        {
          type: 'p',
          text: '`node server.mjs` without the Antigravity host binds a random loopback port. Log `app.port` after `await app.run()` and open `http://127.0.0.1:<port>/`. Set `ANTIGRAVITY_SIDECAR_WEB_PORT` to pin the port.',
        },
        {
          type: 'list',
          items: [
            'With no `ANTIGRAVITY_SIDECAR_UI_TOKEN`, API routes are not token-checked.',
            '`/compiled_tailwind.css` is empty, so `/shell.css` falls back to its built-in light/dark palette.',
            '`/preload.js` serves the kit fallback `window.sidecar` bridge (`FALLBACK_PRELOAD_JS`).',
            'Language Server calls (`callLsRpc`, `getTrajectorySummaries`, `resolveSidecarConfig`) throw because `ANTIGRAVITY_LS_ADDRESS` and `ANTIGRAVITY_CSRF_TOKEN` are unset.',
            '`exitWithLanguageServer` does nothing.',
          ],
        },
      ],
    },
    {
      id: 'choosing-an-api',
      heading: 'Choosing an API',
      blocks: [
        {
          type: 'p',
          text: 'Only five Custom Elements exist. Everything else is a CSS class or an imperative helper, and the component pages label their snippets accordingly.',
        },
        {
          type: 'table',
          columns: ['Need', 'Use', 'Notes'],
          rows: [
            ['Stateful widget (tabs, segmented control, switch, split divider)', '`<agy-tab-strip>`, `<agy-tab>`, `<agy-toggle-group>`, `<agy-switch>`, `<agy-split-sash>`', 'Upgraded when connected. Set object data through properties (`.tabs`, `.items`, `.tab`). Listen for `CustomEvent`s.'],
            ['Static styling', 'CSS classes (`.agy-btn`, `.agy-card`, `.agy-badge`, `.agy-banner`, `.agy-modal`)', 'No behavior. Wire events yourself.'],
            ['Transient UI (toast, context menu, download dialog)', '`AgyUI.showToast()`, `AgyUI.openContextMenu()`, `AgyUI.openDownloadModal()`', 'Each call creates and returns the DOM node.'],
            ['Markup strings for `innerHTML`', '`AgyUI.renderField()`, `AgyUI.renderSwitch()`, `AgyUI.renderEmptyState()`', 'Return strings with no listeners. The `attrs` and `actionHtml` arguments are not escaped.'],
            ['Building DOM from data', '`AgyUI.html`', 'Returns an `Element` or `DocumentFragment`. Can contain any of the above.'],
          ],
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'ui-modules-overview',
      heading: 'AgyUI Module Breakdown',
      columns: ['Module', 'Per-Module Routes', 'Provided Primitives'],
      rows: [
        ['core', '/ui/core.css, /ui/core.js', '31 SVG icons, `AgyUI.html` templates, `el`/`h`, `escHtml`, `apiCall`, `:not(:defined)` guard, `enabledModules`'],
        ['tabs', '/ui/tabs.css, /ui/tabs.js', '`<agy-tab-strip>`, `<agy-tab>`, `<agy-toggle-group>`, `.agy-tab-strip-sub`, inline rename, overflow menu'],
        ['tab-drag', '/ui/tab-drag.css, /ui/tab-drag.js', 'Pointer drag-to-reorder (`bindTabDragController`, `measureStrip`, `.agy-tab-drag-ghost`)'],
        ['layout', '/ui/layout.css, /ui/layout.js', '`.agy-chrome-bar`, `.agy-toolbar`, `<agy-split-sash>`, `bindSplitResize`'],
        ['overlays', '/ui/overlays.css, /ui/overlays.js', '`openContextMenu`, `showToast`, `openDownloadModal` (`.agy-modal`), `.agy-banner`, `.agy-consent-bar`'],
        ['controls', '/ui/controls.css, /ui/controls.js', '`.agy-btn`, `.agy-icon-btn`, `<agy-switch>`, `.agy-search-box`, `.agy-select`, `renderField`'],
        ['surfaces', '/ui/surfaces.css, /ui/surfaces.js', '`.agy-card`, `.agy-badge`, `.agy-status-dot`, `.agy-count-pill`, `renderEmptyState`'],
      ],
    },
  ],
};
