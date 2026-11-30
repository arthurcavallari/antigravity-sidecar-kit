import * as rootBarrel from '../../../lib/index.mjs';
import * as binaryStreamMod from '../../../lib/binary-stream.mjs';
import * as configMod from '../../../lib/config.mjs';
import * as hooksMod from '../../../lib/hooks.mjs';
import * as launcherMod from '../../../lib/launcher.mjs';
import * as lifecycleMod from '../../../lib/lifecycle.mjs';
import * as validatorMod from '../../../lib/manifest-validator.mjs';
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
  ['./server', serverMod, 'SidecarApp / StandaloneSidecarApp & asset/UI route factories'],
  ['./state-sync', stateSyncMod, 'Global & per-conversation SSE StateSync + stdio MCP bridge'],
  ['./rpc', rpcMod, 'Connect RPC client, TTL deduplication cache & runtime.json credentials'],
  ['./theme', themeMod, '19 IDE theme presets (7 light, 12 dark), contrast resolver & @layer agy-host CSS proxy'],
  ['./shell', shellMod, 'AGY_SHELL_CSS & AGY_CLIENT_JS (window.AgyShell browser runtime)'],
  ['./ui', uiMod, 'Modular AgyUI CSS/JS assemblers & linkedom DOM test attacher'],
  ['./config', configMod, 'OS paths, UTF-8 BOM-safe JSON & atomic config.json / mcp_config.json helpers'],
  ['./setup', setupMod, 'Cross-platform --link / --copy installer & permanent copy for npx runs'],
  ['./workspace', workspaceMod, 'file:// URI normalizer, glob matcher & active trajectory workspace resolver'],
  ['./lifecycle', lifecycleMod, 'Language Server TCP liveness monitor & Windows orphan exit guard'],
  ['./scaffolder', scaffolderMod, '4-archetype project scaffolder, plugin tar builder & Hangar registry helpers'],
  ['./launcher', launcherMod, 'Starts the sidecar as a child process and serves a diagnostic HTML page if it fails to start'],
  ['./validator', validatorMod, 'Manifest & skill/rule/hook validator (also exported at ./manifest-validator)'],
  ['./hooks', hooksMod, 'Hook stdin envelope reader, result formatter & atomic session state store'],
  ['./skill-router', skillRouterMod, 'YAML skill manifest compiler & prompt/file/bash signal scorer'],
  ['./binary-stream', binaryStreamMod, 'Connect 5-byte binary framing & RFC 6455 WebSocket upgrade routes'],
  ['./models', modelsMod, 'Dynamic Language Server model catalog parser & thinking-effort normalizer'],
];

const rootKeys = Object.keys(rootBarrel).sort();
const claimed = new Set();
const groupedRows = SUBPATH_MODULES.map(([subpath, mod, summary]) => {
  const keys = Object.keys(mod)
    .filter((k) => k in rootBarrel)
    .sort();
  for (const k of keys) claimed.add(k);
  return [subpath, summary, keys.map((k) => `\`${k}\``).join(', ')];
});

const unclaimed = rootKeys.filter((k) => !claimed.has(k));
if (unclaimed.length > 0) {
  groupedRows.push(['.', 'Barrel-only exports', unclaimed.map((k) => `\`${k}\``).join(', ')]);
}

export default {
  id: 'sdk-overview',
  route: '/sdk/overview/',
  section: 'Backend & Plugin SDK',
  title: 'SDK Subpath & Barrel Index',
  description:
    'Maps each of the 19 `package.json` subpath entrypoints (`antigravity-sidecar-kit/<subpath>`) and the root `.` barrel to the symbols it exports.',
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
