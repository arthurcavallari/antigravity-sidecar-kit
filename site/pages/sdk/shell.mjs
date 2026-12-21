export default {
  id: 'sdk-shell',
  route: '/sdk/shell/',
  section: 'Sidecar SDK',
  title: 'Shell Runtime (`./shell` & `window.AgyShell`)',
  description:
    'Serves the `AGY_SHELL_CSS` token stylesheet and the `AGY_CLIENT_JS` browser runtime (`window.AgyShell`) for state-sync events, visibility polling, `urlSync` routing, and file downloads that work inside sandboxed iframes.',
  subpaths: ['./shell'],
  coveredExports: {
    './shell': ['AGY_SHELL_CSS', 'AGY_CLIENT_JS'],
  },
  coveredBrowserGlobals: {
    AgyShell: [
      'parseCssColor',
      'rasterizeCssColorViaCanvas',
      'computeRelativeLuminance',
      'isHostDarkTheme',
      'syncAgyThemeAttributes',
      'applyAgyThemeFromPayload',
      'restoreCachedTheme',
      'getUiToken',
      'subscribeStateSyncEvents',
      'notifyAgent',
      'createVisibilityPoller',
      'matchTabCycleShortcut',
      'bindParentShortcutForwarder',
      'sanitizeSyncSubpath',
      'createUrlSyncBridge',
      'toggleAuxPane',
      'toggleConversation',
      'newConversation',
      'closeConversation',
      'addArtifactComment',
      'replaceArtifactComment',
      'removeArtifactComment',
      'onArtifactCommentRemoved',
      'setTabTitle',
      'openExternal',
      'connectPlugin',
      'openHostRoute',
      'requestCredentialRefresh',
      'isDownloadSandboxed',
      'downloadFile',
    ],
  },
  sections: [
    {
      id: 'shell-usage-patterns',
      heading: 'SSE Sync, URL Subpath Sync & Sandbox-Safe Downloads',
      blocks: [
        {
          type: 'code',
          lang: 'js',
          label: 'Browser Client (window.AgyShell)',
          code: `// 1. Live SSE subscription (disconnects while the sidecar pane is hidden)
const sub = window.AgyShell.subscribeStateSyncEvents((state, version) => {
  renderApp(state, version);
});

// 2. Bidirectional URL routing (?urlSync=1&initSubpath=... on Antigravity 2.34+)
const urlSync = window.AgyShell.createUrlSyncBridge({
  onSubpathChange: (subpath) => renderRoute(subpath),
});
renderRoute(urlSync.getInitialSubpath());
urlSync.pushSubpath('tabs/network', { replace: true });

// 3. Sandbox-safe download (opens popup on user gesture; modal fallback if blocked)
await window.AgyShell.downloadFile({
  filename: 'session-report.md',
  mimeType: 'text/markdown;charset=utf-8',
  produce: async () => fetchMarkdownReport(),
});`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'shell-node-exports',
      heading: 'Node ESM Exports (`antigravity-sidecar-kit/shell`)',
      columns: ['Symbol', 'Type', 'Description'],
      rows: [
        ['AGY_SHELL_CSS', 'string', 'Raw `/shell.css` stylesheet containing `--agy-*` tokens, `[data-follow-host]` contrast rules, and `forced-colors` mappings.'],
        ['AGY_CLIENT_JS', 'string', 'Raw `/shell.js` script concatenating `theme-client.js` and `sync-client.js` to populate `window.AgyShell`.'],
      ],
    },
    {
      id: 'window-agyshell-api',
      heading: 'Browser Runtime API (`window.AgyShell`)',
      columns: ['Symbol', 'Signature', 'Description'],
      rows: [
        ['subscribeStateSyncEvents', 'subscribeStateSyncEvents(onState | options, opts?) -> { close, isVisible }', 'Opens an `EventSource` on `url` (default `./api/events`; `options`: `onStateEvent`, `url`, `conversationId`, `getConversationId`, `pollIntervalMs = 1500`, `pauseWhenHidden = true`, `onVisibilityChange`, `immediate`) and calls `onState(state, version)` with 1s..30s reconnect backoff, automatically falling back to `?format=json` HTTP polling (`X-Sidecar-Background-Poll: 1`) when `EventSource` is unavailable, throws synchronously, or is immediately closed (`readyState === 2`, e.g. `SafeContentFrame` `blob:` iframes).'],
        ['createVisibilityPoller', 'createVisibilityPoller(onPoll | options, opts?) -> { start, stop, sync, triggerNow, isVisible }', 'Calls `onPoll` every `intervalMs` (`options`: `intervalMs = 2000`, `hiddenPollMs = 0`, `getIntervalMs`, `autoStart = false`, `immediate = true`, `onVisibilityChange`), never overlapping and pausing while hidden.'],
        ['notifyAgent', 'notifyAgent(message, conversationId?, title?, opts?) -> Promise<object>', 'POSTs authenticated escalation message to `/api/notify` with active workspace URI discovery.'],
        ['getUiToken', 'getUiToken() -> string', 'Reads and caches `?token=` from `__ANTIGRAVITY_SIDECAR_CONFIG__`, `__ANTIGRAVITY_SIDECAR_SEARCH__`, `location.search`, or `<script>`/`<link>` asset query strings.'],
        ['createUrlSyncBridge', 'createUrlSyncBridge({ onSubpathChange? }) -> { enabled, getInitialSubpath, pushSubpath, stepHistory, destroy }', 'Bridges `host-url-change` / `sidecar-url-change` / `sidecar-history-step` messages with re-entrancy suppression. Requires Antigravity 2.34 or later; on older hosts `enabled` is `false` and `pushSubpath` returns `false`. `onSubpathChange` fires only for later host changes, so render the initial route from `getInitialSubpath()`.'],
        ['sanitizeSyncSubpath', 'sanitizeSyncSubpath(raw) -> string | undefined', 'Returns the subpath with leading/trailing `/` trimmed, or `undefined` if it is longer than 8192 chars, contains `?`, `#`, `\\` or control characters, has empty/`.`/`..` segments, or has a `~q=` segment whose packed query uses a reserved key (`token`, `entrypoint`, `conversationId`, `urlSync`, `initSubpath`).'],
        ['downloadFile', 'downloadFile(options) -> Promise<{ ok, mode, error? }>', '`options`: `{ filename, produce, mimeType?, title?, metaText?, onFallback?, window? }` (`mode`: `\'direct\' | \'popup\' | \'fallback\' | \'failed\'`). Opens a gesture-bound `_blank` popup before `await produce()` when sandboxed, falling back to `AgyUI.openDownloadModal`.'],
        ['isDownloadSandboxed', 'isDownloadSandboxed(win?) -> boolean', 'Returns `true` when running inside a cross-origin iframe or an ancestor `<iframe sandbox>` lacking `allow-downloads`.'],
        ['toggleAuxPane', 'toggleAuxPane(request) -> boolean', 'Delegates to `window.sidecar.ui.toggleAuxPane` or posts `toggle-aux-pane` to parent host.'],
        ['toggleConversation', 'toggleConversation(conversationId, options?) -> boolean', 'Calls `window.sidecar.ui.toggleConversation(conversationId, options)` when present. Otherwise posts `toggle-conversation` with `{ conversationId, ...options }` to the parent frame. Returns `false` when there is neither a bridge nor a parent frame.'],
        ['newConversation', 'newConversation() -> boolean', 'Requests a fresh conversation in the host UI (`window.sidecar.ui.newConversation`).'],
        ['closeConversation', 'closeConversation() -> boolean', 'Closes the conversation pane split beside a full-page/sidebar plugin view (`window.sidecar.ui.closeConversation` or `close-conversation` `postMessage`, Antigravity 2.39+).'],
        ['addArtifactComment', 'addArtifactComment({ id?, uri, comment, selection, pageTitle?, sidecarViewLink?, fallbackConversationId? }) -> boolean', 'Posts an inline review comment (`selection: { content, startLine?, endLine? }`) onto a host artifact URI, supporting Antigravity 2.38+ `sidecarViewLink` and Antigravity 2.39+ stateful `{ id, fallbackConversationId }`.'],
        ['replaceArtifactComment', 'replaceArtifactComment({ id, uri, comment, selection, pageTitle?, sidecarViewLink? }) -> boolean', 'Replaces a pending composer comment previously attached with the same `id` (`window.sidecar.ui.replaceArtifactComment`, Antigravity 2.39+).'],
        ['removeArtifactComment', 'removeArtifactComment(id: string) -> boolean', 'Removes a pending composer comment by `id` (`window.sidecar.ui.removeArtifactComment` or `remove-artifact-comment` `postMessage`, Antigravity 2.41.3+).'],
        ['onArtifactCommentRemoved', 'onArtifactCommentRemoved(listener: (id: string) => void) -> unsubscribeFn', 'Subscribes to `artifact-comment-removed` notifications when a pending comment added with `id` is deleted or sent in the host composer (Antigravity 2.39+).'],
        ['setTabTitle', 'setTabTitle(title: string | null) -> boolean', 'Updates the host auxiliary pane tab title via `window.sidecar.ui.setTabTitle` (or `set-tab-title` `postMessage`); pass `null` or `""` to restore the default `sidecar.json` view title.'],
        ['openExternal', 'openExternal(url: string) -> boolean', 'Opens a validated `http:`/`https:` URL (length <= 8192, no embedded credentials) via `window.sidecar.ui.openExternal`, `open-external` `postMessage`, or standalone `window.open(..., "_blank", "noopener,noreferrer")` (Antigravity 2.41.3+).'],
        ['connectPlugin', 'connectPlugin(pluginIds: string | string[]) -> boolean', 'Requests the host to open connection/OAuth setup for 1-4 validated plugin IDs via `window.sidecar.ui.connectPlugin` or `connect-plugin` `postMessage` (Antigravity 2.41.3+).'],
        ['openHostRoute', 'openHostRoute(path: string) -> Promise<boolean>', 'Requests the focused host workbench pane to navigate to an allowlisted root-relative host route (`1..8192` chars, single leading `/`, no `#`, `\\`, or control chars; note the host rejects `?` query strings with `handled: false` and allowlists workbench routes such as `/customizations`, `/customizations/plugins/<id>`, `/settings`, `/sidecars`, and `/feeds`) via `window.sidecar.ui.openHostRoute` or `open-host-route` / `open-host-route-result` `postMessage`, settling to `false` on rejection, unfocused panes, invalid paths, standalone windows, or after a `400 ms` timeout on pre-2.42.0 hosts (Antigravity 2.42.0+).'],
        ['requestCredentialRefresh', 'requestCredentialRefresh() -> boolean', 'Triggers `window.sidecar.auth.requestCredentialRefresh` (or parent `postMessage`).'],
        ['matchTabCycleShortcut', 'matchTabCycleShortcut(keyEvent) -> -1 | 0 | 1', 'Detects `Ctrl+Tab` / `Ctrl+Shift+Tab` and platform `Cmd/Ctrl+Shift+.` / `,` shortcuts.'],
        ['bindParentShortcutForwarder', 'bindParentShortcutForwarder({ root?, nestedHost? }?) -> cleanupFn', 'Forwards unhandled tab-cycle shortcuts from nested sidecar iframes up to a host hub frame via `agy:shortcut-forwarded`. `/shell.js` calls it once on load.'],
        ['parseCssColor', 'parseCssColor(raw) -> { r, g, b, a? } | null', 'Parses hex (3/4/6/8 digits), `rgb()`/`rgba()`, and `hsl()`/`hsla()` (comma or CSS Color 4 space/slash syntax). Anything else is passed to `rasterizeCssColorViaCanvas`. Returns an object, unlike the `./theme` Node export, which returns `[r, g, b]`.'],
        ['rasterizeCssColorViaCanvas', 'rasterizeCssColorViaCanvas(raw) -> { r, g, b, a } | null', 'Paints `raw` onto a 1×1 2D canvas and reads the pixel back. Returns `null` if `CSS.supports(\'color\', raw)` is false or no canvas context is available.'],
        ['computeRelativeLuminance', 'computeRelativeLuminance({ r, g, b }) -> number | null', 'WCAG relative luminance (0..1). Returns `null` for strings or arrays; call `parseCssColor` first.'],
        ['isHostDarkTheme', 'isHostDarkTheme() -> boolean', 'True when the `--background` (or `--vscode-editor-background`) of `<html>` has relative luminance below 0.4. Fallbacks, in order: `dark`/`light` classes or `data-theme` on `<html>`, the `?hostTheme=dark|light` query (`__ANTIGRAVITY_SIDECAR_SEARCH__` before `location.search`), then `prefers-color-scheme`.'],
        ['syncAgyThemeAttributes', 'syncAgyThemeAttributes(targetEl = document.documentElement) -> boolean', 'Sets `data-follow-host`, `data-theme="dark|light"` and `color-scheme` on `targetEl`. Sets `data-agy-theme`, adds or removes `data-newux-theme="onyx"`, and toggles `dark`/`theme-dark`/`theme-light` on `<body>`. Returns `true` for dark. Runs on load (deferring `<body>` sync to `DOMContentLoaded` when `/shell.js` executes in `<head>`) and whenever the `class` or `style` of `<html>` changes.'],
        ['applyAgyThemeFromPayload', 'applyAgyThemeFromPayload(payload: { cssVariables, theme?, themeType?, fontScale? }, cache = true) -> boolean', 'Writes `payload.cssVariables` onto the inline style of `<html>`. Drops `--agy-*` keys when host vars are present, so `/shell.css` derives them. Sets `data-theme` and adds `data-newux-theme="onyx"` for Onyx payloads (removes it otherwise). Caches the payload in `sessionStorage` when `cache` is true. Returns `true` for dark, or `false` when `payload.cssVariables` is missing. Called for `theme-change` messages from the parent frame.'],
        ['restoreCachedTheme', 'restoreCachedTheme() -> ThemePayload | null', 'Re-applies the last `theme-change` payload from `sessionStorage` without re-caching it. Returns the payload, or `null` if none is cached. `/shell.js` calls it once when it executes, so load it without `defer` to apply the theme before first paint.'],
      ],
    },
  ],
};
