export default {
  id: 'quick-start',
  route: '/getting-started/quick-start/',
  section: 'Getting Started',
  title: 'Quick Start',
  description:
    'Scaffold a sidecar or native plugin with `npm create agy`, preview it locally, register it in Antigravity, and verify packaging with `lint --strict` and `pack-smoke`.',
  subpaths: ['./cli', './server', './setup', './scaffolder'],
  demos: [
    {
      id: 'quickstart-starter-panel',
      inlineOnly: true,
      collapseCode: true,
      defaultWidth: 'aux',
      heading: 'Live Starter Panel Preview (`antigravity-my-panel`)',
      description:
        'Interactive preview of the Auxiliary Pane UI (`340px` container) served at `http://127.0.0.1:4321/`. Click **+ Record Event** to test live `AgyUI` tab badge and card reconciliation.',
      snippets: [
        {
          label: 'ui/app.js (starter)',
          lang: 'js',
          code: `const { html, clear, reconcileTabStrip } = window.AgyUI;
const { subscribeStateSyncEvents } = window.AgyShell;

subscribeStateSyncEvents((state) => {
  reconcileTabStrip(document.getElementById('tabs'), [
    { id: 'overview', label: 'Overview', active: true },
    { id: 'events', label: 'Events', badgeText: String(state.items.length) },
  ]);
});`,
        },
      ],
    },
  ],
  sections: [
    {
      id: 'scaffold-project',
      heading: '1. Scaffold with `npm create agy`',
      blocks: [
        {
          type: 'p',
          text: 'Select an archetype tab below to copy a single runnable command, or run `npm create agy` in an interactive terminal. To add the kit to an existing Node.js ≥ 20 project instead, run `npm install antigravity-sidecar-kit`.',
        },
        {
          type: 'callout',
          variant: 'info',
          title: 'Passing Flags Through npm create',
          text: 'Include `--` before CLI flags when invoking `npm create agy` (for example, `npm create agy my-panel -- -y`). Selecting an archetype tab below syncs the matching registration command in Step 3.',
        },
        {
          type: 'code-tabs',
          label: 'Scaffold project by archetype',
          syncKey: 'target-kind',
          tabs: [
            {
              label: 'Sidecar (sidecar-ui)',
              syncId: 'sidecar-ui',
              lang: 'bash',
              code: 'npm create agy my-panel -- --archetype sidecar-ui -y',
            },
            {
              label: 'MCP Sidecar',
              syncId: 'sidecar-mcp',
              lang: 'bash',
              code: 'npm create agy my-panel -- --archetype sidecar-mcp -y',
            },
            {
              label: 'Native Plugin',
              syncId: 'plugin',
              lang: 'bash',
              code: 'npm create agy my-plugin -- --archetype plugin --components skills,mcp,hooks -y',
            },
            {
              label: 'Hybrid (plugin-sidecar)',
              syncId: 'plugin-sidecar',
              lang: 'bash',
              code: 'npm create agy my-plugin -- --archetype plugin-sidecar --components skills -y',
            },
            {
              label: 'Interactive Wizard',
              syncId: 'interactive',
              lang: 'bash',
              code: 'npm create agy',
            },
          ],
        },
        {
          type: 'table',
          heading: 'Scaffolded Directory Layout',
          columns: ['Target', 'Generated Files', 'Key npm Scripts'],
          rows: [
            [
              '`antigravity-my-panel/` (`sidecar-ui` / `sidecar-mcp`)',
              '`sidecar.json`, `hub-manifest.json`, `launch.mjs`, `server.mjs`, `setup.mjs`, `ui/`, `test/` (+ `mcp.mjs` on `sidecar-mcp`)',
              '`start`, `setup`, `test`, `validate:manifest`, `test:pack`',
            ],
            [
              '`agy-my-plugin/` (`plugin` / `plugin-sidecar`)',
              '`plugin/plugin.json`, `plugin/{skills,mcp,rules,hooks.json,agents}` (+ `plugin/sidecars/<id>/` on `plugin-sidecar`), `test/`',
              '`build:plugin`, `test`, `validate:manifest`, `test:pack`',
            ],
          ],
        },
      ],
    },
    {
      id: 'run-locally',
      heading: '2. Install & Preview Locally',
      blocks: [
        {
          type: 'p',
          text: 'Install dependencies (`antigravity-sidecar-kit` is the sole runtime dependency) and run `server.mjs` directly to preview the UI in any desktop browser before linking into Antigravity:',
        },
        {
          type: 'code',
          lang: 'bash',
          label: 'Terminal — Local Preview',
          code: `cd antigravity-my-panel
npm install
ANTIGRAVITY_SIDECAR_WEB_PORT=4321 node server.mjs
# Open http://127.0.0.1:4321/`,
        },
        {
          type: 'demo',
          id: 'quickstart-starter-panel',
        },
        {
          type: 'p',
          text: 'In a scaffolded sidecar, `server.mjs` wires `/shell.css`, `/shell.js`, `/ui.css`, `/ui.js`, and your `ui/` assets via `setupSidecarServer()`:',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'server.mjs',
          code: `import { fileURLToPath } from 'node:url';
import { createSidecarApp, setupSidecarServer } from 'antigravity-sidecar-kit/server';

const app = createSidecarApp();
setupSidecarServer(app, {
  uiDir: fileURLToPath(new URL('./ui', import.meta.url)),
  assets: {
    '/': ['index.html', 'text/html; charset=utf-8'],
    '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
    '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  },
  stateSyncOptions: { sidecarId: 'my-panel', initialState: { items: [] } },
});

await app.run();
console.log(\`Listening on http://127.0.0.1:\${app.port}/\`);`,
        },
      ],
    },
    {
      id: 'register-in-antigravity',
      heading: '3. Register in Antigravity',
      blocks: [
        {
          type: 'p',
          text: 'Standalone sidecars link under `~/.gemini/config/sidecars/<id>` via `npm run setup`; native plugins and hybrid `plugin-sidecar` projects build into `dist/plugin/<plugin-name>` and install via `agy plugin install`:',
        },
        {
          type: 'code-tabs',
          label: 'Register in Antigravity by archetype',
          syncKey: 'target-kind',
          tabs: [
            {
              label: 'Sidecar (sidecar-ui)',
              syncId: 'sidecar-ui',
              lang: 'bash',
              code: `cd antigravity-my-panel
npm run setup`,
            },
            {
              label: 'MCP Sidecar',
              syncId: 'sidecar-mcp',
              lang: 'bash',
              code: `cd antigravity-my-panel
npm run setup`,
            },
            {
              label: 'Native Plugin',
              syncId: 'plugin',
              lang: 'bash',
              code: `cd agy-my-plugin
npm install
npm run build:plugin
agy plugin install ./dist/plugin/agy-my-plugin`,
            },
            {
              label: 'Hybrid (plugin-sidecar)',
              syncId: 'plugin-sidecar',
              lang: 'bash',
              code: `cd agy-my-plugin
npm install
npm run build:plugin
agy plugin install ./dist/plugin/agy-my-plugin`,
            },
          ],
        },
      ],
    },
    {
      id: 'validate-and-pack',
      heading: '4. Validate with `lint` & `pack-smoke`',
      blocks: [
        {
          type: 'p',
          text: 'Run the generated unit test suite, strict manifest linter (`lint --strict`), and isolated tarball smoke test (`pack-smoke`) before tagging a release or opening a Hangar pull request:',
        },
        {
          type: 'code',
          lang: 'bash',
          label: 'Terminal — Verify & Package',
          code: `npm test
npx agy-kit lint --strict
npx agy-kit pack-smoke
npx agy-kit registry-entry --json`,
        },
      ],
    },
  ],
};
