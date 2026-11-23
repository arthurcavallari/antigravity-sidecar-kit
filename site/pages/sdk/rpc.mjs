export default {
  id: 'sdk-rpc',
  route: '/sdk/rpc/',
  section: 'Backend & Plugin SDK',
  title: 'Connect RPC & Runtime Cache (`./rpc`)',
  description:
    'Language Server Connect RPC client (`callLsRpc`, `callLsStreamRpc`), TTL deduplication cache (`createLsRpcCache`), `runtime.json` credential persistence, and safe fallback process restarter.',
  subpaths: ['./rpc'],
  coveredExports: {
    './rpc': [
      'callLsRpc',
      'callLsStreamRpc',
      'createLsRpcCache',
      'createSingleFlightPoller',
      'getLsConfig',
      'persistSidecarRuntime',
      'readCachedLsCredentials',
      'listCachedLsCredentials',
      'extractCsrfToken',
      'getSidecars',
      'manageSidecar',
      'resolveSidecarConfig',
      'getSidecarLogs',
      'listSidecarLogFiles',
      'getSidecarEvents',
      'getAllTrajectories',
      'getTrajectorySummaries',
      'getUserStatus',
      'resolveBrowserWsUrl',
      'killSidecarProcessByPortOrPid',
      'findListeningPids',
      'isPidAlive',
      'isNodeProcess',
      'killPidAndWait',
      'encodeConnectFrame',
      'decodeConnectFrame',
      'parseConnectFrames',
      'createConnectFrameAccumulator',
    ],
  },
  sections: [
    {
      id: 'cached-rpc-calls',
      heading: 'Deduplicated & Cached Language Server RPCs (`createLsRpcCache`)',
      blocks: [
        {
          type: 'code',
          lang: 'js',
          label: 'lib/ls-client.mjs',
          code: `import { createLsRpcCache, manageSidecar } from 'antigravity-sidecar-kit/rpc';

const lsCache = createLsRpcCache({
  ttlMs: { GetUserStatus: 30_000, GetSidecars: 3_000 },
  defaultTtlMs: 0, // unlisted methods merge concurrent in-flight requests only
});

const status = await lsCache.call('GetUserStatus', {});
await manageSidecar('my-sidecar', 'SIDECAR_ACTION_RESTART');
lsCache.invalidate('GetSidecars');`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'rpc-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/rpc`)',
      columns: ['Symbol', 'Signature', 'Description'],
      rows: [
        ['callLsRpc', 'callLsRpc(method, body = {}, opts?) -> Promise<object>', 'Calls `exa.language_server_pb.LanguageServerService/<method>` with automatic `runtime.json` credential fallback.'],
        ['callLsStreamRpc', 'callLsStreamRpc(method, body = {}, opts?) -> AsyncGenerator<object>', 'Streams binary Connect frames (`application/connect+json`) from server-streaming Language Server RPCs.'],
        ['createLsRpcCache', 'createLsRpcCache({ ttlMs?, defaultTtlMs? }) -> { call, invalidate }', 'In-flight request coalescer and per-method TTL response cache (never caches errors).'],
        ['createSingleFlightPoller', 'createSingleFlightPoller(fn, intervalMs, opts?) -> Poller', 'Node-side interval runner guaranteeing at most one concurrent execution of `fn`.'],
        ['getLsConfig', 'getLsConfig(opts?) -> { lsAddress, csrfToken } | null', 'Resolves Language Server address and CSRF token from environment or cached `runtime.json` files.'],
        ['persistSidecarRuntime', 'persistSidecarRuntime(sidecarId?, extra?) -> string | null', 'Writes owner-only (`0o600`) `runtime.json` (`{ pid, webPort, lsAddress, csrfToken }`) inside `sidecar_data/<id>/data/`.'],
        ['readCachedLsCredentials', 'readCachedLsCredentials(sidecarId?) -> object | null', 'Reads and validates live `runtime.json` credentials for a specific or recently active sidecar.'],
        ['listCachedLsCredentials', 'listCachedLsCredentials() -> object[]', 'Enumerates cached `runtime.json` records across `sidecar_data/` sorted by recency.'],
        ['extractCsrfToken', 'extractCsrfToken(input) -> string', 'Extracts `x-codeium-csrf-token` from headers, CLI flags, or cached runtime records.'],
        ['getSidecars', 'getSidecars(opts?) -> Promise<{ sidecars: object[] }>', 'Wrapper for `GetSidecars` returning live status, port, and `baseUrl` for tracked sidecars.'],
        ['manageSidecar', 'manageSidecar(sidecarId, action, opts?) -> Promise<object>', 'Calls `ManageSidecar` (`SIDECAR_ACTION_RESTART`, `SIDECAR_ACTION_ENABLE`, `SIDECAR_ACTION_STOP`, etc.).'],
        ['resolveSidecarConfig', 'resolveSidecarConfig(sidecarId, opts?) -> Promise<object | null>', 'Finds a specific sidecar record from `GetSidecars` matching standalone or `<plugin>/<id>` identifiers.'],
        ['getSidecarLogs', 'getSidecarLogs(sidecarId, opts?) -> string[]', 'Reads recent daemon stdout/stderr log lines from `sidecar_data/<id>/logs/`.'],
        ['listSidecarLogFiles', 'listSidecarLogFiles(sidecarId, opts?) -> string[]', 'Lists log file paths under a sidecar runtime directory sorted newest-first.'],
        ['getSidecarEvents', 'getSidecarEvents(sidecarId, opts?) -> object[]', 'Reads platform lifecycle event entries from `sidecar_data/<id>/events/`.'],
        ['getAllTrajectories', 'getAllTrajectories(opts?) -> Promise<object>', 'Calls `GetAllCascadeTrajectories` on the Language Server.'],
        ['getTrajectorySummaries', 'getTrajectorySummaries(opts?) -> Promise<object[]>', 'Returns normalized trajectory summary records (`conversationId`, `workspace`, `lastUserViewTime`).'],
        ['getUserStatus', 'getUserStatus(opts?) -> Promise<object>', 'Calls `GetUserStatus` to inspect account tier, model configs, and quota metadata.'],
        ['resolveBrowserWsUrl', 'resolveBrowserWsUrl(opts?) -> Promise<string | null>', 'Discovers the CDP WebSocket debugger URL for Antigravity built-in browser inspection when available.'],
        ['killSidecarProcessByPortOrPid', 'killSidecarProcessByPortOrPid(sidecarId, opts?) -> boolean', 'Fallback restarter that terminates a sidecar only after verifying PID/port ownership (`node` process check).'],
        ['findListeningPids', 'findListeningPids(port) -> number[]', 'Cross-platform (`netstat` / `lsof` / `ss`) listener PID lookup for `127.0.0.1:<port>`.'],
        ['isPidAlive', 'isPidAlive(pid) -> boolean', 'Checks whether `pid` is alive via `process.kill(pid, 0)` (`EPERM` treated as alive).'],
        ['isNodeProcess', 'isNodeProcess(pid) -> boolean', 'Verifies that `pid` belongs to a `node` executable before sending termination signals.'],
        ['killPidAndWait', 'killPidAndWait(pid, timeoutMs?) -> Promise<boolean>', 'Sends `SIGTERM` and polls until `pid` exits cleanly within `timeoutMs`.'],
        ['encodeConnectFrame', 'encodeConnectFrame(payload, flags?) -> Buffer', 'Re-exported from `./binary-stream`: frames a JSON/Buffer payload with a 5-byte Connect envelope header.'],
        ['decodeConnectFrame', 'decodeConnectFrame(buf, offset?, opts?) -> object | null', 'Re-exported from `./binary-stream`: decodes a single 5-byte Connect frame at `offset`.'],
        ['parseConnectFrames', 'parseConnectFrames(buffer, opts?) -> { frames, remainder }', 'Re-exported from `./binary-stream`: splits pipelined Connect stream chunks and preserves partial trailing bytes.'],
        ['createConnectFrameAccumulator', 'createConnectFrameAccumulator(opts?) -> { push, reset }', 'Re-exported from `./binary-stream`: stateful accumulator for chunked Connect streams.'],
      ],
    },
  ],
};
