export default {
  id: 'components-cards',
  route: '/components/cards/',
  section: 'UI Components',
  title: 'Cards & Section Bars',
  description:
    'Lays out sidecar items as cards (`.agy-card`) with header, title, meta and action slots, a highlight pulse (`.agy-card-highlight`), and grid section bars.',
  uiModules: ['surfaces', 'controls'],
  subpaths: ['./ui'],
  demos: [
    {
      id: 'cards-standard-and-pulse',
      heading: 'Card Anatomy & Attention Highlight Pulse',
      description:
        '`.agy-card` radius is `--nux-radius-lg` (16px when `<body data-newux-theme="onyx">`, see Themes & Tokens), otherwise `--radius-xl`, falling back to 12px. Adding `.agy-card-highlight` plays a 1.4s accent-border pulse and ends on a 5% `--agy-accent` tint.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML',
          lang: 'html',
          code: `<article class="agy-card agy-card-highlight">
  <div class="agy-card-header">
    <div class="agy-card-title">
      <span>my-sidecar</span>
      <span class="agy-badge running"><span class="agy-badge-dot"></span>Running</span>
    </div>
    <div class="agy-card-actions">
      <button type="button" class="agy-btn agy-btn-xs">Inspect</button>
    </div>
  </div>
  <div class="agy-card-desc">Lists sidecars from the registry and scans them before install.</div>
  <div class="agy-card-meta"><span>v1.4.2</span><span>•</span><span>PID 28410</span></div>
</article>`,
        },
        {
          label: 'AgyUI.html',
          lang: 'js',
          code: `const { html } = window.AgyUI;

const card = html\`
  <article class="agy-card \${isSelected ? 'agy-card-highlight' : ''}">
    <div class="agy-card-header">
      <div class="agy-card-title"><span>\${item.title}</span></div>
      <div class="agy-card-actions">\${actionBtn}</div>
    </div>
    <div class="agy-card-desc">\${item.description}</div>
  </article>
\`;`,
        },
      ],
    },
    {
      id: 'cards-title-ellipsis',
      heading: 'Long Titles at 280px',
      description:
        'The ellipsis applies to the title text child, so wrap the title in a `<span>`. Badges, status dots, count pills and tab icons beside it keep their size.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML',
          lang: 'html',
          code: `<article class="agy-card" style="width: 280px; max-width: 100%;">
  <div class="agy-card-header">
    <div class="agy-card-title">
      <span>my-sidecar-with-a-very-long-package-name</span>
      <span class="agy-badge running"><span class="agy-badge-dot"></span>Running</span>
    </div>
  </div>
</article>`,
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
          label: 'HTML',
          lang: 'html',
          code: `<div class="agy-card-section-bar">
  <span>Active Daemons</span>
  <span class="agy-count-pill">2</span>
</div>`,
        },
        {
          label: 'AgyUI.html',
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
        ['.agy-card-highlight', 'Modifier', 'Use with `.agy-card`. Plays the 1.4s `agy-card-pulse` once and holds the tinted end state. To replay, remove the class, force a reflow (`void el.offsetWidth`), and add it back. Add `.agy-card-highlight-settled` to show the end state without animation.'],
        ['.agy-card-header', 'Top row', 'Space-between flex row aligning `.agy-card-title` and `.agy-card-actions`.'],
        ['.agy-card-title', 'Title slot', 'Medium-weight `--agy-ink` flex row. Its `<span>` text children get single-line ellipsis truncation; `.agy-badge`, `.agy-status-dot`, `.agy-count-pill` and `.agy-tab-icon` spans are excluded and keep their size.'],
        ['.agy-card-desc', 'Body copy', '`12px` (`--text-sm`) `--agy-ink-soft` paragraph with `1.5` line-height.'],
        ['.agy-card-meta', 'Footer metadata', 'Monospace `--text-xs` row for ports, PIDs, versions, and dependency counts.'],
        ['.agy-card-actions', 'Action cluster', 'Non-shrinking flex row (`gap: 8px`) for switches and buttons.'],
        ['.agy-card-section-bar', 'Grid group header', 'Full-span uppercase section bar with bottom `--agy-rule` divider.'],
      ],
    },
  ],
};
