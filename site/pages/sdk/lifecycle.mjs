export default {
  id: 'sdk-lifecycle',
  route: '/sdk/lifecycle/',
  section: 'Backend & Plugin SDK',
  title: 'Orphan Daemon Exit Guard (`./lifecycle`)',
  description:
    'Polls `ANTIGRAVITY_LS_ADDRESS` over TCP and exits cleanly (`exitWithLanguageServer`) when Antigravity terminates without stopping Windows child sidecars.',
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
          code: `import { exitWithLanguageServer } from 'antigravity-sidecar-kit/lifecycle';

await app.run();
exitWithLanguageServer({
  app,
  onExit: () => cleanupServerInfo(),
});`,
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
        ['exitWithLanguageServer', 'exitWithLanguageServer({ app?, intervalMs?, maxFailures?, onExit? }) -> { active, stop }', 'Unref timer probing `ANTIGRAVITY_LS_ADDRESS`; after `maxFailures` consecutive TCP failures, runs `onExit`, bounds `app.close()` to 1s, and exits `0` (no-op when standalone).'],
        ['probeLanguageServer', 'probeLanguageServer(address, timeoutMs?) -> Promise<boolean>', 'Opens a short-lived TCP socket to verify the Language Server port is still accepting connections.'],
        ['parseLsAddress', 'parseLsAddress(rawAddress) -> { host, port } | null', 'Parses `host:port`, `[::1]:port`, or `http://host:port` Language Server endpoints.'],
        ['DEFAULT_INTERVAL_MS', '5000', 'Default 5-second TCP liveness probe interval.'],
        ['DEFAULT_MAX_FAILURES', '2', 'Consecutive probe failures required before triggering graceful sidecar shutdown.'],
      ],
    },
  ],
};
