export default {
  id: 'sdk-theme',
  route: '/sdk/theme/',
  section: 'Backend & Plugin SDK',
  title: 'Host Theme & Contrast Resolver (`./theme`)',
  description:
    'Server-side theme seed resolver (`resolveHostTheme`), `app_storage.json` contrast & font-scale readers, built-in preset tables (`BUILT_IN_THEMES`, `ONYX_THEME_TOKENS`), and `@layer agy-host` stylesheet proxy.',
  subpaths: ['./theme'],
  coveredExports: {
    './theme': [
      'BUILT_IN_THEMES',
      'ONYX_THEME_TOKENS',
      'resolveHostTheme',
      'readHostContrast',
      'readHostThemePreset',
      'readHostFontSize',
      'normalizeHostFontSize',
      'fetchHostStylesheet',
      'parseCssColor',
      'computeRelativeLuminance',
    ],
  },
  sections: [
    {
      id: 'resolving-host-theme-server-side',
      heading: 'Server-Side Theme & Font-Scale Resolution',
      blocks: [
        {
          type: 'code',
          lang: 'js',
          label: 'server-theme.mjs',
          code: `import { resolveHostTheme, fetchHostStylesheet } from 'antigravity-sidecar-kit/theme';

const theme = resolveHostTheme();
// theme.mode -> 'dark' | 'light'
// theme.contrast -> 'normal' | 'high'
// theme.cssVariables -> { '--background': '...', '--foreground': '...', '--app-font-scale': '1', ... }

const layeredCss = await fetchHostStylesheet({ lsAddress: '127.0.0.1:51234' });`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'theme-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/theme`)',
      columns: ['Symbol', 'Signature / Type', 'Description'],
      rows: [
        ['BUILT_IN_THEMES', 'Readonly<{ light: Record<string, Seeds>, dark: Record<string, Seeds> }>', 'Frozen seed definitions for all 19 Antigravity IDE presets (7 light, 12 dark).'],
        ['ONYX_THEME_TOKENS', 'Readonly<{ light: { normal, high }, dark: { normal, high } }>', 'Exact Antigravity Onyx token maps across light/dark and normal/high contrast modes.'],
        ['resolveHostTheme', 'resolveHostTheme(input?, appStoragePath?) -> ThemePayload', 'Resolves `themeMode`, preset/custom seeds, `jetski.contrast`, and `jetski.fontSize` into Hangar `cssVariables` and Context Monitor `vars`.'],
        ['readHostContrast', 'readHostContrast(storagePath?) -> 1 | 2', 'Reads `"jetski.contrast"` from `app_storage.json` with file-descriptor `mtimeMs` caching (`1` normal, `2` high).'],
        ['readHostThemePreset', 'readHostThemePreset(storagePath?, mode?) -> string', 'Reads `"theme-preset-dark"` or `"theme-preset-light"` from `app_storage.json`.'],
        ['readHostFontSize', 'readHostFontSize(storagePath?) -> { fontSizePx, fontScale }', 'Reads `"jetski.fontSize"` from `app_storage.json` and normalizes pixel/scale metrics.'],
        ['normalizeHostFontSize', 'normalizeHostFontSize(raw) -> { fontSizePx, fontScale }', 'Normalizes `"small"`/`"normal"`/`"large"`, scale multipliers (`0.75..1.5`), or pixel strings (`10.5px..21px`).'],
        ['fetchHostStylesheet', 'fetchHostStylesheet({ lsAddress?, fetchFn?, forceRefresh? }?) -> Promise<string>', 'Fetches Antigravity `/compiled_tailwind.css` (discovering hashed CSS links when renamed), rejects HTML SPA fallbacks, and wraps rules in `@layer agy-host`.'],
        ['parseCssColor', 'parseCssColor(raw) -> [r, g, b] | null', 'Parses 3/4/6/8-digit hex, `rgb()`/`rgba()`, and `hsl()`/`hsla()` (including CSS Color 4 syntax).'],
        ['computeRelativeLuminance', 'computeRelativeLuminance(rgbOrStr) -> number | null', 'Computes WCAG 2.1 sRGB relative luminance (`0..1`).'],
      ],
    },
  ],
};
