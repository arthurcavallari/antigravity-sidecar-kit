export default {
  id: 'sdk-scanner',
  route: '/sdk/scanner/',
  section: 'Backend & Plugin SDK',
  title: 'Capability & Security Scanner (`./scanner`)',
  description:
    'Static capability tier scanner, comment-stripping source analyzer, machine-local path detector, and symlink containment guard shared across Hangar, plugin porting, and packaging.',
  subpaths: ['./scanner'],
  coveredExports: {
    './scanner': [
      'TIERS',
      'TIER_3_RPC_RE',
      'stripCommentsForScan',
      'hasMachineLocalPath',
      'assertNoSymlinks',
      'scanSidecarCapabilities',
      'inferPluginTier',
    ],
  },
  sections: [
    {
      id: 'scanning-sidecars-and-plugins',
      heading: 'Scanning Sidecar & Plugin Capability Tiers',
      blocks: [
        {
          type: 'p',
          text: 'Inspects manifests (`sidecar.json`, `hub-manifest.json`, `plugin.json`, `hooks.json`, `mcp_config.json`), strips source comments without truncating quoted URLs, and classifies packages into `TIER_1_TELEMETRY`, `TIER_2_LOCAL_TOOLING`, or `TIER_3_AGENT_CONTROL`.',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'audit.mjs',
          code: `import {
  assertNoSymlinks,
  hasMachineLocalPath,
  scanSidecarCapabilities,
} from 'antigravity-sidecar-kit/scanner';

assertNoSymlinks('./my-sidecar');
const scan = scanSidecarCapabilities('./my-sidecar');
const hasLeakedPaths = hasMachineLocalPath(rawSidecarJsonText);`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'scanner-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/scanner`)',
      columns: ['Symbol', 'Signature / Type', 'Description'],
      rows: [
        ['TIERS', 'readonly string[]', 'Frozen tuple `["TIER_1_TELEMETRY", "TIER_2_LOCAL_TOOLING", "TIER_3_AGENT_CONTROL"]`.'],
        ['TIER_3_RPC_RE', 'RegExp', 'Matches mutating or host-controlling Language Server RPC names and `/pkg.Service/Method` paths (including `ManageSidecar`, `ToggleMcpServer`, `JetboxWriteState`, `StartCascade`, and `*`).'],
        ['stripCommentsForScan', 'stripCommentsForScan(text, filePath? = "") -> string', 'Linear-time quote-, template-, and regex-aware comment stripper for JS/TS, HTML (`<!-- -->` and `<script>`), Python, Shell, and PowerShell files.'],
        ['hasMachineLocalPath', 'hasMachineLocalPath(rawText) -> boolean', 'Strips HTTP/HTTPS URLs first, then returns `true` when `file://` URIs, `/Users/...`, `/home/...`, or Windows drive paths (`C:\\\\...`, `D:/...`) are present.'],
        ['assertNoSymlinks', 'assertNoSymlinks(dirPath, { allowInternalSymlinks? = false, rootRealPath? = "" }?) -> void', 'Recursively walks `dirPath` (skipping real `.git` and `node_modules` directories) and throws if any symbolic link is found, or if `allowInternalSymlinks` is true and a link is dangling or resolves outside `rootRealPath`.'],
        ['scanSidecarCapabilities', 'scanSidecarCapabilities(dirPath, { sidecarJson?, hubManifest?, isPluginRoot? = false, containmentRoot? = "", ignoredWorkspaceUris? = [], skipDirs?, extraSkipDirs? = [] }?) -> { capabilityTier, reasons, hasChildProcess, hasAgentControl, hasManifestAgentControl, hasNonNodeCommand }', 'Evaluates `sidecar.json` permissions, `containmentRoot` path/symlink boundaries, non-Node `command` floors, MCP presence, dynamic entrypoint directory exemptions, and comment-stripped runtime code markers.'],
        ['inferPluginTier', 'inferPluginTier(pluginDir) -> { tier, reasons: string[] }', 'Classifies a native plugin directory (`<repo>/plugin`) across hooks, MCP servers, `agents/*.md`, embedded sidecars, symlink containment, and comment-stripped source markers.'],
      ],
    },
  ],
};
