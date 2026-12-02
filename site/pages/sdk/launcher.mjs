export default {
  id: 'sdk-launcher',
  route: '/sdk/launcher/',
  section: 'Backend & Plugin SDK',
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
        ['runSidecarLauncher', 'runSidecarLauncher({ entryScript | targetPath, title? | sidecarName? | name?, args?, commandCandidates?, cwd? | repoRoot?, env?, requiredPaths?, remediationCommand?, precheck? | checkPrerequisites?, isOutdatedError?, port?, host?, maxOutputChars?, forwardOutput?, registerSignalHandlers?, onDiagnosticListening?, spawnFn?, exitFn? }) -> Promise<number>', 'Runs `entryScript` (`targetPath` alias) and loops: if `requiredPaths` or `precheck` fail, or on a non-zero exit other than 64, it serves a retryable diagnostic page (using `"outdated"` when `isOutdatedError(output, exitCode)` returns true) and restarts on Retry. Resolves with the child\'s exit code (0 or 64) via `exitFn`. `registerSignalHandlers: true` (default `false`) forwards SIGINT, SIGTERM and SIGHUP to the child.'],
        ['runSidecarProcess', 'runSidecarProcess(command, args?, { cwd?, env?, maxOutputChars? = 4000, forwardOutput? = true, onChildSpawned?, spawnFn? }?) -> Promise<{ exitCode, signal, output } | { notFound: true, output }>', 'Spawns `command` with piped stdout/stderr, echoes both to the parent when `forwardOutput` is true, and keeps the last `maxOutputChars` characters of combined output. Never rejects. Does not forward signals; use `runSidecarLauncher({ registerSignalHandlers: true })` for that.'],
        ['resolveNodeBinary', 'resolveNodeBinary({ execPath?, env?, versions?, existsFn? }?) -> { command: string, env: Record<string, string>, toString(): string }', 'Picks a Node executable in this order: `ANTIGRAVITY_NODE_BIN` / `ANTIGRAVITY_NODE_BINARY`, the current `execPath` if it is node, the Electron `execPath` with `ELECTRON_RUN_AS_NODE=1`, the first `node` on `PATH`, then the Homebrew, `/usr/local`, `/usr/bin` or Program Files locations. Does not check the Node version.'],
        ['resolveNodeLoaderArgs', 'resolveNodeLoaderArgs(execArgv?) -> string[]', 'Forwards active Node loader flags and Antigravity `sidecar_sdk/register_loader.js` hooks to child processes.'],
        ['buildDiagnosticPageHtml', 'buildDiagnosticPageHtml(problem | { title?, intro?, steps?, output? }, details? | output?, { title?, pageId? }?) -> string', 'Returns a self-contained HTML page (light/dark via `color-scheme`) for problem `"missing-deps"`, `"not-installed"`, `"outdated"` or any other value, which renders as "<title> stopped" with the exit code and captured output. Captured output is HTML-escaped. The Retry button POSTs `/__launcher/retry` and reloads once the page marker is gone.'],
        ['showPageUntilRetry', 'showPageUntilRetry(port: number, html: string, opts?) | showPageUntilRetry(problem, details?, { port?, host? = "127.0.0.1", title?, uiToken?, signal?, onListening?, onError? }?) -> Promise<{ retried: true } | { aborted: true }>', 'Serves `html` (or `buildDiagnosticPageHtml(problem, details)`) on `host:port` until an authorized `POST /__launcher/retry` arrives or `signal` aborts: `Origin` must be loopback or absent, and when `uiToken` (default `ANTIGRAVITY_SIDECAR_UI_TOKEN`) is set, unauthenticated `GET /` responses omit `<pre class="output">` and `POST /__launcher/retry` requires a matching `X-Sidecar-Token` header or `?token=` (403 otherwise). Also answers `GET`/`HEAD /_sidecar/health` with `{"ok":false,"launcher":true}` and omits bodies on `HEAD`.'],
        ['killChild', 'killChild(child, signal? = "SIGTERM", { platform?, execFn? }?) -> boolean', 'Windows: `taskkill /T /F` on the process tree (signal ignored), falling back to `child.kill(signal)` if `taskkill` fails. Other platforms: `child.kill(signal)`. Returns false only if `child` is null or the kill call throws; does not check whether the process is still alive.'],
        ['escapeHtml', 'escapeHtml(str) -> string', 'Escapes `&`, `<`, `>`, `"`, and `\'` in captured terminal output before embedding in diagnostic HTML.'],
        ['LAUNCHER_META_NAME', '"antigravity-sidecar-launcher"', 'Name of the `<meta>` tag stamped into diagnostic pages. The Retry script reloads once a fetched page no longer contains it.'],
        ['WEB_PORT_ENV_VAR', '"ANTIGRAVITY_SIDECAR_WEB_PORT"', 'Environment variable name supplying the assigned loopback HTTP port.'],
        ['MAX_OUTPUT_CHARS', '4000', 'Default number of trailing characters of combined stdout+stderr kept for the diagnostic page.'],
        ['USAGE_ERROR_EXIT_CODE', '64', '`EX_USAGE` exit code. The launcher returns it instead of showing a diagnostic page or restarting.'],
      ],
    },
  ],
};
