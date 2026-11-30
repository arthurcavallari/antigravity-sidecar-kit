export default {
  id: 'ui-themes',
  route: '/ui/themes/',
  section: 'UI Foundations',
  title: 'Design Tokens & Themes',
  description:
    'Style a sidecar with `--agy-*` CSS custom properties that follow the host theme, across 19 built-in Antigravity presets, Normal/High contrast, and `forced-colors`.',
  subpaths: ['./theme', './shell'],
  sections: [
    {
      id: 'presets-and-onyx',
      heading: 'Presets, Onyx & Font Size',
      blocks: [
        {
          type: 'p',
          text: 'The 19 built-in presets are 7 light and 12 dark (16 distinct names). Onyx is the current Antigravity default look (presets `Default Light` / `Default Dark`): pill-shaped controls and 12-24px radii. Font size follows the IDE `jetski.fontSize` setting in `app_storage.json`.',
        },
      ],
    },
  ],
  demos: [
    {
      id: 'themes-matrix',
      heading: '19 Built-In Antigravity IDE Theme Presets',
      description:
        'Click a preset tile to apply its `resolveHostTheme()` variables to this site. The docs write the resolved `--agy-*` values directly. A sidecar running `/shell.js` derives `--agy-*` from the host vars in `/shell.css`, so `--agy-ink-soft` can differ (see the token table).',
      defaultWidth: 'full',
      hideWidthSwitcher: true,
      snippets: [
        {
          label: 'Node Backend (./theme)',
          lang: 'js',
          code: `import { BUILT_IN_THEMES, resolveHostTheme } from 'antigravity-sidecar-kit/theme';

const theme = resolveHostTheme({
  themeMode: 'dark',
  preset: 'Tokyo Night',
  contrast: 1, // 1 = normal, 2 = high contrast
});
// theme.cssVariables -> { '--background': '#1A1B26', '--foreground': '#A9B1D6', '--primary': '#7AA2F7', ... }`,
        },
        {
          label: 'CSS Usage (--agy-*)',
          lang: 'css',
          code: `.my-panel {
  background: var(--agy-canvas);
  color: var(--agy-ink);
  border: 1px solid var(--agy-rule);
  border-radius: var(--nux-radius-lg, var(--agy-radius-lg));
}

.my-panel-subtitle {
  /* 88% ink mixed into the canvas: >= 4.6:1 on 18 of 19 presets; Everforest Light measures 3.88:1 */
  color: var(--agy-ink-soft);
}`,
        },
      ],
    },
    {
      id: 'themes-tokens-live',
      heading: 'Live `--agy-*` Semantic Token Swatches',
      description:
        'Swatches reflect the active preset and High Contrast mode. Presets `Default Dark` and `Default Light` (Onyx) activate the pill and 16px Onyx radii through `data-newux-theme="onyx"`.',
      defaultWidth: 'full',
      hideWidthSwitcher: true,
      snippets: [
        {
          label: 'Onyx radii (managed by /shell.js)',
          lang: 'html',
          code: `<!-- /shell.js sets this for Default Light/Dark (Onyx) payloads and removes it for other presets.
     Set it by hand only when you do not load /shell.js.
     Pill controls are styled after Antigravity 2.29. -->
<body data-newux-theme="onyx">
  <button class="agy-btn agy-btn-primary">Pill Action</button>
</body>`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'agy-css-tokens-table',
      heading: 'Adaptive `--agy-*` Shell Tokens (`/shell.css`)',
      columns: ['Token', 'Host Fallback Source', 'Purpose'],
      rows: [
        ['--agy-canvas', 'var(--background)', 'Root sidecar pane background fill'],
        ['--agy-card', 'var(--card)', 'Elevated card, popover, menu, and modal surface'],
        ['--agy-sunken', 'var(--muted)', 'Search boxes, text inputs, selects, and muted wells'],
        ['--agy-control', 'var(--secondary)', 'Buttons, active tabs, and hover/selected list items'],
        ['--agy-hover', 'var(--muted)', 'Subtle interactive hover background'],
        ['--agy-ink', 'var(--foreground)', 'Primary high-contrast text and active icons'],
        ['--agy-ink-soft', '88% --agy-ink + --agy-canvas', 'Secondary body copy. Fixed `color-mix(in srgb, var(--agy-ink) 88%, var(--agy-canvas))`; measures >= 4.6:1 on every built-in preset except Everforest Light (3.88:1).'],
        ['--agy-ink-faint', 'var(--muted-foreground)', 'Captions, placeholders, timestamps, and disabled labels'],
        ['--agy-accent', 'var(--primary)', 'Primary brand/CTA fill, active switches, and focus rings'],
        ['--agy-accent-soft', '10%–16% --agy-accent', 'Active nav tint and card highlight halo'],
        ['--agy-rule', 'var(--border)', '1px hairline dividers, card edges, and input borders'],
        ['--agy-ok / --agy-warn / --agy-err', '`--agy-err` -> `var(--error)` (both modes); `--agy-ok` -> `var(--success)` and `--agy-warn` -> `var(--warning)` in dark mode only. Light mode uses fixed `#188038` / `#b06000`.', 'Semantic status badge, dot, and banner colors'],
        ['--agy-font-sans / --agy-font-mono', '--font-sans / --font-mono', 'Host UI and editor monospace font stacks'],
        ['--text-xs | --text-sm | --text-compact | --text-base | --text-lg', '--app-font-scale', 'Typography scale tracking host `jetski.fontSize`'],
        ['--agy-radius-sm|md|lg|xl', 'var(--radius-sm|md|lg|xl)', 'Corner radii (0.25/0.375/0.5/0.75rem fallbacks)'],
        ['--nux-radius-md|lg|xl|2xl|pill', 'set by `body[data-newux-theme="onyx"]`', 'Onyx radii (12/16/20/24/9999px); undefined outside Onyx'],
        ['--agy-card-edge', 'var(--card-border)', 'Card border'],
        ['--agy-raised', '—', 'Raised surface over a card'],
        ['--agy-pressed', '—', 'Pressed-state fill'],
        ['--agy-accent-ink', '—', 'Accent-tinted text'],
        ['--agy-info', 'var(--link)', 'Info status color'],
        ['--nux-focus-ring', '—', '`:focus-visible` outline color'],
        ['--agy-dur / --agy-ease', '--default-transition-*', 'Motion timing'],
      ],
    },
  ],
  a11y: [
    '`@media (forced-colors: active)` remaps `--agy-*` tokens to Windows High Contrast system colors (`Canvas`, `CanvasText`, `ButtonFace`, `ButtonBorder`, `Highlight`).',
    '`:focus-visible` applies a 2px `--nux-focus-ring` outline with 2px offset across buttons, inputs, selects, links, and `[tabindex]` elements unless `.no-focus-ring` is set.',
  ],
};
