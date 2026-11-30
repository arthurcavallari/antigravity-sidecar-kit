# `antigravity-sidecar-kit` Interactive Component & SDK Documentation Site Design

## 1. Intent & Why

`antigravity-sidecar-kit` (`v1.9.0`) ships a complete browser UI component library (`AgyUI` in [`lib/ui.mjs`](../../../lib/ui.mjs) + [`lib/ui/`](../../../lib/ui/)), an adaptive host-theme & contrast shell (`AgyShell` in [`lib/shell.mjs`](../../../lib/shell.mjs)), 18 Antigravity IDE theme presets ([`lib/theme-presets.mjs`](../../../lib/theme-presets.mjs)), 19 subpath exports in [`package.json`](../../../package.json) (~140 exported functions and constants), 4 project archetypes, and 5 CLI subcommands ([`bin/cli.mjs`](../../../bin/cli.mjs)).

Today:
1. [`README.md`](../../../README.md) omits `./ui`, `./shell`, `./validator`, `./manifest-validator`, `./hooks`, `./skill-router`, `./binary-stream`, `./models`, and `./launcher` entirely. Sidecar authors must read raw CSS and JS in [`lib/ui/`](../../../lib/ui/) to discover Custom Elements (`<agy-tab-strip>`, `<agy-tab>`, `<agy-toggle-group>`, `<agy-split-sash>`, `<agy-switch>`), modifier classes (`.agy-tab-strip-sub`, `.agy-btn-xs`, `.agy-card-highlight`), and custom event payloads.
2. Stateful visual behaviors—tab strip scroll fade masks, hidden-tab overflow popovers, inline tab rename, drag-to-reorder, toast hover-pause, context menu keyboard navigation, and `--agy-*` contrast adaptation across 18 IDE themes and narrow `~340px` Auxiliary Panes—cannot be visually evaluated from static Markdown or `linkedom` unit tests alone.

This project adds a **zero-dependency, static multi-page documentation and live UI component playground** (modeled on MUI and Bootstrap component docs) deployed to **GitHub Pages** and runnable locally via `npm run docs`, plus machine-readable `/llms.txt` and `/llms-full.txt` bundles for AI coding agents and a strict `npm test` drift gate.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Full Component & SDK Coverage:** Document all 7 `AgyUI` modules (`core`, `tabs`, `tab-drag`, `layout`, `overlays`, `controls`, `surfaces`), all 39 `window.AgyUI` browser APIs, `AgyShell` (`./shell` + all 22 `window.AgyShell` browser APIs), all 18 built-in IDE themes, all 24 built-in icons, all 19 `package.json` subpath exports, all 4 `create-agy` archetypes, and all 5 CLI subcommands.
- **MUI / Bootstrap Component Page Anatomy:** Dedicated page per UI component (~16 UI pages, including `/components/modal/` for `.agy-modal` / `openDownloadModal`) featuring stacked live variant cards, per-demo viewport width toggles (`Full` | `Aux Pane 340px` | `Sidebar 280px`), tabbed syntax-highlighted code snippets (`HTML / Custom Element` vs `AgyUI.html` JSX / JS) with one-click Copy, and structured API + Keyboard/Accessibility tables.
- **Live Antigravity Host Environment Simulation:** Global header controls for all 18 IDE theme presets (`7 light + 11 dark`), `Normal` / `High` contrast, and Onyx UX radius mode (`body[data-newux-theme="onyx"]`), re-theming the entire docs site chrome and every live demo simultaneously with zero flash on navigation.
- **Zero-Dependency Static Builder & Local Dev Server:** Pure Node.js (`>= 20.0.0`) compiler (`scripts/build-docs.mjs`) and SSE live-reload dev server (`scripts/dev-docs.mjs` via `npm run docs`), keeping `linkedom` as the sole `devDependency` in [`package.json`](../../../package.json).
- **Subpath-Agnostic Multi-Page Static HTML:** Emit clean directory routes (`dist/docs/components/tabs/index.html`, `dist/docs/sdk/rpc/index.html`, etc.) using depth-relative asset and navigation links so the exact same build runs at `http://127.0.0.1:4173/` and `https://arthurcavallari.github.io/antigravity-sidecar-kit/`.
- **AI-Agent Documentation (`llms.txt`):** Emit `dist/docs/llms.txt` and `dist/docs/llms-full.txt` from the structured page registry during `docs:build`.
- **Strict `npm test` Drift Gate:** Fail `npm test` if any `package.json` subpath export symbol, `window.AgyShell` / `window.AgyUI` browser-runtime symbol, CLI subcommand, archetype, `AgyUI` module, Custom Element, icon, or built-in theme lacks documentation, if any demo throws in `linkedom`, or if any generated internal link/anchor is broken.
- **Slimmed `README.md`:** Condense [`README.md`](../../../README.md) into a fast Quick Start + compact 19-subpath & UI component directory table linking to the hosted docs site.

### Non-Goals
- Shipping docs source (`site/`) or built static assets (`dist/docs/`) in the published npm tarball (`package.json` `"files"` stays `["bin", "lib", "README.md", "LICENSE"]`).
- Executing live Language Server Connect RPCs or `node:fs` backend calls from the browser on GitHub Pages (backend SDK pages present realistic code examples, signatures, and payload schemas; browser execution is for `AgyUI` / `AgyShell` / theme simulation).
- Introducing third-party static site generators, bundlers, or Markdown/highlighting dependencies (`vitepress`, `astro`, `storybook`, `shiki`, `marked`).

### Anti-Goals (Failure Conditions Even If Tests Pass)
- Horizontal code golfing in `site/` or `scripts/` (must obey 1 CSS property per line, 1 JS statement per line, cohesive `~150–300` line modules).
- Copying or forking `AgyUI` CSS/JS or `resolveHostTheme()` color math into `site/` instead of importing directly from `lib/ui.mjs`, `lib/shell.mjs`, and `lib/theme.mjs`.
- Emitting root-absolute internal paths (`/assets/...`, `/components/...`) that 404 when hosted under `/antigravity-sidecar-kit/` on GitHub Pages.
- Satisfying the `npm test` export-coverage gate via hidden metadata arrays without actually rendering the symbol in the page's visible HTML / API table.

---

## 3. Constraints & Packaging Invariants

1. **Zero Tarball Footprint:** [`package.json`](../../../package.json) retains `"files": ["bin", "lib", "README.md", "LICENSE"]`. [`scripts/pack-smoke.mjs`](../../../scripts/pack-smoke.mjs) will assert that neither `site/` nor `dist/` exists inside the installed npm tarball.
2. **Git Hygiene:** Add `dist/` to [`.gitignore`](../../../.gitignore). Commit `site/`, `scripts/build-docs.mjs`, `scripts/dev-docs.mjs`, `scripts/highlight.mjs`, `test/docs-site.test.mjs`, and `.github/workflows/docs.yml`.
3. **Onyx Selector Compatibility:** [`lib/ui/shell/shell.css`](../../../lib/ui/shell/shell.css) scopes Onyx radii to `body[data-newux-theme='onyx']`. The generated HTML must render `<body data-newux-theme="onyx">` by default and apply any stored user preference via a synchronous inline script immediately inside `<body>` (paired with `<head>` `documentElement` theme/CSS-variable restoration) so neither colors nor border-radii flash on page load.
4. **Demo Stage Containment:** `AgyUI.showToast`, `AgyUI.openContextMenu`, and `AgyUI.openDownloadModal` mount overlays at viewport/document level (`position: fixed`, with `openDownloadModal` also marking sibling `document.body.children` `inert`). Overlay demos (`toast.js`, `context-menu.js`, `modal.js`) must render an inline static anatomy specimen inside the stage card alongside an explicit interactive trigger button ("Show Live Toast", "Open Context Menu", "Open Live Download Modal") so initial page load and `linkedom` mount tests never lock the document `inert`, while user clicks exercise the real runtime functions (Builder Call).

---

## 4. Approaches Considered

### Approach 1 (Selected): Structured ESM Page Registry (`site/pages/**/*.mjs`) + Shared Demo Mounters (`site/demos/*.js`) + Pure-Node Static Compiler (`scripts/build-docs.mjs`)
- **Structure:** Each page is a focused ESM module (`<= 300 lines`) exporting structured metadata (`id`, `route`, `section`, `title`, `description`, `uiModules`, `coveredExports`, `demos`, `sections`, `apiTables`, `a11y`). Interactive browser demos live in `site/demos/*.js` and register mount functions on `window.AgyDocsDemos`. `scripts/build-docs.mjs` bundles production `AgyShell` + `AgyUI` + precomputed `resolveHostTheme()` matrices into `dist/docs/assets/` and compiles every route into static HTML + `search-index.json` + `llms.txt` + `llms-full.txt`.
- **Why Selected:** Eliminates custom Markdown parser edge cases, enables shared demo execution in both real browsers and `linkedom` (`npm test`), and makes 100% export/component/icon/theme coverage verification deterministic.

### Approach 2 (Rejected): Markdown Files (`site/content/**/*.md`) + Custom Zero-Dep Markdown/Directive Parser
- **Why Rejected:** Requires maintaining a custom zero-dependency Markdown + fenced-directive parser (tables, callouts, nested lists, inline HTML escaping, demo slots) and forces `npm test` to scrape rendered HTML/Markdown to verify symbol coverage.

### Approach 3 (Rejected): `StandaloneSidecarApp` Pre-Rendered via Loopback Crawl
- **Why Rejected:** Crawling loopback HTTP routes to generate static files adds unnecessary server lifecycle overhead during `docs:build` and requires post-hoc rewriting of root-absolute `/ui.css` and `/shell.css` URLs for GitHub Pages project subpaths.

---

## 5. Detailed Architecture

### 5.1 Repository Additions & File Layout

```text
.github/workflows/
└── docs.yml                        # GitHub Pages CI build & deploy on push to main
scripts/
├── build-docs.mjs                  # Static site + search-index.json + llms.txt compiler (Builder Call)
├── dev-docs.mjs                    # Local HTTP server + fs.watch + SSE live-reload (`npm run docs`)
└── highlight.mjs                   # Zero-dep JS/HTML/CSS/Bash/JSON syntax tokenizer
site/
├── registry.mjs                    # Ordered sidebar navigation & page list
├── render-page.mjs                 # 3-column HTML layout, demo card, code tab & API table renderer
├── render-llms.mjs                 # Compiles structured pages into llms.txt & llms-full.txt
├── assets/
│   ├── docs.css                    # 3-column grid, header, mobile drawer, demo stage, code/tok styles
│   └── docs-client.js              # Theme/contrast/Onyx switcher, width toggle, copy, Ctrl+K modal, scrollspy
├── demos/
│   ├── index.mjs                   # Exports DEMO_FILES list & loads all demos into a window/linkedom context
│   ├── mosaic.js                   # `/` interactive hero preview (tabs, cards, switches, badges, toast)
│   ├── tabs.js                     # Pill strip, .agy-tab-strip-sub, rename, overflow + hidden restore, drag
│   ├── toggle-group.js             # Inline, counts, disabled, .agy-toggle-group-grid
│   ├── buttons.js                  # Variants, sizes (-xs/-md/-lg), .has-icon, .agy-icon-btn, .spinning
│   ├── switch.js                   # <agy-switch> md/sm, checked, disabled, syncSwitchState
│   ├── inputs-and-select.js        # .agy-search-box, .agy-select, renderField (input/textarea/invalid)
│   ├── cards.js                    # .agy-card, header/meta/actions, section bar, .agy-card-highlight pulse
│   ├── badges-and-status.js        # .agy-badge states, .agy-status-dot, .agy-count-pill, formatStatusBadge
│   ├── empty-state.js              # .agy-empty-state + renderEmptyState with CTA
│   ├── context-menu.js             # openContextMenu (button & right-click, icons, checkmarks, danger, sep)
│   ├── toast.js                    # Inline anatomy preview + live showToast (default, description, error)
│   ├── modal.js                    # Inline .agy-modal specimen + live openDownloadModal trigger (Builder Call)
│   ├── banners-and-consent.js      # .agy-banner (ok/warn/err/update) & .agy-consent-bar
│   ├── layout-and-split-sash.js    # .agy-chrome-bar, .agy-toolbar, vertical & horizontal <agy-split-sash>
│   ├── themes-and-tokens.js        # Interactive 18-preset swatch grid + live --agy-* computed value table
│   ├── icons.js                    # Filterable 24-icon grid, size switcher (14/16/20/24), click-to-copy
│   └── tagged-jsx.js               # Live AgyUI.html reactive list/counter, boolean ?attrs, .props, fragments
└── pages/
    ├── getting-started/
    │   ├── overview.mjs            # `/`
    │   ├── archetypes.mjs          # `/getting-started/archetypes/`
    │   └── cli.mjs                 # `/getting-started/cli/`
    ├── ui/
    │   ├── setup.mjs               # `/ui/setup/`
    │   ├── themes-and-tokens.mjs   # `/ui/themes/`
    │   ├── icons.mjs               # `/ui/icons/`
    │   ├── tagged-jsx.mjs          # `/ui/tagged-jsx/`
    │   ├── tabs.mjs                # `/components/tabs/`
    │   ├── toggle-group.mjs        # `/components/toggle-group/`
    │   ├── buttons.mjs             # `/components/buttons/`
    │   ├── switch.mjs              # `/components/switch/`
    │   ├── inputs-and-select.mjs   # `/components/inputs/`
    │   ├── cards.mjs               # `/components/cards/`
    │   ├── badges-and-status.mjs   # `/components/badges/`
    │   ├── empty-state.mjs         # `/components/empty-state/`
    │   ├── context-menu.mjs        # `/components/context-menu/`
    │   ├── toast.mjs               # `/components/toast/`
    │   ├── modal.mjs               # `/components/modal/` (.agy-modal, .agy-download-modal, openDownloadModal) (Builder Call)
    │   ├── banners-and-consent.mjs # `/components/banners/`
    │   └── layout-and-split-sash.mjs # `/components/layout/`
    └── sdk/
        ├── index-barrel.mjs        # `/sdk/overview/` (`.` barrel & `./cli` entry overview)
        ├── shell.mjs               # `/sdk/shell/` (`./shell` exports + all 22 `window.AgyShell` APIs) (Builder Call)
        ├── ui.mjs                  # `/sdk/ui/` (`./ui` Node asset assemblers + `window.AgyUI` index) (Builder Call)
        ├── server.mjs              # `/sdk/server/`
        ├── state-sync.mjs          # `/sdk/state-sync/`
        ├── rpc.mjs                 # `/sdk/rpc/`
        ├── theme.mjs               # `/sdk/theme/`
        ├── config.mjs              # `/sdk/config/`
        ├── setup.mjs               # `/sdk/setup/`
        ├── workspace.mjs           # `/sdk/workspace/`
        ├── lifecycle.mjs           # `/sdk/lifecycle/`
        ├── scaffolder.mjs          # `/sdk/scaffolder/`
        ├── launcher.mjs            # `/sdk/launcher/`
        ├── validator.mjs           # `/sdk/validator/` (`./validator` & `./manifest-validator`)
        ├── hooks.mjs               # `/sdk/hooks/`
        ├── skill-router.mjs        # `/sdk/skill-router/`
        ├── binary-stream.mjs       # `/sdk/binary-stream/`
        └── models.mjs              # `/sdk/models/`
test/
└── docs-site.test.mjs              # Strict coverage, linkedom demo mount, & broken-link/anchor gate
```

### 5.2 Page Descriptor Schema (`site/pages/**/*.mjs`)

Each page module default-exports a plain object:

```js
export default {
  id: 'components-tabs',
  route: '/components/tabs/',          // '/' for overview; trailing slash for directory index.html
  section: 'Components',               // 'Getting Started' | 'UI Foundations' | 'Components' | 'Backend & Plugin SDK'
  title: 'Tabs & Tab Strip',
  description: 'Horizontal pill and underline tab strips with overflow masks, inline rename, and drag reorder.',
  uiModules: ['tabs', 'tab-drag'],     // Optional badge strip at top of UI pages showing required registerUiRoutes modules
  subpaths: ['./ui'],                  // Optional npm import subpath badges
  coveredExports: {},                  // Map of { '<subpath>': ['symbolA', ...] } verified by test/docs-site.test.mjs
  coveredBrowserGlobals: {             // Map of { AgyShell?: string[], AgyUI?: string[] } verified against live runtime (Builder Call)
    AgyUI: ['reconcileTabStrip', 'createTabPill', 'updateTabPill', 'startInlineRename', 'setupStripScroll', 'matchTabCycleShortcut', 'cycleTabStrip', 'bindGlobalTabCycleKeydown', 'measureStrip', 'bindTabDragController', 'setTabShift', 'getUnshiftedRect'],
  },
  coveredElements: ['agy-tab-strip', 'agy-tab'],
  demos: [
    {
      id: 'tabs-pill-strip',           // Matches window.AgyDocsDemos['tabs-pill-strip'](stageEl, ctx)
      heading: 'Pill Tab Strip & Hover Close Mask',
      description: 'Default 28px pill tabs fade the label edge on hover to reveal the close button without layout shift.',
      defaultWidth: 'full',            // 'full' | 'aux' (340px) | 'sidebar' (280px)
      snippets: [
        { label: 'HTML / Custom Element', lang: 'html', code: '...' },
        { label: 'AgyUI.html (JSX)', lang: 'js', code: '...' },
      ],
    },
  ],
  sections: [                          // Structured prose, callouts, code blocks, or tables (for guides & SDK pages)
    {
      id: 'import-and-setup',
      heading: 'Import & Route Registration',
      blocks: [
        { type: 'p', text: '...' },
        { type: 'callout', variant: 'info', title: '...', text: '...' }, // renders .agy-banner
        { type: 'code', lang: 'js', label: 'server.mjs', code: '...' },
        { type: 'list', items: ['...'] },
      ],
    },
  ],
  apiTables: [
    {
      id: 'custom-element-api',
      heading: '<agy-tab-strip> Properties & Events',
      columns: ['Name', 'Type', 'Default', 'Description'],
      rows: [
        ['tabs', 'TabItem[]', '[]', 'Ordered open tab descriptors reconciled in-place.'],
      ],
    },
  ],
  a11y: [
    'ArrowLeft / ArrowRight / Home / End move focus across .agy-tab pills inside role="tablist".',
    'Ctrl+Tab / Ctrl+Shift+Tab (and Cmd/Ctrl+Shift+. / ,) cycle tabs when bound via bindGlobalTabCycleKeydown.',
  ],
};
```

**Render-Backed Export & Browser-Global Verification Rule:** For every symbol listed in `coveredExports[subpath]` or `coveredBrowserGlobals[ns]`, `test/docs-site.test.mjs` verifies both (a) membership in the union across all pages (`100%` of Node ESM subpath exports plus `100%` of `Object.keys(window.AgyShell)` and `Object.keys(window.AgyUI)`) and (b) presence of the exact symbol identifier inside that page's rendered HTML (`<code>symbolName</code>` or API table cell), preventing silent metadata-only pass-throughs (Builder Call). Because `.` (`lib/index.mjs`) is a pure re-export barrel, `sdk/index-barrel.mjs` documents the barrel export contract and maps every re-exported symbol back to its canonical subpath page (verified dynamically against `Object.keys(await import('../lib/index.mjs'))` without duplicating 180+ prose rows inside `index-barrel.mjs`).

### 5.3 3-Column Docs Shell & Host Environment Simulator

1. **Top Header Bar (`.docs-header`, sticky `height: 52px`):**
   - **Left:** Mobile menu button (`< 860px`), brand link (`Antigravity Sidecar Kit` + version badge `v${pkg.version}` read dynamically from `package.json`).
   - **Center:** Search trigger pill (`.agy-search-box` button showing `Search docs & components...` + `Ctrl K` keycap) opening the search dialog.
   - **Right (Host Environment Controls):**
     - **Theme Preset Select (`.agy-select`):** Grouped `<optgroup label="Dark Themes (11)">` and `<optgroup label="Light Themes (7)">` listing all 18 presets from `BUILT_IN_THEMES`.
     - **Contrast Toggle:** Compact button/pill toggling `Normal` vs `High` contrast (`contrast: 1 | 2`).
     - **Onyx UX Toggle:** Compact toggle for `Onyx` radius mode (`body[data-newux-theme="onyx"]` on/off).
     - **GitHub & npm Icon Links.**
2. **Build-Time Theme Matrix (`dist/docs/assets/themes.js`):**
   - `scripts/build-docs.mjs` calls `resolveHostTheme({ themeMode: mode, preset, contrast })` from [`lib/theme.mjs`](../../../lib/theme.mjs) for all `18 presets × 2 contrast levels = 36` states and serializes `{ mode, preset, contrast, cssVariables }` to `window.AGY_DOCS_THEMES`.
   - Zero-flash startup: `<head>` includes `<meta name="color-scheme" content="light dark">` followed immediately by a tiny `try/catch`-guarded inline script that reads `localStorage.getItem('agy-docs-prefs')` (defaulting to system `prefers-color-scheme`, `'Onyx Dark'` or `'Onyx Light'`, `contrast: 'normal'`, `onyx: true`), updates `meta[name="color-scheme"].content`, and applies `data-theme="dark|light"`, `data-follow-host="true"`, and stored `cssVariables` onto `document.documentElement` before stylesheets paint (syncing across open tabs via `window`'s `storage` event without clearing pinned user overrides on OS `matchMedia` changes); a 3-line inline script at the top of `<body>` syncs `document.body.dataset.newuxTheme`.
3. **3-Column Responsive Grid (`.docs-layout`):**
   - **Left Sidebar (`256px` sticky on `>= 860px`, native `<dialog closedby="any">` drawer opened via `showModal()` on `< 860px`):** Grouped into `Getting Started`, `UI Foundations`, `Components`, and `Backend & Plugin SDK`, marking the active link with `aria-current="page"` and a non-color border/fill indicator (`>= 3:1` contrast), while preserving desktop sidebar scroll offset in `sessionStorage`.
   - **Center Content (`minmax(0, 880px)`):** Page breadcrumbs + module/subpath badges, title & lead description, stacked demo cards / prose sections / responsive API tables (wrapped in `<div tabindex="0" role="region" aria-labelledby="...">` with `container-type: inline-size` and `@container (width < 560px)` stacked label layout) / Keyboard & A11y notes, and Previous / Next page footer links.
   - **Right "On This Page" TOC (`210px` sticky on `>= 1200px`):** Auto-generated from the page's demo headings, section headings, and API table headings, with `IntersectionObserver` active-heading highlight.

### 5.4 Component Demo Cards & Tabbed Code Blocks

Each demo card renders using `AgyUI` tokens:
- **Card Header:** Heading + anchor link, 1-line description, and an inline `.agy-toggle-group` width switcher (`Full` | `Aux 340px` | `Sidebar 280px`). Selecting `Aux 340px` or `Sidebar 280px` constrains `.docs-demo-viewport` (`container-type: inline-size`) to `340px` or `280px` width inside a centered, subtle dotted frame so developers can immediately observe tab-strip horizontal scroll masks, overflow popovers, card action wrapping, `@container` rules, and narrow form inputs.
- **Live Stage (`.docs-demo-stage`):** Hydrated by `window.AgyDocsDemos[demo.id](stageEl, { AgyUI: window.AgyUI, AgyShell: window.AgyShell })`.
- **Code Footer:**
  - Uses `.agy-tab-strip.agy-tab-strip-sub` for switching snippet tabs (`HTML / Custom Element`, `AgyUI.html (JSX)`, etc.) plus a right-aligned **Copy** `.agy-btn.agy-btn-xs` button (`navigator.clipboard.writeText` + `AgyUI.showToast('Copied snippet', { durationMs: 1800 })`) and an optional **Collapse / Expand Code** toggle (expanded by default on primary demo or compact `<= 18` line snippets; collapsible on longer snippets so pages stay scannable).
  - Pre-highlighted at build time by `scripts/highlight.mjs` using semantic token classes styled via `--agy-ink`, `--agy-accent-ink`, `--code-foreground`, `--agy-ok`, and `--agy-ink-faint`.

### 5.5 Instant Client-Side Search (`Ctrl+K` / `/`)

- `scripts/build-docs.mjs` writes `dist/docs/assets/search-index.json` containing one entry per page and section/API anchor (`{ title, section, route, hash, summary, tokens }`).
- Pressing `Ctrl+K`, `Cmd+K`, or `/` (outside inputs) opens a native `<dialog id="docs-search-dialog" closedby="any" aria-labelledby="docs-search-title">` via `showModal()` (without redundant `role="dialog"`/`aria-modal`, using `dialog[open]` display scoping, `overscroll-behavior: contain` on `dialog:modal` and `dialog::backdrop`, and a `pointerdown`+`pointerup` outside-bounds fallback when `!('closedBy' in HTMLDialogElement.prototype)`). Inside, `.agy-search-input` provides instant ranked substring/prefix matching across component names, Custom Element tags, CSS classes, CLI subcommands, and SDK function names, keyboard selection (`ArrowUp`, `ArrowDown`, `Enter`, `Escape`), and relative-URL navigation from the current page depth.

### 5.6 `llms.txt` & `llms-full.txt` Generation

- `scripts/build-docs.mjs` calls `site/render-llms.mjs` to emit:
  - `dist/docs/llms.txt`: Concise directory of canonical GitHub Pages URLs (`https://arthurcavallari.github.io/antigravity-sidecar-kit/<route>`) grouped by section with 1-sentence descriptions.
  - `dist/docs/llms-full.txt`: Complete single-file Markdown compilation of all Getting Started guides, UI setup & component snippets/API tables, and all 19 SDK subpath API tables & examples.

### 5.7 Local Dev Server (`scripts/dev-docs.mjs`) & NPM Scripts

- [`package.json`](../../../package.json) adds (Builder Call):
  - `"docs:build": "node scripts/build-docs.mjs"`
  - `"docs": "node scripts/dev-docs.mjs"`
  - Updates `"homepage"` to `"https://arthurcavallari.github.io/antigravity-sidecar-kit/"`.
- `scripts/dev-docs.mjs` builds into `dist/docs/`, starts a `127.0.0.1` HTTP server on `process.env.PORT || 4173` (falling back to the next free port if occupied), injects a tiny `/__docs_events` `EventSource` listener in dev mode, watches `lib/` and `site/` recursively (`debounced 80ms`), re-runs the in-process build on file save, and triggers instant browser reload.

### 5.8 Strict Verification Gate (`test/docs-site.test.mjs`) & CI Deployment (`.github/workflows/docs.yml`)

1. **`test/docs-site.test.mjs` (executed automatically by `npm test`):**
   - Runs `buildDocsSite({ outDir: tempDir })` end-to-end.
   - **100% Export & Browser-Global Gate:** Dynamically imports every non-CLI subpath in `package.json` `exports` (`.`, `./config`, `./rpc`, `./theme`, `./setup`, `./server`, `./workspace`, `./lifecycle`, `./scaffolder`, `./launcher`, `./state-sync`, `./shell`, `./ui`, `./validator`, `./manifest-validator`, `./hooks`, `./skill-router`, `./binary-stream`, `./models`) AND evaluates `AGY_CLIENT_JS` + `attachAgyUI(win)` in `linkedom` to inspect `Object.keys(window.AgyShell)` (22 APIs) and `Object.keys(window.AgyUI)` (39 APIs), asserting every symbol is claimed in `coveredExports` / `coveredBrowserGlobals` AND rendered in that page's visible HTML.
   - **100% UI & CLI Surface Gate:** Asserts all 7 `ALL_AGY_UI_MODULES`, all 5 Custom Elements (`agy-tab`, `agy-tab-strip`, `agy-toggle-group`, `agy-split-sash`, `agy-switch`), all 24 `AgyUI.ICONS`, all 18 `BUILT_IN_THEMES`, all 4 `ARCHETYPES`, and all 5 CLI subcommands are documented.
   - **Live `linkedom` Demo Execution Gate:** Creates a `linkedom` window with `AGY_CLIENT_JS` + `attachAgyUI(win)` + `site/demos/*.js` and invokes every registered demo mounter referenced by any page, asserting zero thrown exceptions and `stageEl.childNodes.length > 0`.
   - **Link, Asset & Anchor Integrity Gate:** Parses every generated `.html` file in `tempDir`, asserts zero root-absolute internal paths (`/assets/`, `/components/`, `/ui/`, `/sdk/`, `/getting-started/`), verifies every relative `href`/`src` resolves to an existing file in `tempDir`, and verifies every `#fragment` matches an `id="..."` attribute in the target HTML file.
   - **Artifacts Gate:** Verifies `llms.txt`, `llms-full.txt`, `assets/search-index.json`, `assets/themes.js`, `assets/shell.css`, `assets/ui.css`, `assets/shell.js`, and `assets/ui.js` exist and are non-empty.
2. **`.github/workflows/docs.yml`:**
   - Runs on `push: { branches: ['main'] }` and `workflow_dispatch`.
   - Uses `actions/checkout@v7`, `actions/setup-node@v7` (`node-version: 24`), `npm install --no-audit --no-fund`, `npm test`, `npm run docs:build`, `actions/configure-pages@v5`, `actions/upload-pages-artifact@v3` (`path: dist/docs`), and `actions/deploy-pages@v4` under `environment: github-pages` with `permissions: { contents: read, pages: write, id-token: write }`.
3. **`README.md` Slimming:**
   - Keeps badges (adding a **Live Docs & UI Components** badge), value proposition, Section 1 (`Quick Start: Scaffold a Sidecar or Native Plugin`, `Archetypes` table, `CLI Subcommands` summary), and Section 2 (`Installation`), replaces the partial 300-line subpath dump with a clean **UI Component Catalog & Subpath Module Index** table covering all `AgyUI` component pages and all 19 subpath exports with deep links into `https://arthurcavallari.github.io/antigravity-sidecar-kit/`, and retains License & Support.

---

## 6. What Is Left to the Builder

- Exact visual spacing and typography polish in `site/assets/docs.css` (using `--agy-*` tokens throughout and staying under `~300 lines` per file with 1 CSS rule property per line).
- Exact prose wording, realistic sample data in demo mounters (`site/demos/*.js`), and code snippet collapse threshold (e.g. collapsing secondary snippets longer than 20 lines while keeping primary snippets expanded).
- Internal decomposition of `scripts/build-docs.mjs`, `site/render-page.mjs`, and `scripts/highlight.mjs` provided zero external packages are added and all files obey the repository's modularity and anti-golfing standards.
