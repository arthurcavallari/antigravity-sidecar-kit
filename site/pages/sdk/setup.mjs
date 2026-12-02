export default {
  id: 'sdk-setup',
  route: '/sdk/setup/',
  section: 'Backend & Plugin SDK',
  title: 'Installer & npx Bundler (`./setup`)',
  description:
    'Installs a sidecar from its own `setup.mjs` with `runSidecarSetup`: links (`--link`) or copies (`--copy`) it into `~/.gemini/config/sidecars/<id>`, enables it, and removes it with `--uninstall`.',
  subpaths: ['./setup'],
  coveredExports: {
    './setup': [
      'KIT_ROOT',
      'runSidecarSetup',
      'configureRepoGitHooks',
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
      heading: 'Writing `setup.mjs` (`--link`, `--copy`, `--uninstall`)',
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
          type: 'p',
          text: 'Flags are read from `args` (default `process.argv.slice(2)`): `--link`, `--copy`, `--uninstall`, `--force`, `--skip-tests`.',
        },
        {
          type: 'list',
          items: [
            '`--link` (default unless `repoRoot` is inside an npx cache or `node_modules`): creates a directory junction (Windows) or symlink (macOS/Linux) at `~/.gemini/config/sidecars/<id>` pointing to `repoRoot`, so edits take effect on the next restart.',
            '`--copy` (also used when `repoRoot` is under `_npx/` or `node_modules/`): copies the source tree, minus `.git`, `.superpowers`, `.idea`, `.vscode` and every `node_modules` package except `antigravity-sidecar-kit`, to `~/.gemini/hangar/packages/<id>@<version>` and links to that copy, so deleting the original checkout does not break the sidecar. Other npm dependencies are not copied; vendor or bundle them first.',
            '`--uninstall`: removes the link (a real directory is kept unless `--force` is passed), deletes `~/.gemini/hangar/packages/<id>@*` copies, runs `onUninstall`, sets `sidecars[id].enabled = false` in `config.json`, and sends `SIDECAR_ACTION_DISABLE`.',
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
        ['runSidecarSetup', 'runSidecarSetup({ sidecarId, repoRoot, requiredFiles?, testFiles?, copy?, version?, args? = process.argv.slice(2), onBeforeSetup?, onUninstall?, globalSidecarsDir?, configJsonPath?, packagesDir?, rpcOptions?, restartDelayMs? = 350 }) -> Promise<{ uninstalled, sidecarId, linkedTo?, installMode?: \'link\' | \'copy\', rpcRes? }>', 'Requires Node >= 20. Checks `requiredFiles`, refuses to replace a real directory at the link path (`EINPLACECHECKOUT`) unless `--force` is passed, and runs `node --test` on `testFiles` unless `--skip-tests` is passed. Then it links or copies the sidecar, sets `sidecars[id].enabled` in `config.json`, and asks the Language Server to reload it (`ManageSidecar` `RESTART`, then `ENABLE` if that fails, then killing the old process if neither reached the Language Server). It does not edit `mcp_config.json`: call `syncMcpServerConfig` from `onBeforeSetup` / `onUninstall`.'],
        ['configureRepoGitHooks', 'configureRepoGitHooks(repoRoot, { execFn? = execFileSync }?) -> boolean', 'Configures `git config core.hooksPath .githooks` inside `repoRoot` when both `.git` and `.githooks` exist, returning `true` on success and `false` otherwise.'],
        ['bundleSidecarKit', 'bundleSidecarKit(destDir, kitRoot = KIT_ROOT) -> boolean', 'Copies `kitRoot`, minus top-level `.git`, `node_modules` and `test`, to `<destDir>/node_modules/antigravity-sidecar-kit`. Returns false if `kitRoot` has no `package.json`.'],
        ['resolvePermanentLinkSource', 'resolvePermanentLinkSource(repoRoot, { sidecarId?, version?, packagesDir?, kitRoot?, copy? }?) -> string', 'Returns the real path of `repoRoot` unless `copy` is true or `repoRoot` is under `_npx/` or `node_modules/`. In that case it copies the tree to `<packagesDir>/<id>@<version>` (keeping only the kit from `node_modules`) and returns the copy\'s path. Throws if `packagesDir` is inside `repoRoot`.'],
        ['createSidecarLink', 'createSidecarLink(sourceDir, linkPath, { force? }?) -> string', 'Creates an NTFS junction (`"junction"`) on Windows or directory symlink (`"dir"`) on POSIX, and returns the resolved source path. Throws an error with code `EINPLACECHECKOUT` if `linkPath` is a real directory and `force` is false.'],
        ['removeLinkOrDir', 'removeLinkOrDir(targetPath) -> boolean', 'Low-level helper that unlinks symlinks/junctions or recursively deletes `targetPath` (check `isRealDirectory(targetPath)` first when guarding in-place checkouts). Returns false if `targetPath` does not exist.'],
        ['isRealDirectory', 'isRealDirectory(targetPath) -> boolean', 'Returns `true` only when `lstatSync(targetPath)` is a physical directory and not a symlink or Windows junction.'],
      ],
    },
  ],
};
