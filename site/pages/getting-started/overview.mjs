export default {
  id: 'overview',
  route: '/',
  section: 'Getting Started',
  title: 'Overview',
  description:
    'Mental model, three-layer package architecture (`UI System -> UI Components -> SDK`), and interactive catalogs for Antigravity sidecars and native plugins.',
  subpaths: ['.', './theme', './shell', './ui', './server'],
  sections: [
    {
      id: 'mental-model',
      heading: 'How Antigravity Extensions Work',
      blocks: [
        {
          type: 'p',
          text: 'Antigravity can be extended in two ways. A sidecar is a local Node.js process that Antigravity launches from a `sidecar.json` manifest; it serves an HTML UI over loopback HTTP into an iframe in the Auxiliary Pane (right), the sidebar (left), or a full editor pane. A native plugin is a directory with a `plugin.json` manifest that bundles skills, MCP servers, rules, hooks, and agents (installed with `agy plugin install`), and can also embed a companion sidecar.',
        },
        {
          type: 'p',
          text: 'Hangar (`arthurcavallari/antigravity-hangar`) is the community package registry. Each listing declares a capability tier — `TIER_1_TELEMETRY` (read-only UI), `TIER_2_LOCAL_TOOLING` (MCP servers, local tools, standard hooks), or `TIER_3_AGENT_CONTROL` (`Stop`/`PostInvocation` hooks, `agents/`, `agent_permissions`, mutating `allowed_rpcs`, scheduling) — and counts external runtime dependencies outside `antigravity-sidecar-kit`. Because `antigravity-sidecar-kit` has zero runtime dependencies, every scaffolded project scores `0` external dependencies.',
        },
        {
          type: 'gallery',
          variant: 'sdk',
          items: [
            {
              title: 'Quick Start',
              route: '/getting-started/quick-start/',
              desc: 'Scaffold with `npm create agy`, preview locally, register in Antigravity, and verify with `lint --strict` and `pack-smoke`.',
            },
            {
              title: 'Project Archetypes (`create-agy`)',
              route: '/getting-started/archetypes/',
              desc: 'Compare standalone Auxiliary Pane sidecars, MCP-synced sidecars, native plugins, and hybrid bundles.',
            },
            {
              title: 'CLI Reference (`agy-kit`)',
              route: '/getting-started/cli/',
              desc: 'Flags and exit codes for `init`, `lint`, `build-plugin`, `pack-smoke`, and `registry-entry`.',
            },
          ],
        },
      ],
    },
    {
      id: 'architecture-layers',
      heading: 'Three-Layer Architecture (`System -> UI -> SDK`)',
      blocks: [
        {
          type: 'p',
          text: '`antigravity-sidecar-kit` ships as a single package so Hangar security scans, version pinning, and offline plugin bundling stay atomic, while its internal modules follow a strict one-way dependency graph (`./theme` & `./shell` <- `./ui` <- `./server` & `./cli`). Adopt only the layers your project needs:',
        },
        {
          type: 'table',
          columns: ['Layer', 'Entrypoints', 'What It Provides & When to Use It'],
          rows: [
            [
              '1. UI System',
              '`./theme`, `./shell`, `/ui/core.*` (`window.AgyShell`, `AgyUI.html`, `AgyUI.ICONS`)',
              '19 built-in Antigravity IDE theme presets, `--agy-*` adaptive CSS tokens, `jetski.fontSize` typography scale, URL/visibility sync, and sandboxed downloads. Use standalone (`registerUi: false`) when bringing custom CSS or another UI framework.',
            ],
            [
              '2. UI Components',
              '`./ui` (`window.AgyUI` modules: `tabs`, `tab-drag`, `layout`, `overlays`, `controls`, `surfaces`)',
              'Pre-styled Custom Elements (`<agy-tab-strip>`, `<agy-toggle-group>`, `<agy-switch>`, `<agy-split-sash>`), `.agy-btn`/`.agy-card`/`.agy-badge` classes, context menus, toasts, and modals.',
            ],
            [
              '3. Sidecar & Plugin SDK',
              '`./server`, `./state-sync`, `./rpc`, `./hooks`, `./skill-router`, `./scaffolder`, `./validator`, `./launcher`, `create-agy`',
              'Loopback HTTP + SSE servers, stdio MCP bridges, Language Server Connect RPCs, cross-harness plugin hooks, manifest linting, tarball smoke tests, and Hangar registry entries.',
            ],
          ],
        },
      ],
    },
    {
      id: 'component-catalog',
      heading: 'UI Component Catalog (`AgyUI`)',
      blocks: [
        {
          type: 'p',
          text: 'Switch the IDE theme preset or toggle `High Contrast` in the top bar to restyle every live preview below. Component pages include `Aux 340px` and `Sidebar 280px` pane width toggles and copyable HTML / `AgyUI.html` snippets:',
        },
        {
          type: 'gallery',
          variant: 'components',
          items: [
            {
              title: 'Tabs & Tab Strip',
              route: '/components/tabs/',
              previewId: 'preview-tabs',
              desc: 'Pill and underline strips (`<agy-tab-strip>`) with overflow menu, inline rename, and drag-to-reorder.',
            },
            {
              title: 'Toggle Group',
              route: '/components/toggle-group/',
              previewId: 'preview-toggle-group',
              desc: 'Segmented single-select control (`<agy-toggle-group>`) with roving `ArrowLeft`/`ArrowRight` focus.',
            },
            {
              title: 'Buttons & Icon Buttons',
              route: '/components/buttons/',
              previewId: 'preview-buttons',
              desc: 'Primary, secondary, outline, ghost and danger `.agy-btn` actions and 24px `.agy-icon-btn` triggers.',
            },
            {
              title: 'Switch',
              route: '/components/switch/',
              previewId: 'preview-switch',
              desc: 'Accessible `<agy-switch>` (`role="switch"`, `Space`/`Enter` keyboard toggle) in default and `sm` sizes.',
            },
            {
              title: 'Inputs, Search & Select',
              route: '/components/inputs/',
              previewId: 'preview-inputs',
              desc: 'Labeled `renderField()` inputs, multiline textareas, `.agy-search-box`, and `.agy-select`.',
            },
            {
              title: 'Cards & Section Bars',
              route: '/components/cards/',
              previewId: 'preview-cards',
              desc: '`.agy-card` surfaces with header, title, description and meta slots, plus the attention-pulse highlight.',
            },
            {
              title: 'Badges, Status Dots & Count Pills',
              route: '/components/badges/',
              previewId: 'preview-badges',
              desc: '`.agy-badge` status states, live `.agy-status-dot` indicators, and `.agy-count-pill` counters.',
            },
            {
              title: 'Empty State',
              route: '/components/empty-state/',
              previewId: 'preview-empty-state',
              desc: '`renderEmptyState()` placeholder with an icon, a message, and an optional action.',
            },
            {
              title: 'Context Menu',
              route: '/components/context-menu/',
              previewId: 'preview-context-menu',
              desc: '`openContextMenu()` floating menu with icon, checked, disabled, separator and danger items.',
            },
            {
              title: 'Toast Notifications',
              route: '/components/toast/',
              previewId: 'preview-toast',
              desc: '`showToast()` notifications with a title, an optional description, and an error variant.',
            },
            {
              title: 'Modal & Download Dialog',
              route: '/components/modal/',
              previewId: 'preview-modal',
              desc: '`.agy-modal` surface and the `openDownloadModal()` fallback for sandboxed iframes.',
            },
            {
              title: 'Banners & Consent Bars',
              route: '/components/banners/',
              previewId: 'preview-banners',
              desc: 'Info, success, warning and error `.agy-banner` bars, plus the `.agy-consent-bar` prompt.',
            },
            {
              title: 'Chrome Bar, Toolbars & Split Sash',
              route: '/components/layout/',
              previewId: 'preview-layout',
              desc: '`.agy-chrome-bar`, `.agy-toolbar`, and the resizable `<agy-split-sash>` divider.',
            },
            {
              title: 'Icons',
              route: '/ui/icons/',
              previewId: 'preview-icons',
              desc: '31 built-in SVG icons through `AgyUI.iconSvg()` and `AgyUI.iconEl()`.',
            },
          ],
        },
      ],
    },
    {
      id: 'sdk-modules',
      heading: 'Sidecar & Plugin SDK Catalog',
      blocks: [
        {
          type: 'p',
          text: 'The SDK exposes 18 Node.js ≥ 20 ESM subpath entrypoints (`antigravity-sidecar-kit/<subpath>`) split across **Sidecar SDK** (HTTP server, SSE/MCP state sync, Connect RPC, theme/shell/UI builders, config, setup, workspace, lifecycle, launcher) and **Plugin & Tooling SDK** (`hooks`, `skill-router`, `scaffolder`, `validator`):',
        },
        {
          type: 'gallery',
          variant: 'sdk',
          items: [
            {
              title: 'SDK Subpath & Barrel Index',
              route: '/sdk/overview/',
              desc: 'Import map for every `antigravity-sidecar-kit/<subpath>` entrypoint and re-exported symbol.',
            },
            {
              title: 'HTTP Server & Asset Routes (`./server`)',
              route: '/sdk/server/',
              desc: 'Serve loopback sidecar UIs, host theme proxies, and token-authenticated JSON routes.',
            },
            {
              title: 'Plugin Lifecycle Hooks (`./hooks`)',
              route: '/sdk/hooks/',
              desc: 'Read hook stdin envelopes, format Antigravity/Claude outputs, and persist session state.',
            },
            {
              title: 'Archetype Scaffolder & Packaging (`./scaffolder`)',
              route: '/sdk/scaffolder/',
              desc: 'Programmatic `scaffoldProject()`, `buildPluginProject()`, `runPackSmoke()`, and Hangar registry helpers.',
            },
          ],
        },
      ],
    },
  ],
};
