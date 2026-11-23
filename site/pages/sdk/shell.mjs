export default {
  id: 'sdk-shell',
  route: '/sdk/shell/',
  section: 'Backend & Plugin SDK',
  title: 'Shell Runtime (`./shell` & `window.AgyShell`)',
  description:
    'Design-token stylesheet (`AGY_SHELL_CSS`) and browser runtime (`AGY_CLIENT_JS` -> `window.AgyShell`) for SSE state sync, visibility polling, Antigravity 2.34 `urlSync`, and sandbox-escaped file downloads.',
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
          code: `// 1. Live SSE subscription (pauses automatically when sidecar iframe is hidden)
const sub = window.AgyShell.subscribeStateSyncEvents((state, version) => {
  renderApp(state, version);
});

// 2. Antigravity 2.34.0 bidirectional ?urlSync=1&initSubpath=... routing
const urlSync = window.AgyShell.createUrlSyncBridge({
  onSubpathChange: (subpath) => renderRoute(subpath),
});
if (urlSync.enabled) {
  urlSync.pushSubpath('tabs/network', { replace: true });
}

// 3. Sandbox-aware export (popup-escape before async produce(), modal fallback if blocked)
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
        ['subscribeStateSyncEvents', 'subscribeStateSyncEvents(onStateOrOpts, opts?) -> { close, isVisible }', 'Subscribes to `GET /api/events` SSE with token/conversation forwarding, exponential backoff, visibility pause, and `/close` disconnect beacon.'],
        ['createVisibilityPoller', 'createVisibilityPoller(onPollOrOpts, opts?) -> { start, stop, sync, triggerNow, isVisible }', 'Single-flight interval poller that pauses when the sidecar iframe or document is hidden and wakes immediately on visibility restore.'],
        ['notifyAgent', 'notifyAgent(message, conversationId?, title?, opts?) -> Promise<object>', 'POSTs authenticated escalation message to `/api/notify` with active workspace URI discovery.'],
        ['getUiToken', 'getUiToken() -> string', 'Reads and caches `?token=` from `location.search` or `<script>`/`<link>` asset query strings.'],
        ['createUrlSyncBridge', 'createUrlSyncBridge({ onSubpathChange? }) -> { enabled, getInitialSubpath, pushSubpath, stepHistory, destroy }', 'Antigravity 2.34+ `host-url-change` / `sidecar-url-change` / `sidecar-history-step` bridge with re-entrancy suppression.'],
        ['sanitizeSyncSubpath', 'sanitizeSyncSubpath(raw) -> string | undefined', 'Validates subpaths against traversal (`..`), control chars, backslashes, and reserved query keys (`token`, `urlSync`, etc.).'],
        ['downloadFile', 'downloadFile({ filename, mimeType?, title?, metaText?, data?, produce? }) -> Promise<{ ok, mode }>', 'Triggers `<a download>` directly on top-level windows, opens synchronous `_blank` popup before `await produce()` inside sandboxed iframes, and falls back to `AgyUI.openDownloadModal`.'],
        ['isDownloadSandboxed', 'isDownloadSandboxed(win?) -> boolean', 'Returns `true` when running inside a cross-origin iframe or an ancestor `<iframe sandbox>` lacking `allow-downloads`.'],
        ['toggleAuxPane', 'toggleAuxPane(request) -> boolean', 'Delegates to `window.sidecar.ui.toggleAuxPane` or posts `toggle-aux-pane` to parent host.'],
        ['toggleConversation', 'toggleConversation(conversationId, options?) -> boolean', 'Switches or toggles focus to a target conversation in the host IDE.'],
        ['newConversation', 'newConversation() -> boolean', 'Requests a fresh conversation in the host UI (`window.sidecar.ui.newConversation`).'],
        ['addArtifactComment', 'addArtifactComment({ uri, comment, selection?, pageTitle? }) -> boolean', 'Posts an inline review comment onto a host artifact URI.'],
        ['requestCredentialRefresh', 'requestCredentialRefresh() -> boolean', 'Triggers `window.sidecar.auth.requestCredentialRefresh` (or parent `postMessage`).'],
        ['matchTabCycleShortcut', 'matchTabCycleShortcut(keyEvent) -> -1 | 0 | 1', 'Detects `Ctrl+Tab` / `Ctrl+Shift+Tab` and platform `Cmd/Ctrl+Shift+.` / `,` shortcuts.'],
        ['bindParentShortcutForwarder', 'bindParentShortcutForwarder(opts?) -> cleanupFn', 'Forwards unhandled tab-cycle shortcuts from nested sidecar iframes up to a host hub frame via `agy:shortcut-forwarded`.'],
        ['parseCssColor', 'parseCssColor(raw) -> [r, g, b] | null', 'Parses hex, `rgb()`, and CSS Color 4 space/slash colors on the client.'],
        ['rasterizeCssColorViaCanvas', 'rasterizeCssColorViaCanvas(raw) -> [r, g, b] | null', 'Resolves complex CSS color expressions (`oklab`, `color-mix`) via a `1×1` 2D canvas fallback.'],
        ['computeRelativeLuminance', 'computeRelativeLuminance(rgbOrStr) -> number | null', 'Computes WCAG relative luminance (`0..1`) for automatic dark/light theme classification.'],
        ['isHostDarkTheme', 'isHostDarkTheme(bgVal?, fgVal?) -> boolean', 'Infers whether the host theme is dark from `--background` / `--foreground` luminance.'],
        ['syncAgyThemeAttributes', 'syncAgyThemeAttributes(vars?) -> void', 'Sets `data-theme="dark|light"` and `data-follow-host="true"` on `document.documentElement` and caches vars in `sessionStorage`.'],
        ['applyAgyThemeFromPayload', 'applyAgyThemeFromPayload(cssVariables) -> void', 'Applies a `theme-change` `cssVariables` map onto `documentElement` and re-syncs theme attributes.'],
        ['restoreCachedTheme', 'restoreCachedTheme() -> boolean', 'Restores `sessionStorage`-cached host CSS variables synchronously before first paint.'],
      ],
    },
  ],
};
