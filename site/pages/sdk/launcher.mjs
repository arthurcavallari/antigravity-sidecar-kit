export default {
  id: 'sdk-launcher',
  route: '/sdk/launcher/',
  section: 'Sidecar SDK',
  title: 'Sidecar Launcher (`./launcher`)',
  description:
    'Starts a sidecar server through a launcher (`runSidecarLauncher`) that finds `node`, forwards loader flags, and serves a diagnostic page with a Retry button on `ANTIGRAVITY_SIDECAR_WEB_PORT` when the server exits with an error.',
  subpaths: ['./launcher'],
  coveredExports: {
    './launcher': [
      'runSidecarLauncher',
      'runSidecarProcess',
      'resolveNodeBinary',
      'resolveNodeLoaderArgs',
      'buildDiagnosticPageHtml',
      'showPageUntilRetry',
      'killChild',
      'escapeHtml',
      'LAUNCHER_META_NAME',
      'WEB_PORT_ENV_VAR',
      'MAX_OUTPUT_CHARS',
      'USAGE_ERROR_EXIT_CODE',
    ],
  },
  sections: [
    {
      id: 'diagnostic-fallback-launcher',
      heading: 'Diagnostic Page on Startup Failure (`launch.mjs`)',
      blocks: [
        {
          type: 'p',
          text: 'Instead of leaving a blank Auxiliary Pane iframe, `runSidecarLauncher` runs `entryScript` as a child process. When the child exits non-zero (other than 64), it serves a diagnostic page on `ANTIGRAVITY_SIDECAR_WEB_PORT` with the captured output and a Retry button, and restarts the child when Retry is clicked. Pass `requiredPaths` to show install instructions instead when `node_modules` is missing. The returned promise resolves to the exit code; nothing calls `process.exit`. If `ANTIGRAVITY_SIDECAR_WEB_PORT` is unset the page binds a random port that nobody loads, so Antigravity should always provide it.',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'launch.mjs',
          code: `import { fileURLToPath } from 'node:url';
import { runSidecarLauncher } from 'antigravity-sidecar-kit/launcher';

process.exitCode = await runSidecarLauncher({
  entryScript: fileURLToPath(new URL('./server.mjs', import.meta.url)),
  title: 'My Sidecar',
  requiredPaths: [fileURLToPath(new URL('./node_modules', import.meta.url))],
  registerSignalHandlers: true,
});`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'launcher-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/launcher`)',
      columns: ['Symbol', 'Signature / Value', 'Description'],
      rows: [
        ['runSidecarLauncher', 'runSidecarLauncher(options) -> Promise<number>', 'Runs `entryScript` (`targetPath` alias; see options table below) and loops: if `requiredPaths` or `precheck` fail, or on a non-zero exit other than `64`, serves a retryable diagnostic page and restarts on Retry.'],
        ['runSidecarProcess', 'runSidecarProcess(command, args?, opts?) -> Promise<ProcessResult>', 'Spawns `command` (`opts`: `cwd`, `env`, `maxOutputChars = 4000`, `forwardOutput = true`, `onChildSpawned`, `spawnFn`) and resolves `{ exitCode, signal, output }` or `{ notFound: true, output }`. Never rejects.'],
        ['resolveNodeBinary', 'resolveNodeBinary(opts?) -> { command, env, toString() }', 'Picks a Node executable (`opts`: `execPath`, `env`, `versions`, `existsFn`) from `ANTIGRAVITY_NODE_BIN`, current `execPath`, Electron `ELECTRON_RUN_AS_NODE=1`, `PATH`, or standard install paths.'],
        ['resolveNodeLoaderArgs', 'resolveNodeLoaderArgs(execArgv?, { env?, platform?, existsFn? }?) -> string[]', 'Forwards active Node loader flags and locates Antigravity `sidecar_sdk/register_loader.js` across `ANTIGRAVITY_SIDECAR_APP_DATA_DIR`, `ANTIGRAVITY_APP_DATA_DIR`, `ANTIGRAVITY_EXECUTABLE_DATA_DIR`, or `<USERPROFILE|HOME>/.gemini/antigravity`.'],
        ['buildDiagnosticPageHtml', 'buildDiagnosticPageHtml(problem, details?, opts?) -> string', 'Returns a self-contained HTML page for `"missing-deps"`, `"not-installed"`, `"outdated"`, or crash exit codes with HTML-escaped output and a `/__launcher/retry` button.'],
        ['showPageUntilRetry', 'showPageUntilRetry(portOrProblem, htmlOrDetails?, opts?) -> Promise<{ retried } | { aborted }>', 'Serves diagnostic HTML on `host:port` until an authorized `POST /__launcher/retry` arrives or `signal` aborts. Redacts `<pre class="output">` on unauthenticated `GET /` when `uiToken` is set, and answers `GET`/`HEAD /_sidecar/health`.'],
        ['killChild', 'killChild(child, signal? = "SIGTERM", { platform?, execFn? }?) -> boolean', 'Windows: `taskkill /T /F` on the process tree (signal ignored), falling back to `child.kill(signal)` if `taskkill` fails. Other platforms: `child.kill(signal)`. Returns false only if `child` is null or the kill call throws; does not check whether the process is still alive.'],
        ['escapeHtml', 'escapeHtml(str) -> string', 'Escapes `&`, `<`, `>`, `"`, and `\'` in captured terminal output before embedding in diagnostic HTML.'],
        ['LAUNCHER_META_NAME', '"antigravity-sidecar-launcher"', 'Name of the `<meta>` tag stamped into diagnostic pages. The Retry script reloads once a fetched page no longer contains it.'],
        ['WEB_PORT_ENV_VAR', '"ANTIGRAVITY_SIDECAR_WEB_PORT"', 'Environment variable name supplying the assigned loopback HTTP port.'],
        ['MAX_OUTPUT_CHARS', '4000', 'Default number of trailing characters of combined stdout+stderr kept for the diagnostic page.'],
        ['USAGE_ERROR_EXIT_CODE', '64', '`EX_USAGE` exit code. The launcher returns it instead of showing a diagnostic page or restarting.'],
      ],
    },
    {
      id: 'launcher-options-table',
      heading: '`runSidecarLauncher` Options',
      columns: ['Option', 'Default', 'Description'],
      rows: [
        ['entryScript (or targetPath)', '""', 'Path to `server.mjs` (or supply `commandCandidates`)'],
        ['title / args / cwd', 'sidecarName || name / [] / process.cwd()', 'Diagnostic page title, child CLI args, and working directory (`repoRoot` alias)'],
        ['env / commandCandidates', 'process.env / [resolveNodeBinary()]', 'Environment passed to child/token checks and custom `{ command, args, env }[]` fallback chain'],
        ['requiredPaths / precheck', '[] / undefined', 'Missing paths or failing `precheck()` (`checkPrerequisites` alias) render setup instructions before spawning'],
        ['remediationCommand / isOutdatedError', '"npm install && npm run setup" / undefined', 'Shell command on setup pages and `(output, exitCode, ran) => boolean` predicate for `"outdated"` view'],
        ['maxOutputChars / forwardOutput', '4000 / true', 'Trailing stdout+stderr character cap for diagnostic pages and live stdio mirroring'],
        ['port / host / registerSignalHandlers', 'WEB_PORT_ENV_VAR / "127.0.0.1" / false', 'Diagnostic server bind address and SIGINT/SIGTERM/SIGHUP forwarding'],
        ['onDiagnosticListening / spawnFn / exitFn', 'undefined / child_process.spawn / (code) => code', 'Hook called with `({ port, server })` when diagnostic server binds, plus process spawner and exit mapper overrides'],
      ],
    },
  ],
};
