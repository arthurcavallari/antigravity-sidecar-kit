const BUILT_IN_ICON_NAMES = [
  'folder',
  'globe',
  'keep',
  'extension',
  'splitscreen',
  'splitscreen_vertical_add',
  'add',
  'play_arrow',
  'pause',
  'refresh',
  'close',
  'bolt',
  'check',
  'code_blocks',
  'dock_to_right',
  'delete',
  'download',
  'link',
  'search',
  'verified',
  'shield',
  'settings',
  'terminal',
  'chat',
  'open_in_new',
  'expand_more',
  'overview',
  'warning',
  'error',
  'restart_alt',
  'grid_view',
];

export default {
  id: 'ui-icons',
  route: '/ui/icons/',
  section: 'UI System',
  title: 'Icons (`AgyUI.ICONS`)',
  description:
    'Render 31 Material Symbols icons embedded as SVG path data (no font or network request) with `iconSvg()` and `iconEl()`, and add your own with `registerIcons()`.',
  uiModules: ['core', 'surfaces'],
  subpaths: ['./ui'],
  coveredIcons: BUILT_IN_ICON_NAMES,
  coveredBrowserGlobals: {
    AgyUI: ['ICONS', 'registerIcons', 'iconSvg', 'iconEl'],
  },
  demos: [
    {
      id: 'icons-gallery',
      heading: 'Interactive Icon Gallery (Click to Copy)',
      description:
        'Filter all 31 built-in icons (`folder`, `globe`, `keep`, `extension`, `splitscreen`, `splitscreen_vertical_add`, `add`, `play_arrow`, `pause`, `refresh`, `close`, `bolt`, `check`, `code_blocks`, `dock_to_right`, `delete`, `download`, `link`, `search`, `verified`, `shield`, `settings`, `terminal`, `chat`, `open_in_new`, `expand_more`, `overview`, `warning`, `error`, `restart_alt`, `grid_view`), switch pixel sizes, and click any tile to copy its `AgyUI.iconSvg(...)` call.',
      defaultWidth: 'full',
      hideWidthSwitcher: true,
      snippets: [
        {
          label: 'DOM & HTML Helpers',
          lang: 'js',
          code: `const { iconEl, iconSvg, registerIcons } = window.AgyUI;

// 1. Create a real <svg class="agy-icon" aria-hidden="true"> node
buttonEl.prepend(iconEl('terminal', 16));

// 2. Render inline SVG string inside markup
const iconHtml = iconSvg('verified', 14);
const badgeMarkup = \`<span class="agy-badge running">\${iconHtml} Verified</span>\`;

// 3. Register custom 0 -960 960 960 Material Symbols SVG path data
registerIcons({
  rocket: 'M220-160l60-180...',
});`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'icons-api',
      heading: 'Icon Registry API (`window.AgyUI`)',
      columns: ['Symbol', 'Signature', 'Return', 'Description'],
      rows: [
        ['ICONS', 'Record<string, string>', 'Object', 'Mutable map of icon name -> Material Symbols `viewBox="0 -960 960 960"` SVG path data. `terminal` is special-cased: `iconSvg` ignores its entry and renders a built-in 24×24 SVG.'],
        ['iconSvg', 'iconSvg(name, size = 16, className = "")', 'string', 'Returns an `<svg aria-hidden="true" class="agy-icon ...">` string (falls back to `code_blocks` when `name` is unknown).'],
        ['iconEl', 'iconEl(name, size = 16, className = "")', 'SVGElement', 'Parses `iconSvg(...)` and returns the live `<svg>` element ready for `appendChild` or `AgyUI.html` interpolation.'],
        ['registerIcons', 'registerIcons(customMap)', 'void', '`Object.assign`s `{ [name]: svgPathD }` (paths in the `0 -960 960 960` viewBox) into `AgyUI.ICONS`. Existing names can be overridden, except `terminal`, which `iconSvg` always renders from a built-in 24×24 SVG.'],
      ],
    },
  ],
  a11y: [
    '`iconSvg` and `iconEl` always emit `aria-hidden="true"` so decorative icons inside labelled buttons are not announced twice; icon-only `.agy-icon-btn` controls must set `aria-label`.',
  ],
};
