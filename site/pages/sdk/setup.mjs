export default {
  id: 'sdk-setup',
  route: '/sdk/setup/',
  section: 'Backend & Plugin SDK',
  title: 'Installer & npx Bundler (`./setup`)',
  description:
    'Cross-platform `setup.mjs` runner (`runSidecarSetup`) supporting live `--link` development junctions/symlinks, immutable `--copy` snapshots, `_npx` cache escape, and `--uninstall`.',
  subpaths: ['./setup'],
  coveredExports: {
    './setup': [
      'KIT_ROOT',
      'runSidecarSetup',
      'bundleSidecarKit',
      'resolvePermanentLinkSource',
      'createSidecarLink',
      'removeLinkOrDir',
      'isRealDirectory',
    ],
  },
  sections: [
    {
      id: 'run-sidecar-setup-usage',
      heading: 'End-to-End `setup.mjs` Lifecycle (`--link`, `--copy`, `--uninstall`)',
      blocks: [
        {
          type: 'code',
          lang: 'js',
          label: 'setup.mjs',
          code: `import { fileURLToPath } from 'node:url';
import { runSidecarSetup } from 'antigravity-sidecar-kit/setup';

await runSidecarSetup({
  sidecarId: 'my-sidecar',
  repoRoot: fileURLToPath(new URL('.', import.meta.url)),
  requiredFiles: ['sidecar.json', 'server.mjs', 'ui/index.html'],
  testFiles: ['test/smoke.test.mjs'],
});`,
        },
        {
          type: 'list',
          items: [
            '`--link` (default for local git checkouts): Creates an NTFS directory junction on Windows or symlink on macOS/Linux at `~/.gemini/config/sidecars/<id>`.',
            '`--copy` (or automatic `_npx` ephemeral cache escape): Copies source + bundled `antigravity-sidecar-kit` into `~/.gemini/hangar/packages/<id>@<version>` and links there so deleting a temporary checkout or `_npx` cache never breaks the installed sidecar.',
            '`--uninstall`: Removes the link (refusing to delete real in-place directories unless `--force` is passed), disables `sidecars[id]` in `config.json`, removes synced MCP entries, and prunes `~/.gemini/hangar/packages/<id>@*`.',
          ],
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'setup-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/setup`)',
      columns: ['Symbol', 'Signature / Type', 'Description'],
      rows: [
        ['KIT_ROOT', 'string', 'Resolved filesystem root directory of the installed `antigravity-sidecar-kit` package.'],
        ['runSidecarSetup', 'runSidecarSetup(opts) -> Promise<object>', 'Validates Node `>= 20`, checks in-place directory safety, runs `node --test`, links or copies source, updates `config.json`/`mcp_config.json`, and hot-reloads via `ManageSidecar` RPC.'],
        ['bundleSidecarKit', 'bundleSidecarKit(destDir, kitRoot?) -> boolean', 'Copies `bin/`, `lib/`, `package.json`, `README.md`, and `LICENSE` into `<destDir>/node_modules/antigravity-sidecar-kit`.'],
        ['resolvePermanentLinkSource', 'resolvePermanentLinkSource(repoRoot, { sidecarId, ... }?) -> string', 'Copies ephemeral `_npx` or `--copy` installs into `~/.gemini/hangar/packages/<id>@<version>` with `bundleSidecarKit`.'],
        ['createSidecarLink', 'createSidecarLink(sourceDir, linkPath, { force? }?) -> void', 'Creates an NTFS junction (`"junction"`) on Windows or directory symlink (`"dir"`) on POSIX, refusing to overwrite a real directory unless `force: true`.'],
        ['removeLinkOrDir', 'removeLinkOrDir(targetPath) -> void', 'Low-level helper that unlinks symlinks/junctions or recursively deletes `targetPath` (check `isRealDirectory(targetPath)` first when guarding in-place checkouts).'],
        ['isRealDirectory', 'isRealDirectory(targetPath) -> boolean', 'Returns `true` only when `lstatSync(targetPath)` is a physical directory and not a symlink or Windows junction.'],
      ],
    },
  ],
};
