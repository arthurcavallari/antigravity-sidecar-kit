export default {
  id: 'sdk-config',
  route: '/sdk/config/',
  section: 'Backend & Plugin SDK',
  title: 'Paths & Atomic Config Store (`./config`)',
  description:
    'Reads and writes Antigravity config files without a BOM or partial writes (`updateAgySidecarConfig`, `syncMcpServerConfig`) and resolves the OS paths they live in (`~/.gemini/config`, `app_storage.json`, `sidecar_data`).',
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
          text: 'Antigravity stores a `projectId` in `sidecars[<id>]` of `config.json` when it first registers a sidecar. Writing `sidecars[id] = { enabled: true }` removes it. Use `updateAgySidecarConfig(id, enabled)`, which merges into the existing entry, strips a UTF-8 BOM, leaves malformed JSON untouched, and writes atomically.',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'setup-helpers.mjs',
          code: `import { updateAgySidecarConfig, syncMcpServerConfig } from 'antigravity-sidecar-kit/config';
import { callLsRpc } from 'antigravity-sidecar-kit/rpc';

updateAgySidecarConfig('my-sidecar', true, undefined, { createIfMissing: true });
await syncMcpServerConfig({
  serverName: 'my-sidecar-mcp',
  command: process.execPath,
  args: ['/abs/path/to/mcp.mjs'],
  callLsRpcFn: callLsRpc,
  sidecarId: 'my-sidecar',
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
        ['DEFAULT_MCP_CONFIG_PATH', 'string', 'Path to `~/.gemini/config/mcp_config.json`.'],
        ['APP_STORAGE_PATH', 'string', '`…/Antigravity/app_storage.json` under `%APPDATA%` (Windows), `~/Library/Application Support` (macOS), or `$XDG_CONFIG_HOME` / `~/.config` (Linux).'],
        ['HANGAR_DATA_DIR', 'string', '`$HANGAR_DATA_DIR`, else `$SIDECAR_HUB_DATA_DIR`, else `~/.gemini/hangar` (data directory of Hangar, the sidecar package manager/registry).'],
        ['HANGAR_PACKAGES_DIR', 'string', '`<HANGAR_DATA_DIR>/packages`, where `--copy` installs and npx runs keep their permanent copies.'],
        ['SIDECAR_DATA_ROOT', 'string', '`resolveSidecarDataRoot(process.env)` evaluated at import time (default `~/.gemini/antigravity/sidecar_data`).'],
        ['resolveSidecarDataRoot', 'resolveSidecarDataRoot(env = process.env) -> string', '`<ANTIGRAVITY_APP_DATA_DIR>/sidecar_data`, else the `sidecar_data` folder inside `ANTIGRAVITY_EXECUTABLE_DATA_DIR`, else `<USERPROFILE|HOME>/.gemini/antigravity/sidecar_data`.'],
        ['readJsonSafe', 'readJsonSafe(filePath, fallback = {}, { strict? }?) -> any', 'Reads `filePath`, strips a leading BOM and parses it. Returns a copy of `fallback` if the file is missing, empty or invalid. With `strict: true`, throws on invalid JSON or a non-object value instead.'],
        ['readJsonFile', 'readJsonFile(filePath, { strict? = false, fallback? = {} }?) -> object', 'Like `readJsonSafe`, but returns `fallback` for non-object values.'],
        ['writeJsonNoBom', 'writeJsonNoBom(filePath, data, mode?) -> string', '`writeJsonAtomic` to the real path of `filePath` (an existing symlink is written through, not replaced).'],
        ['writeJsonFile', 'writeJsonFile(filePath, data, mode?) -> string', 'Alias for `writeJsonNoBom`.'],
        ['writeJsonAtomic', 'writeJsonAtomic(filePath, data, mode?) -> string', 'Creates parent directories, writes 2-space JSON plus a newline to a sibling temp file, and renames it over `filePath`. It retries the rename up to 3 times on EPERM/EBUSY/EACCES, then writes `filePath` directly, which is not atomic. `mode` is a number or `{ mode }` (e.g. `0o600`). Returns the written text.'],
        ['updateAgySidecarConfig', 'updateAgySidecarConfig(sidecarId, enabledOrPatch = true, configPath?, { createIfMissing? = false }?) -> boolean', 'Shallow-merges `{ enabled }` (or a patch object) into `sidecars[sidecarId]` of `config.json`, keeping existing keys such as `projectId`, and writes atomically. Returns false without writing if the file is missing (unless `createIfMissing: true`) or is not a JSON object.'],
        ['syncMcpServerConfig', 'syncMcpServerConfig({ serverName, command?, args?, env?, enabled?, uninstall?, mcpConfigPath?, callLsRpcFn?, sidecarId? }) -> Promise<{ registered, enabled }>', 'Upserts `mcpServers[serverName] = { command, args, disabled: !enabled, env? }` in `mcp_config.json`, or deletes it with `uninstall: true`. Throws if the file is not a JSON object. If `callLsRpcFn` is passed (e.g. `callLsRpc` from `./rpc`), it then calls `RefreshMcpServers` (best effort).'],
        ['writeServerInfo', 'writeServerInfo(dataDir, { port, token?, host?, pid?, startedAt? }) | writeServerInfo({ dataDir | (sidecarId, dataRoot?), port, token?, host?, pid?, startedAt? }) -> string | null', 'Writes `{ host, port, token, pid, startedAt }` to `<dataDir>/server_info.json` (`0o600`), where `dataDir` resolves to `<dataRoot || SIDECAR_DATA_ROOT>/<sidecarId>` when `sidecarId` is given (`dataRoot` without `sidecarId` returns `null`). Returns the path, or `null` if `dataDir` or `port` is missing.'],
        ['removeServerInfo', 'removeServerInfo(dataDir | { dataDir | (sidecarId, dataRoot?) }) -> void', 'Deletes `<dataDir>/server_info.json` without checking which process wrote it (`dataRoot` requires `sidecarId`).'],
      ],
    },
  ],
};
