export default {
  id: 'components-empty-state',
  route: '/components/empty-state/',
  section: 'Components',
  title: 'Empty State',
  description:
    'Centered zero-data placeholder (`.agy-empty-state` & `renderEmptyState`) with 24px icon, message copy, and optional call-to-action slot.',
  uiModules: ['surfaces'],
  subpaths: ['./ui'],
  coveredBrowserGlobals: {
    AgyUI: ['renderEmptyState'],
  },
  demos: [
    {
      id: 'empty-state-cta',
      heading: 'Empty State with Action Button',
      description:
        'Recommended for `_new` conversation placeholders (`resolveActiveWorkspace().source === "new_conversation"`) or empty filter views.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<div class="agy-empty-state">
  <span>No active sidecar trajectories in this workspace yet.</span>
  <button type="button" class="agy-btn agy-btn-primary agy-btn-xs">Start Sidecar</button>
</div>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `const emptyHtml = window.AgyUI.renderEmptyState({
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
        ['renderEmptyState', 'renderEmptyState({ icon = "code_blocks", message = "", actionHtml = "" })', 'Escapes `message`, prepends `AgyUI.iconSvg(icon, 24)`, and appends trusted `actionHtml`.'],
        ['.agy-empty-state / .agy-empty', 'CSS class', 'Centered column layout (`padding: 32px 16px`, `gap: 6px`, `--agy-ink-soft` text).'],
      ],
    },
  ],
};
