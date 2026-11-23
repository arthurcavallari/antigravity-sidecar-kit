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
        ['callLsStreamRpc', 'callLsStreamRpc(method, body = {}, opts?) -> Promise<object[]>', 'Collects and decodes binary Connect stream frames (`application/connect+json`) from server-streaming Language Server RPCs.'],
        ['createLsRpcCache', 'createLsRpcCache({ ttlMs?, defaultTtlMs? }) -> { call, invalidate }', 'In-flight request coalescer and per-method TTL response cache (never caches errors).'],
        ['createSingleFlightPoller', 'createSingleFlightPoller(fn, { intervalMs?, unref?, onError? }?) -> Poller', 'Node-side interval runner guaranteeing at most one concurrent execution of `fn`.'],
        ['getLsConfig', 'getLsConfig(opts?) -> { lsAddress, csrfToken } | null', 'Resolves Language Server address and CSRF token from environment or cached `runtime.json` files.'],
        ['persistSidecarRuntime', 'persistSidecarRuntime(sidecarId?, extra?) -> boolean', 'Writes owner-only (`0o600`) `runtime.json` (`{ pid, webPort, lsAddress, csrfToken }`) inside `sidecar_data/<id>/data/`.'],
        ['readCachedLsCredentials', 'readCachedLsCredentials(sidecarDataRoot, preferredId?, opts?) -> object | null', 'Reads and validates live `runtime.json` credentials under `sidecarDataRoot`, preferring `preferredId` when present.'],
        ['listCachedLsCredentials', 'listCachedLsCredentials(sidecarDataRoot, opts?) -> object[]', 'Enumerates cached `runtime.json` records across `sidecarDataRoot` sorted by recency.'],
        ['extractCsrfToken', 'extractCsrfToken(input) -> string', 'Extracts `x-codeium-csrf-token` from headers, CLI flags, or cached runtime records.'],
        ['getSidecars', 'getSidecars(opts?) -> Promise<{ sidecars: object[] }>', 'Wrapper for `GetSidecars` returning live status, port, and `baseUrl` for tracked sidecars.'],
        ['manageSidecar', 'manageSidecar(sidecarId, action, opts?) -> Promise<object>', 'Calls `ManageSidecar` (`SIDECAR_ACTION_RESTART`, `SIDECAR_ACTION_ENABLE`, `SIDECAR_ACTION_STOP`, etc.).'],
        ['resolveSidecarConfig', 'resolveSidecarConfig(sidecarId, opts?) -> Promise<object | null>', 'Finds a specific sidecar record from `GetSidecars` matching standalone or `<plugin>/<id>` identifiers.'],
        ['getSidecarLogs', 'getSidecarLogs(sidecarId, opts?) -> Promise<{ logs }>', 'Calls Language Server RPC `GetSidecarLogs` for a running or stopped sidecar.'],
        ['listSidecarLogFiles', 'listSidecarLogFiles(sidecarId, opts?) -> Promise<object>', 'Calls Language Server RPC `ListSidecarLogFiles` for `sidecarId`.'],
        ['getSidecarEvents', 'getSidecarEvents(sidecarId, opts?) -> Promise<object>', 'Calls Language Server RPC `GetSidecarEvents` returning lifecycle events.'],
        ['getAllTrajectories', 'getAllTrajectories(opts?) -> Promise<object>', 'Calls `GetAllCascadeTrajectories` on the Language Server.'],
        ['getTrajectorySummaries', 'getTrajectorySummaries(opts?) -> Promise<{ trajectorySummaries, deletes }>', 'Calls `GetCascadeTrajectorySummaries` returning normalized trajectory summaries and deleted IDs.'],
        ['getUserStatus', 'getUserStatus(opts?) -> Promise<object>', 'Calls `GetUserStatus` to inspect account tier, model configs, and quota metadata.'],
        ['resolveBrowserWsUrl', 'resolveBrowserWsUrl(opts?) -> string', 'Synchronously resolves the CDP WebSocket debugger URL from environment or runtime config.'],
        ['killSidecarProcessByPortOrPid', 'killSidecarProcessByPortOrPid(sidecarId, opts?) -> { restarted: boolean, ... }', 'Fallback restarter that terminates a sidecar only after verifying PID/port ownership (`node` process check).'],
        ['findListeningPids', 'findListeningPids(port) -> number[]', 'Cross-platform (`netstat` / `lsof` / `ss`) listener PID lookup for `127.0.0.1:<port>`.'],
        ['isPidAlive', 'isPidAlive(pid) -> boolean', 'Checks whether `pid` is alive via `process.kill(pid, 0)` (`EPERM` treated as alive).'],
        ['isNodeProcess', 'isNodeProcess(pid) -> boolean', 'Verifies that `pid` belongs to a `node` executable before sending termination signals.'],
        ['killPidAndWait', 'killPidAndWait(pid, opts?) -> boolean', 'Synchronously sends `SIGTERM` and polls until `pid` exits within timeout.'],
        ['encodeConnectFrame', 'encodeConnectFrame(payload, flags?) -> Buffer', 'Re-exported from `./binary-stream`: frames a JSON/Buffer payload with a 5-byte Connect envelope header.'],
        ['decodeConnectFrame', 'decodeConnectFrame(buffer, opts?) -> object | null', 'Re-exported from `./binary-stream`: decodes a single 5-byte Connect frame from `buffer`.'],
        ['parseConnectFrames', 'parseConnectFrames(buffer, opts?) -> { frames, rest }', 'Re-exported from `./binary-stream`: splits pipelined Connect stream chunks and returns trailing `rest` bytes.'],
        ['createConnectFrameAccumulator', 'createConnectFrameAccumulator(opts?) -> { push, reset }', 'Re-exported from `./binary-stream`: stateful accumulator for chunked Connect streams.'],
      ],
    },
  ],
};
