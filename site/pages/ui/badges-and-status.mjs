export default {
  id: 'components-badges',
  route: '/components/badges/',
  section: 'Components',
  title: 'Badges, Status Dots & Count Pills',
  description:
    'Semantic daemon status badges (`.agy-badge`), 6px status indicator dots (`.agy-status-dot`), tabular count pills (`.agy-count-pill`), and status normalizers.',
  uiModules: ['surfaces', 'core'],
  subpaths: ['./ui'],
  coveredBrowserGlobals: {
    AgyUI: ['formatStatusBadge', 'formatBadgeLabel', 'renderCountPill'],
  },
  demos: [
    {
      id: 'badges-all-states',
      heading: 'Status Badges, Indicator Dots & Count Pills',
      description:
        'Badges pair soft translucent status fills with `--agy-ok`, `--agy-warn`, `--agy-err`, and `--agy-info` foregrounds across light, dark, and high-contrast themes.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<span class="agy-badge running"><span class="agy-badge-dot"></span>Running</span>
<span class="agy-badge hibernated"><span class="agy-badge-dot"></span>Hibernated</span>
<span class="agy-badge stopped"><span class="agy-badge-dot"></span>Stopped</span>
<span class="agy-badge errored"><span class="agy-badge-dot"></span>Errored</span>
<span class="agy-badge starting"><span class="agy-badge-dot"></span>Starting</span>
<span class="agy-count-pill">42</span>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `const { html, formatStatusBadge } = window.AgyUI;

const { label, state } = formatStatusBadge(daemon.status, daemon.isRunning, daemon.isErrored);
const badgeEl = html\`
  <span class="agy-badge \${state}">
    <span class="agy-badge-dot"></span>
    \${label}
  </span>
\`;`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'badges-api',
      heading: 'Badge Helpers & State Classes',
      columns: ['Symbol / Class', 'Signature / Aliases', 'Description'],
      rows: [
        ['formatStatusBadge', 'formatStatusBadge(rawBadge, isRunning?, isErrored?) -> { label, state }', 'Maps Language Server status strings (`RUNNING`, `HIBERNATED`, `STOPPED`, `ERRORED`, `STARTING`) to `{ label, state }`.'],
        ['formatBadgeLabel', 'formatBadgeLabel(rawBadge) -> string', 'Title-cases raw status strings while preserving uppercase `PID ...` prefixes.'],
        ['renderCountPill', 'renderCountPill(count) -> string', 'Returns escaped `<span class="agy-count-pill">...</span>` HTML string.'],
        ['.agy-badge.running', '.ready, .ok', 'Green active/healthy state (`--agy-ok`).'],
        ['.agy-badge.hibernated', '.warn', 'Amber warning/idle state (`--agy-warn`).'],
        ['.agy-badge.stopped', '.off, .builtin', 'Muted neutral state (`--agy-sunken` / `--agy-ink-faint`).'],
        ['.agy-badge.errored', '.error, .crit', 'Red failure state (`--agy-err` / `--agy-bad`).'],
        ['.agy-badge.starting', '.active, .update, .accent', 'Blue informational/in-progress state (`--agy-info`).'],
        ['.agy-status-dot', '.running, .hibernated, .errored, .update', 'Standalone `6×6px` circular status indicator used inside tabs, overflow lists, and card titles.'],
      ],
    },
  ],
};
