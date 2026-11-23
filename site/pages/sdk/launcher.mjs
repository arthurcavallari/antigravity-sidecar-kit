export default {
  id: 'sdk-launcher',
  route: '/sdk/launcher/',
  section: 'Backend & Plugin SDK',
  title: 'Resilient Sidecar Launcher (`./launcher`)',
  description:
    'Wrapper supervisor (`runSidecarLauncher`) that discovers `node` across GUI PATHs, forwards TypeScript/loader flags, and serves an interactive diagnostic page on `ANTIGRAVITY_SIDECAR_WEB_PORT` if startup crashes.',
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
      heading: 'Graceful Crash Diagnostics in the Auxiliary Pane (`launch.mjs`)',
      blocks: [
        {
          type: 'p',
          text: 'Instead of leaving a blank Auxiliary Pane iframe when `node_modules` is missing or a startup exception occurs, `runSidecarLauncher` catches early child exits and binds a self-healing diagnostic page on `ANTIGRAVITY_SIDECAR_WEB_PORT` with captured stderr and a live Retry button:',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'launch.mjs',
          code: `import { runSidecarLauncher } from 'antigravity-sidecar-kit/launcher';

await runSidecarLauncher({
  entryScript: new URL('./server.mjs', import.meta.url).pathname,
  displayName: 'My Sidecar',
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
        ['runSidecarLauncher', 'runSidecarLauncher(opts) -> Promise<void>', 'Supervises `entryScript`, holding open a retryable diagnostic HTTP page on `ANTIGRAVITY_SIDECAR_WEB_PORT` whenever startup fails.'],
        ['runSidecarProcess', 'runSidecarProcess(nodeBin, args, opts?) -> Promise<RunResult>', 'Spawns the child Node process, buffers bounded stdout/stderr (`MAX_OUTPUT_CHARS`), and forwards signals cleanly.'],
        ['resolveNodeBinary', 'resolveNodeBinary(opts?) -> string', 'Resolves a Node `>= 20` binary across `process.execPath`, nvm/fnm/Volta/Homebrew paths, and system `PATH`.'],
        ['resolveNodeLoaderArgs', 'resolveNodeLoaderArgs(entryScript, nodeVersion?) -> string[]', 'Computes Node CLI flags needed for `.ts` / `.mts` entrypoints (`--experimental-strip-types` where needed).'],
        ['buildDiagnosticPageHtml', 'buildDiagnosticPageHtml(info) -> string', 'Renders a theme-adaptive HTML error report with escaped stack traces and a retry trigger.'],
        ['showPageUntilRetry', 'showPageUntilRetry(port, html, opts?) -> Promise<"retry" | "stop">', 'Serves the diagnostic page on `127.0.0.1:<port>` until the user clicks Retry or the process receives `SIGTERM`.'],
        ['killChild', 'killChild(childProc, signal?) -> Promise<void>', 'Terminates a spawned child process and awaits exit confirmation.'],
        ['escapeHtml', 'escapeHtml(str) -> string', 'Escapes `&`, `<`, `>`, `"`, and `\'` in captured terminal output before embedding in diagnostic HTML.'],
        ['LAUNCHER_META_NAME', 'string', '`<meta name="...">` marker identifying diagnostic fallback pages to health probes.'],
        ['WEB_PORT_ENV_VAR', '"ANTIGRAVITY_SIDECAR_WEB_PORT"', 'Environment variable name supplying the assigned loopback HTTP port.'],
        ['MAX_OUTPUT_CHARS', 'number', 'Ring-buffer character cap for captured startup stdout/stderr logs.'],
        ['USAGE_ERROR_EXIT_CODE', '64', '`EX_USAGE` exit code treated as non-retryable configuration error.'],
      ],
    },
  ],
};
