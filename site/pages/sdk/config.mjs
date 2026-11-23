export default {
  id: 'sdk-config',
  route: '/sdk/config/',
  section: 'Backend & Plugin SDK',
  title: 'Paths & Atomic Config Store (`./config`)',
  description:
    'OS-aware Antigravity paths (`~/.gemini/config`, `app_storage.json`, `sidecar_data`), UTF-8 BOM-safe JSON readers/writers, `updateAgySidecarConfig`, and `syncMcpServerConfig`.',
  subpaths: ['./config'],
  coveredExports: {
    './config': [
      'GLOBAL_CONFIG_DIR',
      'GLOBAL_SIDECARS_DIR',
      'CONFIG_JSON_PATH',
      'DEFAULT_CONFIG_PATH',
      'DEFAULT_MCP_CONFIG_PATH',
      'APP_STORAGE_PATH',
      'HANGAR_DATA_DIR',
      'HANGAR_PACKAGES_DIR',
      'SIDECAR_DATA_ROOT',
      'resolveSidecarDataRoot',
      'readJsonSafe',
      'readJsonFile',
      'writeJsonNoBom',
      'writeJsonFile',
      'writeJsonAtomic',
      'updateAgySidecarConfig',
      'syncMcpServerConfig',
      'writeServerInfo',
      'removeServerInfo',
    ],
  },
  sections: [
    {
      id: 'bom-safe-config-updates',
      heading: 'Preserving `projectId` & Atomic `config.json` / `mcp_config.json` Updates',
      blocks: [
        {
          type: 'callout',
          variant: 'warn',
          title: 'Never Overwrite sidecars[id] Directly',
          text: 'Overwriting `sidecars[id]` with `{ enabled: true }` drops Antigravity `projectId` and breaks subsequent `SIDECAR_ACTION_ENABLE` RPCs. Always use `updateAgySidecarConfig(id, enabled)`, which strips UTF-8 BOMs, refuses to clobber malformed JSON, preserves `projectId`, and writes atomically.',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'setup-helpers.mjs',
          code: `import { updateAgySidecarConfig, syncMcpServerConfig } from 'antigravity-sidecar-kit/config';

updateAgySidecarConfig('my-sidecar', true);
syncMcpServerConfig('my-sidecar-mcp', {
  command: process.execPath,
  args: ['/abs/path/to/mcp.mjs'],
});`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'config-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/config`)',
      columns: ['Symbol', 'Type / Signature', 'Description'],
      rows: [
        ['GLOBAL_CONFIG_DIR', 'string', 'Path to `~/.gemini/config`.'],
        ['GLOBAL_SIDECARS_DIR', 'string', 'Path to `~/.gemini/config/sidecars`.'],
        ['CONFIG_JSON_PATH', 'string', 'Path to `~/.gemini/config/config.json`.'],
        ['DEFAULT_CONFIG_PATH', 'string', 'Alias for `CONFIG_JSON_PATH` (`~/.gemini/config/config.json`).'],
        ['DEFAULT_MCP_CONFIG_PATH', 'string', 'Path to `~/.gemini/antigravity/mcp_config.json`.'],
        ['APP_STORAGE_PATH', 'string', 'OS-specific path to Antigravity `app_storage.json` (`%APPDATA%`, `~/Library/Application Support`, or `~/.config`).'],
        ['HANGAR_DATA_DIR', 'string', 'Path to `~/.gemini/hangar`.'],
        ['HANGAR_PACKAGES_DIR', 'string', 'Path to `~/.gemini/hangar/packages` for permanent `_npx` copies.'],
        ['SIDECAR_DATA_ROOT', 'string', 'Default `~/.gemini/antigravity/sidecar_data` root directory.'],
        ['resolveSidecarDataRoot', 'resolveSidecarDataRoot(env?) -> string', 'Resolves isolated `ANTIGRAVITY_SIDECAR_DATA_ROOT` or `HOME`/`USERPROFILE`-relative `sidecar_data` root.'],
        ['readJsonSafe', 'readJsonSafe(filePath, fallback = null) -> any', 'Strips leading `\uFEFF` UTF-8 BOM and parses JSON, returning `fallback` when missing or invalid.'],
        ['readJsonFile', 'readJsonFile(filePath, fallback = null) -> any', 'Alias for `readJsonSafe`.'],
        ['writeJsonNoBom', 'writeJsonNoBom(filePath, data) -> void', 'Writes formatted UTF-8 JSON without BOM via atomic sibling temp rename.'],
        ['writeJsonFile', 'writeJsonFile(filePath, data) -> void', 'Alias for `writeJsonNoBom`.'],
        ['writeJsonAtomic', 'writeJsonAtomic(filePath, data, opts?) -> void', 'Atomic temp-file + `renameSync` JSON writer supporting `mode` permissions.'],
        ['updateAgySidecarConfig', 'updateAgySidecarConfig(sidecarId, enabled, configPath?) -> boolean', 'Atomically sets `sidecars[sidecarId].enabled` while preserving `projectId` and refusing to clobber corrupt JSON.'],
        ['syncMcpServerConfig', 'syncMcpServerConfig(serverName, entryOrNull, mcpConfigPath?) -> boolean', 'Upserts or removes (`null`) a server entry in `mcpServers` inside `mcp_config.json` with plain-object root validation.'],
        ['writeServerInfo', 'writeServerInfo(sidecarId, info, opts?) -> string', 'Writes runtime `{ port, token, pid }` discovery file under `sidecar_data`.'],
        ['removeServerInfo', 'removeServerInfo(sidecarId, opts?) -> void', 'Deletes `server_info.json` if owned by the active process.'],
      ],
    },
  ],
};
