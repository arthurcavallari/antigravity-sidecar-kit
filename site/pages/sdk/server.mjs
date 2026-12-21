export default {
  id: 'sdk-server',
  route: '/sdk/server/',
  section: 'Sidecar SDK',
  title: 'HTTP Server & Asset Routes (`./server`)',
  description:
    'Creates the sidecar HTTP server (`createSidecarApp`), which runs with or without Antigravity, and registers its static files, UI routes and shell routes with `setupSidecarServer`.',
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
      'createSseStreamGuard',
    ],
  },
  sections: [
    {
      id: 'standalone-and-hosted-parity',
      heading: 'Unified Hosted & Standalone Server (`createSidecarApp`)',
      blocks: [
        {
          type: 'p',
          text: '`sidecar_sdk` is the module Antigravity provides to sidecars it launches. It cannot be installed from npm. This package works without it: `Response` objects fall back to `FallbackResponse` and `/preload.js` falls back to `FALLBACK_PRELOAD_JS`. `agentapi` is the Antigravity CLI that sends messages to conversations and starts new ones; the `/_sidecar/*` routes and `/api/notify` call it.',
        },
        {
          type: 'p',
          text: '`createSidecarApp()` returns a `StandaloneSidecarApp` with `page()`, `api()`, `run()`, `getHttpServer()` and `close()`. Inside Antigravity it binds `ANTIGRAVITY_SIDECAR_WEB_PORT`. Run by hand, it binds a random free port (read `app.port` after `run()`). Missing/empty `Origin` headers, `http(s)://localhost` / `127.0.0.1` / `[::1]` on any port, and `plugin:<slug>` origins pass `isLoopbackOrigin`; every other `Origin` not listed in `corsOrigins` gets 403. When a token is set (`ANTIGRAVITY_SIDECAR_UI_TOKEN`, injected by Antigravity, or the `uiToken` option), `api()` routes of any method return 401 unless the request has a matching `X-Sidecar-Token` header or `?token=` parameter. `window.sidecar.fetch` from `/preload.js` adds the header for you. `page()` routes are not token-checked; call `enforceSidecarToken()` in a page handler that needs protection. JSON bodies over `bodyLimitBytes` (default 10 MiB) get 413.',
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
await app.run();
console.log(\`http://127.0.0.1:\${app.port}/\`);`,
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
        ['createSidecarApp', 'createSidecarApp(options?) -> StandaloneSidecarApp', 'Creates a `StandaloneSidecarApp` bound to `127.0.0.1` (`port` defaults to `ANTIGRAVITY_SIDECAR_WEB_PORT || 0`; see options table below). Works inside Antigravity, from the CLI, and under `node --test`.'],
        ['StandaloneSidecarApp', 'class StandaloneSidecarApp', '`page(path, (query, ctx) => string | Response)` serves GET/HEAD. `api(path, (data, ctx) => object | Response, method = \'POST\')` merges query parameters (minus `token`) with the JSON body (`ctx = { req, res, headers, url, query }`). Plain-object returns send JSON using `result.status` when `100..599`. Thrown errors honor integer `err.status` in `400..599` (`500` otherwise) and send `err.clientMessage` on `4xx` errors (`"Internal Server Error"` otherwise). Also exposes `run() -> Promise<http.Server>`, `getHttpServer() -> http.Server | null`, `close()`, `port`, `config`, `sendMessage()`, `startConversation(msg, { title?, model?, workspace? })` (forwarding `--title` to `agentapi`), and `getConversationMetadata()`. `run()` registers `/preload.js`, `GET /_sidecar/health`, and `POST /_sidecar/{send-message,new-conversation,get-conversation-metadata}` unless already registered.'],
        ['setupSidecarServer', 'setupSidecarServer(app, options?) -> { app, sync }', 'Registers `/agy.css` and `/compiled_tailwind.css` (host CSS proxy), `/shell.css`, `/shell.js`, `AgyUI` routes (unless `registerUi: false`), `assets` routes, and optional `StateSync` routes (see options table below).'],
        ['registerUiRoutes', 'registerUiRoutes(app, opts?) -> void', 'Registers `/ui.css`, `/ui.js`, and per-module `/ui/<mod>.(css|js)` routes on `app`.'],
        ['createAssetHandler', 'createAssetHandler(uiDir, relOrMap, contentType?, opts?) -> Handler | Record<string, Handler>', 'Serves one file (or route map `{ [route]: [relPath, contentType?, opts?] }`) from `uiDir`: 403 for paths outside `uiDir`, symlinks, and hard-linked files; 404 for missing files. Appends `token`, `v`, and `conversationId` to root-relative `.html` asset URLs when a UI token is set.'],
        ['createAgyCssHandler', 'createAgyCssHandler(opts?) -> Handler', 'Fetches the Language Server\'s stylesheet (`/compiled_tailwind.css` or the `<link>` stylesheets on its index page), removes `!important`, moves `@property` rules outside the layer, wraps the rest in `@layer agy-host`, and caches the result per address. The body is empty when `ANTIGRAVITY_LS_ADDRESS` is unset or the fetch fails.'],
        ['createShellCssHandler', 'createShellCssHandler(opts?) -> Handler', 'Serves `AGY_SHELL_CSS` as `text/css; charset=utf-8`.'],
        ['createShellClientHandler', 'createShellClientHandler(opts?) -> Handler', 'Serves `AGY_CLIENT_JS` as `text/javascript; charset=utf-8`.'],
        ['createUiCssHandler', 'createUiCssHandler(opts?) -> Handler', 'Serves `buildAgyUiCss(modules)` (supporting `?modules=` query filtering).'],
        ['createUiJsHandler', 'createUiJsHandler(opts?) -> Handler', 'Serves `buildAgyUiJs(modules)` (supporting `?modules=` query filtering).'],
        ['enforceSidecarToken', 'enforceSidecarToken(rawCtx?, expectedToken?) -> boolean', 'Returns false when `Origin` fails `isLoopbackOrigin` (`corsOrigins` is not consulted here). Returns true when `expectedToken` (default `ANTIGRAVITY_SIDECAR_UI_TOKEN`) is empty. Otherwise compares `X-Sidecar-Token` or `?token=` with `expectedToken` in constant time. With no argument it reads the current request context; use it inside `page()` handlers, which are not token-checked.'],
        ['getCurrentRequestContext', 'getCurrentRequestContext() -> object | null', 'Returns the active `AsyncLocalStorage` HTTP request context inside `app.page()` / `app.api()` handlers.'],
        ['resolvePreloadJs', 'resolvePreloadJs(env = process.env, { platform? }?) -> string', 'Returns the contents of `sidecar_sdk`\'s `preload.js`, found through `ANTIGRAVITY_SIDECAR_APP_DATA_DIR`, `import.meta.resolve(\'sidecar_sdk\')`, `ANTIGRAVITY_APP_DATA_DIR`, `ANTIGRAVITY_PATH`, `ANTIGRAVITY_EXECUTABLE_DATA_DIR` or `<USERPROFILE|HOME>/.gemini/antigravity/lib/node_modules`. Returns `FALLBACK_PRELOAD_JS` if none exists. Results are cached per `env` (capped at 64 entries).'],
        ['FALLBACK_PRELOAD_JS', 'string', 'Standalone `/preload.js` bridge providing `window.sidecar` (including Antigravity 2.39+/2.41.3+/2.42.0+ `ui.closeConversation`, `ui.replaceArtifactComment`, `ui.removeArtifactComment`, `ui.onArtifactCommentRemoved`, `ui.openExternal`, `ui.connectPlugin`, `ui.openHostRoute`, `{ id, fallbackConversationId }` on `ui.addArtifactComment`, `host-keybindings-change` `preventDefault()`, local `Cmd/Ctrl+Enter` editable-target protection, `ui.setTabTitle`, `ui.newConversation`, `auth.requestCredentialRefresh`, and same-origin `<link rel="stylesheet">` retry), `__ANTIGRAVITY_SIDECAR_CONFIG__` / `#t=` bootstrap, `theme-change`, `workspace-change`, and modifier `keydown`/`blur` forwarding.'],
        ['FallbackResponse', 'class FallbackResponse', 'Lightweight `{ body, contentType, status, headers }` response carrier used when `sidecar_sdk` is absent.'],
        ['createSseStreamGuard', 'createSseStreamGuard({ maxClients? = 4, heartbeatMs? = 15000 }?) -> SseStreamGuard', 'Returns `{ register(res, { clientId?, onClose? }?), closeClient(clientId), closeAll(), size() }`. Caps active SSE streams below Chromium\'s 6-connection HTTP/1.1 pool per `plugin://` authority with `clientId` replacement, FIFO eviction, and `: ping` keepalive comments.'],
      ],
    },
    {
      id: 'server-options-table',
      heading: '`createSidecarApp` & `setupSidecarServer` Options',
      columns: ['Option', 'Default', 'Description'],
      rows: [
        ['port / host', 'ANTIGRAVITY_SIDECAR_WEB_PORT || 0 / "127.0.0.1"', '`createSidecarApp` (& `setupSidecarServer` `host` override): loopback bind port (`0` picks a random free port) and host'],
        ['uiToken / bodyLimitBytes', 'ANTIGRAVITY_SIDECAR_UI_TOKEN / 10485760', '`createSidecarApp` (& `setupSidecarServer` `bodyLimitBytes` override): expected `X-Sidecar-Token` and max JSON body size (10 MiB)'],
        ['corsOrigins / defaultModel', '[] / "flash"', '`createSidecarApp` (& `setupSidecarServer` `corsOrigins` override): extra allowed `Origin` strings and default `agentapi` model'],
        ['preloadJs / agentApiFn', 'auto / runAgentApiAsync', '`createSidecarApp`: custom `/preload.js` source or `agentapi` runner override (`projectId`, `conversationId`, `workspace` also accepted)'],
        ['uiDir / assets', 'join(process.cwd(), "ui") / "/" & "/ui.html" -> ["index.html", "text/html; charset=utf-8"]', '`setupSidecarServer`: static UI directory and `{ [route]: [relPath, mime, opts?] }` asset map'],
        ['uiModules / registerUi', '"all" / true', '`setupSidecarServer`: `AgyUI` module list (or `registerUi: false` / `enableUiRoutes: false` for custom CSS)'],
        ['enableStateSync / stateSyncOptions', 'Boolean(stateSyncOptions) / undefined', '`setupSidecarServer`: mounts `StateSync` SSE + MCP routes and returns `{ app, sync }`'],
      ],
    },
  ],
};
