export default {
  id: 'ui-themes',
  route: '/ui/themes/',
  section: 'UI Foundations',
  title: 'Design Tokens & Themes',
  description:
    'Adaptive `--agy-*` CSS custom properties, 19 built-in Antigravity IDE presets, Normal/High contrast modes, Onyx UX radii, and `forced-colors` support.',
  subpaths: ['./theme', './shell'],
  demos: [
    {
      id: 'themes-matrix',
      heading: '19 Built-In Antigravity IDE Theme Presets',
      description:
        'Click any preset tile below to apply its `resolveHostTheme()` CSS variables across the entire documentation site and every live component demo.',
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
  /* Guaranteed >= 4.6:1 WCAG contrast across all 19 presets */
  color: var(--agy-ink-soft);
}`,
        },
      ],
    },
    {
      id: 'themes-tokens-live',
      heading: 'Live `--agy-*` Semantic Token Swatches',
      description:
        'Swatches reflect the currently active IDE theme and High Contrast mode (`Default Dark` and `Default Light` automatically activate pill/16px Onyx radii via `data-newux-theme="onyx"`).',
      defaultWidth: 'full',
      hideWidthSwitcher: true,
      snippets: [
        {
          label: 'Onyx UX Body Attribute',
          lang: 'html',
          code: `<!-- Enables Antigravity 2.29+ pill controls and 16px card radii -->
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
        ['--agy-ink-soft', '88% --agy-ink + --agy-canvas', 'Secondary body copy (>= 4.6:1 WCAG AA contrast across all presets)'],
        ['--agy-ink-faint', 'var(--muted-foreground)', 'Captions, placeholders, timestamps, and disabled labels'],
        ['--agy-accent', 'var(--primary)', 'Primary brand/CTA fill, active switches, and focus rings'],
        ['--agy-accent-soft', '10%–16% --agy-accent', 'Active nav tint and card highlight halo'],
        ['--agy-rule', 'var(--border)', '1px hairline dividers, card edges, and input borders'],
        ['--agy-ok / --agy-warn / --agy-err', '--success / --warning / --error', 'Semantic status badge, dot, and banner colors'],
        ['--agy-font-sans / --agy-font-mono', '--font-sans / --font-mono', 'Host UI and editor monospace font stacks'],
        ['--text-xs .. --text-lg', '--app-font-scale', 'Typography scale tracking host `jetski.fontSize`'],
      ],
    },
  ],
  a11y: [
    '`@media (forced-colors: active)` automatically remaps `--agy-*` tokens to Windows High Contrast system colors (`Canvas`, `CanvasText`, `ButtonFace`, `ButtonBorder`, `Highlight`).',
    '`:focus-visible` applies a 2px `--nux-focus-ring` outline with 2px offset across buttons, inputs, selects, links, and `[tabindex]` elements unless `.no-focus-ring` is set.',
  ],
};
