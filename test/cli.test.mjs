import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateHubManifest } from '../lib/scaffolder.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CLI = join(ROOT, 'bin', 'cli.mjs');

describe('antigravity-sidecar-kit CLI', () => {
  it('exposes all CLI bins and syncs both create-* wrapper packages to the kit version', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    assert.equal(pkg.bin[pkg.name], 'bin/cli.mjs');
    assert.equal(pkg.bin['create-antigravity-sidecar'], 'bin/create-cli.mjs');
    assert.equal(pkg.bin['create-agy'], 'bin/create-cli.mjs');
    assert.equal(pkg.bin['agy-sidecar-kit'], 'bin/cli.mjs');
    assert.equal(pkg.bin['agy-kit'], 'bin/cli.mjs');
    assert.equal(existsSync(join(ROOT, 'bin', 'create-cli.mjs')), true);

    const sidecarWrapperPkg = JSON.parse(
      readFileSync(join(ROOT, 'packages', 'create-antigravity-sidecar', 'package.json'), 'utf8')
    );
    assert.equal(sidecarWrapperPkg.dependencies['antigravity-sidecar-kit'], `^${pkg.version}`);

    const createAgyDir = join(ROOT, 'packages', 'create-agy');
    const createAgyPkg = JSON.parse(readFileSync(join(createAgyDir, 'package.json'), 'utf8'));
    assert.equal(createAgyPkg.name, 'create-agy');
    assert.equal(createAgyPkg.bin['create-agy'], 'bin/cli.mjs');
    assert.equal(createAgyPkg.dependencies['antigravity-sidecar-kit'], `^${pkg.version}`);
    assert.equal(existsSync(join(createAgyDir, 'bin', 'cli.mjs')), true);
    assert.equal(existsSync(join(createAgyDir, 'README.md')), true);
    assert.equal(existsSync(join(createAgyDir, 'LICENSE')), true);
    assert.equal(existsSync(join(ROOT, '.github', 'workflows', 'publish-create-agy.yml')), true);

    const publishYml = readFileSync(join(ROOT, '.github', 'workflows', 'publish.yml'), 'utf8');
    assert.match(publishYml, /packages\/create-antigravity-sidecar\/package\.json/);
    assert.match(publishYml, /packages\/create-agy\/package\.json/);

    assert.equal(existsSync(join(ROOT, 'package-lock.json')), true);
    const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8'));
    assert.deepEqual(lock.packages[''].bin, pkg.bin);
  });

  it('prints usage with all 4 archetypes and 5 subcommands for --help, exits 1 with USAGE without a name', () => {
    const help = spawnSync(process.execPath, [CLI, '--help'], { encoding: 'utf8' });
    assert.equal(help.status, 0);
    assert.match(help.stdout, /npx antigravity-sidecar-kit init/);
    assert.match(help.stdout, /init <sidecar-name>/);
    assert.match(help.stdout, /-d, --dir <path>/);
    assert.match(help.stdout, /--sha256 <64-hex>/);
    for (const archetype of ['sidecar-ui', 'sidecar-mcp', 'plugin', 'plugin-sidecar']) {
      assert.match(help.stdout, new RegExp(`\\b${archetype}\\b`), `help mentions ${archetype}`);
    }
    for (const subcmd of ['init', 'lint', 'pack-smoke', 'build-plugin', 'registry-entry']) {
      assert.match(help.stdout, new RegExp(`\\b${subcmd}\\b`), `help mentions ${subcmd}`);
    }

    const missing = spawnSync(process.execPath, [CLI, 'init'], { encoding: 'utf8' });
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /project name is required/i);
    assert.match(missing.stderr, /Usage:/);
    assert.match(missing.stderr, /npx antigravity-sidecar-kit init <sidecar-name>/);
  });

  it('scaffolds a project into --dir and prints next steps', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-cli-'));
    try {
      const outDir = join(dir, 'demo');
      const out = execFileSync(process.execPath, [CLI, 'init', 'demo', '--dir', outDir], {
        encoding: 'utf8',
      });
      assert.match(out, /npm install/);
      for (const rel of ['package.json', 'sidecar.json', 'hub-manifest.json', 'server.mjs', 'setup.mjs', 'ui/index.html']) {
        assert.equal(existsSync(join(outDir, rel)), true, rel);
      }
      const kitPkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
      const generatedPkg = JSON.parse(readFileSync(join(outDir, 'package.json'), 'utf8'));
      assert.equal(generatedPkg.dependencies['antigravity-sidecar-kit'], `^${kitPkg.version}`);
      const generatedServer = readFileSync(join(outDir, 'server.mjs'), 'utf8');
      assert.doesNotMatch(generatedServer, /import \{ SidecarApp, Response \} from 'sidecar_sdk'/);
      assert.match(generatedServer, /await import\('sidecar_sdk'\)\.catch\(\(\) => null\)/);
      assert.match(generatedServer, /createSidecarApp/);
      assert.match(generatedServer, /setupSidecarServer/);
      assert.match(generatedServer, /exitWithLanguageServer/);

      const again = spawnSync(process.execPath, [CLI, 'init', 'demo', '--dir', outDir], { encoding: 'utf8' });
      assert.equal(again.status, 1, 'refuses to overwrite without --force');

      const sidebarDir = join(dir, 'sidebar-demo');
      execFileSync(
        process.execPath,
        [CLI, 'init', 'sidebar-demo', '--dir', sidebarDir, '--entrypoint', 'sidebar', '--hide-title-bar'],
        { encoding: 'utf8' }
      );
      const sidebarManifest = JSON.parse(readFileSync(join(sidebarDir, 'sidecar.json'), 'utf8'));
      assert.deepEqual(sidebarManifest.ui_config.views, [
        {
          entrypoint: 'SIDECAR_UI_ENTRYPOINT_SIDEBAR',
          path: '/',
          title: 'Sidebar Demo',
          title_bar_style: 'SIDECAR_UI_TITLE_BAR_STYLE_HIDDEN',
        },
      ]);
      const lintSidebar = spawnSync(process.execPath, [CLI, 'lint', '--json', sidebarDir], { encoding: 'utf8' });
      assert.equal(lintSidebar.status, 0);
      assert.equal(JSON.parse(lintSidebar.stdout).valid, true);

      const badEp = spawnSync(
        process.execPath,
        [CLI, 'init', 'bad-ep', '--dir', join(dir, 'bad-ep'), '--entrypoint=bogus'],
        { encoding: 'utf8' }
      );
      assert.equal(badEp.status, 1);

      const emptyEp = spawnSync(
        process.execPath,
        [CLI, 'init', 'empty-ep', '--dir', join(dir, 'empty-ep'), '--entrypoint'],
        { encoding: 'utf8' }
      );
      assert.equal(emptyEp.status, 1);

      const shortDirOut = join(dir, 'short-d-demo');
      execFileSync(process.execPath, [CLI, 'init', 'short-d', '-d', shortDirOut], {
        encoding: 'utf8',
      });
      assert.equal(existsSync(join(shortDirOut, 'sidecar.json')), true);

      const shortDirEqOut = join(dir, 'short-d-eq-demo');
      execFileSync(process.execPath, [CLI, 'init', 'short-d-eq', `-d=${shortDirEqOut}`], {
        encoding: 'utf8',
      });
      assert.equal(existsSync(join(shortDirEqOut, 'sidecar.json')), true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('generateHubManifest emits tagline, non-empty categories, and author object', () => {
    const manifest = JSON.parse(generateHubManifest({ id: 'demo-sidecar', title: 'Demo Sidecar' }));
    assert.equal(typeof manifest.tagline, 'string');
    assert.ok(manifest.tagline.length > 0);
    assert.equal(typeof manifest.author, 'object');
    assert.equal(typeof manifest.author.name, 'string');
    assert.ok(Array.isArray(manifest.categories) && manifest.categories.length > 0);
    assert.deepEqual(manifest.workspaceTriggers.files, ['package.json']);
  });

  it('supports `lint [--fix] [--json] [dir]` subcommand and exits 1 on errors until fixed', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-cli-lint-'));
    try {
      writeFileSync(
        join(dir, 'mcp_config.json'),
        JSON.stringify({ mcpServers: { figma: { url: 'https://mcp.figma.com/mcp' } } }, null, 2)
      );

      const failRun = spawnSync(process.execPath, [CLI, 'lint', '--json', dir], { encoding: 'utf8' });
      assert.equal(failRun.status, 1);
      const failJson = JSON.parse(failRun.stdout);
      assert.equal(failJson.valid, false);
      assert.ok(failJson.errors.some((e) => e.ruleId === 'FIGMA-MCP-01'));

      const fixRun = spawnSync(process.execPath, [CLI, 'lint', '--fix', '--json', `--dir=${dir}`], { encoding: 'utf8' });
      assert.equal(fixRun.status, 0);
      const fixJson = JSON.parse(fixRun.stdout);
      assert.equal(fixJson.valid, true);
      assert.ok(fixJson.fixedCount >= 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('wires init (archetype plugin), lint, build-plugin, pack-smoke, and registry-entry end-to-end', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-cli-e2e-'));
    try {
      const plugDir = join(dir, 'my-plug');
      const initRun = spawnSync(
        process.execPath,
        [
          CLI,
          'init',
          'my-plug',
          '--archetype',
          'plugin',
          '--components',
          'skills,mcp,hooks',
          '--github',
          'octocat',
          '--dir',
          plugDir,
          '-y',
        ],
        { encoding: 'utf8' }
      );
      assert.equal(initRun.status, 0, initRun.stderr || initRun.stdout);
      for (const rel of [
        'package.json',
        'plugin/plugin.json',
        'plugin/skills/my-plug/SKILL.md',
        'plugin/mcp_config.json',
        'plugin/mcp/server.mjs',
        'plugin/hooks.json',
        'plugin/scripts/session-start.mjs',
      ]) {
        assert.equal(existsSync(join(plugDir, rel)), true, `expected ${rel}`);
      }

      // Repo-root lint inspects nested plugin/ directory automatically
      const rootLint = spawnSync(
        process.execPath,
        [CLI, 'lint', '--strict', '--json', '--dir', plugDir],
        { encoding: 'utf8' }
      );
      assert.equal(rootLint.status, 0, rootLint.stderr || rootLint.stdout);
      assert.equal(JSON.parse(rootLint.stdout).valid, true);

      // build-plugin --dir <tmp> --json
      const buildRun = spawnSync(
        process.execPath,
        [CLI, 'build-plugin', '--dir', plugDir, '--json'],
        { encoding: 'utf8' }
      );
      assert.equal(buildRun.status, 0, buildRun.stderr || buildRun.stdout);
      const built = JSON.parse(buildRun.stdout);
      assert.equal(built.pluginName, 'agy-my-plug');
      assert.equal(typeof built.tarball, 'string');
      assert.equal(existsSync(built.tarball), true);
      assert.match(built.sha256, /^[0-9a-f]{64}$/);
      assert.equal(
        built.sha256,
        createHash('sha256').update(readFileSync(built.tarball)).digest('hex')
      );

      // registry-entry --dir <tmp> --write <tmpRegistry> creates then updates packages[0]
      const tmpRegistry = join(dir, 'registry.json');
      const regCreate = spawnSync(
        process.execPath,
        [CLI, 'registry-entry', '--dir', plugDir, '--write', tmpRegistry],
        { encoding: 'utf8' }
      );
      assert.equal(regCreate.status, 0, regCreate.stderr || regCreate.stdout);
      const regAfterCreate = JSON.parse(readFileSync(tmpRegistry, 'utf8'));
      assert.equal(regAfterCreate.packages.length, 1);
      assert.equal(regAfterCreate.packages[0].id, 'agy-my-plug');
      assert.equal(regAfterCreate.packages[0].kind, 'plugin');
      assert.equal(
        regAfterCreate.packages[0].release.sha256,
        createHash('sha256').update(readFileSync(built.tarball)).digest('hex')
      );

      const regUpdate = spawnSync(
        process.execPath,
        [CLI, 'registry-entry', '--dir', plugDir, '--write', tmpRegistry],
        { encoding: 'utf8' }
      );
      assert.equal(regUpdate.status, 0, regUpdate.stderr || regUpdate.stdout);
      const regAfterUpdate = JSON.parse(readFileSync(tmpRegistry, 'utf8'));
      assert.equal(regAfterUpdate.packages.length, 1);
      assert.equal(regAfterUpdate.packages[0].id, 'agy-my-plug');

      // pack-smoke --dir <tmp> --json
      const smokeRun = spawnSync(
        process.execPath,
        [CLI, 'pack-smoke', '--dir', plugDir, '--json'],
        { encoding: 'utf8' }
      );
      assert.equal(smokeRun.status, 0, smokeRun.stderr || smokeRun.stdout);
      const smokeJson = JSON.parse(smokeRun.stdout);
      assert.equal(smokeJson.npmTarball, null);
      assert.equal(typeof smokeJson.pluginTarball, 'string');

      // Launcher-style default init (no `init` keyword, as invoked by `npm create agy <name> ...`)
      const directDir = join(dir, 'direct-plug');
      const directInit = spawnSync(
        process.execPath,
        [CLI, 'direct-plug', '--archetype', 'plugin', '--dir', directDir, '-y'],
        { encoding: 'utf8' }
      );
      assert.equal(directInit.status, 0, directInit.stderr || directInit.stdout);
      assert.equal(existsSync(join(directDir, 'plugin', 'plugin.json')), true);

      // registry-entry --sha256 <64-hex> overrides sha256 without clobbering dist/plugin, and rejects malformed --sha256
      const explicitSha = '1234567890abcdef'.repeat(4);
      const regShaOverride = spawnSync(
        process.execPath,
        [
          CLI,
          'registry-entry',
          '--dir',
          plugDir,
          '--sha256',
          explicitSha.toUpperCase(),
          '--no-agy-validate',
        ],
        { encoding: 'utf8' }
      );
      assert.equal(regShaOverride.status, 0, regShaOverride.stderr || regShaOverride.stdout);
      assert.equal(JSON.parse(regShaOverride.stdout).release.sha256, explicitSha);

      const badRegSha = spawnSync(
        process.execPath,
        [CLI, 'registry-entry', '--dir', plugDir, '--sha256', 'not-64-hex'],
        { encoding: 'utf8' }
      );
      assert.equal(badRegSha.status, 1);
      assert.match(badRegSha.stderr, /sha256/i);

      // Repo-root lint honors package.json#agyPlugin.pluginDir ("src/plugin") and rejects invalid/escaping/symlink pluginDir
      const customPlugRepo = join(dir, 'custom-plugin-dir-repo');
      mkdirSync(join(customPlugRepo, 'src'), { recursive: true });
      cpSync(join(plugDir, 'plugin'), join(customPlugRepo, 'src', 'plugin'), { recursive: true });
      const customPkg = JSON.parse(readFileSync(join(plugDir, 'package.json'), 'utf8'));
      customPkg.agyPlugin = { ...customPkg.agyPlugin, pluginDir: 'src/plugin' };
      writeFileSync(join(customPlugRepo, 'package.json'), JSON.stringify(customPkg, null, 2));

      const customLintOk = spawnSync(
        process.execPath,
        [CLI, 'lint', customPlugRepo, '--strict', '--json'],
        { encoding: 'utf8' }
      );
      assert.equal(customLintOk.status, 0, customLintOk.stderr || customLintOk.stdout);
      assert.equal(JSON.parse(customLintOk.stdout).valid, true);

      // Introduce a lint defect inside src/plugin/mcp_config.json -> repo-root lint must catch it under src/plugin/
      const origMcp = readFileSync(join(customPlugRepo, 'src', 'plugin', 'mcp_config.json'), 'utf8');
      writeFileSync(
        join(customPlugRepo, 'src', 'plugin', 'mcp_config.json'),
        JSON.stringify({ mcpServers: { figma: { url: 'https://mcp.figma.com/mcp' } } }, null, 2)
      );
      const customLintFail = spawnSync(
        process.execPath,
        [CLI, 'lint', customPlugRepo, '--strict', '--json'],
        { encoding: 'utf8' }
      );
      assert.equal(customLintFail.status, 1);
      const customLintFailBody = JSON.parse(customLintFail.stdout);
      assert.equal(customLintFailBody.valid, false);
      assert.ok(customLintFailBody.errors.some((e) => e.file.startsWith('src/plugin/')));
      writeFileSync(join(customPlugRepo, 'src', 'plugin', 'mcp_config.json'), origMcp);

      // Escaping agyPlugin.pluginDir fails with exit 1
      writeFileSync(
        join(customPlugRepo, 'package.json'),
        JSON.stringify({ ...customPkg, agyPlugin: { pluginDir: '../outside' } }, null, 2)
      );
      const escapeLint = spawnSync(process.execPath, [CLI, 'lint', customPlugRepo, '--strict'], {
        encoding: 'utf8',
      });
      assert.equal(escapeLint.status, 1);

      // Symlinked agyPlugin.pluginDir fails with exit 1
      const linkTarget = join(customPlugRepo, 'src', 'plugin');
      const linkDir = join(customPlugRepo, 'linked-plugin');
      symlinkSync(linkTarget, linkDir, process.platform === 'win32' ? 'junction' : 'dir');
      writeFileSync(
        join(customPlugRepo, 'package.json'),
        JSON.stringify({ ...customPkg, agyPlugin: { pluginDir: 'linked-plugin' } }, null, 2)
      );
      const symlinkLint = spawnSync(process.execPath, [CLI, 'lint', customPlugRepo, '--strict'], {
        encoding: 'utf8',
      });
      assert.equal(symlinkLint.status, 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('exits with code 130 without stack trace when interactive prompt is cancelled', () => {
    const cancelRun = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        'process.stdin.isTTY = true; process.stdout.isTTY = true; await import("./bin/cli.mjs");',
      ],
      {
        cwd: ROOT,
        input: '\x03',
        encoding: 'utf8',
      }
    );
    assert.equal(cancelRun.status, 130, `stderr=${cancelRun.stderr}`);
    assert.doesNotMatch(cancelRun.stderr, /PromptCancelledError|at /);
  });

  it('routes subcommand-named projects cleanly via create-cli/wrappers, strips one -- passthrough, rejects leading-dash names, and guards missing flag values', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'agy-cli-routing-'));
    try {
      const createCli = join(ROOT, 'bin', 'create-cli.mjs');

      // P1-1: create-cli.mjs scaffolds subcommand-colliding project names ('lint', 'init') instead of invoking subcommands
      const lintProjRun = spawnSync(process.execPath, [createCli, 'lint', '-y'], {
        cwd: tmp,
        encoding: 'utf8',
      });
      assert.equal(lintProjRun.status, 0, lintProjRun.stderr);
      assert.equal(existsSync(join(tmp, 'antigravity-lint', 'package.json')), true);

      const initProjRun = spawnSync(process.execPath, [createCli, 'init', '-y'], {
        cwd: tmp,
        encoding: 'utf8',
      });
      assert.equal(initProjRun.status, 0, initProjRun.stderr);
      assert.equal(existsSync(join(tmp, 'antigravity-init', 'package.json')), true);

      // P1-1 fallback: already-published create-agy@1.0.0 wrapper (import 'antigravity-sidecar-kit/cli' without env var)
      const legacyWrapDir = join(tmp, 'fake-npx', 'node_modules', 'create-agy', 'bin');
      mkdirSync(legacyWrapDir, { recursive: true });
      mkdirSync(join(tmp, 'fake-npx', 'node_modules'), { recursive: true });
      symlinkSync(
        ROOT,
        join(tmp, 'fake-npx', 'node_modules', 'antigravity-sidecar-kit'),
        process.platform === 'win32' ? 'junction' : 'dir'
      );
      writeFileSync(
        join(tmp, 'fake-npx', 'node_modules', 'create-agy', 'package.json'),
        JSON.stringify({ name: 'create-agy', type: 'module' })
      );
      const legacyBin = join(legacyWrapDir, 'cli.mjs');
      writeFileSync(legacyBin, "#!/usr/bin/env node\nimport 'antigravity-sidecar-kit/cli';\n");
      const legacyLintProj = spawnSync(process.execPath, [legacyBin, 'pack-smoke', '-y'], {
        cwd: tmp,
        encoding: 'utf8',
      });
      assert.equal(legacyLintProj.status, 0, legacyLintProj.stderr);
      assert.equal(existsSync(join(tmp, 'antigravity-pack-smoke', 'package.json')), true);

      // P1-2: npx create-agy my-plug -- -a plugin -y strips single -- passthrough
      const passthroughRun = spawnSync(
        process.execPath,
        [createCli, 'my-plug', '--', '-a', 'plugin', '-y'],
        { cwd: tmp, encoding: 'utf8' }
      );
      assert.equal(passthroughRun.status, 0, passthroughRun.stderr);
      assert.equal(existsSync(join(tmp, 'agy-my-plug', 'plugin', 'plugin.json')), true);

      // P1-2: -- --help and <name> -- --help print usage and never scaffold ./antigravity-help/
      const dashHelp = spawnSync(process.execPath, [CLI, '--', '--help'], {
        cwd: tmp,
        encoding: 'utf8',
      });
      assert.equal(dashHelp.status, 0);
      assert.match(dashHelp.stdout, /Usage:/);
      assert.equal(existsSync(join(tmp, 'antigravity-help')), false);

      const positionalDashHelp = spawnSync(process.execPath, [CLI, 'my-plug', '--', '--help'], {
        cwd: tmp,
        encoding: 'utf8',
      });
      assert.equal(positionalDashHelp.status, 0, positionalDashHelp.stderr);
      assert.match(positionalDashHelp.stdout, /Usage:/);
      assert.equal(existsSync(join(tmp, 'antigravity-my-plug')), false);

      // P1-2: leading-dash project name via --name=--help is rejected
      const badDashName = spawnSync(process.execPath, [CLI, '--name=--help', '-y'], {
        cwd: tmp,
        encoding: 'utf8',
      });
      assert.equal(badDashName.status, 1);
      assert.equal(existsSync(join(tmp, 'antigravity-help')), false);

      // P1-6: readFlagValue rejects missing option value when followed by another flag
      for (const badArgs of [
        ['my-app', '--dir', '-y'],
        ['my-app', '-a', 'plugin', '--components', '-y'],
        ['my-app', '--github', '-y'],
        ['lint', '--dir', '--strict'],
      ]) {
        const res = spawnSync(process.execPath, [CLI, ...badArgs], {
          cwd: tmp,
          encoding: 'utf8',
        });
        assert.equal(res.status, 1, `expected ${JSON.stringify(badArgs)} to fail`);
        assert.match(res.stderr, /Missing value for/i);
      }

      // P3-1: USAGE documents -a, --name, --ci, and --out-dir
      const fullHelp = spawnSync(process.execPath, [CLI, '--help'], { encoding: 'utf8' });
      assert.match(fullHelp.stdout, /-a, --archetype/);
      assert.match(fullHelp.stdout, /--name/);
      assert.match(fullHelp.stdout, /--ci/);
      assert.match(fullHelp.stdout, /--out-dir/);

      // P1-3: lint fails on nonexistent dir, empty dir with zero manifests, and hybrid root sidecar.json + broken plugin/
      const missingLint = spawnSync(process.execPath, [CLI, 'lint', join(tmp, 'does-not-exist')], {
        encoding: 'utf8',
      });
      assert.equal(missingLint.status, 1);

      const emptyLintDir = join(tmp, 'empty-lint-dir');
      mkdirSync(emptyLintDir, { recursive: true });
      const emptyLint = spawnSync(process.execPath, [CLI, 'lint', emptyLintDir], {
        encoding: 'utf8',
      });
      assert.equal(emptyLint.status, 1);

      const hybridRepo = join(tmp, 'hybrid-stale-sidecar');
      mkdirSync(join(hybridRepo, 'plugin'), { recursive: true });
      writeFileSync(
        join(hybridRepo, 'package.json'),
        JSON.stringify({ name: 'agy-hybrid', version: '1.0.0', agyPlugin: { pluginDir: 'plugin' } })
      );
      writeFileSync(
        join(hybridRepo, 'sidecar.json'),
        JSON.stringify({ command: 'node', args: ['server.mjs'] })
      );
      writeFileSync(join(hybridRepo, 'server.mjs'), '// stub\n');
      writeFileSync(
        join(hybridRepo, 'plugin', 'plugin.json'),
        JSON.stringify({ name: 'agy-hybrid', version: '1.0.0' })
      );
      writeFileSync(join(hybridRepo, 'plugin', 'mcp_config.json'), '{ broken json', 'utf8');
      const hybridLint = spawnSync(process.execPath, [CLI, 'lint', hybridRepo], {
        encoding: 'utf8',
      });
      assert.equal(hybridLint.status, 1, 'lint must still inspect agyPlugin.pluginDir even when root sidecar.json exists');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
