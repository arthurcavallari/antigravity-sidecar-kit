export default {
  id: 'sdk-lifecycle',
  route: '/sdk/lifecycle/',
  section: 'Sidecar SDK',
  title: 'Orphan Daemon Exit Guard (`./lifecycle`)',
  description:
    'Exits the sidecar process when the Language Server at `ANTIGRAVITY_LS_ADDRESS` stops accepting TCP connections (`exitWithLanguageServer`). On Windows, quitting Antigravity does not stop its sidecars.',
  subpaths: ['./lifecycle'],
  coveredExports: {
    './lifecycle': [
      'exitWithLanguageServer',
      'probeLanguageServer',
      'parseLsAddress',
      'DEFAULT_INTERVAL_MS',
      'DEFAULT_MAX_FAILURES',
    ],
  },
  sections: [
    {
      id: 'windows-orphan-guard',
      heading: 'Preventing Orphaned Loopback Daemons on Windows',
      blocks: [
        {
          type: 'code',
          lang: 'js',
          label: 'server.mjs',
          code: `import { createSidecarApp, setupSidecarServer } from 'antigravity-sidecar-kit/server';
import { exitWithLanguageServer } from 'antigravity-sidecar-kit/lifecycle';

const app = createSidecarApp();
const { sync } = setupSidecarServer(app, { stateSyncOptions: { sidecarId: 'my-sidecar' } });
await app.run();
// stop() also deletes server_info.json on shutdown:
exitWithLanguageServer({ app, onExit: () => sync?.stop() });`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'lifecycle-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/lifecycle`)',
      columns: ['Symbol', 'Signature / Value', 'Description'],
      rows: [
        ['exitWithLanguageServer', 'exitWithLanguageServer(options?) -> { active, stop }', 'Probes `address` (default `ANTIGRAVITY_LS_ADDRESS`; `options`: `app`, `onExit`, `address`, `intervalMs = 5000`, `maxFailures = 2`, `probe`, `exit`, `log`) over TCP on an unref\'d timer. After `maxFailures` consecutive failures, runs `onExit`, awaits `app.close()`, and calls `exit(0)`.'],
        ['probeLanguageServer', 'probeLanguageServer({ host, port }, timeoutMs = 2000) -> Promise<boolean>', 'Resolves true if a TCP connection to `host:port` opens within `timeoutMs`, otherwise false. Pass the result of `parseLsAddress(address)`.'],
        ['parseLsAddress', 'parseLsAddress(rawAddress) -> { host, port } | null', 'Parses `host:port`, `[::1]:port`, or `http(s)://host:port(/...)` Language Server endpoints, stripping any URL scheme or path.'],
        ['DEFAULT_INTERVAL_MS', '5000', 'Default 5-second TCP liveness probe interval.'],
        ['DEFAULT_MAX_FAILURES', '2', 'Number of failed probes in a row before the process exits.'],
      ],
    },
  ],
};
