export default {
  id: 'components-layout',
  route: '/components/layout/',
  section: 'Components',
  title: 'Chrome Bar, Toolbars & Split Sash',
  description:
    'Top 36px window chrome bars (`.agy-chrome-bar`), secondary filter toolbars (`.agy-toolbar`), and pointer/keyboard resizable split panes (`<agy-split-sash>`, `bindSplitResize`).',
  uiModules: ['layout'],
  subpaths: ['./ui'],
  coveredElements: ['agy-split-sash'],
  coveredBrowserGlobals: {
    AgyUI: ['bindSplitResize'],
  },
  demos: [
    {
      id: 'layout-chrome-toolbar',
      heading: 'Sidecar Chrome Bar & Secondary Toolbar',
      description:
        'Combine `.agy-chrome-bar` (36px header housing `.agy-tab-strip` and `.agy-chrome-actions`) with `.agy-toolbar` for dense Auxiliary Pane headers.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<header class="agy-chrome-bar">
  <agy-tab-strip id="pane-tabs"></agy-tab-strip>
  <div class="agy-chrome-actions">
    <button type="button" class="agy-icon-btn" aria-label="Restart"></button>
  </div>
</header>
<div class="agy-toolbar">
  <span class="agy-badge running">Connected</span>
  <button type="button" class="agy-btn agy-btn-xs">Clear</button>
</div>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `const { html, iconEl } = window.AgyUI;

const header = html\`
  <header class="agy-chrome-bar">
    <agy-tab-strip .tabs=\${tabs}></agy-tab-strip>
    <div class="agy-chrome-actions">
      <button type="button" class="agy-icon-btn" aria-label="Restart" onClick=\${restart}>
        \${iconEl('restart_alt', 16)}
      </button>
    </div>
  </header>
\`;`,
        },
      ],
    },
    {
      id: 'layout-split-sash',
      heading: 'Resizable Split Sash (`<agy-split-sash>`)',
      description:
        'Drag the divider or focus it with `Tab` and press `ArrowLeft` / `ArrowRight` (`Shift` for 40px steps, `Home` / `End` for bounds).',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<div class="split-row" style="display: flex; height: 240px;">
  <section id="left-pane" style="width: 45%;"></section>
  <agy-split-sash direction="horizontal" min-ratio="0.2" max-ratio="0.8"></agy-split-sash>
  <section id="right-pane" style="flex: 1;"></section>
</div>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `const { html } = window.AgyUI;

const sash = html\`
  <agy-split-sash
    direction="horizontal"
    min-ratio="0.2"
    max-ratio="0.8"
    onSplitResize=\${(e) => {
      leftPane.style.width = \`\${Math.round(e.detail.ratio * 100)}%\`;
    }}
  ></agy-split-sash>
\`;`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'layout-api',
      heading: 'Layout Classes & `<agy-split-sash>` API',
      columns: ['Symbol / Class', 'Signature / Attributes', 'Description'],
      rows: [
        ['<agy-split-sash>', 'direction="vertical|horizontal", min-ratio="0.15", max-ratio="0.85"', 'Light-DOM separator element dispatching `split-resize-start`, `split-resize` (`{ detail: { ratio } }`), and `split-resize-end`.'],
        ['bindSplitResize', 'bindSplitResize(handleEl, opts) -> cleanupFn', 'Imperative helper attaching pointer capture (`body.resizing-split`, disabling child `iframe` pointer interception) and ARIA separator keyboard controls.'],
        ['.agy-chrome-bar', '36px flex row', 'Top header bar with subtle bottom inset rule (`1px ButtonBorder` in Forced Colors Mode) and `28×28px` `.agy-icon-btn` sizing.'],
        ['.agy-chrome-actions', 'Flex action cluster', 'Right-aligned icon button container inside `.agy-chrome-bar`.'],
        ['.agy-toolbar', 'Wrapping sub-bar', 'Secondary `--agy-sunken` toolbar with `8px 12px` padding and bottom `--agy-rule` border.'],
      ],
    },
  ],
  a11y: [
    '`<agy-split-sash>` automatically sets `role="separator"`, `tabindex="0"`, `aria-orientation`, `aria-valuemin`, `aria-valuemax`, and live `aria-valuenow` percentages, supporting `ArrowUp`/`ArrowDown` (vertical) or `ArrowLeft`/`ArrowRight` (horizontal) plus `Home` and `End`.',
  ],
};
