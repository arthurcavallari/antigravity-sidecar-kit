export default {
  id: 'components-toggle-group',
  route: '/components/toggle-group/',
  section: 'Components',
  title: 'Toggle Group',
  description:
    'Renders a segmented pill selector (`<agy-toggle-group>`, `createToggleGroup`) in inline or equal-column grid layouts, with count pills and roving tabindex.',
  uiModules: ['tabs', 'surfaces'],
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
          label: 'JavaScript (AgyUI.*)',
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
        ['<agy-toggle-group>', 'Custom Element', '—', 'Without `.items`, it upgrades existing `.agy-toggle-item` children; each button\'s value comes from `data-toggle-id`, `data-id`, `data-value`, `data-ttl`, `data-tab`, `data-subtab`, `data-scope`, or `data-cat` (first present), and a button with none of these never emits `change`. Assigning `.items` replaces all children. Dispatches `change` (`detail: { value }`, bubbles) on every click or arrow-key selection, including a click on the already-active item.'],
        ['items', 'Array<{ id, label, count?, title?, disabled?, dataset? }>', '[]', 'Item descriptors rendered as `.agy-toggle-item` buttons.'],
        ['value / activeId', 'string', '""', 'Selected item id. Reads the `value` attribute; the property does not reflect back to it.'],
        ['layout', '"inline" | "grid"', '"inline"', 'Reads the `layout` attribute; `grid` sets `--agy-toggle-cols` to the item count.'],
        ['createToggleGroup', 'createToggleGroup(containerEl, items, opts)', '—', 'Clears `containerEl` and renders `items` as `.agy-toggle-item` buttons (returns `undefined`). `opts.activeId` selects one item; `opts.layout: \'grid\'` sets equal columns; `opts.onChange(id, event)` fires on every click or arrow-key move. Call again to re-render.'],
      ],
    },
  ],
  a11y: [
    'Maintains roving `tabindex="0"` on the active item (`-1` on siblings) and cycles selection with `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `Home`, and `End`.',
    'Single-select items get `role="radio"` and `aria-checked` only (no `aria-selected`). With `role="tablist"` on the container, items get `role="tab"` and `aria-selected`. With `role="group"` or `mode="multi"`, items get `aria-pressed` mirrored from their `.active` class; you toggle `.active` in your own click handler, and the element emits no `change`. Multi mode works only with pre-rendered buttons.',
  ],
};
