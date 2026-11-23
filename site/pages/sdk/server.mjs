export default {
  id: 'sdk-server',
  route: '/sdk/server/',
  section: 'Backend & Plugin SDK',
  title: 'HTTP Server & Asset Routes (`./server`)',
  description:
    'Host-free `StandaloneSidecarApp` (`createSidecarApp`), symlink-safe static asset serving with `?token=` rewriting, UI/shell route factories, and one-call `setupSidecarServer`.',
  subpaths: ['./server'],
  coveredExports: {
    './server': [
      'createSidecarApp',
      'StandaloneSidecarApp',
      'setupSidecarServer',
      'registerUiRoutes',
      'createAssetHandler',
      'createAgyCssHandler',
      'createShellCssHandler',
      'createShellClientHandler',
      'createUiCssHandler',
      'createUiJsHandler',
      'enforceSidecarToken',
      'getCurrentRequestContext',
      'resolvePreloadJs',
      'FALLBACK_PRELOAD_JS',
      'FallbackResponse',
    ],
  },
  sections: [
    {
      id: 'standalone-and-hosted-parity',
      heading: 'Unified Hosted & Standalone Server (`createSidecarApp`)',
      blocks: [
        {
          type: 'p',
          text: '`createSidecarApp()` returns an instance of `StandaloneSidecarApp` that implements the exact `sidecar_sdk` `SidecarApp` interface (`app.page()`, `app.api()`, `app.run()`, `app.close()`) without crashing when `ANTIGRAVITY_SIDECAR_WEB_PORT` or `ANTIGRAVITY_LS_ADDRESS` are unset, while enforcing `X-Sidecar-Token` on all `app.api()` routes (including `GET`), `413` body limits, and `403` non-loopback `Origin` rejection.',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'server.mjs',
          code: `import { fileURLToPath } from 'node:url';
import { createSidecarApp, setupSidecarServer } from 'antigravity-sidecar-kit/server';

const app = createSidecarApp({ bodyLimitBytes: 2 * 1024 * 1024 });
const { sync } = setupSidecarServer(app, {
  uiDir: fileURLToPath(new URL('./ui', import.meta.url)),
  uiModules: ['core', 'tabs', 'controls', 'surfaces'],
  stateSyncOptions: { sidecarId: 'my-sidecar' },
});

app.api('/api/ping', async () => ({ ok: true, ts: Date.now() }), 'POST');
await app.run();`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'server-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/server`)',
      columns: ['Symbol', 'Signature / Type', 'Description'],
      rows: [
        ['createSidecarApp', 'createSidecarApp(opts?) -> StandaloneSidecarApp', 'Factory creating a loopback-hardened `StandaloneSidecarApp` compatible with Antigravity, local dev, and `node --test`.'],
        ['StandaloneSidecarApp', 'class StandaloneSidecarApp', 'HTTP server class supporting `.page()`, `.api()`, `.run()`, `.close()`, async `/_sidecar/*` `agentapi` proxy, and `AsyncLocalStorage` request context.'],
        ['setupSidecarServer', 'setupSidecarServer(app, opts?) -> { app, sync }', 'Registers `/compiled_tailwind.css`, `/agy.css`, `/shell.css`, `/shell.js`, `AgyUI` routes, `uiDir` HTML/static assets, and optional `StateSync` routes.'],
        ['registerUiRoutes', 'registerUiRoutes(app, opts?) -> void', 'Registers `/ui.css`, `/ui.js`, and per-module `/ui/<mod>.(css|js)` routes on `app`.'],
        ['createAssetHandler', 'createAssetHandler(uiDir, relPathOrMap, contentType?, opts?)', 'Symlink/hardlink/traversal-hardened static asset handler that injects `?token=&v=&conversationId=` onto local HTML `src`/`href` attributes.'],
        ['createAgyCssHandler', 'createAgyCssHandler(opts?) -> Handler', 'Proxies host `/compiled_tailwind.css` wrapped in `@layer agy-host` (degrading gracefully to an empty stylesheet comment offline).'],
        ['createShellCssHandler', 'createShellCssHandler(opts?) -> Handler', 'Serves `AGY_SHELL_CSS` as `text/css; charset=utf-8`.'],
        ['createShellClientHandler', 'createShellClientHandler(opts?) -> Handler', 'Serves `AGY_CLIENT_JS` as `text/javascript; charset=utf-8`.'],
        ['createUiCssHandler', 'createUiCssHandler(opts?) -> Handler', 'Serves `buildAgyUiCss(modules)` (supporting `?modules=` query filtering).'],
        ['createUiJsHandler', 'createUiJsHandler(opts?) -> Handler', 'Serves `buildAgyUiJs(modules)` (supporting `?modules=` query filtering).'],
        ['enforceSidecarToken', 'enforceSidecarToken(rawCtx?, expectedToken?) -> boolean', 'Verifies loopback `Origin` and timing-safe `X-Sidecar-Token` / `?token=` match.'],
        ['getCurrentRequestContext', 'getCurrentRequestContext() -> object | null', 'Returns the active `AsyncLocalStorage` HTTP request context inside `app.page()` / `app.api()` handlers.'],
        ['resolvePreloadJs', 'resolvePreloadJs() -> string', 'Loads Antigravity built-in `sidecar_sdk` preload script or falls back to `FALLBACK_PRELOAD_JS`.'],
        ['FALLBACK_PRELOAD_JS', 'string', 'Standalone `/preload.js` bridge providing `window.sidecar`, `theme-change`, `workspace-change`, and modifier key forwarding.'],
        ['FallbackResponse', 'class FallbackResponse', 'Lightweight `{ body, contentType, status, headers }` response carrier used when `sidecar_sdk` is absent.'],
      ],
    },
  ],
};
