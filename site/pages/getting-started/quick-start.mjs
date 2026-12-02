export default {
  id: 'quick-start',
  route: '/getting-started/quick-start/',
  section: 'Getting Started',
  title: 'Quick Start',
  description:
    'Scaffold a sidecar or native plugin with `npm create agy`, preview it locally, register it in Antigravity, and verify packaging with `lint --strict` and `pack-smoke`.',
  subpaths: ['./cli', './server', './setup', './scaffolder'],
  sections: [
    {
      id: 'scaffold-project',
      heading: '1. Scaffold with `npm create agy`',
      blocks: [
        {
          type: 'p',
          text: 'Run `npm create agy` in an interactive terminal to pick one of the four archetypes (`sidecar-ui`, `sidecar-mcp`, `plugin`, or `plugin-sidecar`), or pass flags directly after `--` for headless scaffolding. To add the kit to an existing Node.js ≥ 20 repository instead, run `npm install antigravity-sidecar-kit`.',
        },
        {
          type: 'code',
          lang: 'bash',
          label: 'Terminal — Scaffold',
          code: `# Interactive wizard (prompts for archetype first, then project name & options)
npm create agy

# Headless Auxiliary Pane sidecar -> ./antigravity-my-panel/
npm create agy my-panel -- --archetype sidecar-ui -y

# Headless native Antigravity plugin -> ./agy-my-plugin/
npm create agy my-plugin -- --archetype plugin --components skills,mcp,hooks --github octocat -y`,
        },
        {
          type: 'table',
          columns: ['Target', 'Generated Files', 'Key npm Scripts'],
          rows: [
            [
              '`antigravity-my-panel/` (`sidecar-ui` / `sidecar-mcp`)',
              '`sidecar.json`, `hub-manifest.json`, `launch.mjs`, `server.mjs`, `setup.mjs`, `ui/{index.html,styles.css,app.js}`, `test/smoke.test.mjs` (+ `mcp.mjs` on `sidecar-mcp`)',
              '`start`, `setup`, `test`, `validate:manifest`, `test:pack`',
            ],
            [
              '`agy-my-plugin/` (`plugin` / `plugin-sidecar`)',
              '`plugin/plugin.json`, selected `plugin/{skills,mcp,rules,hooks.json,agents}` (+ `plugin/sidecars/<id>/` and `lib/shared.mjs` on `plugin-sidecar`), `test/smoke.test.mjs`',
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
          text: 'Install dependencies (`antigravity-sidecar-kit` is the only runtime dependency) and run `server.mjs` directly to preview the UI in any desktop browser before linking into Antigravity. Outside the IDE host, `/shell.css` falls back to its built-in light/dark palette and `/preload.js` serves the standalone `window.sidecar` stub:',
        },
        {
          type: 'code',
          lang: 'bash',
          label: 'Terminal — Local Preview',
          code: `cd antigravity-my-panel
npm install

# Pin a port for local browser preview (defaults to a random loopback port when unset)
ANTIGRAVITY_SIDECAR_WEB_PORT=4321 node server.mjs
# Open http://127.0.0.1:4321/`,
        },
        {
          type: 'p',
          text: 'In a scaffolded sidecar, `server.mjs` wires `/shell.css`, `/shell.js`, `/ui.css`, `/ui.js`, and your `ui/` assets via `setupSidecarServer()`:',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'server.mjs (quickstart)',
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
          text: 'Standalone sidecars register under `~/.gemini/config/sidecars/<id>` via `npm run setup`; native plugins and hybrid `plugin-sidecar` projects build a self-contained bundle under `dist/plugin/<plugin-name>` and install via `agy plugin install`:',
        },
        {
          type: 'code',
          lang: 'bash',
          label: 'Terminal — Register in Antigravity',
          code: `# Option A: Standalone sidecar (sidecar-ui or sidecar-mcp)
cd antigravity-my-panel
npm run setup
# Links ~/.gemini/config/sidecars/my-panel, enables it in config.json, and refreshes the Language Server.
# Remove later with: node setup.mjs --uninstall

# Option B: Native plugin or hybrid plugin-sidecar (plugin or plugin-sidecar)
cd agy-my-plugin
npm install
npm run build:plugin
agy plugin install ./dist/plugin/agy-my-plugin`,
        },
      ],
    },
    {
      id: 'validate-and-pack',
      heading: '4. Validate with `lint` & `pack-smoke`',
      blocks: [
        {
          type: 'p',
          text: 'Before tagging a release or opening a Hangar registry pull request, run the generated unit test suite, strict manifest linter (`lint --strict`), and isolated tarball smoke test (`pack-smoke`). `pack-smoke` packs your npm tarball and/or `.tgz` plugin archive into a temporary directory with a sandboxed `HOME` so your real `~/.gemini/config` is never touched:',
        },
        {
          type: 'code',
          lang: 'bash',
          label: 'Terminal — Verify & Package',
          code: `npm test
npx agy-kit lint --strict
npx agy-kit pack-smoke

# Optional: preview or open a Hangar registry.json pull request (requires package.json#repository)
npx agy-kit registry-entry --json`,
        },
      ],
    },
  ],
};
