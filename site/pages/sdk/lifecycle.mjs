export default {
  id: 'sdk-lifecycle',
  route: '/sdk/lifecycle/',
  section: 'Backend & Plugin SDK',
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
exitWithLanguageServer({ app, onExit: () => sync?.stop() }); // stop() also deletes server_info.json`,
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
        ['exitWithLanguageServer', 'exitWithLanguageServer({ app?, onExit?, address? = ANTIGRAVITY_LS_ADDRESS, intervalMs? = 5000, maxFailures? = 2, probe?, exit?, log? }?) -> { active, stop }', 'Probes `address` over TCP every `intervalMs` on an unref\'d timer. After `maxFailures` failures in a row, it runs `onExit`, waits up to 1 s for `app.close()`, and calls `exit(0)` (default `process.exit`). Returns `{ active: false }` and does nothing when `address` is unset or unparseable (for example a sidecar started by hand).'],
        ['probeLanguageServer', 'probeLanguageServer({ host, port }, timeoutMs = 2000) -> Promise<boolean>', 'Resolves true if a TCP connection to `host:port` opens within `timeoutMs`, otherwise false. Pass the result of `parseLsAddress(address)`.'],
        ['parseLsAddress', 'parseLsAddress(rawAddress) -> { host, port } | null', 'Parses `host:port`, `[::1]:port`, or `http(s)://host:port(/...)` Language Server endpoints, stripping any URL scheme or path.'],
        ['DEFAULT_INTERVAL_MS', '5000', 'Default 5-second TCP liveness probe interval.'],
        ['DEFAULT_MAX_FAILURES', '2', 'Number of failed probes in a row before the process exits.'],
      ],
    },
  ],
};
