export default {
  id: 'archetypes',
  route: '/getting-started/archetypes/',
  section: 'Getting Started',
  title: 'Project Archetypes (`create-agy`)',
  description:
    'Scaffold standalone Auxiliary Pane sidecars, MCP-bridged sidecars, native Antigravity plugins, or hybrid plugin+sidecar bundles.',
  subpaths: ['./scaffolder', './cli'],
  sections: [
    {
      id: 'archetype-matrix',
      heading: 'Four Supported Archetypes',
      blocks: [
        {
          type: 'p',
          text: '`npm create agy` (and `npx antigravity-sidecar-kit init`) supports all four official Google Antigravity extension topologies:',
        },
        {
          type: 'table',
          heading: 'Archetypes Comparison',
          columns: ['Archetype', 'Default Folder / ID', 'Generated Surface', 'Install Flow'],
          rows: [
            [
              'sidecar-ui',
              'antigravity-<id>',
              'Standalone `sidecar.json`, `hub-manifest.json`, `launch.mjs`, `server.mjs`, `setup.mjs`, `ui/`, CI workflows',
              '`npm run setup` (`--link` or `--copy`)',
            ],
            [
              'sidecar-mcp',
              'antigravity-<id>',
              '`sidecar-ui` surface plus `mcp.mjs` (`startStdioMcpBridge` synced with `StateSync`)',
              '`npm run setup` (`--no-mcp` optional)',
            ],
            [
              'plugin',
              'agy-<id>',
              '`plugin/plugin.json` + selected `--components` (`skills`, `mcp`, `rules`, `hooks`, `agents`) + release CI',
              '`npm run build:plugin` + `agy plugin install`',
            ],
            [
              'plugin-sidecar',
              'agy-<id>',
              '`plugin/plugin.json` + companion `plugin/sidecars/<id>/` + optional plugin components + bundled kit',
              '`npm run build:plugin` + `agy plugin install`',
            ],
          ],
        },
      ],
    },
    {
      id: 'entrypoint-and-component-flags',
      heading: 'UI Entrypoints & Plugin Components',
      blocks: [
        {
          type: 'p',
          text: 'For `sidecar-ui`, `sidecar-mcp`, and `plugin-sidecar`, pass `--entrypoint` to choose where `SidecarManager` mounts the webview:',
        },
        {
          type: 'list',
          items: [
            '`aux_pane` (`SIDECAR_UI_ENTRYPOINT_AUX_PANE`, default): Right-hand Auxiliary Pane (`~320–380px` typical width).',
            '`sidebar` (`SIDECAR_UI_ENTRYPOINT_SIDEBAR`): Left sidebar Extensions view (`~260–300px` typical width).',
            '`full_pane` (`SIDECAR_UI_ENTRYPOINT_FULL_PANE`): Full editor pane; pair with `--hide-title-bar` to set `SIDECAR_UI_TITLE_BAR_STYLE_HIDDEN`.',
          ],
        },
        {
          type: 'code',
          lang: 'bash',
          label: 'Headless Archetype Examples',
          code: `# 1. Sidebar sidecar with synced stdio MCP server
npx create-agy ops-panel --archetype sidecar-mcp --entrypoint sidebar -y

# 2. Native plugin with skills, MCP server, and lifecycle hooks
npx create-agy code-guard --archetype plugin --components skills,mcp,hooks --github octocat -y

# 3. Hybrid plugin bundling an Auxiliary Pane sidecar + skill
npx create-agy inspector --archetype plugin-sidecar --components skills --github octocat -y`,
        },
      ],
    },
  ],
};
