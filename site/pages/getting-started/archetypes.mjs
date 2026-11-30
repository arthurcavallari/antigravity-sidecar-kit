export default {
  id: 'archetypes',
  route: '/getting-started/archetypes/',
  section: 'Getting Started',
  title: 'Project Archetypes (`create-agy`)',
  description:
    'Scaffold a standalone sidecar, an MCP-synced sidecar, a native plugin, or a plugin with a companion sidecar.',
  subpaths: ['./scaffolder', './cli'],
  sections: [
    {
      id: 'archetype-matrix',
      heading: 'Four Supported Archetypes',
      blocks: [
        {
          type: 'p',
          text: '`npm create agy` (or `npx antigravity-sidecar-kit init`) scaffolds one of four project types. Pick by what you ship and how users install it:',
        },
        {
          type: 'list',
          items: [
            '`sidecar-ui`: only a webview panel, published to npm and installed with `npx <pkg>` or `npm run setup`. Listed in Hangar through `hub-manifest.json`.',
            '`sidecar-mcp`: a panel plus agent-callable tools that read and write the same state (`mcp.mjs`, registered in the global `mcp_config.json`).',
            '`plugin`: no UI; skills, rules, hooks, agents or an MCP server, installed with `agy plugin install` from a `.tgz`.',
            '`plugin-sidecar`: a plugin that also ships a panel; one `agy plugin install` installs both.',
          ],
        },
        {
          type: 'table',
          heading: 'Archetypes Comparison',
          columns: ['Archetype', 'Package / Folder Name', 'Generated Surface', 'Install Flow'],
          rows: [
            [
              'sidecar-ui',
              'antigravity-<id>',
              'Standalone `sidecar.json`, `hub-manifest.json`, `launch.mjs`, `server.mjs`, `setup.mjs`, `ui/`, `test/`, CI workflows',
              '`npm install && npm run setup` (links `~/.gemini/config/sidecars/<id>` to the repo; `npm run setup:copy` installs a snapshot copy instead)',
            ],
            [
              'sidecar-mcp',
              'antigravity-<id>',
              '`sidecar-ui` surface plus `mcp.mjs` (`startStdioMcpBridge` synced with `StateSync`)',
              'Same as `sidecar-ui`; setup also registers `mcp.mjs` in the global `mcp_config.json` (skip with `npm run setup -- --no-mcp`)',
            ],
            [
              'plugin',
              'agy-<id>',
              '`plugin/plugin.json` + `--components` (default `skills,mcp`; any of `skills`, `mcp`, `rules`, `hooks`, `agents`) + `test/`, CI workflows. Private package; ships as a `.tgz`, not via npm.',
              '`npm install && npm run build:plugin && agy plugin install ./dist/plugin/agy-<id>`',
            ],
            [
              'plugin-sidecar',
              'agy-<id>',
              '`plugin` surface + `plugin/sidecars/<id>/` (`sidecar.json`, `launch.mjs`, `server.mjs`, `ui/`) + `lib/shared.mjs`. `build:plugin` copies `antigravity-sidecar-kit` into the bundle\'s `node_modules/`.',
              '`npm install && npm run build:plugin && agy plugin install ./dist/plugin/agy-<id>`',
            ],
          ],
        },
        {
          type: 'p',
          text: '`<id>` is `<name>` lowercased with any `antigravity-` or `agy-` prefix removed. A name that already starts with one of those prefixes, or is `@scope/name`, is used as the package name unchanged. Override with `--pkg-name`.',
        },
      ],
    },
    {
      id: 'entrypoint-and-component-flags',
      heading: 'UI Entrypoints & Plugin Components',
      blocks: [
        {
          type: 'p',
          text: 'For `sidecar-ui`, `sidecar-mcp`, and `plugin-sidecar`, pass `--entrypoint` to choose where Antigravity shows the webview (`sidecar.json` `ui_config.views[].entrypoint`):',
        },
        {
          type: 'list',
          items: [
            '`aux_pane` (`SIDECAR_UI_ENTRYPOINT_AUX_PANE`, default): Right-hand Auxiliary Pane (`~320–380px` typical width).',
            '`sidebar` (`SIDECAR_UI_ENTRYPOINT_SIDEBAR`): Left sidebar Extensions view (`~260–300px` typical width).',
            '`full_pane` (`SIDECAR_UI_ENTRYPOINT_FULL_PANE`): Full editor pane.',
            '`--hide-title-bar`: adds `title_bar_style: SIDECAR_UI_TITLE_BAR_STYLE_HIDDEN` to the generated view (any entrypoint; most useful with `full_pane`).',
          ],
        },
        {
          type: 'code',
          lang: 'bash',
          label: 'Headless Archetype Examples',
          code: `# 1. Sidebar sidecar with synced stdio MCP server
npm create agy ops-panel -- --archetype sidecar-mcp --entrypoint sidebar -y

# 2. Native plugin with skills, MCP server, and lifecycle hooks
npm create agy code-guard -- --archetype plugin --components skills,mcp,hooks --github octocat -y

# 3. Plugin with a companion Auxiliary Pane sidecar and a skill
npm create agy inspector -- --archetype plugin-sidecar --components skills --github octocat -y`,
        },
      ],
    },
  ],
};
