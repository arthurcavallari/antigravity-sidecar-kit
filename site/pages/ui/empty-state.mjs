export default {
  id: 'components-empty-state',
  route: '/components/empty-state/',
  section: 'Components',
  title: 'Empty State',
  description:
    'Renders a centered placeholder for empty lists with a 24px icon, a message and an optional action (`.agy-empty-state`, `renderEmptyState`).',
  uiModules: ['surfaces', 'controls'],
  subpaths: ['./ui'],
  coveredBrowserGlobals: {
    AgyUI: ['renderEmptyState'],
  },
  demos: [
    {
      id: 'empty-state-cta',
      heading: 'Empty State with Action Button',
      description:
        'Use for empty filter results, or when the sidecar is opened for a conversation that has not started yet. In that case the conversation ID is `_new`, and the server-side `resolveActiveWorkspace()` from `antigravity-sidecar-kit/workspace` reports `source: "new_conversation"`.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML',
          lang: 'html',
          code: `<div class="agy-empty-state">
  <svg class="agy-icon" width="24" height="24" aria-hidden="true">…</svg>
  <span>No active sidecar trajectories in this workspace yet.</span>
  <button type="button" class="agy-btn agy-btn-primary agy-btn-xs">Start Sidecar</button>
</div>`,
        },
        {
          label: 'AgyUI.renderEmptyState (HTML string)',
          lang: 'js',
          code: `const { renderEmptyState } = window.AgyUI;
listEl.innerHTML = renderEmptyState({
  icon: 'extension',
  message: 'No active sidecar trajectories in this workspace yet.',
  actionHtml: '<button type="button" class="agy-btn agy-btn-primary agy-btn-xs">Start Sidecar</button>',
});`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'empty-state-api',
      heading: 'Empty State API (`surfaces`)',
      columns: ['Symbol / Class', 'Signature', 'Description'],
      rows: [
        ['renderEmptyState', 'renderEmptyState({ icon = "code_blocks", message = "", actionHtml = "" } = {}) -> string', 'Returns an HTML string; assign it with `innerHTML`. Emits `iconSvg(icon, 24)` (unknown names fall back to `code_blocks`), the HTML-escaped `message` in a `<span>`, then `actionHtml` inserted unescaped (pass trusted markup only).'],
        ['.agy-empty-state / .agy-empty', 'CSS class', 'Centered column layout (`padding: 32px 16px`, `gap: 6px`, `--agy-ink-soft` text).'],
      ],
    },
  ],
};
