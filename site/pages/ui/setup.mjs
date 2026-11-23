export default {
  id: 'ui-setup',
  route: '/ui/setup/',
  section: 'UI Foundations',
  title: 'UI Route & Asset Setup',
  description:
    'Wire `/compiled_tailwind.css`, `/shell.css`, `/shell.js`, `/ui.css`, `/ui.js`, and per-module routes into `SidecarApp` or `StandaloneSidecarApp`.',
  uiModules: ['core', 'tabs', 'tab-drag', 'layout', 'overlays', 'controls', 'surfaces'],
  subpaths: ['./server', './ui', './shell'],
  coveredBrowserGlobals: {
    AgyUI: ['enabledModules'],
  },
  sections: [
    {
      id: 'one-call-server-wiring',
      heading: 'Server Route Registration (`setupSidecarServer` & `registerUiRoutes`)',
      blocks: [
        {
          type: 'p',
          text: '`setupSidecarServer(app, options)` automatically registers `/compiled_tailwind.css` (host CSS wrapped in `@layer agy-host`), `/shell.css`, `/shell.js`, `/ui.css`, `/ui.js`, and individual `/ui/<module>.(css|js)` routes. Pass `uiModules` to ship only the `AgyUI` modules your sidecar uses (`core` is always included automatically):',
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
  stateSyncOptions: { sidecarId: 'my-sidecar' },
});

await app.run();`,
        },
        {
          type: 'p',
          text: 'At runtime in the browser, `window.AgyUI.enabledModules` exposes the frozen list of loaded module names (for example `["core", "controls", "surfaces", "overlays"]`).',
        },
      ],
    },
    {
      id: 'html-load-order',
      heading: 'Recommended `ui/index.html` Load Order',
      blocks: [
        {
          type: 'p',
          text: 'Load `/preload.js` first so `window.sidecar` and host `theme-change` listeners attach immediately, followed by stylesheets and `defer` scripts for `/shell.js` and `/ui.js`:',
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
  <title>My Sidecar</title>
  <script src="/preload.js"></script>
  <link rel="stylesheet" href="/compiled_tailwind.css" />
  <link rel="stylesheet" href="/shell.css" />
  <link rel="stylesheet" href="/ui.css" />
  <link rel="stylesheet" href="/styles.css" />
  <script defer src="/shell.js"></script>
  <script defer src="/ui.js"></script>
</head>
<body data-newux-theme="onyx">
  <main id="app"></main>
  <script type="module" src="/app.js"></script>
</body>
</html>`,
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
        ['core', '/ui/core.css, /ui/core.js', '31 SVG icons, `AgyUI.html` tagged JSX, `el`/`h`, `escHtml`, `apiCall`, `:not(:defined)` guard, `enabledModules`'],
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
