export default {
  id: 'components-cards',
  route: '/components/cards/',
  section: 'Components',
  title: 'Cards & Section Bars',
  description:
    'Elevated sidecar cards (`.agy-card`), header/title/meta/action slots, attention-pulse highlights (`.agy-card-highlight`), and uppercase grid section dividers.',
  uiModules: ['surfaces'],
  subpaths: ['./ui'],
  demos: [
    {
      id: 'cards-standard-and-pulse',
      heading: 'Card Anatomy & Attention Highlight Pulse',
      description:
        '`.agy-card` uses `16px` Onyx radius (`12px` classic). Adding `.agy-card-highlight` runs a 1.4s accent border pulse settling into a subtle `--agy-accent` tint.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<article class="agy-card agy-card-highlight">
  <div class="agy-card-header">
    <div class="agy-card-title">
      <span>antigravity-hangar</span>
      <span class="agy-badge running"><span class="agy-badge-dot"></span>Running</span>
    </div>
    <div class="agy-card-actions">
      <button type="button" class="agy-btn agy-btn-xs">Inspect</button>
    </div>
  </div>
  <div class="agy-card-desc">Marketplace discovery and security scanner.</div>
  <div class="agy-card-meta"><span>v1.4.2</span><span>•</span><span>PID 28410</span></div>
</article>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `const { html } = window.AgyUI;

const card = html\`
  <article class="agy-card \${isSelected ? 'agy-card-highlight' : ''}">
    <div class="agy-card-header">
      <div class="agy-card-title">\${item.title}</div>
      <div class="agy-card-actions">\${actionBtn}</div>
    </div>
    <div class="agy-card-desc">\${item.description}</div>
  </article>
\`;`,
        },
      ],
    },
    {
      id: 'cards-section-list',
      heading: 'Section Header Bars (`.agy-card-section-bar`)',
      description:
        'Spans `grid-column: 1 / -1` inside card grids to group active vs stopped items with a compact uppercase label and count pill.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<div class="agy-card-section-bar">
  <span>Active Daemons</span>
  <span class="agy-count-pill">2</span>
</div>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `const { html } = window.AgyUI;

const bar = html\`
  <div class="agy-card-section-bar">
    <span>\${groupTitle}</span>
    <span class="agy-count-pill">\${items.length}</span>
  </div>
\`;`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'cards-classes-api',
      heading: 'Card CSS Classes (`surfaces.css`)',
      columns: ['Class', 'Role', 'Description'],
      rows: [
        ['.agy-card', 'Root container', '`12px` padding, `1px solid var(--agy-rule)` border, `--agy-card` fill, `8px` bottom margin.'],
        ['.agy-card-highlight', 'Modifier', 'Triggers `agy-card-pulse` 1.4s keyframe animation; add `.agy-card-highlight-settled` to skip animation and render final tinted state.'],
        ['.agy-card-header', 'Top row', 'Space-between flex row aligning `.agy-card-title` and `.agy-card-actions`.'],
        ['.agy-card-title', 'Title slot', 'Medium-weight `--agy-ink` flex row with single-line ellipsis truncation.'],
        ['.agy-card-desc', 'Body copy', '`12px` (`--text-sm`) `--agy-ink-soft` paragraph with `1.5` line-height.'],
        ['.agy-card-meta', 'Footer metadata', 'Monospace `--text-xs` row for ports, PIDs, versions, and dependency counts.'],
        ['.agy-card-actions', 'Action cluster', 'Non-shrinking flex row (`gap: 8px`) for switches and buttons.'],
        ['.agy-card-section-bar', 'Grid group header', 'Full-span uppercase section bar with bottom `--agy-rule` divider.'],
      ],
    },
  ],
};
