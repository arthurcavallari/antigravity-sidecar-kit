export default {
  id: 'overview',
  route: '/',
  section: 'Getting Started',
  title: 'Overview & Quick Start',
  description:
    'Zero-dependency Node.js SDK, Light-DOM UI component library (`AgyUI` & `AgyShell`), archetype scaffolder (`create-agy`), and packaging CLI for Google Antigravity sidecars and native plugins.',
  subpaths: ['.', './ui', './shell', './server'],
  demos: [
    {
      id: 'hero-mosaic',
      heading: 'Interactive Sidecar Shell & Component Mosaic',
      description:
        'Live `AgyUI` tab strip, status card, `<agy-switch>`, and toast running directly on production `AGY_SHELL_CSS` and `AGY_UI_JS`. Switch IDE themes in the top bar or toggle `Aux 340px` width.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'server.mjs',
          lang: 'js',
          code: `import { fileURLToPath } from 'node:url';
import { createSidecarApp, setupSidecarServer } from 'antigravity-sidecar-kit/server';
import { exitWithLanguageServer } from 'antigravity-sidecar-kit/lifecycle';

const app = createSidecarApp();
setupSidecarServer(app, {
  uiDir: fileURLToPath(new URL('./ui', import.meta.url)),
  stateSyncOptions: { sidecarId: 'my-sidecar' },
});

await app.run();
exitWithLanguageServer({ app });`,
        },
        {
          label: 'ui/app.js (AgyUI.html)',
          lang: 'js',
          code: `const { html, showToast } = window.AgyUI;

document.getElementById('app').appendChild(html\`
  <div class="agy-card">
    <div class="agy-card-header">
      <div class="agy-card-title">
        <span class="agy-status-dot running"></span>
        <span>Sidecar Active</span>
      </div>
      <button class="agy-btn agy-btn-primary agy-btn-xs" onClick=\${() => showToast('Ping OK')}>
        Ping API
      </button>
    </div>
  </div>
\`);`,
        },
      ],
    },
  ],
  sections: [
    {
      id: 'scaffold-in-one-command',
      heading: 'Scaffold in One Command',
      blocks: [
        {
          type: 'p',
          text: 'Generate a complete Hangar-ready Auxiliary Pane sidecar or native Antigravity plugin bundle with zero external dependencies:',
        },
        {
          type: 'code',
          lang: 'bash',
          label: 'Terminal',
          code: `# Interactive TTY wizard (choose archetype, UI entrypoint, or plugin components)
npm create agy

# Standalone Auxiliary Pane webview sidecar
npm create antigravity-sidecar my-sidecar
cd antigravity-my-sidecar && npm install && npm run setup

# Add the SDK to an existing sidecar or plugin repository
npm install antigravity-sidecar-kit`,
        },
      ],
    },
    {
      id: 'why-sidecar-kit',
      heading: 'What Antigravity Sidecar Kit Solves',
      blocks: [
        {
          type: 'list',
          items: [
            '`AgyShell` & `AgyUI` (`/shell.css`, `/shell.js`, `/ui.css`, `/ui.js`): 7 modular Light-DOM UI packages, 5 Custom Elements, 31 SVG icons, zero-build tagged JSX (`AgyUI.html`), and automatic contrast across all 18 Antigravity IDE themes.',
            'Host-Free & Daemon Server (`antigravity-sidecar-kit/server`): `createSidecarApp()` boots identically inside Antigravity, standalone browser dev, and `node --test`, enforcing `X-Sidecar-Token` and loopback `Origin` checks.',
            'Real-Time SSE & Offline MCP Sync (`antigravity-sidecar-kit/state-sync`): Per-conversation and global `StateSync` with `startStdioMcpBridge` atomic offline fallback.',
            'Connect RPC & Credential Persistence (`antigravity-sidecar-kit/rpc`): Language Server JSON/streaming RPC client, `createLsRpcCache`, and `runtime.json` credential caching for external terminals.',
            'Trusted 0-Dependency Packaging: Pure Node.js (`>= 20.0.0`) built-ins so sidecars retain Hangar `0 External Deps` security status.',
          ],
        },
      ],
    },
  ],
};
