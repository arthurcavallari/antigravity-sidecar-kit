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
            '**`sidecar-ui`:** Webview panel published to npm and installed with `npx <pkg>` or `npm run setup`. Listed in Hangar via `hub-manifest.json`.',
            '**`sidecar-mcp`:** Webview panel plus agent-callable MCP tools sharing live state (`mcp.mjs`, registered in `mcp_config.json`).',
            '**`plugin`:** Headless native plugin (`skills`, `rules`, `hooks`, `agents`, or `mcp`), installed with `agy plugin install` from a `.tgz`.',
            '**`plugin-sidecar`:** Native plugin embedding a companion sidecar panel; one `agy plugin install` installs both.',
          ],
        },
        {
          type: 'table',
          heading: 'Archetypes Comparison',
          columns: ['Archetype', 'Folder / Package', 'Generated Surface', 'Install Flow'],
          rows: [
            [
              'sidecar-ui',
              'antigravity-<id>',
              'Standalone `sidecar.json`, `hub-manifest.json`, `launch.mjs`, `server.mjs`, `setup.mjs`, `ui/`, `test/`, CI workflows',
              '`npm install && npm run setup` (links `~/.gemini/config/sidecars/<id>`; `setup:copy` copies a snapshot)',
            ],
            [
              'sidecar-mcp',
              'antigravity-<id>',
              '`sidecar-ui` surface plus `mcp.mjs` (`startStdioMcpBridge` synced with `StateSync`)',
              'Same as `sidecar-ui`; also registers `mcp.mjs` in `mcp_config.json` (skip with `-- --no-mcp`)',
            ],
            [
              'plugin',
              'agy-<id>',
              '`plugin/plugin.json` + `--components` (`skills,mcp` default) + `test/`, CI workflows. Ships as `.tgz`.',
              '`npm install && npm run build:plugin && agy plugin install ./dist/plugin/agy-<id>`',
            ],
            [
              'plugin-sidecar',
              'agy-<id>',
              '`plugin` surface + `plugin/sidecars/<id>/` + `lib/shared.mjs`; bundles kit inside `node_modules/`.',
              '`npm install && npm run build:plugin && agy plugin install ./dist/plugin/agy-<id>`',
            ],
          ],
        },
        {
          type: 'p',
          text: '`<id>` is `<name>` lowercased with any `antigravity-` or `agy-` prefix removed. Override the generated `package.json#name` with `--pkg-name`.',
        },
      ],
    },
    {
      id: 'entrypoint-and-component-flags',
      heading: 'UI Entrypoints & Plugin Components',
      blocks: [
        {
          type: 'p',
          text: 'For `sidecar-ui`, `sidecar-mcp`, and `plugin-sidecar`, pass `--entrypoint` to choose where Antigravity mounts the webview (`sidecar.json` `ui_config.views[].entrypoint`):',
        },
        {
          type: 'list',
          items: [
            '**`aux_pane`** (`SIDECAR_UI_ENTRYPOINT_AUX_PANE`, default): Right-hand Auxiliary Pane (`~320–380px` width).',
            '**`sidebar`** (`SIDECAR_UI_ENTRYPOINT_SIDEBAR`): Left sidebar Extensions view (`~260–300px` width).',
            '**`full_pane`** (`SIDECAR_UI_ENTRYPOINT_FULL_PANE`): Full editor pane.',
            '**`--hide-title-bar`:** Adds `title_bar_style: SIDECAR_UI_TITLE_BAR_STYLE_HIDDEN` (most useful with `full_pane`).',
          ],
        },
        {
          type: 'code-tabs',
          label: 'Headless archetype commands',
          syncKey: 'target-kind',
          tabs: [
            {
              label: 'Sidecar (sidecar-ui)',
              syncId: 'sidecar-ui',
              lang: 'bash',
              code: 'npm create agy ops-panel -- --archetype sidecar-ui --entrypoint aux_pane -y',
            },
            {
              label: 'MCP Sidecar',
              syncId: 'sidecar-mcp',
              lang: 'bash',
              code: 'npm create agy ops-panel -- --archetype sidecar-mcp --entrypoint sidebar -y',
            },
            {
              label: 'Native Plugin',
              syncId: 'plugin',
              lang: 'bash',
              code: `npm create agy code-guard -- --archetype plugin \\
  --components skills,mcp,hooks --github octocat -y`,
            },
            {
              label: 'Hybrid (plugin-sidecar)',
              syncId: 'plugin-sidecar',
              lang: 'bash',
              code: `npm create agy inspector -- --archetype plugin-sidecar \\
  --components skills --github octocat -y`,
            },
          ],
        },
      ],
    },
  ],
};
