export default {
  id: 'sdk-state-sync',
  route: '/sdk/state-sync/',
  section: 'Backend & Plugin SDK',
  title: 'SSE StateSync & MCP Bridge (`./state-sync`)',
  description:
    'Global and per-conversation `StateSync` engine (`GET /api/events` SSE, `POST /api/mutate`, `POST /api/notify`, `POST /mcp`) plus offline-capable `startStdioMcpBridge`.',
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
          text: '`startStdioMcpBridge` exposes MCP tools over stdio (`mcp_config.json`), forwarding JSON-RPC requests to the live sidecar `POST /mcp` endpoint via `server_info.json` so SSE UI clients update in real time, and automatically falling back to atomic disk mutations on `state.json` when the sidecar daemon is hibernated or stopped.',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'mcp.mjs',
          code: `import { startStdioMcpBridge } from 'antigravity-sidecar-kit/state-sync';

startStdioMcpBridge({
  sidecarId: 'my-sidecar',
  initialState: { tasks: [] },
  mcpTools: [
    {
      name: 'add_task',
      description: 'Add a task visible in the Auxiliary Pane UI',
      inputSchema: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] },
      handler: async ({ title }, { currentState }) => {
        const tasks = [...(currentState.tasks || []), { title, done: false }];
        return { patch: { tasks }, result: { ok: true, total: tasks.length } };
      },
    },
  ],
});`,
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
        ['StateSync', 'class StateSync', 'Manages versioned in-memory + atomic `state.json` state, per-conversation scopes, mutator registry, file watching, and SSE broadcast leases.'],
        ['registerStateSyncRoutes', 'registerStateSyncRoutes(app, opts) -> StateSync', 'Mounts `/api/events`, `/api/events/close`, `/api/state`, `/api/mutate`, `/api/notify`, and `/mcp` on `app`.'],
        ['startStdioMcpBridge', 'startStdioMcpBridge(opts) -> BridgeHandle', 'Line-delimited / `Content-Length` JSON-RPC 2.0 MCP server bridging live HTTP `/mcp` with offline atomic state fallback.'],
        ['runAgentApiAsync', 'runAgentApiAsync(subcommand, args, opts?) -> Promise<object>', 'Non-blocking async `agentapi` runner (`send`, `new`, etc.) handling standalone `agentapi` vs Language Server binary invocation.'],
        ['runAgentApi', 'runAgentApi(subcommand, args, opts?) -> object', 'Synchronous `execFileSync` counterpart to `runAgentApiAsync`.'],
        ['isStandaloneAgentApiBinary', 'isStandaloneAgentApiBinary(exePath) -> boolean', 'Detects whether `ANTIGRAVITY_AGENTAPI_EXE` points to standalone `agentapi` vs a Language Server binary requiring `agentapi` subcommand prefix.'],
        ['verifySidecarToken', 'verifySidecarToken(provided, expected) -> boolean', 'Constant-time `crypto.timingSafeEqual` token comparison.'],
        ['isLoopbackOrigin', 'isLoopbackOrigin(originHeader) -> boolean', 'Allows absent `Origin` or `http(s)://localhost` / `127.0.0.1` / `[::1]` while blocking cross-site browser origins.'],
        ['sanitizeConversationId', 'sanitizeConversationId(raw) -> string', 'Restricts conversation IDs to safe `[A-Za-z0-9_-]` characters (`<= 128` chars) and strips `_new` / traversal tokens.'],
        ['extractConversationId', 'extractConversationId(reqOrCtx) -> string', 'Extracts and sanitizes conversation ID from query params, body, MCP `_meta`, or environment.'],
        ['mergeStatePatch', 'mergeStatePatch(prevState, patch) -> object', 'Applies shallow object patches while deleting keys explicitly set to `undefined`.'],
        ['deepEqual', 'deepEqual(a, b) -> boolean', 'Structural equality check used to suppress no-op state version bumps.'],
        ['writeJsonAtomic', 'writeJsonAtomic(filePath, data, opts?) -> void', 'Writes UTF-8 BOM-free JSON via unique sibling temp file + atomic `renameSync` (with `0o600` owner-only permissions when requested).'],
        ['writeServerInfo', 'writeServerInfo(sidecarId, info, opts?) -> string', 'Persists `{ port, token, pid }` to `server_info.json` (`0o600`) for `startStdioMcpBridge` discovery.'],
        ['removeServerInfo', 'removeServerInfo(sidecarId, opts?) -> void', 'Removes `server_info.json` on clean daemon shutdown if owned by the current PID.'],
        ['getCurrentRequestContext', 'getCurrentRequestContext() -> object | null', 'Reads the active `AsyncLocalStorage` HTTP request context.'],
        ['runWithRequestContext', 'runWithRequestContext(ctx, fn) -> any', 'Executes `fn` inside an `AsyncLocalStorage` request scope.'],
        ['DEFAULT_IDLE_EVICTION_MS', 'number', 'Default idle TTL before evicting inactive per-conversation state caches from memory.'],
        ['DEFAULT_WATCH_INTERVAL_MS', 'number', 'Default disk poll interval synchronizing offline MCP mutations back into a running daemon.'],
        ['MAX_NOTIFY_CHARS', 'number', 'Maximum character ceiling accepted by `POST /api/notify`.'],
        ['MCP_CONV_META_KEY', 'string', 'JSON-RPC `params._meta` key carrying conversation ID into MCP tool calls.'],
      ],
    },
  ],
};
