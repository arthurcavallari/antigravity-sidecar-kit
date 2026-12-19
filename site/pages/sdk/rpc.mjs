export default {
  id: 'sdk-rpc',
  route: '/sdk/rpc/',
  section: 'Sidecar SDK',
  title: 'Connect RPC & Runtime Cache (`./rpc`)',
  description:
    'Calls the Antigravity Language Server (`callLsRpc`, `callLsStreamRpc`), caches requests (`createLsRpcCache`), reads `runtime.json` credentials, and kills a sidecar process so Antigravity restarts it.',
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
      'callConversationServiceRpc',
      'createHydrationGuard',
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
      id: 'language-server-access',
      heading: 'Language Server Address & CSRF Token',
      blocks: [
        {
          type: 'p',
          text: 'The Antigravity Language Server (LS) serves its API over Connect, an HTTP protocol where unary calls are plain JSON POSTs and streaming calls use 5-byte length-prefixed frames. Each request needs the LS address and a CSRF token. Antigravity passes these to sidecars it launches as `ANTIGRAVITY_LS_ADDRESS` and `ANTIGRAVITY_CSRF_TOKEN`. Other processes (MCP servers, CLIs) read them from the `runtime.json` that a running sidecar writes.',
        },
      ],
    },
    {
      id: 'cached-rpc-calls',
      heading: 'Deduplicated & Cached Language Server RPCs (`createLsRpcCache`)',
      blocks: [
        {
          type: 'code',
          lang: 'js',
          label: 'ls-client.mjs',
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
        ['callLsRpc', 'callLsRpc(method, body = {}, opts?) -> Promise<object>', 'POSTs JSON to `http://<lsAddress>/exa.language_server_pb.LanguageServerService/<method>` with `x-codeium-csrf-token` (`opts`: `timeoutMs = 4000`, `signal`, `fetchFn`, `lsAddress`, `csrfToken`, `sidecarId`, `sidecarDataRoot`, `env`). Retries cached `runtime.json` credentials on network errors and on HTTP 401 / `unauthenticated` / `invalid csrf` (for example after a sidecar\'s scoped token is revoked by `ManageSidecar DISABLE`); throws when unresolved or non-2xx.'],
        ['callLsStreamRpc', 'callLsStreamRpc(method, body = {}, opts?) -> Promise<object[]>', 'Collects and decodes binary Connect stream frames (`application/connect+json`) from server-streaming RPCs (`opts`: `callLsRpc` options plus `maxFrames`, `idleTimeoutMs`, `onFrame(frame, i)`, `shouldStop(frame, frames)`, `returnPartialOnTimeout`). Rotates cached `runtime.json` credentials on network errors and pre-frame HTTP 401 / `unauthenticated` / `invalid csrf` responses.'],
        ['createLsRpcCache', 'createLsRpcCache({ ttlMs? = {}, defaultTtlMs? = 0, rpcFn? = callLsRpc }?) -> { call(method, body?, opts?), invalidate(...methods) }', 'Concurrent calls with the same Language Server, method and body share one request. Successful results are cached for `ttlMs[method]` (or `defaultTtlMs`) milliseconds; errors are never cached. `invalidate()` with no arguments clears everything. Cached results are shared objects; do not mutate them.'],
        ['createSingleFlightPoller', 'createSingleFlightPoller(fn, { intervalMs? = 2000, unref? = true, onError? }?) -> { start(), stop(), trigger(), isRunning() }', 'Calls `fn` every `intervalMs` after `start()`, skipping a tick while the previous call is still pending. `trigger()` runs it immediately, or returns the pending promise. Errors go to `onError` and do not stop the timer.'],
        ['getLsConfig', 'getLsConfig({ lsAddress?, csrfToken?, env?, sidecarDataRoot?, sidecarId?, allowAgentGateway? }?) -> { lsAddress: string, csrfToken: string }', 'Resolves the Language Server address and CSRF token from overrides, then `ANTIGRAVITY_LS_ADDRESS` / `ANTIGRAVITY_CSRF_TOKEN`, then cached `runtime.json` files (when `ANTIGRAVITY_AGENT=1` is set, cached sidecar `runtime.json` credentials take precedence over the agent gateway token unless `allowAgentGateway: true`). Fields are `\'\'` when unresolved. On the first call inside a hosted sidecar it also writes that sidecar\'s `runtime.json`.'],
        ['persistSidecarRuntime', 'persistSidecarRuntime(sidecarId?, { sidecarDataRoot?, env? }?) -> boolean', 'Writes `{ pid, launcherPid?, webPort, lsAddress, csrfToken }` to `<sidecar_data>/<id>/data/runtime.json` (`<plugin>/<id>/data/` for plugin sidecars), mode `0o600`. Returns false without writing unless `ANTIGRAVITY_SIDECAR_WEB_PORT` and `ANTIGRAVITY_LS_ADDRESS` are set. `sidecarId` defaults to `ANTIGRAVITY_SIDECAR_ID` or is inferred from the entry script\'s folder.'],
        ['readCachedLsCredentials', 'readCachedLsCredentials(sidecarDataRoot?, preferredId?, { lsAddress?, env? }?) -> { lsAddress, csrfToken }', 'Returns the first entry of `listCachedLsCredentials(...)`. The record may be stale. Both fields are `\'\'` when no `runtime.json` is usable.'],
        ['listCachedLsCredentials', 'listCachedLsCredentials(sidecarDataRoot?, preferredId?, { lsAddress?, env? }?) -> Array<{ lsAddress, csrfToken }>', 'Reads every `<root>/**/data/runtime.json` with a loopback address and a valid token. Optionally keeps only records for `lsAddress`. Sorts records whose `pid` or `launcherPid` is alive first, then `preferredId`, then newest file, and removes duplicates.'],
        ['extractCsrfToken', 'extractCsrfToken(input) -> string', 'Extracts `x-codeium-csrf-token` from headers, CLI flags, or cached runtime records.'],
        ['getSidecars', 'getSidecars(opts?) -> Promise<{ sidecars: object[] }>', 'Wrapper for `GetSidecars` returning live status, port, and `baseUrl` for tracked sidecars.'],
        ['manageSidecar', 'manageSidecar(sidecarId, action, opts?) -> Promise<object>', 'Calls `ManageSidecar` (`SIDECAR_ACTION_RESTART`, `SIDECAR_ACTION_ENABLE`, `SIDECAR_ACTION_STOP`, etc.).'],
        ['resolveSidecarConfig', 'resolveSidecarConfig(sidecarId | { sidecarId, argumentValues? }, opts?) -> Promise<object>', 'Calls the Language Server RPC `ResolveSidecarConfig` for `sidecarId`, passing `argumentValues` when given, and returns the response body.'],
        ['getSidecarLogs', 'getSidecarLogs(sidecarId, { tailLines?, logFilename?, follow? = false, ...callLsStreamRpc opts }?) -> Promise<{ logs }>', 'Calls the server-streaming Language Server RPC `GetSidecarLogs` for a running or stopped sidecar, reading 1 frame by default or streaming until closed when `follow: true`.'],
        ['listSidecarLogFiles', 'listSidecarLogFiles(sidecarId, opts?) -> Promise<object>', 'Calls Language Server RPC `ListSidecarLogFiles` for `sidecarId`.'],
        ['getSidecarEvents', 'getSidecarEvents(sidecarId, opts?) -> Promise<object>', 'Calls Language Server RPC `GetSidecarEvents` returning lifecycle events.'],
        ['getAllTrajectories', 'getAllTrajectories(opts?) -> Promise<object>', 'Calls `GetAllCascadeTrajectories` on the Language Server.'],
        ['getTrajectorySummaries', 'getTrajectorySummaries(options?) -> Promise<{ trajectorySummaries, deletes }>', 'Reads `JetboxSubscribeToSummaries` (`options`: `batchSize = 100`, `idleTimeoutMs = 120`, `includeOfflineCache = false`, plus `callLsStreamRpc` options), skipping `offlineRemoteControlCache: true` entries by default.'],
        ['callConversationServiceRpc', 'callConversationServiceRpc(method, body = {}, opts?) -> Promise<object>', 'POSTs HTTP+JSON to `http://<lsAddress>/product.v1.ConversationService/<method>` (`CreateConversation`, `ListConversations`, `GetConversation`, `UpdateConversation`, `DeleteConversation`) with `x-antigravity-csrf-token` and zero `artifacts.(*OSWatcher)` hydrations.'],
        ['createHydrationGuard', 'createHydrationGuard({ maxConcurrent? = 1, cooldownMs? = 1500, now? }?) -> HydrationGuard', 'Returns `{ run(fn, { inRam? }?), pending(), active() }`. Serializes and rate-limits cold `GetCascadeTrajectory*` RPCs (`inRam !== true`) to prevent concurrent Windows `fsnotify` `artifacts.(*OSWatcher)` hydration deadlocks.'],
        ['getUserStatus', 'getUserStatus(opts?) -> Promise<object>', 'Calls `GetUserStatus` to inspect account tier, model configs, and quota metadata.'],
        ['resolveBrowserWsUrl', 'resolveBrowserWsUrl({ env?, wsUrl?, activePortFile?, host? = \'127.0.0.1\' }?) -> string', 'Returns `wsUrl` or `AGY_BROWSER_WS_URL`, else builds `ws://<host>:<port><path>` from the `DevToolsActivePort` file at `AGY_BROWSER_ACTIVE_PORT_FILE`. Returns `\'\'` when neither is available, which is the default on Antigravity 2.33+ unless the app was launched with `--remote-debugging-port`.'],
        ['killSidecarProcessByPortOrPid', 'killSidecarProcessByPortOrPid(sidecarId, opts?) -> { restarted, method?, reason? }', 'Kills a sidecar\'s process (`opts`: `sidecarDataRoot`, `env`, `execFn`, `killFn`, `platform`) so Antigravity restarts it. Reads `pid`, `launcherPid`, and `webPort` from `runtime.json` (or `logs/sidecar.log`) and terminates listening `node` processes.'],
        ['findListeningPids', 'findListeningPids(port, { execFn? }?) -> number[]', 'Returns the PIDs listening on TCP `port`, on any local address, excluding the current process. Uses PowerShell `Get-NetTCPConnection` on Windows and `lsof` on macOS/Linux. Returns `[]` if the lookup fails.'],
        ['isPidAlive', 'isPidAlive(pid, { killFn? }?) -> boolean', 'Checks whether `pid` is alive via `killFn(pid, 0)` (`EPERM` treated as alive).'],
        ['isNodeProcess', 'isNodeProcess(pid, { platform?, execFn? }?) -> boolean', 'Verifies that `pid` belongs to a `node` executable before sending termination signals.'],
        ['killPidAndWait', 'killPidAndWait(pid, { platform?, execFn?, killFn? }?) -> boolean', 'Windows: force-kills `pid` and its child processes with `taskkill /T /F`, and falls back to `SIGTERM` if `taskkill` fails. Elsewhere: sends `SIGTERM`. Returns true once the signal is sent and does not wait for the process to exit. Returns false for an invalid `pid`.'],
        ['encodeConnectFrame', 'encodeConnectFrame(payload, flags?) -> Buffer', 'Re-exported from `./binary-stream`: frames a JSON/Buffer payload with a 5-byte Connect envelope header.'],
        ['decodeConnectFrame', 'decodeConnectFrame(buffer, { maxFrameBytes?, rawOnly? }?) -> { flags, data, raw, rest } | null', 'Re-exported from `./binary-stream`: decodes a single 5-byte Connect frame from `buffer` (`null` when incomplete).'],
        ['parseConnectFrames', 'parseConnectFrames(buffer, { maxFrameBytes?, rawOnly? }?) -> { frames, rest, remaining }', 'Re-exported from `./binary-stream`: splits pipelined Connect stream chunks and returns trailing `rest` / `remaining` subarray bytes.'],
        ['createConnectFrameAccumulator', 'createConnectFrameAccumulator({ maxFrameBytes? = 16 MiB, rawOnly? }?) -> { push(chunk) -> frames[], reset(), remaining: Buffer }', 'Re-exported from `./binary-stream`: stateful accumulator for chunked Connect streams.'],
      ],
    },
  ],
};
