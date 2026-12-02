export default {
  id: 'components-layout',
  route: '/components/layout/',
  section: 'UI Components',
  title: 'Chrome Bar, Toolbars & Split Sash',
  description:
    'Lays out sidecar chrome with a 36px header bar (`.agy-chrome-bar`), a secondary filter toolbar (`.agy-toolbar`), and split-pane dividers (`<agy-split-sash>`, `bindSplitResize`) that report a 0 to 1 ratio on pointer drag and arrow keys. You apply the ratio to your panes.',
  uiModules: ['layout', 'tabs', 'controls', 'surfaces'],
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
    <button type="button" class="agy-icon-btn" aria-label="Restart"><!-- AgyUI.iconSvg('restart_alt', 16) --></button>
  </div>
</header>
<div class="agy-toolbar">
  <span class="agy-badge running">Connected</span>
  <button type="button" class="agy-btn agy-btn-xs">Clear</button>
</div>`,
        },
        {
          label: 'AgyUI.html',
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
        'Drag the divider or focus it with `Tab` and press `ArrowLeft` / `ArrowRight` (`Shift` for 40px steps, `Home` / `End` for bounds). The sash only reports the ratio; the demo applies it in a `split-resize` listener.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<div class="split-row" style="display: flex; height: 240px;">
  <section id="left-pane" style="width: 45%;"></section>
  <agy-split-sash direction="horizontal" min-ratio="0.2" max-ratio="0.8" aria-label="Resize panes"></agy-split-sash>
  <section id="right-pane" style="flex: 1;"></section>
</div>
<script type="module">
  const left = document.getElementById('left-pane');
  document.querySelector('agy-split-sash').addEventListener('split-resize', (e) => {
    left.style.width = \`\${Math.round(e.detail.ratio * 100)}%\`;
  });
</script>`,
        },
        {
          label: 'AgyUI.html',
          lang: 'js',
          code: `const { html } = window.AgyUI;

const sash = html\`
  <agy-split-sash
    direction="horizontal"
    min-ratio="0.2"
    max-ratio="0.8"
    aria-label="Resize panes"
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
        ['<agy-split-sash>', 'direction="vertical" (stacked, default) or "horizontal" (side-by-side), min-ratio (0.15), max-ratio (0.85)', 'Separator that reports the pointer or keyboard position as a 0 to 1 ratio of its parent (or `.containerEl`) width or height. Dispatches bubbling `split-resize` (`detail: { ratio }`) plus `split-resize-start` and `split-resize-end` (no detail). It does not resize panes; set sizes in your `split-resize` listener. `direction` is read on connect, while `min-ratio` and `max-ratio` are re-read on every move or key press. Moving the element (remove, then re-insert) rebinds its listeners.'],
        ['bindSplitResize', 'bindSplitResize(handleEl, { containerEl?, direction?, minRatio?, maxRatio?, stepPx?, onResizeStart?, onResize?, onResizeEnd? }) -> cleanup | null', 'Adds separator ARIA, pointer-capture drag, and arrow/Home/End keys to any element. `containerEl` may be an element or a function. During a drag, adds `body.resizing-split` (or `-h`), which turns off pointer events on all iframes. Re-binding the same handle cleans up the previous binding. Returns `null` without a handle.'],
        ['.agy-chrome-bar', '36px flex row', 'Top header bar with subtle bottom inset rule (`1px ButtonBorder` in Forced Colors Mode) and `28×28px` `.agy-icon-btn` sizing.'],
        ['.agy-chrome-actions', 'Flex action cluster', 'Non-shrinking icon-button group (2px gap). Sits at the right when a flexible `.agy-tab-strip` precedes it; otherwise add `margin-left: auto`.'],
        ['.agy-toolbar', 'Wrapping sub-bar', 'Secondary `--agy-sunken` toolbar with `8px 12px` padding and bottom `--agy-rule` border.'],
      ],
    },
  ],
  a11y: [
    '`<agy-split-sash>` sets `role="separator"`, `tabindex="0"`, and `aria-orientation` on connect. `aria-valuemin`, `aria-valuemax`, and `aria-valuenow` (percent) appear after the first drag or key press. Add `aria-label` yourself. Keys: `ArrowUp`/`ArrowDown` (vertical) or `ArrowLeft`/`ArrowRight` (horizontal), 20px per press (40px with `Shift`), `Home`/`End` jump to min/max.',
  ],
};
