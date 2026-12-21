# Antigravity Sidecar Kit (`antigravity-sidecar-kit`)

<p>
  <a href="https://www.npmjs.com/package/antigravity-sidecar-kit"><img src="https://img.shields.io/npm/v/antigravity-sidecar-kit?logo=npm&color=cb3837" alt="npm version" height="20"></a>
  <a href="https://arthurcavallari.github.io/antigravity-sidecar-kit/"><img src="https://img.shields.io/badge/Docs-Interactive%20Catalog-2F71E3?logo=readthedocs&logoColor=white" alt="Interactive Component & SDK Docs" height="20"></a>
  <a href="https://github.com/arthurcavallari/antigravity-sidecar-kit/actions/workflows/test.yml"><img src="https://github.com/arthurcavallari/antigravity-sidecar-kit/actions/workflows/test.yml/badge.svg" alt="Tests" height="20"></a>
  <img src="https://img.shields.io/badge/Antigravity-2.0%E2%80%932.42.0-4285F4?logo=google&logoColor=white" alt="Antigravity 2.0–2.42.0" height="20">
  <img src="https://img.shields.io/node/v/antigravity-sidecar-kit?logo=nodedotjs&logoColor=white&color=339933" alt="Node.js version" height="20">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" height="20"></a>
  <a href="https://github.com/sponsors/arthurcavallari"><img src="https://img.shields.io/badge/Sponsor-%E2%9D%A4-ea4aaa?logo=githubsponsors&logoColor=white" alt="Sponsor on GitHub" height="20"></a>
</p>

> Zero-dependency SDK, interactive UI component library (`AgyUI`), archetype scaffolder (`create-agy`), and packaging CLI for **Google Antigravity** Auxiliary Pane sidecars and native plugins.

- **Interactive Component & SDK Documentation:** [**arthurcavallari.github.io/antigravity-sidecar-kit**](https://arthurcavallari.github.io/antigravity-sidecar-kit/) — [**Quick Start**](https://arthurcavallari.github.io/antigravity-sidecar-kit/getting-started/quick-start/), three-layer architecture (`UI System` → `UI Components` → `Sidecar & Plugin SDK`), live `AgyUI` demos, 19 Antigravity IDE theme presets (`Normal` & `High Contrast`), `Aux 340px` & `Sidebar 280px` viewport previews, and 100% API reference.
- **Agent-Ready Reference Bundles:** [`llms.txt`](https://arthurcavallari.github.io/antigravity-sidecar-kit/llms.txt) and [`llms-full.txt`](https://arthurcavallari.github.io/antigravity-sidecar-kit/llms-full.txt) for coding agents.
- **Zero External Dependencies:** Pure Node.js (`>= 20.0.0`) ESM toolkit retaining `0 External Deps` in [**Antigravity Hangar**](https://github.com/arthurcavallari/antigravity-hangar) and powering [**Antigravity Context Monitor**](https://github.com/arthurcavallari/antigravity-context-monitor).

---

## 1. Quick Start: Scaffold a Sidecar or Native Plugin

Launch the interactive wizard via [`create-agy`](https://www.npmjs.com/package/create-agy) or pass flags directly:

```bash
# Interactive TTY wizard (select archetype, UI entrypoint, or plugin components)
npm create agy

# Standalone Auxiliary Pane webview sidecar (default archetype: sidecar-ui)
npm create antigravity-sidecar my-sidecar
cd antigravity-my-sidecar && npm install && npm run setup

# Native Antigravity plugin bundle (skills, mcp, rules, hooks, agents)
npm create agy my-plugin -- --archetype plugin --components skills,mcp,hooks --github octocat -y
cd agy-my-plugin && npm install && npm run build:plugin
agy plugin install ./dist/plugin/agy-my-plugin
```

### Project Archetypes ([Docs](https://arthurcavallari.github.io/antigravity-sidecar-kit/getting-started/archetypes/))

| Archetype | Default Folder / ID | Generated Surface | Install Flow |
| :--- | :--- | :--- | :--- |
| `sidecar-ui` | `antigravity-<id>` | Standalone `sidecar.json`, `hub-manifest.json`, `launch.mjs`, `server.mjs`, `setup.mjs`, `ui/`, CI workflows | `npm run setup` (`npx <pkg>`) |
| `sidecar-mcp` | `antigravity-<id>` | `sidecar-ui` + `mcp.mjs` (`startStdioMcpBridge` synced with sidecar state) | `npm run setup` (`--no-mcp` optional) |
| `plugin` | `agy-<id>` | `plugin/plugin.json` + selected `--components` (`skills`, `mcp`, `rules`, `hooks`, `agents`) + release CI | `npm run build:plugin` + `agy plugin install` |
| `plugin-sidecar` | `agy-<id>` | `plugin/plugin.json` + companion `plugin/sidecars/<id>/` + optional plugin components + bundled kit | `npm run build:plugin` + `agy plugin install` |

### CLI Subcommands ([Docs](https://arthurcavallari.github.io/antigravity-sidecar-kit/getting-started/cli/))

Standalone `npx` invocations outside an installed project use `npx antigravity-sidecar-kit <subcommand>` (or `npx create-agy`); `agy-sidecar-kit` and `agy-kit` are local `node_modules/.bin` shims inside installed projects.

- `init <name> [--archetype <sidecar-ui|sidecar-mcp|plugin|plugin-sidecar>] [--components <...>] [--entrypoint <aux_pane|sidebar|full_pane>] [-y]` — Scaffold interactively or headlessly.
- `lint [--fix] [--json] [--strict] [--dir <dir>]` — Validate `sidecar.json`, `plugin.json`, `mcp_config.json`, `hooks.json`, `themes/*.json`, skills, and rules.
- `build-plugin [--dir <dir>] [--out <out-dir>] [--no-tar] [--no-agy-validate] [--json]` — Bundle `dist/plugin/<name>`, validate strictly, and emit `.tgz` + `.sha256`.
- `pack-smoke [--dir <dir>] [--no-agy-validate] [--json]` — Offline tarball smoke verification in an isolated temp `HOME`.
- `registry-entry [--dir <dir>] [--sha256 <hex>] [--write <registry.json>] [--pr] [--json]` — Infer Hangar capability tier, upsert `registry.json`, or open a PR via `gh`.

---

## 2. Installation & Local Docs Server

```bash
npm install antigravity-sidecar-kit

# Run the interactive component & SDK docs locally with live reload (inside a repo checkout)
npm run docs
```

---

## 3. UI Component Catalog (`AgyUI` & `AgyShell`)

Served via `setupSidecarServer()` (`/shell.css`, `/shell.js`, `/ui.css`, `/ui.js`) or assembled selectively via `antigravity-sidecar-kit/ui`:

| Surface / Guide | Live Demo & API Docs | Highlights |
| :--- | :--- | :--- |
| **UI Setup & Asset Loading** | [`/ui/setup/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/ui/setup/) | Selective 7-module bundling (`core`, `tabs`, `tab-drag`, `layout`, `overlays`, `controls`, `surfaces`) & `attachAgyUI(win)` |
| **Design Tokens & 19 Themes** | [`/ui/themes/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/ui/themes/) | `--agy-*` adaptive CSS variables, 19 IDE presets, `Normal` / `High Contrast`, Onyx UX radii, `forced-colors` |
| **Icons (`AgyUI.ICONS`)** | [`/ui/icons/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/ui/icons/) | 31 built-in Material Symbols SVGs, `iconSvg()`, `iconEl()`, `registerIcons()` |
| **Tagged JSX (`AgyUI.html`)** | [`/ui/tagged-jsx/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/ui/tagged-jsx/) | Build-step-free `<${Tag}>` custom elements, `onClick` event binding, and property forwarding |
| **Tabs & Tab Strip** | [`/components/tabs/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/components/tabs/) | `<agy-tab-strip>`, `<agy-tab>`, overflow `more` menu, closable/pinned tabs, `bindTabDragController()`, `reconcileTabStrip()` |
| **Toggle Group** | [`/components/toggle-group/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/components/toggle-group/) | `<agy-toggle-group>` segmented control (`createToggleGroup()`) with roving `ArrowLeft`/`ArrowRight` focus |
| **Buttons & Icon Buttons** | [`/components/buttons/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/components/buttons/) | `.agy-btn` (`.agy-btn-primary`, `.agy-btn-secondary`, `.agy-btn-ghost`, `.agy-btn-danger`), sizes, `.agy-icon-btn`, Onyx pills |
| **Switch** | [`/components/switch/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/components/switch/) | `<agy-switch>` (`role="switch"`, `Space`/`Enter` keyboard toggle, `change` event) |
| **Inputs, Search & Select** | [`/components/inputs/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/components/inputs/) | `.agy-input`, `renderField()`, `.agy-select`, `.agy-search-box` |
| **Cards & Section Bars** | [`/components/cards/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/components/cards/) | `.agy-card`, `.agy-card-highlight`, `.agy-card-header`, `.agy-card-section-bar` |
| **Badges & Status Dots** | [`/components/badges/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/components/badges/) | `formatStatusBadge()`, `formatBadgeLabel()`, `renderCountPill()`, `.agy-status-dot`, `.agy-badge-dot` |
| **Empty State** | [`/components/empty-state/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/components/empty-state/) | `renderEmptyState()` centered icon, title, copy, and primary CTA |
| **Context Menu** | [`/components/context-menu/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/components/context-menu/) | `openContextMenu()` viewport-clamped `role="menu"` with arrow-key navigation & `Escape` restore |
| **Toast** | [`/components/toast/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/components/toast/) | `showToast()` polite live-region notification pill |
| **Modal (`openDownloadModal`)** | [`/components/modal/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/components/modal/) | `openDownloadModal()` sandbox-safe export/copy fallback dialog with `inert` background & `Tab` focus trap |
| **Banners & Consent Bar** | [`/components/banners/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/components/banners/) | `.agy-banner` (`is-info`, `ok`, `warn`, `err`) and `.agy-consent-bar` |
| **Pane Layout & Split Sash** | [`/components/layout/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/components/layout/) | `<agy-split-sash>` pointer/keyboard splitter (`bindSplitResize()`), `.agy-chrome-bar`, and `.agy-toolbar` |

---

## 4. Subpath Module Index (All 21 Exports)

| Import Specifier | Reference Page | Summary |
| :--- | :--- | :--- |
| `antigravity-sidecar-kit` | [`/sdk/overview/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/overview/) | Root barrel re-exporting core runtime, RPC, theme, workspace, server, and setup symbols |
| `antigravity-sidecar-kit/server` | [`/sdk/server/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/server/) | `StandaloneSidecarApp` (`createSidecarApp()`), `setupSidecarServer()`, authenticated loopback API & asset handlers |
| `antigravity-sidecar-kit/state-sync` | [`/sdk/state-sync/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/state-sync/) | SSE `StateSync`, per-conversation state, `POST /mcp`, and `startStdioMcpBridge()` |
| `antigravity-sidecar-kit/rpc` | [`/sdk/rpc/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/rpc/) | Connect RPC client (`callLsRpc()`, `createLsRpcCache()`), `runtime.json` credential cache, process restarter |
| `antigravity-sidecar-kit/theme` | [`/sdk/theme/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/theme/) | `resolveHostTheme()`, `BUILT_IN_THEMES`, `readHostContrast()`, `readHostPluginThemeCache()`, and `@layer agy-host` CSS proxy |
| `antigravity-sidecar-kit/shell` | [`/sdk/shell/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/shell/) | `AGY_SHELL_CSS`, `AGY_CLIENT_JS`, and all 30 `window.AgyShell` browser APIs (`createUrlSyncBridge()`, `setTabTitle()`, `openExternal()`, `openHostRoute()`, `downloadFile()`) |
| `antigravity-sidecar-kit/ui` | [`/sdk/ui/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/ui/) | Modular `AgyUI` CSS/JS builder (`buildAgyUiCss()`, `buildAgyUiJs()`) and `linkedom` `attachAgyUI()` helper |
| `antigravity-sidecar-kit/config` | [`/sdk/config/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/config/) | OS-aware `~/.gemini/config` paths, BOM-safe JSON I/O, and atomic `updateAgySidecarConfig()` |
| `antigravity-sidecar-kit/setup` | [`/sdk/setup/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/setup/) | `runSidecarSetup()` (`--link`, `--copy`, `--uninstall`), NTFS junctions, and `bundleSidecarKit()` |
| `antigravity-sidecar-kit/workspace` | [`/sdk/workspace/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/workspace/) | `file://` URI normalizer (`normalizeWorkspacePath()`), glob matcher, and `resolveActiveWorkspace()` |
| `antigravity-sidecar-kit/lifecycle` | [`/sdk/lifecycle/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/lifecycle/) | `exitWithLanguageServer()` orphan daemon watchdog for Windows force-quit cleanup |
| `antigravity-sidecar-kit/scaffolder` | [`/sdk/scaffolder/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/scaffolder/) | Programmatic `scaffoldProject()`, `buildPluginProject()`, `runPackSmoke()`, and Hangar registry helpers |
| `antigravity-sidecar-kit/launcher` | [`/sdk/launcher/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/launcher/) | `runSidecarLauncher()` (`launch.mjs`) supervisor with interactive fallback diagnostic page |
| `antigravity-sidecar-kit/validator` | [`/sdk/validator/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/validator/) | Schema validators (`validateSidecarJson()`, `validateHubManifest()`, `validateThemeJson()`, `parseJsoncSafe()`) and `lintPluginOrSidecar()` |
| `antigravity-sidecar-kit/manifest-validator` | [`/sdk/validator/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/validator/) | Compatibility alias for `antigravity-sidecar-kit/validator` |
| `antigravity-sidecar-kit/scanner` | [`/sdk/scanner/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/scanner/) | Capability tier scanner (`scanSidecarCapabilities()`, `inferPluginTier()`), `hasMachineLocalPath()`, and `assertNoSymlinks()` |
| `antigravity-sidecar-kit/hooks` | [`/sdk/hooks/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/hooks/) | `hooks.json` runtime (`readHookEnvelope()`, `normalizeHookEnvelope()`, `writeHookResult()`, `createHookSessionStore()`) |
| `antigravity-sidecar-kit/skill-router` | [`/sdk/skill-router/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/skill-router/) | Deterministic `SKILL.md` frontmatter parser and turn signal scorer (`compileSkillManifestIndex()`, `routeSkillsForTurn()`) |
| `antigravity-sidecar-kit/binary-stream` | [`/sdk/binary-stream/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/binary-stream/) | Connect 5-byte framing (`encodeConnectFrame()`, `parseConnectFrames()`) and `attachWebSocketRoute()` (`maxFrameBytes`) |
| `antigravity-sidecar-kit/models` | [`/sdk/models/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/sdk/models/) | Language Server model catalog parser (`parseAvailableModelsCatalog()`, `hydrateCatalogFromSnapshot()`, `mergeModelCatalogSnapshots()`) |
| `antigravity-sidecar-kit/cli` | [`/getting-started/cli/`](https://arthurcavallari.github.io/antigravity-sidecar-kit/getting-started/cli/) | CLI router entrypoint backing `antigravity-sidecar-kit`, `create-agy`, and `agy-kit` |

---

## 5. Repository Layout

```text
antigravity-sidecar-kit/
├── .github/workflows/          # test.yml, docs.yml, publish.yml, publish-create*.yml
├── bin/cli.mjs                 # CLI router (antigravity-sidecar-kit / create-agy / agy-kit)
├── lib/                        # Zero-dependency runtime, UI component library (lib/ui/), scaffolder & CLI
├── packages/                   # Standalone `create-agy` & `create-antigravity-sidecar` npm launchers
├── scripts/                    # build-docs.mjs, dev-docs.mjs, highlight.mjs & pack-smoke*.mjs
├── site/                       # Dogfooded interactive component & SDK docs source (excluded from npm tarball)
└── test/                       # node:test suites + 100% docs surface/demo/link drift gate
```

---

## Support

Built and maintained in my spare time (with constant keyboard supervision from my three cats, **Snow** 🤍, **Eevee** 🦊, and **Merlin** 🧙‍♂️).

If **Antigravity Sidecar Kit** saves you time building or scaffolding sidecars, consider [❤️ sponsoring me on GitHub Sponsors](https://github.com/sponsors/arthurcavallari) to help fund ongoing maintenance, new SDK capabilities, and the household Churu treat budget!

---

## License

[MIT](./LICENSE)
