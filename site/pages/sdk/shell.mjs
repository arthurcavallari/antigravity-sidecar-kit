export default {
  id: 'sdk-shell',
  route: '/sdk/shell/',
  section: 'Backend & Plugin SDK',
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
      'addArtifactComment',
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

// 2. Bidirectional URL routing: the host passes ?urlSync=1&initSubpath=... (requires Antigravity 2.34 or later)
const urlSync = window.AgyShell.createUrlSyncBridge({
  onSubpathChange: (subpath) => renderRoute(subpath),
});
renderRoute(urlSync.getInitialSubpath()); // '' unless the host passed ?urlSync=1&initSubpath=...
// later, when the user navigates inside the sidecar:
urlSync.pushSubpath('tabs/network', { replace: true }); // no-op (returns false) when urlSync.enabled is false

// 3. Download: inside a sandboxed iframe, a popup opens before produce() runs; the modal is used if the popup is blocked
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
        ['subscribeStateSyncEvents', 'subscribeStateSyncEvents(onState | { onStateEvent, url = \'./api/events\', conversationId?, getConversationId?, pauseWhenHidden = true, onVisibilityChange?, immediate? }, opts?) -> { close, isVisible }', 'Opens an `EventSource` on `url` (needs `stateSyncOptions` on the server) and calls `onState(state, version)`. Reconnects with 1s to 30s backoff, disconnects while the pane is hidden, and POSTs `<url>/close` on disconnect.'],
        ['createVisibilityPoller', 'createVisibilityPoller(onPoll | { onPoll, intervalMs = 2000, hiddenPollMs = 0, getIntervalMs?, autoStart = false, immediate = true, onVisibilityChange? }, opts?) -> { start, stop, sync, triggerNow, isVisible }', 'Calls `onPoll` every `intervalMs`, never overlapping (waits for a returned promise). Stops while the pane is hidden unless `hiddenPollMs > 0`, and polls immediately when the pane becomes visible again. Does nothing until `start()` is called or `autoStart: true` is passed.'],
        ['notifyAgent', 'notifyAgent(message, conversationId?, title?, opts?) -> Promise<object>', 'POSTs authenticated escalation message to `/api/notify` with active workspace URI discovery.'],
        ['getUiToken', 'getUiToken() -> string', 'Reads and caches `?token=` from `location.search` or `<script>`/`<link>` asset query strings.'],
        ['createUrlSyncBridge', 'createUrlSyncBridge({ onSubpathChange? }) -> { enabled, getInitialSubpath, pushSubpath, stepHistory, destroy }', 'Bridges `host-url-change` / `sidecar-url-change` / `sidecar-history-step` messages with re-entrancy suppression. Requires Antigravity 2.34 or later; on older hosts `enabled` is `false` and `pushSubpath` returns `false`. `onSubpathChange` fires only for later host changes, so render the initial route from `getInitialSubpath()`.'],
        ['sanitizeSyncSubpath', 'sanitizeSyncSubpath(raw) -> string | undefined', 'Returns the subpath with leading/trailing `/` trimmed, or `undefined` if it is longer than 8192 chars, contains `?`, `#`, `\\` or control characters, has empty/`.`/`..` segments, or has a `~q=` segment whose packed query uses a reserved key (`token`, `entrypoint`, `conversationId`, `urlSync`, `initSubpath`).'],
        ['downloadFile', 'downloadFile({ filename, produce, mimeType?, title?, metaText?, onFallback?, window? }) -> Promise<{ ok, mode: \'direct\'|\'popup\'|\'fallback\'|\'failed\', error? }>', '`produce()` is required and may return a string, `Blob`, `ArrayBuffer` or typed array. When not sandboxed, the file downloads through a hidden `<a download>`. In a sandboxed iframe, a `_blank` popup is opened before `await produce()`, so the popup still counts as part of the user gesture. If the popup is blocked, `onFallback(ctx)` runs, then `AgyUI.openDownloadModal(ctx)`, which needs the `overlays` UI module.'],
        ['isDownloadSandboxed', 'isDownloadSandboxed(win?) -> boolean', 'Returns `true` when running inside a cross-origin iframe or an ancestor `<iframe sandbox>` lacking `allow-downloads`.'],
        ['toggleAuxPane', 'toggleAuxPane(request) -> boolean', 'Delegates to `window.sidecar.ui.toggleAuxPane` or posts `toggle-aux-pane` to parent host.'],
        ['toggleConversation', 'toggleConversation(conversationId, options?) -> boolean', 'Calls `window.sidecar.ui.toggleConversation(conversationId, options)` when present. Otherwise posts `toggle-conversation` with `{ conversationId, ...options }` to the parent frame. Returns `false` when there is neither a bridge nor a parent frame.'],
        ['newConversation', 'newConversation() -> boolean', 'Requests a fresh conversation in the host UI (`window.sidecar.ui.newConversation`).'],
        ['addArtifactComment', 'addArtifactComment({ uri, comment, selection?, pageTitle? }) -> boolean', 'Posts an inline review comment onto a host artifact URI.'],
        ['requestCredentialRefresh', 'requestCredentialRefresh() -> boolean', 'Triggers `window.sidecar.auth.requestCredentialRefresh` (or parent `postMessage`).'],
        ['matchTabCycleShortcut', 'matchTabCycleShortcut(keyEvent) -> -1 | 0 | 1', 'Detects `Ctrl+Tab` / `Ctrl+Shift+Tab` and platform `Cmd/Ctrl+Shift+.` / `,` shortcuts.'],
        ['bindParentShortcutForwarder', 'bindParentShortcutForwarder({ root?, nestedHost? }?) -> cleanupFn', 'Forwards unhandled tab-cycle shortcuts from nested sidecar iframes up to a host hub frame via `agy:shortcut-forwarded`. `/shell.js` calls it once on load.'],
        ['parseCssColor', 'parseCssColor(raw) -> { r, g, b, a? } | null', 'Parses hex (3/4/6/8 digits), `rgb()`/`rgba()`, and `hsl()`/`hsla()` (comma or CSS Color 4 space/slash syntax). Anything else is passed to `rasterizeCssColorViaCanvas`. Returns an object, unlike the `./theme` Node export, which returns `[r, g, b]`.'],
        ['rasterizeCssColorViaCanvas', 'rasterizeCssColorViaCanvas(raw) -> { r, g, b, a } | null', 'Paints `raw` onto a 1×1 2D canvas and reads the pixel back. Returns `null` if `CSS.supports(\'color\', raw)` is false or no canvas context is available.'],
        ['computeRelativeLuminance', 'computeRelativeLuminance({ r, g, b }) -> number | null', 'WCAG relative luminance (0..1). Returns `null` for strings or arrays; call `parseCssColor` first.'],
        ['isHostDarkTheme', 'isHostDarkTheme() -> boolean', 'True when the `--background` (or `--vscode-editor-background`) of `<html>` has relative luminance below 0.4. Fallbacks, in order: `dark`/`light` classes or `data-theme` on `<html>`, the `?hostTheme=dark|light` query, then `prefers-color-scheme`.'],
        ['syncAgyThemeAttributes', 'syncAgyThemeAttributes(targetEl = document.documentElement) -> boolean', 'Sets `data-follow-host`, `data-theme="dark|light"` and `color-scheme` on `targetEl`. Sets `data-agy-theme`, adds or removes `data-newux-theme="onyx"`, and toggles `dark`/`theme-dark`/`theme-light` on `<body>`. Returns `true` for dark. Runs on load (deferring `<body>` sync to `DOMContentLoaded` when `/shell.js` executes in `<head>`) and whenever the `class` or `style` of `<html>` changes.'],
        ['applyAgyThemeFromPayload', 'applyAgyThemeFromPayload(payload: { cssVariables, theme?, themeType?, fontScale? }, cache = true) -> boolean', 'Writes `payload.cssVariables` onto the inline style of `<html>`. Drops `--agy-*` keys when host vars are present, so `/shell.css` derives them. Sets `data-theme` and adds `data-newux-theme="onyx"` for Onyx payloads (removes it otherwise). Caches the payload in `sessionStorage` when `cache` is true. Returns `true` for dark, or `false` when `payload.cssVariables` is missing. Called for `theme-change` messages from the parent frame.'],
        ['restoreCachedTheme', 'restoreCachedTheme() -> ThemePayload | null', 'Re-applies the last `theme-change` payload from `sessionStorage` without re-caching it. Returns the payload, or `null` if none is cached. `/shell.js` calls it once when it executes, so load it without `defer` to apply the theme before first paint.'],
      ],
    },
  ],
};
