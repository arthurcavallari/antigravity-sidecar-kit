export default {
  id: 'components-toggle-group',
  route: '/components/toggle-group/',
  section: 'Components',
  title: 'Toggle Group',
  description:
    'Segmented pill selector (`<agy-toggle-group>` & `createToggleGroup`) supporting inline and equal-column grid layouts, count badges, and roving tabindex.',
  uiModules: ['tabs'],
  subpaths: ['./ui'],
  coveredElements: ['agy-toggle-group'],
  coveredBrowserGlobals: {
    AgyUI: ['createToggleGroup'],
  },
  demos: [
    {
      id: 'toggle-inline-counts',
      heading: 'Inline Segmented Toggle Group with Counts',
      description:
        'Single-select segmented control (`role="radiogroup"` by default) with optional `.agy-toggle-count` pills and disabled items.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<agy-toggle-group id="scope-toggle" value="all"></agy-toggle-group>
<script type="module">
  const toggle = document.getElementById('scope-toggle');
  toggle.items = [
    { id: 'all', label: 'All', count: 18 },
    { id: 'running', label: 'Running', count: 5 },
    { id: 'errors', label: 'Errors', count: 1 },
  ];
  toggle.addEventListener('change', (e) => console.log(e.detail.value));
</script>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `const { html } = window.AgyUI;

const toggleEl = html\`
  <agy-toggle-group
    .items=\${items}
    value=\${activeScope}
    onChange=\${(e) => setScope(e.detail.value)}
  ></agy-toggle-group>
\`;`,
        },
      ],
    },
    {
      id: 'toggle-grid-multi',
      heading: 'Full-Width Grid Toggle Group (`layout="grid"`)',
      description:
        'Setting `layout="grid"` applies `.agy-toggle-group-grid` and `--agy-toggle-cols` so options divide available width equally inside narrow Auxiliary Panes.',
      defaultWidth: 'aux',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<agy-toggle-group layout="grid" value="week">
  <button type="button" class="agy-toggle-item" data-id="day">24h</button>
  <button type="button" class="agy-toggle-item active" data-id="week">7d</button>
  <button type="button" class="agy-toggle-item" data-id="month">30d</button>
</agy-toggle-group>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `window.AgyUI.createToggleGroup(containerEl, [
  { id: 'day', label: '24h' },
  { id: 'week', label: '7d' },
  { id: 'month', label: '30d' },
], { activeId: 'week', layout: 'grid', onChange: setRange });`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'toggle-group-api',
      heading: '`<agy-toggle-group>` & `createToggleGroup` API',
      columns: ['Symbol / Member', 'Type', 'Default', 'Description'],
      rows: [
        ['<agy-toggle-group>', 'Custom Element', '—', 'Upgrades pre-rendered `.agy-toggle-item` buttons or renders `.items` descriptors; dispatches `change` (`{ detail: { value } }`).'],
        ['items', 'Array<{ id, label, count?, title?, disabled?, dataset? }>', '[]', 'Item descriptors rendered as `.agy-toggle-item` buttons.'],
        ['value / activeId', 'string', '""', 'Currently selected item identifier (`activeId` aliases `value`).'],
        ['layout', '"inline" | "grid"', '"inline"', 'Controls inline shrink-wrap vs equal-width CSS Grid columns.'],
        ['createToggleGroup', 'createToggleGroup(containerEl, items, opts)', 'void', 'Imperative helper rendering items into `containerEl` with `opts.activeId`, `opts.layout`, and `opts.onChange(id, event)`.'],
      ],
    },
  ],
  a11y: [
    'Maintains roving `tabindex="0"` on the active item (`-1` on siblings) and cycles selection with `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `Home`, and `End`.',
    'Automatically synchronizes `role="radio"` + `aria-checked` in single-select mode, `role="tab"` + `aria-selected` when `role="tablist"` is set, or `aria-pressed` when `role="group"` / `mode="multi"` is set.',
  ],
};
