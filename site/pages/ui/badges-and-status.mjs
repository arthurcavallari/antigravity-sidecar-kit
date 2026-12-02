export default {
  id: 'components-badges',
  route: '/components/badges/',
  section: 'UI Components',
  title: 'Badges, Status Dots & Count Pills',
  description:
    'Shows daemon status with badges (`.agy-badge`), 6px status dots (`.agy-status-dot`) and count pills (`.agy-count-pill`), and normalizes status strings with `formatStatusBadge`.',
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
        'Each state uses a fixed translucent fill and a foreground from the host `--status-ok|warn|err|info` token, falling back to `--agy-ok`, `--agy-warn`, `--agy-err`, `--agy-info`.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML',
          lang: 'html',
          code: `<span class="agy-badge running"><span class="agy-badge-dot"></span>Running</span>
<span class="agy-badge hibernated"><span class="agy-badge-dot"></span>Hibernated</span>
<span class="agy-badge stopped"><span class="agy-badge-dot"></span>Stopped</span>
<span class="agy-badge errored"><span class="agy-badge-dot"></span>Error</span>
<span class="agy-badge starting"><span class="agy-badge-dot"></span>Starting</span>
<span class="agy-count-pill">42</span>`,
        },
        {
          label: 'AgyUI.html',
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
        ['formatStatusBadge', 'formatStatusBadge(rawBadge = "", isRunning = false, isErrored = false) -> { label, state }', 'Returns a label and an `.agy-badge` state class. `isRunning` → `running`; else `isErrored` → `errored` (label `"Error"`). Otherwise matches exact uppercase strings: `RUNNING`, `ERRORED`, `HIBERNATED`, `STOPPED`, `STARTING`. Any other string (including lowercase `"running"`) is sentence-cased with `state: "stopped"`; empty input returns `{ label: "Stopped", state: "stopped" }`.'],
        ['formatBadgeLabel', 'formatBadgeLabel(rawBadge = "") -> string', 'Trims the input, then uppercases the first character and lowercases the rest (`"HIBERNATED SOON"` → `"Hibernated soon"`). Returns input starting with `PID` (case-insensitive) unchanged. Returns `""` for empty or nullish input.'],
        ['renderCountPill', 'renderCountPill(count) -> string', 'Returns escaped `<span class="agy-count-pill">...</span>` HTML string.'],
        ['.agy-badge-dot', '—', '6×6px dot inside `.agy-badge`; uses the badge state color.'],
        ['.agy-count-pill', '—', 'Neutral pill (`--agy-sunken` fill, `--agy-ink-soft` text, `--text-xs`). `renderCountPill()` emits it.'],
        ['.agy-badge.running', '.ready, .ok', 'Green active/healthy state (`--agy-ok`).'],
        ['.agy-badge.hibernated', '.warn', 'Amber warning/idle state (`--agy-warn`).'],
        ['.agy-badge.stopped', '.off, .builtin', 'Muted neutral state (`--agy-sunken` / `--agy-ink-faint`).'],
        ['.agy-badge.errored', '.error, .crit', 'Red failure state (`--agy-err` / `--agy-bad`).'],
        ['.agy-badge.starting', '.active, .update, .accent', 'Blue informational/in-progress state (`--agy-info`).'],
        ['.agy-status-dot', '.running, .hibernated, .errored, .update', '6×6px circle. Modifiers: `.running` (ok), `.hibernated` (warn), `.errored` (err), `.update` (info). Any other class, including `stopped` and `starting` from `formatStatusBadge`, renders the neutral `--agy-ink-soft` dot; use `.update` for a blue in-progress dot.'],
      ],
    },
  ],
};
