export default {
  id: 'overview',
  route: '/',
  section: 'Getting Started',
  title: 'Overview & Quick Start',
  description:
    'Install the kit, scaffold a sidecar or plugin project, and find the UI components and Node modules for building Antigravity sidecars and plugins.',
  subpaths: ['.', './ui', './shell', './server'],
  sections: [
    {
      id: 'quick-start',
      heading: 'Quick Start',
      blocks: [
        {
          type: 'p',
          text: 'Antigravity can be extended in two ways. A sidecar is a local Node.js process that Antigravity launches from a `sidecar.json` manifest. It serves an HTML UI over loopback HTTP, and Antigravity shows that UI in an iframe in the Auxiliary Pane (right), the sidebar (left) or a full editor pane. A native plugin is a directory with a `plugin.json` that bundles skills, MCP servers, rules, hooks and agents. It is installed with `agy plugin install`, and it can also include a sidecar. This kit provides the Node server and helpers for sidecars (`antigravity-sidecar-kit/server`, `/state-sync`, and others), the browser UI library served to the iframe (`window.AgyUI`, `window.AgyShell`), and a CLI that scaffolds, lints and packages both kinds of project.',
        },
        {
          type: 'p',
          text: 'Scaffold an Auxiliary Pane sidecar or a native Antigravity plugin, or add the kit to an existing project. The kit has no runtime dependencies, and scaffolded projects depend only on the kit:',
        },
        {
          type: 'code',
          lang: 'bash',
          label: 'Terminal',
          code: `# Interactive wizard (sidecar-ui, sidecar-mcp, plugin, or plugin-sidecar)
npm create agy
# equivalent: npx antigravity-sidecar-kit init

# Headless: pass a name and flags (note the -- before flags with npm create)
npm create agy my-panel -- --archetype sidecar-ui -y

# Or add the SDK and UI component library to an existing repository
npm install antigravity-sidecar-kit`,
        },
        {
          type: 'p',
          text: 'Hangar is the Antigravity package registry (`arthurcavallari/antigravity-hangar`). Each listing declares a capability tier: `TIER_1_TELEMETRY` (read-only UI), `TIER_2_LOCAL_TOOLING` (MCP servers, local tools, standard hooks), or `TIER_3_AGENT_CONTROL` (`Stop`/`PostInvocation` hooks, `agents/`, `agent_permissions`, mutating `allowed_rpcs`, scheduling). `registry-entry` infers the tier from your manifests. Hangar also counts runtime dependencies other than `antigravity-sidecar-kit`; scaffolded projects score 0.',
        },
        {
          type: 'gallery',
          variant: 'sdk',
          items: [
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
      id: 'component-catalog',
      heading: 'UI Component Catalog (`AgyUI`)',
      blocks: [
        {
          type: 'p',
          text: 'Change the theme or turn on `High Contrast` in the top bar to restyle every preview below. Component pages include live demos (with `Aux 340px` and `Sidebar 280px` width simulation on pane-bound components) and copyable code snippets:',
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
      heading: 'Backend & Plugin SDK',
      blocks: [
        {
          type: 'p',
          text: 'The SDK is a set of Node.js ≥ 20 ESM subpaths (`antigravity-sidecar-kit/<subpath>`) with no runtime dependencies. They cover the sidecar HTTP server and UI routes, state sync and the stdio MCP bridge, the Language Server (LS) Connect RPC client, host theme and config readers, workspace and lifecycle helpers, and the scaffolder, manifest linter and hook helpers. The SDK overview lists every subpath and links to its page.',
        },
        {
          type: 'gallery',
          variant: 'sdk',
          items: [
            {
              title: 'SDK Subpath & Barrel Index',
              route: '/sdk/overview/',
              desc: 'Import map for every `antigravity-sidecar-kit/<subpath>` entrypoint, with a link to each module page.',
            },
          ],
        },
      ],
    },
  ],
};
