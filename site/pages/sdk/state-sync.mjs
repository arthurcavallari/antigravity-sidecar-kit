export default {
  id: 'sdk-state-sync',
  route: '/sdk/state-sync/',
  section: 'Backend & Plugin SDK',
  title: 'SSE StateSync & MCP Bridge (`./state-sync`)',
  description:
    'Syncs UI state between a sidecar, its iframe and MCP clients with `StateSync` (SSE, mutate, notify and `/mcp` routes), global or per-conversation, and `startStdioMcpBridge`, which keeps working when the sidecar is not running.',
  subpaths: ['./state-sync'],
  coveredExports: {
    './state-sync': [
      'StateSync',
      'registerStateSyncRoutes',
      'startStdioMcpBridge',
      'runAgentApi',
      'runAgentApiAsync',
      'isStandaloneAgentApiBinary',
      'verifySidecarToken',
      'isLoopbackOrigin',
      'sanitizeConversationId',
      'extractConversationId',
      'mergeStatePatch',
      'deepEqual',
      'writeJsonAtomic',
      'writeServerInfo',
      'removeServerInfo',
      'getCurrentRequestContext',
      'runWithRequestContext',
      'DEFAULT_IDLE_EVICTION_MS',
      'DEFAULT_WATCH_INTERVAL_MS',
      'MAX_NOTIFY_CHARS',
      'MCP_CONV_META_KEY',
    ],
  },
  sections: [
    {
      id: 'stdio-mcp-bridge-pattern',
      heading: 'Syncing Sidecar UI with a Stdio MCP Server (`startStdioMcpBridge`)',
      blocks: [
        {
          type: 'p',
          text: '`startStdioMcpBridge` exposes MCP tools over stdio (registered in `mcp_config.json`). While the sidecar is running, it forwards each JSON-RPC request to the sidecar\'s `POST /mcp` endpoint using `server_info.json`, so SSE UI clients update right away. When the sidecar is not running, it applies the change to `state.json` on disk instead. The sidecar writes `server_info.json` to `<SIDECAR_DATA_ROOT>/<sidecarId>/` (`<SIDECAR_DATA_ROOT>/<pluginName>/<sidecarId>/data/` when `pluginName` is set for a `plugin-sidecar`) when it starts listening. The bridge reads the same path.',
        },
        {
          type: 'p',
          text: 'Register the same `mcpTools` (and `initialState`) in the sidecar\'s `stateSyncOptions`. While the sidecar is running, the bridge forwards every request to it and the bridge\'s own handlers do not run.',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'tools.mjs',
          code: `export const initialState = { tasks: [] };
export const mcpTools = [
  {
    name: 'add_task',
    description: 'Add a task visible in the sidecar UI',
    inputSchema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] },
    handler: async ({ title }, { currentState }) => {
      const tasks = [...(currentState.tasks || []), { title, done: false }];
      return { patch: { tasks }, result: { ok: true, total: tasks.length } };
    },
  },
];`,
        },
        {
          type: 'code',
          lang: 'js',
          label: 'mcp.mjs',
          code: `import { startStdioMcpBridge } from 'antigravity-sidecar-kit/state-sync';
import { initialState, mcpTools } from './tools.mjs';

startStdioMcpBridge({ sidecarId: 'my-sidecar', initialState, mcpTools });`,
        },
        {
          type: 'code',
          lang: 'js',
          label: 'server.mjs',
          code: `import { createSidecarApp, setupSidecarServer } from 'antigravity-sidecar-kit/server';
import { initialState, mcpTools } from './tools.mjs';

const app = createSidecarApp();
setupSidecarServer(app, { stateSyncOptions: { sidecarId: 'my-sidecar', initialState, mcpTools } });
await app.run();`,
        },
      ],
    },
    {
      id: 'routes-and-payloads',
      heading: 'Routes and payloads',
      blocks: [
        {
          type: 'list',
          items: [
            '`GET /api/events?conversationId=&clientId=` returns an SSE stream. Each message is `event: state` with `data: { ...state, version, _version, state }`. At most `maxSseClients` (default 4) streams are open at once; when a new one connects, the oldest gets `event: sse_lease_expired` (`{ "retryMs": 15000 }`) and is closed. A repeated `clientId` replaces that client\'s previous stream.',
            '`POST /api/events/close` with `{ clientId }` returns `{ ok, closed }`.',
            '`POST /api/mutate` with `{ patch, replace?, conversationId? }` merges `patch` (or replaces state when `replace: true`) and returns `{ ok, version, state }`; top-level fields sent without a `patch` wrapper are merged verbatim. With `mutators`, `{ action, payload }` calls `mutators[action](payload)`, stores `{ ...prev, lastMutationAt, lastAction: action, result }`, and also returns `result`.',
            '`POST /api/notify` with `{ message, conversationId?, workspace?, projectId?, title?, severity?, triggerTurn? }` returns `{ ok, truncated, deduplicated }`. Default routing sends `message` via `agentapi send-message` (or `new-conversation` when `workspace` is given without `conversationId`); `severity` and `triggerTurn` are forwarded only to a custom `notifyAgent` callback.',
            '`POST /mcp` takes JSON-RPC 2.0: `initialize`, `tools/list` (the built-in `get_state` plus `mcpTools`) and `tools/call`.',
            'Storage: global mode (the default) keeps one state in `<dataDir>/state.json`. `conversationScoped: true` requires a valid `conversationId` (`400` otherwise) and keeps one state per conversation in `~/.gemini/antigravity/brain/<conversationId>/scratch/sidecars/<sidecarId>/state.json`.',
          ],
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'state-sync-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/state-sync`)',
      columns: ['Symbol', 'Signature / Type', 'Description'],
      rows: [
        ['StateSync', 'new StateSync(dataDir, app, opts?) | new StateSync({ dataDir, app, ...opts })', 'Holds versioned JSON state in memory and in `state.json`, polls the file every `watchIntervalMs` (it also uses `fs.watch` for the global file), and pushes changes to SSE clients. Options: `sidecarId`, `dataDir`, `dataRoot`, `initialState` (object or `(convId) => object`), `mutators`, `mcpTools`, `conversationScoped`, `watchIntervalMs`, `idleEvictionMs`, `maxSseClients`, `notifyAgent`, `resolveConversation`, `brainDir`, `stateFilename`, `uiAuthToken`, `disableAuth` (skips `StateSync` token checks on `/api/mutate`, `/api/notify`, `/mcp` — not `StandaloneSidecarApp` `api()` auth or `GET /api/events`), `persistOnInit`. Methods: `getState(convId?)` returns a copy; `mutate(patch, { conversationId?, replace? })` returns the new state (with `mutators`, `mutate(action, payload)` returns a Promise); `refresh(convId?)` re-reads the file; `start()`; `stop()`.'],
        ['registerStateSyncRoutes', 'registerStateSyncRoutes(app, opts?) -> StateSync', 'Creates a `StateSync` (data dir defaults to `<SIDECAR_DATA_ROOT>/<sidecarId>`) and registers `GET /api/events` (SSE), `POST /api/events/close`, `POST /api/mutate`, `POST /api/notify` and `POST /mcp` on `app`. Wraps `app.run()` so that, once the server is listening, it writes `server_info.json` and starts the file watcher. `sync.stop()` deletes `server_info.json`.'],
        ['startStdioMcpBridge', 'startStdioMcpBridge({ sidecarId, pluginName?, dataRoot?, dataDir?, serverInfoPath?, mcpPath? = "/mcp", initialState?, mcpTools?, forwardTimeoutMs? = 2000, fetchFn?, input?, output?, exitOnClose? }) -> { close, closed, handleLine, routeRequest }', 'Newline-delimited JSON-RPC 2.0 MCP server on stdin/stdout (batches supported). Pass `pluginName` for `plugin-sidecar` projects so `server_info.json` resolves under `<dataRoot>/<pluginName>/<sidecarId>/data/`. Each request is forwarded to the running sidecar\'s `POST /mcp` using `server_info.json`; if no sidecar answers within `forwardTimeoutMs`, it runs against an in-process `StateSync` that reads and writes `state.json` directly.'],
        ['runAgentApiAsync', 'runAgentApiAsync(args = [], { projectId?, exePath?, workspace?, cwd?, timeoutMs? = 15000, execFileFn? }?) -> Promise<object>', 'Runs the `agentapi` CLI (`ANTIGRAVITY_AGENTAPI_EXE`, else `agentapi` on `PATH`) with args such as `[\'send-message\', convId, text]`, `[\'new-conversation\', text]` or `[\'get-conversation-metadata\', convId]`. Prepends `agentapi` when the executable is the Language Server binary. Never rejects. Resolves to the parsed stdout JSON, `{ raw }` for non-JSON output, `{}` for empty output, or `{ error }` on failure or timeout. Concurrent `get-conversation-metadata` calls for the same ID share one process.'],
        ['runAgentApi', 'runAgentApi(args = [], opts?) -> Promise<object>', 'Async alias for `runAgentApiAsync`.'],
        ['isStandaloneAgentApiBinary', 'isStandaloneAgentApiBinary(exePath) -> boolean', 'Detects whether `ANTIGRAVITY_AGENTAPI_EXE` points to standalone `agentapi` vs a Language Server binary requiring `agentapi` subcommand prefix.'],
        ['verifySidecarToken', 'verifySidecarToken(provided, expected = ANTIGRAVITY_SIDECAR_UI_TOKEN) -> boolean', 'Returns true when `expected` is empty. Otherwise compares SHA-256 digests with `crypto.timingSafeEqual` and checks the lengths match.'],
        ['isLoopbackOrigin', 'isLoopbackOrigin(originHeader) -> boolean', 'Returns true for a missing/empty `Origin`, `http(s)://localhost`, `127.0.0.1` or `[::1]` on any port, and `plugin:<slug>` origins. Returns false otherwise.'],
        ['sanitizeConversationId', 'sanitizeConversationId(raw) -> string | null', 'Trims `raw` and returns it if it matches `/^[A-Za-z0-9][A-Za-z0-9._-]*$/` and contains no `..`. Returns `null` for non-strings, empty strings, and `_new` / `null` / `undefined` / `none` (case-insensitive).'],
        ['extractConversationId', 'extractConversationId(payload, ctx?) -> string | null', 'Returns the first valid ID (via `sanitizeConversationId`) found in `conversationId` / `conversation_id` / `conversation` / `cid` on the payload, `payload.arguments`, query or body, then in the `X-Sidecar-Conversation` header, then in `_meta["antigravity.google/conversation_id"]`. Returns `null` if none is valid.'],
        ['mergeStatePatch', 'mergeStatePatch(prevState, patch) -> object', 'Deep-merges plain-object patches while deleting keys explicitly set to `null`.'],
        ['deepEqual', 'deepEqual(a, b) -> boolean', 'Structural equality check used to suppress no-op state version bumps.'],
        ['writeJsonAtomic', 'writeJsonAtomic(filePath, data, mode?) -> string', 'Creates parent directories, writes 2-space JSON plus a newline to a sibling temp file, and renames it over `filePath`. It retries the rename up to 3 times on EPERM/EBUSY/EACCES, then writes `filePath` directly, which is not atomic. `mode` is a number or `{ mode }` (e.g. `0o600`). Returns the written text. Re-exported from `./config`.'],
        ['writeServerInfo', 'writeServerInfo(dataDir, { port, token?, host?, pid?, startedAt? }) | writeServerInfo({ dataDir | (sidecarId, dataRoot?), port, token?, host?, pid?, startedAt? }) -> string | null', 'Writes `{ host, port, token, pid, startedAt }` to `<dataDir>/server_info.json` (mode `0o600`). With `{ sidecarId, dataRoot? }`, `dataDir` resolves to `<dataRoot || SIDECAR_DATA_ROOT>/<sidecarId>` (`dataRoot` alone without `sidecarId` returns `null`). Returns the file path, or `null` when `dataDir` or `port` is missing. Re-exported from `./config`.'],
        ['removeServerInfo', 'removeServerInfo(dataDir | { dataDir | (sidecarId, dataRoot?) }) -> void', 'Deletes `<dataDir>/server_info.json` without checking which process wrote it (`dataRoot` requires `sidecarId`). Re-exported from `./config`.'],
        ['getCurrentRequestContext', 'getCurrentRequestContext() -> object | null', 'Reads the active `AsyncLocalStorage` HTTP request context.'],
        ['runWithRequestContext', 'runWithRequestContext(ctx, fn) -> any', 'Executes `fn` inside an `AsyncLocalStorage` request scope.'],
        ['DEFAULT_IDLE_EVICTION_MS', '60000', 'Per-conversation state with no SSE client and no access for this long is dropped from memory.'],
        ['DEFAULT_WATCH_INTERVAL_MS', '300', 'Interval for polling `state.json` for changes written by other processes (for example the offline MCP bridge).'],
        ['MAX_NOTIFY_CHARS', '4000', '`POST /api/notify` cuts longer messages to this length, appends "…" and returns `truncated: true`.'],
        ['MCP_CONV_META_KEY', '\'antigravity.google/conversation_id\'', '`params._meta` key read as the conversation ID in MCP `tools/call`.'],
      ],
    },
  ],
};
