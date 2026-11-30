export default {
  id: 'components-buttons',
  route: '/components/buttons/',
  section: 'Components',
  title: 'Buttons & Icon Buttons',
  description:
    'Styles pill and icon buttons (`.agy-btn`, `.agy-icon-btn`) to match Antigravity\'s own Button component: five variants, four heights, and a `.spinning` state for icons.',
  uiModules: ['controls', 'surfaces'],
  subpaths: ['./ui'],
  demos: [
    {
      id: 'buttons-variants',
      heading: 'Button Variants',
      description:
        'Supports both hyphenated (`.agy-btn-primary`) and modifier (`.agy-btn.primary`) class conventions.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<button type="button" class="agy-btn agy-btn-primary">Primary</button>
<button type="button" class="agy-btn agy-btn-secondary">Secondary</button>
<button type="button" class="agy-btn agy-btn-outline">Outline</button>
<button type="button" class="agy-btn agy-btn-danger">Danger</button>
<button type="button" class="agy-btn agy-btn-ghost">Ghost</button>
<button type="button" class="agy-btn agy-btn-primary" disabled>Disabled</button>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `const { html } = window.AgyUI;

const actions = html\`
  <div class="agy-card-actions">
    <button type="button" class="agy-btn agy-btn-ghost" onClick=\${onCancel}>Cancel</button>
    <button type="button" class="agy-btn agy-btn-primary" ?disabled=\${busy} onClick=\${onSave}>
      Apply Changes
    </button>
  </div>
\`;`,
        },
      ],
    },
    {
      id: 'buttons-sizes-icons',
      heading: 'Sizes, Leading Icons & `.agy-icon-btn`',
      description:
        'Default `.agy-btn` height is 28px with 14px text and 10px side padding (Antigravity\'s "sm" button). Add `.has-icon` for balanced optical padding, or use `.agy-icon-btn` (`24×24px`, `28×28px` inside `.agy-chrome-bar`) with `.spinning` for active refresh tasks.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<button type="button" class="agy-btn agy-btn-xs agy-btn-secondary">Extra Small (24px)</button>
<button type="button" class="agy-btn agy-btn-primary has-icon">Default (28px)</button>
<button type="button" class="agy-btn agy-btn-md agy-btn-outline">Medium (32px)</button>
<button type="button" class="agy-btn agy-btn-lg agy-btn-primary">Large (36px)</button>
<button type="button" class="agy-icon-btn spinning" aria-label="Refreshing"><!-- AgyUI.iconSvg('refresh', 16) --></button>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `const { html, iconEl } = window.AgyUI;

const refreshBtn = html\`
  <button
    type="button"
    class="agy-icon-btn \${loading ? 'spinning' : ''}"
    aria-label="Refresh status"
    onClick=\${refresh}
  >
    \${iconEl('refresh', 16)}
  </button>
\`;`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'button-classes-api',
      heading: 'Button CSS Classes (`controls.css`)',
      columns: ['Class', 'Dimensions', 'Description'],
      rows: [
        ['.agy-btn', '28px height', 'Base button: `--agy-control` fill, `--secondary-foreground` text, pill radius when the host defines `--nux-radius-pill` (else `--agy-radius-md`). Looks the same as `.agy-btn-secondary`.'],
        ['.agy-btn-primary / .primary', '28px height', 'High-emphasis `--agy-accent` fill with `--primary-foreground` text.'],
        ['.agy-btn-secondary / .secondary', '28px height', '`--agy-control` fill; text changes to `--agy-ink` on hover and focus.'],
        ['.agy-btn-outline / .outline', '28px height', 'Transparent fill with 1px `--agy-rule` border.'],
        ['.agy-btn-danger / .danger', '28px height', '`--color-red-500` fill (fallback `#de5555`), `--color-red-600` on hover, white text.'],
        ['.agy-btn-ghost / .ghost', '28px height', 'Borderless muted label button filling `--agy-control` on hover.'],
        ['.agy-btn-xs / -md / -lg', '24px / 32px / 36px', 'Explicit size modifiers; combine with `.has-icon` when prepending an SVG icon.'],
        ['.agy-icon-btn', '24×24px', 'Square/circular icon-only button; add `.active` for pressed toggle or `.spinning` to rotate child `<svg>`.'],
      ],
    },
  ],
  a11y: [
    'Always specify `type="button"` on non-submit buttons and `aria-label` on icon-only `.agy-icon-btn` elements.',
    '`.agy-btn` with `aria-pressed="true"` or `.active` gets the `--agy-control` pressed style. `.agy-icon-btn` needs `.active`, so set both `.active` and `aria-pressed` on icon toggles.',
  ],
};
