export default {
  id: 'overview',
  route: '/',
  section: 'Getting Started',
  title: 'Overview & Quick Start',
  description:
    'Zero-dependency Node.js SDK, Light-DOM UI component library (`AgyUI` & `AgyShell`), archetype scaffolder (`create-agy`), and packaging CLI for Google Antigravity sidecars and native plugins.',
  subpaths: ['.', './ui', './shell', './server'],
  sections: [
    {
      id: 'quick-start',
      heading: 'Quick Start',
      blocks: [
        {
          type: 'p',
          text: 'Scaffold a Hangar-ready Auxiliary Pane sidecar or native Antigravity plugin with zero external dependencies, or add the kit to an existing project:',
        },
        {
          type: 'code',
          lang: 'bash',
          label: 'Terminal',
          code: `# Interactive TTY wizard (sidecar-ui, sidecar-mcp, plugin, or plugin-sidecar)
npm create agy

# Or install the SDK & UI component library in an existing repository
npm install antigravity-sidecar-kit`,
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
          text: 'Switch IDE themes or `High Contrast` in the top bar to preview all components simultaneously, or select any card for `Aux 340px` / `Sidebar 280px` width simulation and copyable HTML / `AgyUI.html` code:',
        },
        {
          type: 'gallery',
          variant: 'components',
          items: [
            {
              title: 'Tabs & Tab Strip',
              route: '/components/tabs/',
              previewId: 'preview-tabs',
              desc: 'Pill & underline strips (`<agy-tab-strip>`), overflow menu, inline rename, and pointer drag-to-reorder.',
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
              desc: 'Primary, secondary, outline, ghost & danger `.agy-btn` actions and 24px `.agy-icon-btn` triggers.',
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
              title: 'Cards, Badges & Status',
              route: '/components/cards/',
              previewId: 'preview-cards-badges',
              desc: '`.agy-card` surfaces, `.agy-badge` semantic states, live `.agy-status-dot`, and count pills.',
            },
            {
              title: 'Context Menu, Toast & Modal',
              route: '/components/context-menu/',
              previewId: 'preview-overlays',
              desc: 'Viewport-clamped `openContextMenu()`, polite `showToast()`, and sandbox-safe `openDownloadModal()`.',
            },
            {
              title: 'Banners & Empty State',
              route: '/components/banners/',
              previewId: 'preview-banners',
              desc: 'Info, success, warning & error `.agy-banner` bars, `.agy-consent-bar`, and `renderEmptyState()`.',
            },
            {
              title: 'Toolbars, Split Sash & Icons',
              route: '/components/layout/',
              previewId: 'preview-layout-icons',
              desc: '`.agy-chrome-bar`, `.agy-toolbar`, resizable `<agy-split-sash>`, and 31 built-in SVG icons.',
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
          text: 'Pure Node.js (`>= 20.0.0`) ESM subpaths retaining `0 External Deps` in Antigravity Hangar:',
        },
        {
          type: 'gallery',
          variant: 'sdk',
          items: [
            {
              title: 'HTTP Server & UI Routes (`./server`, `./ui`, `./shell`)',
              route: '/sdk/server/',
              desc: 'Host-free `StandaloneSidecarApp`, `X-Sidecar-Token` loopback auth, and 1-call `setupSidecarServer()`.',
            },
            {
              title: 'SSE StateSync & Stdio MCP Bridge (`./state-sync`)',
              route: '/sdk/state-sync/',
              desc: 'Per-conversation SSE state sync and `startStdioMcpBridge()` with offline atomic `state.json` fallback.',
            },
            {
              title: 'Connect RPC & Framing (`./rpc`, `./binary-stream`)',
              route: '/sdk/rpc/',
              desc: 'Language Server RPC client, `createLsRpcCache()` deduplication, `runtime.json` cache, and WebSocket framing.',
            },
            {
              title: 'Host Theme, Config & Setup (`./theme`, `./config`, `./setup`)',
              route: '/sdk/theme/',
              desc: '18-preset seed resolver, BOM-safe atomic `config.json` updates, and NTFS junction / `npx` installer.',
            },
            {
              title: 'Workspace, Lifecycle & Launcher (`./workspace`, `./lifecycle`, `./launcher`)',
              route: '/sdk/workspace/',
              desc: '`file://` URI normalizer, Windows LS orphan watchdog, and self-healing diagnostic fallback launcher.',
            },
            {
              title: 'Scaffolder, Validator, Hooks & Router (`./scaffolder`, `./validator`, `./hooks`, `./skill-router`)',
              route: '/sdk/scaffolder/',
              desc: 'Programmatic 4-archetype scaffolder, strict manifest linter, `hooks.json` runtime, and `SKILL.md` router.',
            },
          ],
        },
      ],
    },
  ],
};
