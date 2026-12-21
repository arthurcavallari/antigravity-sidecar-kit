import * as rootBarrel from '../../../lib/index.mjs';
import * as binaryStreamMod from '../../../lib/binary-stream.mjs';
import * as configMod from '../../../lib/config.mjs';
import * as hooksMod from '../../../lib/hooks.mjs';
import * as launcherMod from '../../../lib/launcher.mjs';
import * as lifecycleMod from '../../../lib/lifecycle.mjs';
import * as validatorMod from '../../../lib/manifest-validator.mjs';
import * as scannerMod from '../../../lib/capability-scanner.mjs';
import * as modelsMod from '../../../lib/model-catalog.mjs';
import * as rpcMod from '../../../lib/rpc.mjs';
import * as scaffolderMod from '../../../lib/scaffolder.mjs';
import * as serverMod from '../../../lib/server.mjs';
import * as setupMod from '../../../lib/setup.mjs';
import * as shellMod from '../../../lib/shell.mjs';
import * as skillRouterMod from '../../../lib/skill-router.mjs';
import * as stateSyncMod from '../../../lib/state-sync.mjs';
import * as themeMod from '../../../lib/theme.mjs';
import * as uiMod from '../../../lib/ui.mjs';
import * as workspaceMod from '../../../lib/workspace.mjs';

const SUBPATH_MODULES = [
  ['./server', 'server', serverMod, 'Creates the sidecar HTTP server and registers static asset, shell, and AgyUI routes'],
  ['./state-sync', 'state-sync', stateSyncMod, 'Syncs global or per-conversation state over SSE and bridges stdio MCP requests'],
  ['./rpc', 'rpc', rpcMod, 'Calls Language Server Connect RPCs, caches responses, and reads runtime.json credentials'],
  ['./theme', 'theme', themeMod, 'Resolves 19 IDE theme presets (7 light, 12 dark), plugin theme seeds (default-on in 2.42.0), contrast tokens, and @layer agy-host CSS'],
  ['./shell', 'shell', shellMod, 'Exports AGY_SHELL_CSS and AGY_CLIENT_JS (the window.AgyShell browser runtime)'],
  ['./ui', 'ui', uiMod, 'Bundles modular AgyUI CSS/JS assets and attaches AgyUI to linkedom test windows'],
  ['./config', 'config', configMod, 'Resolves Antigravity config paths and updates config.json and mcp_config.json atomically without a BOM'],
  ['./setup', 'setup', setupMod, 'Links or copies a sidecar into ~/.gemini/config/sidecars/<id> and handles npx permanent installs'],
  ['./workspace', 'workspace', workspaceMod, 'Normalizes file:// URIs, matches workspace globs, and resolves active conversation trajectories'],
  ['./lifecycle', 'lifecycle', lifecycleMod, 'Monitors Language Server TCP liveness and exits orphaned sidecar processes on Windows'],
  ['./scaffolder', 'scaffolder', scaffolderMod, 'Scaffolds all 4 project archetypes, builds plugin tarballs, and generates Hangar registry entries'],
  ['./launcher', 'launcher', launcherMod, 'Starts the sidecar as a child process and serves a diagnostic HTML page if it fails to start'],
  ['./validator', 'validator', validatorMod, 'Lints sidecar & plugin dirs (contextProviders, tab_key_params, themes/*.json JSONC) and validates sidecar.json, hub-manifest & themes'],
  ['./manifest-validator', 'validator', validatorMod, 'Re-exports ./validator (lintPluginOrSidecar, validateSidecarJson, validateHubManifest, parseJsoncSafe, validateThemeJson)'],
  ['./scanner', 'scanner', scannerMod, 'Scans sidecar and plugin capability tiers, strips comments, detects machine-local paths, and guards symlinks'],
  ['./hooks', 'hooks', hooksMod, 'Reads hook stdin envelopes, formats cross-harness results, and manages a per-session state store'],
  ['./skill-router', 'skill-router', skillRouterMod, 'Indexes SKILL.md YAML manifests and scores prompt, path, import, and bash signals per turn'],
  ['./binary-stream', 'binary-stream', binaryStreamMod, 'Frames 5-byte Connect stream packets and attaches authenticated RFC 6455 WebSocket routes'],
  ['./models', 'models', modelsMod, 'Parses Language Server model catalogs and normalizes thinking-effort levels and labels'],
];

const rootKeys = Object.keys(rootBarrel).sort();
const claimed = new Set();
const groupedRows = SUBPATH_MODULES.map(([subpath, slug, mod, summary]) => {
  const keys = Object.keys(mod)
    .filter((k) => k in rootBarrel)
    .sort();
  for (const k of keys) claimed.add(k);
  return [`[\`${subpath}\`](../${slug}/index.html)`, summary, keys.map((k) => `\`${k}\``).join(', ')];
});

const unclaimed = rootKeys.filter((k) => !claimed.has(k));
if (unclaimed.length > 0) {
  groupedRows.push(['`.`', 'Re-exports barrel-only symbols', unclaimed.map((k) => `\`${k}\``).join(', ')]);
}

export default {
  id: 'sdk-overview',
  route: '/sdk/overview/',
  section: 'Sidecar SDK',
  title: 'SDK Subpath & Barrel Index',
  description:
    'Maps each of the 19 library subpath entrypoints (`antigravity-sidecar-kit/<subpath>`), the `./cli` executable entrypoint, and the root `.` barrel to the symbols it exports.',
  subpaths: ['.', './cli'],
  coveredExports: {
    '.': rootKeys,
  },
  sections: [
    {
      id: 'prefer-subpath-imports',
      heading: 'Subpath Imports vs Root Barrel (`.`)',
      blocks: [
        {
          type: 'p',
          text: 'Every public function and constant in `antigravity-sidecar-kit` is re-exported from the root barrel (`import { ... } from "antigravity-sidecar-kit"`), while subpath imports (`antigravity-sidecar-kit/rpc`, `antigravity-sidecar-kit/server`, etc.) load only that module and its imports, which keeps startup short for `mcp.mjs` stdio servers and hook scripts. `antigravity-sidecar-kit/cli` is the CLI executable, not a library module.',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'Subpath vs Barrel Import',
          code: `// Subpath import: loads only state-sync and config
import { startStdioMcpBridge } from 'antigravity-sidecar-kit/state-sync';

// Root barrel import: loads every module (convenient in tests and one-off scripts)
import { createSidecarApp, setupSidecarServer, callLsRpc } from 'antigravity-sidecar-kit';`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'barrel-reexport-map',
      heading: 'Complete Barrel (`.`) Re-Export Directory by Subpath',
      columns: ['Subpath', 'Responsibility', 'Re-Exported Barrel Symbols'],
      rows: groupedRows,
    },
  ],
};
