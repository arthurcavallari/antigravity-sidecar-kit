export default {
  id: 'sdk-theme',
  route: '/sdk/theme/',
  section: 'Sidecar SDK',
  title: 'Host Theme & Contrast Resolver (`./theme`)',
  description:
    'Resolves the host theme on the server (`resolveHostTheme`), reads the contrast and font size from `app_storage.json`, and proxies the Language Server stylesheet inside `@layer agy-host` (`fetchHostStylesheet`).',
  subpaths: ['./theme'],
  coveredExports: {
    './theme': [
      'BUILT_IN_THEMES',
      'ONYX_THEME_TOKENS',
      'resolveHostTheme',
      'readHostContrast',
      'readHostThemePreset',
      'readHostPluginThemeCache',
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
// theme.cssVariables -> { '--background': '...', '--app-font-scale': '1', ... }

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
        ['BUILT_IN_THEMES', 'Readonly<{ light: Record<string, PresetSeed>, dark: Record<string, PresetSeed> }>', 'Seed colors (`background`, `foregroundOverride`, `primary`, optional `primaryForegroundOverride`/`codeForegroundOverride`) for 19 presets: 7 light, 12 dark, 16 distinct names. `Default Light`/`Default Dark` render from `ONYX_THEME_TOKENS`.'],
        ['ONYX_THEME_TOKENS', 'Readonly<{ light: { normal, high }, dark: { normal, high } }>', 'Onyx token maps (the Antigravity default look) across light/dark and normal/high contrast modes.'],
        ['resolveHostTheme', 'resolveHostTheme(input = CONFIG_JSON_PATH, appStoragePath?) -> ResolvedTheme', 'Returns `{ theme, mode, themeType, contrast, isDark, luminance, fontSizePx, fontScale, cssVariables, vars }`. `input` is a settings-file path or object (`{ themeMode, preset, pluginThemeLight, pluginThemeDark, themes, contrast, ... }`). Also reads `jetski.pluginThemePresetCache.v1` and applies Antigravity 2.41.3+ extra plugin theme seeds (enabled by default in Antigravity 2.42.0+: `sidebar`, `card`, `homeGlow`, `border`, `cardBorder`, `link`, `success`, `warning`, `error`, `*Strong`, plus recomputed `--onyx-*` card offsets).'],
        ['readHostContrast', 'readHostContrast(storagePath?) -> 1 | 2', 'Reads `"jetski.contrast"` from `app_storage.json` (`1` normal, `2` high; `1` if missing). Results for the default path are cached until the file mtime changes.'],
        ['readHostThemePreset', 'readHostThemePreset(storagePath?, mode?) -> string', 'Reads `"theme-preset-dark"` or `"theme-preset-light"` from `app_storage.json`.'],
        ['readHostPluginThemeCache', 'readHostPluginThemeCache(storagePath?) -> { light?: { name, colors }, dark?: { name, colors } }', 'Reads and sanitizes `"jetski.pluginThemePresetCache.v1"` from `app_storage.json` for Antigravity 2.41.3+ extra plugin theme seeds (`sidebar`, `card`, `homeGlow`, `border`, `cardBorder`, `link`, `success`, `warning`, `error`, and `*Strong` variants).'],
        ['readHostFontSize', 'readHostFontSize(storagePath?) -> { fontSizePx, fontScale }', 'Reads `"jetski.fontSize"` from `app_storage.json` and normalizes pixel/scale metrics.'],
        ['normalizeHostFontSize', 'normalizeHostFontSize(raw) -> { fontSizePx, fontScale }', 'Maps `small|sm` to 12px, `normal|default|md` to 14px, and `large|lg` to 16px. Numbers below 4 are scales clamped to 0.75-1.5. Other numbers or `"Npx"` strings are pixels clamped to 10.5-21. Invalid input gives `{ fontSizePx: 14, fontScale: 1 }`.'],
        ['fetchHostStylesheet', 'fetchHostStylesheet({ lsAddress?, fetchFn?, forceRefresh? }?) -> Promise<string>', 'Fetches the Language Server stylesheet: links found in `<lsAddress>/` first, then `/compiled_tailwind.css`, each with a 1.5s timeout. Responses that are not `text/css` or start with `<` are skipped. Removes `!important`, wraps the rules in `@layer agy-host`, and keeps `@property` rules outside the layer. Returns `\'\'` if `lsAddress` (default `ANTIGRAVITY_LS_ADDRESS`) is unset or nothing loads. Cached per `lsAddress`; pass `forceRefresh` to bypass the cache.'],
        ['parseCssColor', 'parseCssColor(raw) -> [r, g, b] | null', 'Parses 3/4/6/8-digit hex, `rgb()`/`rgba()`, and `hsl()`/`hsla()` (including CSS Color 4 syntax).'],
        ['computeRelativeLuminance', 'computeRelativeLuminance(rgbOrStr) -> number | null', 'Computes WCAG 2.1 sRGB relative luminance (`0..1`).'],
      ],
    },
  ],
};
