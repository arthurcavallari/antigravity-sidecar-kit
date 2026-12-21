import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readJsonSafe, writeJsonNoBom } from '../lib/config.mjs';
import {
  configureRepoGitHooks,
  isRealDirectory,
  removeLinkOrDir,
  resolvePermanentLinkSource,
  runSidecarSetup,
} from '../lib/setup.mjs';
import vm from 'node:vm';
import {
  FALLBACK_PRELOAD_JS,
  createAgyCssHandler,
  createAssetHandler,
  createShellClientHandler,
  createShellCssHandler,
} from '../lib/server.mjs';
import { sanitizeSidecarName, scaffoldSidecarProject } from '../lib/scaffolder.mjs';

describe('antigravity-sidecar-kit/setup, /server, and CLI scaffolder', () => {
  it('sanitizeSidecarName strips prefixes and stays fast on long runs of hyphens', () => {
    assert.equal(sanitizeSidecarName('antigravity-sidecar-my-tool'), 'my-tool');
    assert.equal(sanitizeSidecarName('antigravity-my-tool'), 'my-tool');
    assert.equal(sanitizeSidecarName('agy-my_tool--'), 'my_tool');
    const started = process.hrtime.bigint();
    assert.equal(sanitizeSidecarName(`${'-'.repeat(200_000)}a`), 'a');
    assert.ok(Number(process.hrtime.bigint() - started) / 1e6 < 200, 'sanitizing took too long');
  });
  it('removeLinkOrDir deletes read-only files, as in a git clone, without following links', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-remove-test-'));
    try {
      const outside = join(dir, 'outside');
      mkdirSync(outside);
      const outsideFile = join(outside, 'keep.txt');
      writeFileSync(outsideFile, 'keep');
      chmodSync(outsideFile, 0o444);
      writeFileSync(join(outside, 'writable.txt'), 'keep');

      const clone = join(dir, 'clone');
      const pack = join(clone, '.git', 'objects', 'pack');
      mkdirSync(pack, { recursive: true });
      for (const f of ['pack-1.idx', 'pack-1.pack']) {
        writeFileSync(join(pack, f), 'x');
        chmodSync(join(pack, f), 0o444);
      }
      symlinkSync(outside, join(clone, 'linked'), 'junction');

      assert.equal(removeLinkOrDir(clone), true);
      assert.equal(existsSync(clone), false);
      assert.equal(readFileSync(outsideFile, 'utf8'), 'keep', 'a linked folder is never entered');
      assert.equal(readFileSync(join(outside, 'writable.txt'), 'utf8'), 'keep', 'files behind a link are never deleted');
      assert.equal(statSync(outsideFile).mode & 0o200, 0, 'files behind a link stay read-only');

      const lone = join(dir, 'lone.txt');
      writeFileSync(lone, 'x');
      chmodSync(lone, 0o444);
      assert.equal(removeLinkOrDir(lone), true);
      assert.equal(existsSync(lone), false);
      assert.equal(removeLinkOrDir(lone), false);
    } finally {
      // So that cleanup works even when removeLinkOrDir is broken
      for (const f of ['outside/keep.txt', 'clone/.git/objects/pack/pack-1.idx', 'clone/.git/objects/pack/pack-1.pack', 'lone.txt']) {
        try { chmodSync(join(dir, f), 0o666); } catch {}
      }
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it('resolvePermanentLinkSource copies out of _npx and guarantees node_modules/antigravity-sidecar-kit in both nested and hoisted layouts', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-npx-test-'));
    try {
      const packagesDir = join(dir, 'packages');

      // Case 1: Hoisted _npx layout (no nested node_modules inside repoRoot)
      const hoistedRepo = join(dir, '_npx', 'hash123', 'node_modules', 'antigravity-demo');
      mkdirSync(join(hoistedRepo, '.git'), { recursive: true });
      writeJsonNoBom(join(hoistedRepo, 'package.json'), {
        name: 'antigravity-demo',
        version: '1.2.3',
      });
      writeFileSync(join(hoistedRepo, 'server.mjs'), '// server', 'utf8');
      writeFileSync(join(hoistedRepo, '.git', 'HEAD'), 'ref: refs/heads/main', 'utf8');

      const copiedHoisted = resolvePermanentLinkSource(hoistedRepo, {
        sidecarId: 'demo',
        packagesDir,
      });
      assert.ok(copiedHoisted.endsWith('demo@1.2.3'));
      assert.equal(existsSync(join(copiedHoisted, '.git')), false);
      assert.equal(existsSync(join(copiedHoisted, 'server.mjs')), true);
      assert.equal(
        existsSync(join(copiedHoisted, 'node_modules', 'antigravity-sidecar-kit', 'package.json')),
        true,
        'Should inject KIT_ROOT into destDir/node_modules/antigravity-sidecar-kit when hoisted'
      );

      // Case 2: Nested node_modules with both antigravity-sidecar-kit and an extraneous package
      const nestedRepo = join(dir, '_npx', 'hash456', 'node_modules', 'antigravity-nested');
      mkdirSync(join(nestedRepo, 'node_modules', 'antigravity-sidecar-kit', 'lib'), { recursive: true });
      mkdirSync(join(nestedRepo, 'node_modules', 'other-bloat-pkg'), { recursive: true });
      writeJsonNoBom(join(nestedRepo, 'package.json'), {
        name: 'antigravity-nested',
        version: '2.0.0',
        dependencies: { 'antigravity-sidecar-kit': '^1.0.0', 'other-bloat-pkg': '^1.0.0' },
      });
      writeJsonNoBom(join(nestedRepo, 'node_modules', 'antigravity-sidecar-kit', 'package.json'), {
        name: 'antigravity-sidecar-kit',
        version: '1.0.0',
      });
      writeFileSync(join(nestedRepo, 'node_modules', 'other-bloat-pkg', 'index.js'), '', 'utf8');

      const warnings = [];
      const originalWarn = console.warn;
      console.warn = (msg) => warnings.push(String(msg));
      let copiedNested;
      try {
        copiedNested = resolvePermanentLinkSource(nestedRepo, {
          sidecarId: 'nested',
          packagesDir,
        });
      } finally {
        console.warn = originalWarn;
      }
      assert.equal(warnings.length, 1);
      assert.match(warnings[0], /missing at runtime: other-bloat-pkg$/);
      assert.equal(
        existsSync(join(copiedNested, 'node_modules', 'antigravity-sidecar-kit', 'package.json')),
        true
      );
      assert.equal(existsSync(join(copiedNested, 'node_modules', 'other-bloat-pkg')), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('runSidecarSetup links sidecar, preserves projectId on enable/uninstall, and scaffolds projects cleanly', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-setup-flow-'));
    try {
      const scaffoldDir = join(dir, 'my-custom-tool');
      const sc = scaffoldSidecarProject({ name: 'my-custom-tool', targetDir: scaffoldDir });
      assert.equal(sc.id, 'my-custom-tool');
      assert.equal(existsSync(join(scaffoldDir, 'sidecar.json')), true);
      assert.equal(existsSync(join(scaffoldDir, 'hub-manifest.json')), true);

      const globalSidecarsDir = join(dir, 'sidecars');
      const configJsonPath = join(dir, 'config.json');
      const packagesDir = join(dir, 'packages');
      // Keep the restart fallback away from the real ~/.gemini
      const rpcOptions = { lsAddress: '', csrfToken: '', sidecarDataRoot: join(dir, 'sidecar_data') };
      writeJsonNoBom(configJsonPath, {
        sidecars: {
          'my-custom-tool': {
            enabled: false,
            projectId: 'keep-this-project-id',
          },
        },
      });

      const setupRes = await runSidecarSetup({
        sidecarId: 'my-custom-tool',
        repoRoot: scaffoldDir,
        args: ['--skip-tests'],
        globalSidecarsDir,
        configJsonPath,
        packagesDir,
        rpcOptions,
        restartDelayMs: 0,
      });
      assert.equal(setupRes.uninstalled, false);
      assert.equal(existsSync(join(globalSidecarsDir, 'my-custom-tool', 'sidecar.json')), true);

      const cfgAfterSetup = readJsonSafe(configJsonPath, {});
      assert.equal(cfgAfterSetup.sidecars['my-custom-tool'].enabled, true);
      assert.equal(cfgAfterSetup.sidecars['my-custom-tool'].projectId, 'keep-this-project-id');

      // Leftover permanent copies from earlier npx installs are pruned on uninstall
      mkdirSync(join(packagesDir, 'my-custom-tool@0.9.0'), { recursive: true });
      mkdirSync(join(packagesDir, 'other-tool@1.0.0'), { recursive: true });

      const uninstRes = await runSidecarSetup({
        sidecarId: 'my-custom-tool',
        repoRoot: scaffoldDir,
        args: ['--uninstall'],
        globalSidecarsDir,
        configJsonPath,
        packagesDir,
        rpcOptions,
      });
      assert.equal(uninstRes.uninstalled, true);
      assert.equal(existsSync(join(globalSidecarsDir, 'my-custom-tool')), false);
      assert.equal(existsSync(join(packagesDir, 'my-custom-tool@0.9.0')), false);
      assert.equal(existsSync(join(packagesDir, 'other-tool@1.0.0')), true);
      assert.equal(existsSync(join(scaffoldDir, 'sidecar.json')), true);
      const cfgAfterUninst = readJsonSafe(configJsonPath, {});
      assert.equal(cfgAfterUninst.sidecars['my-custom-tool'].enabled, false);
      assert.equal(cfgAfterUninst.sidecars['my-custom-tool'].projectId, 'keep-this-project-id');

      // KIT-06: ManageSidecar(ENABLE) returning "project name already exists" must treat sidecar as registered without SIGTERMing PID
      const rpcCalls = [];
      let firstRestart = true;
      const reEnableRes = await runSidecarSetup({
        sidecarId: 'my-custom-tool',
        repoRoot: scaffoldDir,
        args: ['--skip-tests'],
        globalSidecarsDir,
        configJsonPath,
        packagesDir,
        restartDelayMs: 0,
        execFn: () => assert.fail('must not fall through to process kill when project name already exists'),
        rpcOptions: {
          lsAddress: '127.0.0.1:50500',
          csrfToken: 'tok-ls',
          sidecarDataRoot: join(dir, 'sidecar_data'),
          fetchFn: async (url, init) => {
            const method = url.split('/').pop();
            const body = JSON.parse(init.body || '{}');
            rpcCalls.push({ method, body });
            if (method === 'ManageSidecar' && body.action === 'SIDECAR_ACTION_RESTART' && firstRestart) {
              firstRestart = false;
              return { ok: false, status: 400, text: async () => JSON.stringify({ message: 'sidecar disabled' }) };
            }
            if (method === 'ManageSidecar' && body.action === 'SIDECAR_ACTION_ENABLE') {
              return { ok: false, status: 500, text: async () => JSON.stringify({ message: 'project name already exists' }) };
            }
            return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true }) };
          },
        },
      });
      assert.equal(reEnableRes.rpcRes.notified, true);
      assert.equal(reEnableRes.rpcRes.alreadyRegistered, true);
      assert.equal(rpcCalls.length, 3);
      assert.equal(rpcCalls[2].body.action, 'SIDECAR_ACTION_RESTART');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('runSidecarSetup refuses to replace an in-place checkout unless --force is passed', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-inplace-'));
    try {
      const globalSidecarsDir = join(dir, 'sidecars');
      const inPlace = join(globalSidecarsDir, 'foo');
      mkdirSync(join(inPlace, '.git'), { recursive: true });
      writeFileSync(join(inPlace, 'sidecar.json'), '{}', 'utf8');
      writeFileSync(join(inPlace, 'server.mjs'), '', 'utf8');
      writeFileSync(join(inPlace, 'UNCOMMITTED.txt'), 'precious', 'utf8');

      const npxRepo = join(dir, '_npx', 'abc', 'node_modules', 'antigravity-foo');
      mkdirSync(npxRepo, { recursive: true });
      writeJsonNoBom(join(npxRepo, 'package.json'), { name: 'antigravity-foo', version: '1.0.0' });
      writeFileSync(join(npxRepo, 'sidecar.json'), '{}', 'utf8');
      writeFileSync(join(npxRepo, 'server.mjs'), '', 'utf8');

      let hookRan = false;
      const common = {
        sidecarId: 'foo',
        globalSidecarsDir,
        configJsonPath: join(dir, 'config.json'),
        packagesDir: join(dir, 'packages'),
        rpcOptions: { lsAddress: '', csrfToken: '', sidecarDataRoot: join(dir, 'sidecar_data') },
        restartDelayMs: 0,
        onBeforeSetup: () => {
          hookRan = true;
        },
      };

      await assert.rejects(
        () => runSidecarSetup({ ...common, repoRoot: npxRepo, args: ['--skip-tests'] }),
        (err) => err.code === 'EINPLACECHECKOUT'
      );
      assert.equal(hookRan, false, 'nothing should run before the refusal');
      assert.equal(existsSync(join(dir, 'packages')), false, 'no npx copy before the refusal');
      assert.equal(readFileSync(join(inPlace, 'UNCOMMITTED.txt'), 'utf8'), 'precious');
      assert.equal(existsSync(join(inPlace, '.git')), true);

      // Running setup from inside the in-place checkout keeps it as-is
      const inside = await runSidecarSetup({ ...common, repoRoot: inPlace, args: ['--skip-tests'] });
      assert.equal(inside.uninstalled, false);
      assert.equal(isRealDirectory(inPlace), true);
      assert.equal(existsSync(join(inPlace, 'UNCOMMITTED.txt')), true);

      // Uninstalling from elsewhere does not delete it either
      await runSidecarSetup({ ...common, repoRoot: npxRepo, args: ['--uninstall'] });
      assert.equal(existsSync(join(inPlace, 'UNCOMMITTED.txt')), true);

      // --force replaces it with a link to the permanent copy
      const forced = await runSidecarSetup({ ...common, repoRoot: npxRepo, args: ['--skip-tests', '--force'] });
      assert.equal(isRealDirectory(inPlace), false);
      assert.equal(realpathSync(inPlace), forced.linkedTo);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('runSidecarSetup skips default SIDECAR_DATA_ROOT process kills when sandboxed unless sidecarDataRoot is explicit', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-sandbox-kill-guard-'));
    try {
      const repoDir = join(dir, 'repo');
      mkdirSync(repoDir, { recursive: true });
      writeFileSync(join(repoDir, 'sidecar.json'), '{}', 'utf8');
      writeFileSync(join(repoDir, 'server.mjs'), '', 'utf8');

      const fakeAppData = join(dir, 'fake-appdata');
      const defaultSidecarRuntimeDir = join(fakeAppData, 'sidecar_data', 'sandbox-victim', 'data');
      mkdirSync(defaultSidecarRuntimeDir, { recursive: true });
      writeJsonNoBom(join(defaultSidecarRuntimeDir, 'runtime.json'), {
        pid: 99999,
        port: 54321,
        webPort: 54321,
        lsAddress: '127.0.0.1:59999',
        csrfToken: 'live-ls-token',
      });

      const fakeEnv = { ...process.env, ANTIGRAVITY_APP_DATA_DIR: fakeAppData };
      const execCalls = [];
      const killCalls = [];
      const spyExec = (file, fileArgs = []) => {
        execCalls.push({ file, args: fileArgs });
        const joined = `${file} ${fileArgs.join(' ')}`;
        if (/54321/.test(joined)) return '99999\n';
        return '';
      };
      const spyKill = (pid, sig) => {
        killCalls.push({ pid, sig });
      };

      // 1. Sandboxed globalSidecarsDir + configJsonPath with no sidecarDataRoot must never probe/kill live PID
      const sandboxRes = await runSidecarSetup({
        sidecarId: 'sandbox-victim',
        repoRoot: repoDir,
        args: ['--skip-tests'],
        globalSidecarsDir: join(dir, 'sidecars'),
        configJsonPath: join(dir, 'config.json'),
        packagesDir: join(dir, 'packages'),
        rpcOptions: { lsAddress: '', csrfToken: '', env: fakeEnv, killFn: spyKill },
        execFn: spyExec,
        restartDelayMs: 0,
      });
      assert.equal(sandboxRes.rpcRes.notified, false);
      assert.equal(
        execCalls.some(({ file, args }) => /taskkill|lsof|\bkill\b|powershell/i.test(`${file} ${args.join(' ')}`)),
        false,
        `expected zero process-probe/kill execFn calls in sandbox, got: ${JSON.stringify(execCalls)}`
      );
      assert.deepEqual(execCalls, []);
      assert.deepEqual(killCalls, []);

      // Also verify notifyManageSidecar isolates sidecarDataRoot when lsAddress/csrfToken are omitted in sandbox
      const implicitRpcRes = await runSidecarSetup({
        sidecarId: 'sandbox-victim',
        repoRoot: repoDir,
        args: ['--skip-tests'],
        globalSidecarsDir: join(dir, 'sidecars'),
        configJsonPath: join(dir, 'config.json'),
        packagesDir: join(dir, 'packages'),
        rpcOptions: {
          env: { ...fakeEnv, ANTIGRAVITY_LS_ADDRESS: '', ANTIGRAVITY_CSRF_TOKEN: '' },
          killFn: spyKill,
          fetchFn: async () => assert.fail('sandboxed setup must not contact cached LS from default SIDECAR_DATA_ROOT'),
        },
        execFn: spyExec,
        restartDelayMs: 0,
      });
      assert.equal(implicitRpcRes.rpcRes.notified, false);
      assert.deepEqual(execCalls, []);
      assert.deepEqual(killCalls, []);

      // 2. Passing an explicit rpcOptions.sidecarDataRoot still invokes process restart against that explicit root
      const explicitRoot = join(dir, 'explicit-sidecar-data');
      mkdirSync(join(explicitRoot, 'sandbox-victim', 'data'), { recursive: true });
      writeJsonNoBom(join(explicitRoot, 'sandbox-victim', 'data', 'runtime.json'), {
        pid: 99999,
        port: 54321,
        webPort: 54321,
      });

      const explicitRes = await runSidecarSetup({
        sidecarId: 'sandbox-victim',
        repoRoot: repoDir,
        args: ['--skip-tests'],
        globalSidecarsDir: join(dir, 'sidecars'),
        configJsonPath: join(dir, 'config.json'),
        packagesDir: join(dir, 'packages'),
        rpcOptions: {
          lsAddress: '',
          csrfToken: '',
          sidecarDataRoot: explicitRoot,
          env: fakeEnv,
          killFn: spyKill,
        },
        execFn: spyExec,
        restartDelayMs: 0,
      });
      assert.equal(explicitRes.rpcRes.notified, true);
      assert.equal(explicitRes.rpcRes.viaProcessRestart, 'pid:99999');
      assert.ok(execCalls.length > 0, 'expected port probe against explicit sidecarDataRoot');
      assert.deepEqual(killCalls, [{ pid: 99999, sig: 'SIGTERM' }]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('regression (I3): sandboxed runSidecarSetup makes 0 HTTP requests to ambient process.env.ANTIGRAVITY_LS_ADDRESS / ANTIGRAVITY_CSRF_TOKEN when rpcOptions is omitted', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-sandbox-ambient-ls-'));
    const prevLsAddr = process.env.ANTIGRAVITY_LS_ADDRESS;
    const prevCsrf = process.env.ANTIGRAVITY_CSRF_TOKEN;
    const requests = [];
    const dummyLs = createHttpServer((req, res) => {
      requests.push({ method: req.method, url: req.url });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    await new Promise((resolve) => dummyLs.listen(0, '127.0.0.1', resolve));

    try {
      const { port } = dummyLs.address();
      process.env.ANTIGRAVITY_LS_ADDRESS = `127.0.0.1:${port}`;
      process.env.ANTIGRAVITY_CSRF_TOKEN = 'ambient-live-csrf-token';

      const repoDir = join(dir, 'repo');
      mkdirSync(repoDir, { recursive: true });
      writeFileSync(join(repoDir, 'sidecar.json'), '{}', 'utf8');
      writeFileSync(join(repoDir, 'server.mjs'), '', 'utf8');

      const globalSidecarsDir = join(dir, 'sidecars');
      const configJsonPath = join(dir, 'config.json');
      const packagesDir = join(dir, 'packages');

      const installRes = await runSidecarSetup({
        sidecarId: 'ambient-ls-guard',
        repoRoot: repoDir,
        args: ['--skip-tests'],
        globalSidecarsDir,
        configJsonPath,
        packagesDir,
        restartDelayMs: 0,
      });
      assert.equal(installRes.uninstalled, false);
      assert.equal(installRes.rpcRes.notified, false);
      assert.equal(requests.length, 0, 'sandboxed install must make 0 HTTP requests to ambient LS');

      const uninstallRes = await runSidecarSetup({
        sidecarId: 'ambient-ls-guard',
        repoRoot: repoDir,
        args: ['--uninstall'],
        globalSidecarsDir,
        configJsonPath,
        packagesDir,
      });
      assert.equal(uninstallRes.uninstalled, true);
      assert.equal(requests.length, 0, 'sandboxed uninstall must make 0 HTTP requests to ambient LS');

      // Explicit rpcOptions.lsAddress + csrfToken still notifies the target server
      const explicitRes = await runSidecarSetup({
        sidecarId: 'ambient-ls-guard',
        repoRoot: repoDir,
        args: ['--skip-tests'],
        globalSidecarsDir,
        configJsonPath,
        packagesDir,
        rpcOptions: {
          lsAddress: `127.0.0.1:${port}`,
          csrfToken: 'ambient-live-csrf-token',
        },
        restartDelayMs: 0,
      });
      assert.equal(explicitRes.rpcRes.notified, true);
      assert.ok(requests.length >= 1, 'explicit rpcOptions must contact configured LS');
    } finally {
      if (prevLsAddr === undefined) delete process.env.ANTIGRAVITY_LS_ADDRESS;
      else process.env.ANTIGRAVITY_LS_ADDRESS = prevLsAddr;
      if (prevCsrf === undefined) delete process.env.ANTIGRAVITY_CSRF_TOKEN;
      else process.env.ANTIGRAVITY_CSRF_TOKEN = prevCsrf;
      await new Promise((resolve) => dummyLs.close(resolve));
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('createAssetHandler injects UI token into local HTML asset links and createAgyCssHandler serves CSS', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-server-test-'));
    try {
      writeFileSync(
        join(dir, 'index.html'),
        '<link rel="stylesheet" href="/styles.css"><script src="/app.js"></script>' +
          '<script src="//cdn.example.com/lib.js"></script><a href="/docs#intro">docs</a>' +
          '<a href="https://example.com/x">ext</a><img data-src="/lazy.png">',
        'utf8'
      );
      const handler = createAssetHandler(dir, 'index.html', 'text/html; charset=utf-8', {
        uiToken: 'sec-123',
        bootTs: 999,
      });
      const res = handler();
      assert.equal(res.contentType, 'text/html; charset=utf-8');
      assert.match(res.body, /href="\/styles\.css\?token=sec-123&v=999"/);
      assert.match(res.body, /src="\/app\.js\?token=sec-123&v=999"/);
      // The token must never reach another origin
      assert.match(res.body, /src="\/\/cdn\.example\.com\/lib\.js"/);
      assert.match(res.body, /href="https:\/\/example\.com\/x"/);
      // Query goes before the fragment so the token is actually sent
      assert.match(res.body, /href="\/docs\?token=sec-123&v=999#intro"/);
      assert.match(res.body, /data-src="\/lazy\.png"/);

      const cssHandler = createAgyCssHandler({ lsAddress: '' });
      const cssRes = await cssHandler();
      assert.equal(cssRes.contentType, 'text/css; charset=utf-8');

      // Conversation ID injection + AGY shell handlers
      const convRes = handler({ conversationId: 'conv-xyz' });
      assert.match(convRes.body, /href="\/styles\.css\?token=sec-123&v=999&conversationId=conv-xyz"/);

      const shellRes = createShellCssHandler()();
      assert.equal(shellRes.contentType, 'text/css; charset=utf-8');
      assert.match(shellRes.body, /--agy-ink-soft/);
      assert.match(shellRes.body, /@media \(forced-colors: active\)/);

      const clientRes = createShellClientHandler()();
      assert.equal(clientRes.contentType, 'text/javascript; charset=utf-8');
      assert.match(clientRes.body, /agy\.theme\.v1/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('createAssetHandler blocks symlink escapes, hardlinks, and traversal outside uiDir', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-asset-sec-'));
    try {
      const uiDir = join(dir, 'ui');
      mkdirSync(uiDir, { recursive: true });
      const outsidePath = join(dir, 'outside.js');
      writeFileSync(outsidePath, 'secret()', 'utf8');
      writeFileSync(join(uiDir, 'ok.js'), 'ok()', 'utf8');

      const handlers = createAssetHandler(uiDir, {
        '/escape.js': ['../outside.js', 'text/javascript'],
        '/ok.js': ['ok.js', 'text/javascript'],
      });
      const resEscape = handlers['/escape.js']();
      assert.equal(resEscape.status, 403);

      const resOk = handlers['/ok.js']();
      assert.equal(resOk.status, 200);

      // Hardlink check (nlink > 1)
      const hardlinkPath = join(uiDir, 'hardlink.js');
      linkSync(outsidePath, hardlinkPath);
      const hardlinkHandler = createAssetHandler(uiDir, 'hardlink.js', 'text/javascript');
      assert.equal(hardlinkHandler().status, 403);

      // Symlink check (when OS allows creating file symlinks)
      const symlinkPath = join(uiDir, 'symlink.js');
      let symlinkCreated = false;
      try {
        symlinkSync(outsidePath, symlinkPath);
        symlinkCreated = true;
      } catch {
        // Unprivileged Windows without Developer Mode may disallow file symlinks
      }
      if (symlinkCreated) {
        const symlinkHandler = createAssetHandler(uiDir, 'symlink.js', 'text/javascript');
        assert.equal(symlinkHandler().status, 403);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('setupSidecarServer wires asset routes, shell/ui routes, StateSync, and forwards server options (F-08, XREPO-02)', async () => {
    const srvMod = await import('../lib/server.mjs');
    assert.equal(typeof srvMod.setupSidecarServer, 'function');
    const dir = mkdtempSync(join(tmpdir(), 'kit-turnkey-'));
    try {
      writeFileSync(join(dir, 'index.html'), '<html><body>ok</body></html>', 'utf8');
      const pages = new Map();
      const apis = new Map();
      const fakeApp = {
        page(p, h) { pages.set(p, h); },
        api(p, h) { apis.set(p, h); },
      };
      const { app, sync } = srvMod.setupSidecarServer(fakeApp, {
        uiDir: dir,
        corsOrigins: ['http://127.0.0.1'],
        host: '127.0.0.1',
        bodyLimitBytes: 65536,
        stateSyncOptions: { sidecarId: 'turnkey-test', dataRoot: dir },
      });
      assert.equal(app, fakeApp);
      assert.deepEqual(app.corsOrigins, ['http://127.0.0.1']);
      assert.equal(app.host, '127.0.0.1');
      assert.equal(app.bodyLimitBytes, 65536);
      assert.equal(pages.has('/'), true);
      assert.equal(pages.has('/ui.html'), true);
      assert.equal(pages.has('/agy.css'), true);
      assert.equal(pages.has('/compiled_tailwind.css'), true);
      assert.equal(pages.has('/shell.css'), true);
      assert.equal(pages.has('/shell.js'), true);
      assert.equal(pages.has('/ui.css'), true);
      assert.equal(pages.has('/ui.js'), true);
      assert.equal(apis.has('/api/events'), true);
      assert.equal(apis.has('/api/mutate'), true);
      sync?.dispose?.();

      // ASK-06: enableUiRoutes: false, uiModules, and enableStateSync: true/false forwarding
      const pages2 = new Map();
      const apis2 = new Map();
      const fakeApp2 = {
        page(p, h) { pages2.set(p, h); },
        api(p, h) { apis2.set(p, h); },
      };
      const res2 = srvMod.setupSidecarServer(fakeApp2, {
        uiDir: dir,
        enableUiRoutes: false,
        enableStateSync: true,
        stateSyncOptions: { sidecarId: 'turnkey-2', dataRoot: dir },
      });
      assert.equal(pages2.has('/ui.css'), false, 'enableUiRoutes: false must skip /ui.css');
      assert.equal(apis2.has('/api/mutate'), true, 'enableStateSync: true must register /api/mutate');
      res2.sync?.dispose?.();

      const pages3 = new Map();
      const apis3 = new Map();
      const fakeApp3 = {
        page(p, h) { pages3.set(p, h); },
        api(p, h) { apis3.set(p, h); },
      };
      srvMod.setupSidecarServer(fakeApp3, {
        uiDir: dir,
        uiModules: ['controls'],
        enableStateSync: false,
        stateSyncOptions: { sidecarId: 'turnkey-3', dataRoot: dir },
      });
      assert.equal(pages3.has('/ui.css'), true);
      const controlsOnlyCss = pages3.get('/ui.css')().body;
      assert.equal(controlsOnlyCss.includes('.agy-btn'), true);
      assert.equal(controlsOnlyCss.includes('.agy-tab-strip'), false, 'uiModules subset must be respected');
      assert.equal(apis3.has('/api/mutate'), false, 'enableStateSync: false must skip StateSync routes');

      // ASK-12: createAssetHandler injects token into single-quoted src/href and URLs with existing query strings
      writeFileSync(
        join(dir, 'quotes.html'),
        `<html><head><link rel="stylesheet" href="/agy.css?v=1"><script src='/shell.js#init'></script></head></html>`,
        'utf8'
      );
      const quoteHandler = srvMod.createAssetHandler(dir, 'quotes.html', 'text/html', {
        uiToken: 'tok-q12',
        bootTs: 99,
      });
      const renderedHtml = quoteHandler().body;
      assert.match(renderedHtml, /href="\/agy\.css\?v=1&token=tok-q12&v=99"/);
      assert.match(renderedHtml, /src='\/shell\.js\?token=tok-q12&v=99#init'/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('StandaloneSidecarApp & createSidecarApp boot without host env vars, enforce GET+POST API token/origin/body limits, and run async agentapi routes', async () => {
    const srvMod = await import('../lib/server.mjs');
    assert.equal(typeof srvMod.StandaloneSidecarApp, 'function');
    assert.equal(typeof srvMod.createSidecarApp, 'function');

    const savedEnv = {
      ls: process.env.ANTIGRAVITY_LS_ADDRESS,
      csrf: process.env.ANTIGRAVITY_CSRF_TOKEN,
      port: process.env.ANTIGRAVITY_SIDECAR_WEB_PORT,
      tok: process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN,
    };
    delete process.env.ANTIGRAVITY_LS_ADDRESS;
    delete process.env.ANTIGRAVITY_CSRF_TOKEN;
    delete process.env.ANTIGRAVITY_SIDECAR_WEB_PORT;
    delete process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN;

    const dir = mkdtempSync(join(tmpdir(), 'kit-standalone-app-'));
    const agentCalls = [];
    let app;
    let sync;
    try {
      writeFileSync(
        join(dir, 'index.html'),
        '<!doctype html><html><head><script src="/preload.js"></script><link rel="stylesheet" href="/ui.css"></head><body>hello</body></html>',
        'utf8'
      );

      app = srvMod.createSidecarApp({
        port: 0,
        uiToken: 'standalone-secret',
        bodyLimitBytes: 256,
        projectId: 'proj-test',
        conversationId: 'conv-default',
        workspace: 'file:///workspace/demo',
        agentApiFn: async (args, opts) => {
          agentCalls.push({ args, opts });
          if (args[0] === 'get-conversation-metadata' && args[1] === 'fail-conv') {
            return { error: 'upstream agentapi error' };
          }
          return { ok: true, echoedArgs: args, projectId: opts?.projectId };
        },
      });
      assert.equal(app instanceof srvMod.StandaloneSidecarApp, true);
      assert.deepEqual(app.config, {
        projectId: 'proj-test',
        conversationId: 'conv-default',
        workspace: 'file:///workspace/demo',
      });

      const setupRes = srvMod.setupSidecarServer(app, {
        uiDir: dir,
        uiToken: 'standalone-secret',
        stateSyncOptions: {
          sidecarId: 'standalone-demo',
          dataRoot: dir,
          initialState: { ready: true },
        },
      });
      sync = setupRes.sync;

      app.api(
        '/api/secret-data',
        async (data, ctx) => {
          const storeCtx = srvMod.getCurrentRequestContext();
          return {
            seenData: data,
            hasTokenProp: Object.prototype.hasOwnProperty.call(data, 'token'),
            protoPolluted: Object.prototype.hasOwnProperty.call(data, 'polluted'),
            ctxMatched: Boolean(ctx?.req && storeCtx === ctx),
          };
        },
        'GET'
      );

      app.api(
        '/api/echo-post',
        async (data, ctx) => ({
          data,
          queryTag: ctx?.query?.tag || null,
        }),
        'POST'
      );

      const server = await app.run();
      const port = server.address().port;
      assert.ok(port > 0);
      assert.equal(app.port, port);
      const base = `http://127.0.0.1:${port}`;

      // server_info.json must capture app.uiToken even when env var is unset
      const srvInfo = JSON.parse(readFileSync(join(dir, 'standalone-demo', 'server_info.json'), 'utf8'));
      assert.equal(srvInfo.port, port);
      assert.equal(srvInfo.token, 'standalone-secret');

      // 1. Health & preload.js require no token, support HEAD, reject non-loopback Origin
      const healthRes = await fetch(`${base}/_sidecar/health`);
      assert.equal(healthRes.status, 200);
      const healthJson = await healthRes.json();
      assert.equal(healthJson.status, 'ok');
      assert.equal(healthJson.pid, process.pid);

      const headHealth = await fetch(`${base}/_sidecar/health`, { method: 'HEAD' });
      assert.equal(headHealth.status, 200);
      assert.equal(await headHealth.text(), '');

      const preloadRes = await fetch(`${base}/preload.js`);
      assert.equal(preloadRes.status, 200);
      assert.match(preloadRes.headers.get('content-type') || '', /javascript/);
      const preloadText = await preloadRes.text();
      assert.ok(preloadText.length > 0);

      // KIT-08: resolvePreloadJs honors ANTIGRAVITY_PATH and FALLBACK_PRELOAD_JS wires UI/workspace/key postMessage
      const fakeAgy = join(dir, 'custom-agy-install');
      mkdirSync(join(fakeAgy, 'lib', 'node_modules', 'sidecar_sdk'), { recursive: true });
      writeFileSync(join(fakeAgy, 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'), '/* AGY_PATH_HIT */\n', 'utf8');
      assert.match(srvMod.resolvePreloadJs({ ANTIGRAVITY_PATH: fakeAgy, USERPROFILE: dir, HOME: dir }), /AGY_PATH_HIT/);
      assert.match(srvMod.FALLBACK_PRELOAD_JS, /toggle-conversation/);
      assert.match(srvMod.FALLBACK_PRELOAD_JS, /add-artifact-comment/);
      assert.match(srvMod.FALLBACK_PRELOAD_JS, /sidecar-key-event/);
      assert.match(srvMod.FALLBACK_PRELOAD_JS, /workspace-change/);

      const evilPageRes = await fetch(`${base}/`, { headers: { Origin: 'https://evil.example' } });
      assert.equal(evilPageRes.status, 403);

      // 2. Page route serves HTML with injected token and supports HEAD
      const pageRes = await fetch(`${base}/`);
      assert.equal(pageRes.status, 200);
      const pageHtml = await pageRes.text();
      assert.match(pageHtml, /token=standalone-secret/);

      const headPageRes = await fetch(`${base}/`, { method: 'HEAD' });
      assert.equal(headPageRes.status, 200);
      assert.equal(await headPageRes.text(), '');

      // 3. GET API route MUST enforce token auth (closing host sidecar_sdk GET bypass)
      const unauthGet = await fetch(`${base}/api/secret-data?filter=active`);
      assert.equal(unauthGet.status, 401);

      const wrongGet = await fetch(`${base}/api/secret-data?token=wrong-token`);
      assert.equal(wrongGet.status, 401);

      const evilGet = await fetch(`${base}/api/secret-data`, {
        headers: { 'X-Sidecar-Token': 'standalone-secret', Origin: 'https://evil.example' },
      });
      assert.equal(evilGet.status, 403);

      const authGet = await fetch(`${base}/api/secret-data?filter=active&token=standalone-secret`);
      assert.equal(authGet.status, 200);
      const authGetBody = await authGet.json();
      assert.deepEqual(authGetBody, {
        seenData: { filter: 'active' },
        hasTokenProp: false,
        protoPolluted: false,
        ctxMatched: true,
      });

      // 4. Method not allowed, invalid JSON, prototype pollution stripping, and 413 body limit
      const wrongMethod = await fetch(`${base}/api/secret-data`, {
        method: 'DELETE',
        headers: { 'X-Sidecar-Token': 'standalone-secret' },
      });
      assert.equal(wrongMethod.status, 405);
      assert.equal(wrongMethod.headers.get('allow'), 'GET');

      const badJson = await fetch(`${base}/api/echo-post`, {
        method: 'POST',
        headers: { 'X-Sidecar-Token': 'standalone-secret', 'Content-Type': 'application/json' },
        body: '{"broken":',
      });
      assert.equal(badJson.status, 400);

      const tooLarge = await fetch(`${base}/api/echo-post`, {
        method: 'POST',
        headers: { 'X-Sidecar-Token': 'standalone-secret', 'Content-Type': 'application/json' },
        body: JSON.stringify({ pad: 'x'.repeat(600) }),
      });
      assert.equal(tooLarge.status, 413);

      const okPost = await fetch(`${base}/api/echo-post?tag=q1`, {
        method: 'POST',
        headers: { 'X-Sidecar-Token': 'standalone-secret', 'Content-Type': 'application/json' },
        body: '{"keep":1,"__proto__":{"polluted":true}}',
      });
      assert.equal(okPost.status, 200);
      const okPostBody = await okPost.json();
      assert.deepEqual(okPostBody, { data: { tag: 'q1', keep: 1 }, queryTag: 'q1' });
      assert.equal(({}).polluted, undefined);

      // 5. Built-in /_sidecar/* async agentapi routes + validation + flag injection guard
      const unauthSend = await fetch(`${base}/_sidecar/send-message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: 'c1', message: 'hi' }),
      });
      assert.equal(unauthSend.status, 401);

      const flagInjectSend = await fetch(`${base}/_sidecar/send-message`, {
        method: 'POST',
        headers: { 'X-Sidecar-Token': 'standalone-secret', 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: '--help', message: 'hi' }),
      });
      assert.equal(flagInjectSend.status, 400);

      const dashMsgSend = await fetch(`${base}/_sidecar/send-message`, {
        method: 'POST',
        headers: { 'X-Sidecar-Token': 'standalone-secret', 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: 'conv-123', message: '-leading-dash', title: 'Alert' }),
      });
      assert.equal(dashMsgSend.status, 200);
      assert.deepEqual(agentCalls.at(-1).args, ['send-message', '--title', 'Alert', '--', 'conv-123', '-leading-dash']);
      assert.equal(agentCalls.at(-1).opts.projectId, 'proj-test');

      const flagInjectModel = await fetch(`${base}/_sidecar/new-conversation`, {
        method: 'POST',
        headers: { 'X-Sidecar-Token': 'standalone-secret', 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'hello', model: '--exec=evil' }),
      });
      assert.equal(flagInjectModel.status, 400);

      const okNewConv = await fetch(`${base}/_sidecar/new-conversation`, {
        method: 'POST',
        headers: { 'X-Sidecar-Token': 'standalone-secret', 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: '-start-dash', model: 'pro' }),
      });
      assert.equal(okNewConv.status, 200);
      assert.deepEqual(agentCalls.at(-1).args, ['new-conversation', '--model', 'pro', '--', '-start-dash']);

      const failMeta = await fetch(`${base}/_sidecar/get-conversation-metadata`, {
        method: 'POST',
        headers: { 'X-Sidecar-Token': 'standalone-secret', 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: 'fail-conv' }),
      });
      assert.equal(failMeta.status, 502);

      // 6. SSE /api/events enforces app.uiToken and app.close() terminates open streams cleanly
      const unauthSse = await fetch(`${base}/api/events`);
      assert.equal(unauthSse.status, 401);

      const sseAbort = new AbortController();
      const authSse = await fetch(`${base}/api/events?token=standalone-secret`, { signal: sseAbort.signal });
      assert.equal(authSse.status, 200);

      // 7. OPTIONS preflight echoes verified loopback origin; blocks non-loopback and literal 'null' origin; run() is idempotent
      assert.equal(await app.run(), server);
      const okOptions = await fetch(`${base}/api/echo-post`, {
        method: 'OPTIONS',
        headers: { Origin: 'http://127.0.0.1:3000' },
      });
      assert.equal(okOptions.status, 204);
      assert.equal(okOptions.headers.get('access-control-allow-origin'), 'http://127.0.0.1:3000');

      const nullOriginRes = await fetch(`${base}/api/secret-data`, {
        headers: { 'X-Sidecar-Token': 'standalone-secret', Origin: 'null' },
      });
      assert.equal(nullOriginRes.status, 403);

      await app.close();
      sseAbort.abort();
      app = null;
    } finally {
      sync?.dispose?.();
      if (app) await app.close();
      if (savedEnv.ls !== undefined) process.env.ANTIGRAVITY_LS_ADDRESS = savedEnv.ls;
      if (savedEnv.csrf !== undefined) process.env.ANTIGRAVITY_CSRF_TOKEN = savedEnv.csrf;
      if (savedEnv.port !== undefined) process.env.ANTIGRAVITY_SIDECAR_WEB_PORT = savedEnv.port;
      if (savedEnv.tok !== undefined) process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN = savedEnv.tok;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('FALLBACK_PRELOAD_JS exposes window.sidecar.auth.requestCredentialRefresh() and 2.34.0 window.sidecar.ui.newConversation()', () => {
    const posted = [];
    const parentWin = { postMessage: (msg, origin) => posted.push({ msg, origin }) };
    const win = {
      location: { search: '?token=t1&conversationId=c1' },
      parent: parentWin,
      addEventListener() {},
    };
    vm.runInNewContext(FALLBACK_PRELOAD_JS, {
      window: win,
      location: win.location,
      URLSearchParams,
      Headers,
      fetch: async () => ({ ok: true, json: async () => ({}) }),
      Promise,
    });
    assert.equal(typeof win.sidecar?.auth?.requestCredentialRefresh, 'function');
    assert.equal(typeof win.sidecar?.ui?.newConversation, 'function');
    win.sidecar.auth.requestCredentialRefresh();
    win.sidecar.ui.newConversation();
    win.sidecar.ui.toggleAuxPane({
      tabType: 'fileView',
      uri: 'file:///a.js',
      targetConversationId: 'c1',
      keepOpen: true,
      background: true,
    });
    assert.deepEqual(JSON.parse(JSON.stringify(posted)), [
      { msg: { type: 'request-credential-refresh' }, origin: '*' },
      { msg: { type: 'new-conversation' }, origin: '*' },
      {
        msg: {
          type: 'toggle-aux-pane',
          payload: {
            tabType: 'fileView',
            uri: 'file:///a.js',
            targetConversationId: 'c1',
            keepOpen: true,
            background: true,
          },
        },
        origin: '*',
      },
    ]);
  });

  it('runSidecarSetup --copy installs an isolated Hangar package snapshot so runtime sidecar.json mutations never dirty the git checkout', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-setup-copy-mode-'));
    try {
      const repoDir = join(dir, 'repo');
      const sc = scaffoldSidecarProject({ name: 'snap-tool', targetDir: repoDir });
      assert.equal(sc.id, 'snap-tool');

      const pkgPath = join(repoDir, 'package.json');
      const pkg = readJsonSafe(pkgPath);
      assert.equal(pkg.scripts['setup:copy'], 'node setup.mjs --copy');
      pkg.version = '1.2.0';
      writeJsonNoBom(pkgPath, pkg);

      // Populate dev-only directories and a junctioned node_modules/antigravity-sidecar-kit (file:.. simulation)
      mkdirSync(join(repoDir, '.git'), { recursive: true });
      writeFileSync(join(repoDir, '.git', 'HEAD'), 'ref: refs/heads/main\n', 'utf8');
      mkdirSync(join(repoDir, '.superpowers', 'sdd'), { recursive: true });
      writeFileSync(join(repoDir, '.superpowers', 'sdd', 'progress.md'), '# scratch\n', 'utf8');
      mkdirSync(join(repoDir, '.idea'), { recursive: true });
      writeFileSync(join(repoDir, '.idea', 'workspace.xml'), '<project/>', 'utf8');

      const fakeExternalKit = join(dir, 'fake-kit-target');
      mkdirSync(fakeExternalKit, { recursive: true });
      writeJsonNoBom(join(fakeExternalKit, 'package.json'), { name: 'antigravity-sidecar-kit', version: '0.0.1' });
      mkdirSync(join(repoDir, 'node_modules'), { recursive: true });
      symlinkSync(
        fakeExternalKit,
        join(repoDir, 'node_modules', 'antigravity-sidecar-kit'),
        process.platform === 'win32' ? 'junction' : 'dir'
      );

      const globalSidecarsDir = join(dir, 'sidecars');
      const configJsonPath = join(dir, 'config.json');
      const packagesDir = join(dir, 'packages');

      // 1. Default install from local checkout links directly to repoDir
      const linkRes = await runSidecarSetup({
        sidecarId: 'snap-tool',
        repoRoot: repoDir,
        args: ['--skip-tests'],
        globalSidecarsDir,
        configJsonPath,
        packagesDir,
        restartDelayMs: 0,
      });
      assert.equal(linkRes.installMode, 'link');
      assert.equal(linkRes.linkedTo, realpathSync(repoDir));

      // 2. --copy snapshots into packages/snap-tool@1.2.0 and repoints sidecars/snap-tool there
      const copyRes = await runSidecarSetup({
        sidecarId: 'snap-tool',
        repoRoot: repoDir,
        args: ['--copy', '--skip-tests'],
        globalSidecarsDir,
        configJsonPath,
        packagesDir,
        restartDelayMs: 0,
      });
      const expectedSnapshotDir = join(packagesDir, 'snap-tool@1.2.0');
      assert.equal(copyRes.installMode, 'copy');
      assert.equal(copyRes.linkedTo, realpathSync(expectedSnapshotDir));
      assert.equal(realpathSync(join(globalSidecarsDir, 'snap-tool')), realpathSync(expectedSnapshotDir));
      assert.equal(existsSync(join(expectedSnapshotDir, '.git')), false);
      assert.equal(existsSync(join(expectedSnapshotDir, '.superpowers')), false);
      assert.equal(existsSync(join(expectedSnapshotDir, '.idea')), false);
      assert.equal(
        existsSync(join(expectedSnapshotDir, 'node_modules', 'antigravity-sidecar-kit', 'lib', 'setup.mjs')),
        true,
        'symlinked dev kit must be replaced by real bundled kit files'
      );

      // Simulate Antigravity Language Server writing workspace_uris into sidecars/snap-tool/sidecar.json
      const activeSidecarJsonPath = join(globalSidecarsDir, 'snap-tool', 'sidecar.json');
      const mutatedManifest = readJsonSafe(activeSidecarJsonPath);
      mutatedManifest.agent_permissions = { workspace_uris: ['file:///c:/Users/dev/project'] };
      writeJsonNoBom(activeSidecarJsonPath, mutatedManifest);

      const repoSidecarJson = readJsonSafe(join(repoDir, 'sidecar.json'));
      assert.deepEqual(
        repoSidecarJson.agent_permissions,
        { workspace_uris: [] },
        'git checkout sidecar.json must remain clean when installed with --copy'
      );

      // 3. --link explicitly overrides { copy: true } back to live repo link
      const relinkRes = await runSidecarSetup({
        sidecarId: 'snap-tool',
        repoRoot: repoDir,
        copy: true,
        args: ['--link', '--skip-tests'],
        globalSidecarsDir,
        configJsonPath,
        packagesDir,
        restartDelayMs: 0,
      });
      assert.equal(relinkRes.installMode, 'link');
      assert.equal(relinkRes.linkedTo, realpathSync(repoDir));

      // 4. Edge-case guards: self-copy is a safe no-op and nested packagesDir inside repoRoot throws
      const selfCopy = resolvePermanentLinkSource(expectedSnapshotDir, {
        sidecarId: 'snap-tool',
        version: '1.2.0',
        packagesDir,
        copy: true,
      });
      assert.equal(selfCopy, realpathSync(expectedSnapshotDir));
      assert.equal(existsSync(join(expectedSnapshotDir, 'server.mjs')), true);

      assert.throws(
        () =>
          resolvePermanentLinkSource(repoDir, {
            sidecarId: 'snap-tool',
            version: '1.2.0',
            packagesDir: join(repoDir, '.nested-packages'),
            copy: true,
          }),
        /packagesDir must not be inside repoRoot/i
      );

      // 5. P1-9: blocks ../ traversal in sidecarId or package.json#name without deleting sibling directories, and strips @scope/
      const victimSibling = join(dir, 'victim@1.0.0');
      mkdirSync(victimSibling, { recursive: true });
      writeFileSync(join(victimSibling, 'keep.txt'), 'DO_NOT_DELETE', 'utf8');
      assert.throws(
        () =>
          resolvePermanentLinkSource(repoDir, {
            sidecarId: '../victim',
            version: '1.0.0',
            packagesDir: join(dir, 'isolated-packages'),
            copy: true,
          }),
        /Invalid sidecarId|escape/i
      );
      assert.equal(existsSync(join(victimSibling, 'keep.txt')), true, 'sibling directory must survive traversal attempt');

      const scopedRepo = join(dir, 'scoped-repo');
      mkdirSync(scopedRepo, { recursive: true });
      writeJsonNoBom(join(scopedRepo, 'package.json'), {
        name: '@acme/antigravity-scoped-panel',
        version: '1.0.0',
        dependencies: { 'antigravity-sidecar-kit': '^1.11.0' },
      });
      writeFileSync(join(scopedRepo, 'server.mjs'), '// stub\n', 'utf8');
      const scopedPackages = join(dir, 'scoped-packages');
      const scopedSnap = resolvePermanentLinkSource(scopedRepo, {
        packagesDir: scopedPackages,
        copy: true,
      });
      assert.equal(scopedSnap, join(realpathSync(scopedPackages), 'scoped-panel@1.0.0'));
      assert.equal(existsSync(join(scopedSnap, 'node_modules', 'antigravity-sidecar-kit', 'site')), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('configureRepoGitHooks sets core.hooksPath to .githooks when .git and .githooks exist and handles missing dirs or git errors cleanly', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-githooks-cfg-'));
    try {
      const repoDir = join(dir, 'repo');
      mkdirSync(repoDir, { recursive: true });

      // Missing .git and .githooks -> false without calling execFn
      let called = false;
      assert.equal(
        configureRepoGitHooks(repoDir, {
          execFn: () => {
            called = true;
          },
        }),
        false
      );
      assert.equal(called, false);

      const cleanGitEnv = { ...process.env };
      for (const k of [
        'GIT_DIR',
        'GIT_WORK_TREE',
        'GIT_INDEX_FILE',
        'GIT_COMMON_DIR',
        'GIT_OBJECT_DIRECTORY',
        'GIT_ALTERNATE_OBJECT_DIRECTORIES',
      ]) {
        delete cleanGitEnv[k];
      }

      // .git only (missing .githooks) -> false
      execFileSync('git', ['init'], { cwd: repoDir, env: cleanGitEnv, stdio: 'pipe' });
      execFileSync('git', ['config', 'commit.gpgsign', 'false'], {
        cwd: repoDir,
        env: cleanGitEnv,
        stdio: 'pipe',
      });
      assert.equal(
        configureRepoGitHooks(repoDir, {
          execFn: () => {
            called = true;
          },
        }),
        false
      );
      assert.equal(called, false);

      // Both .git and .githooks -> sets core.hooksPath = .githooks and returns true
      mkdirSync(join(repoDir, '.githooks'), { recursive: true });
      assert.equal(configureRepoGitHooks(repoDir), true);
      const hooksPath = execFileSync('git', ['config', '--get', 'core.hooksPath'], {
        cwd: repoDir,
        env: cleanGitEnv,
        encoding: 'utf8',
      }).trim();
      assert.equal(hooksPath, '.githooks');

      // Swallows execFn failure and returns false
      assert.equal(
        configureRepoGitHooks(repoDir, {
          execFn: () => {
            throw new Error('git unavailable');
          },
        }),
        false
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('2.38.0 preload & server parity: ANTIGRAVITY_SIDECAR_APP_DATA_DIR, __ANTIGRAVITY_SIDECAR_CONFIG__, retryable resolveProjectId, sidecarViewLink, setTabTitle, and empty projectId preservation', async () => {
    const srvMod = await import('../lib/server.mjs');
    const dir = mkdtempSync(join(tmpdir(), 'kit-238-preload-'));
    try {
      // 1. resolvePreloadJs prioritizes ANTIGRAVITY_SIDECAR_APP_DATA_DIR over ANTIGRAVITY_APP_DATA_DIR / ANTIGRAVITY_PATH
      const sidecarAppData = join(dir, 'sidecar-appdata');
      const legacyAgyPath = join(dir, 'legacy-path');
      mkdirSync(join(sidecarAppData, 'lib', 'node_modules', 'sidecar_sdk'), { recursive: true });
      mkdirSync(join(legacyAgyPath, 'lib', 'node_modules', 'sidecar_sdk'), { recursive: true });
      writeFileSync(
        join(sidecarAppData, 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
        '/* SIDECAR_APPDATA_238 */\n',
        'utf8'
      );
      writeFileSync(
        join(legacyAgyPath, 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
        '/* LEGACY_PATH */\n',
        'utf8'
      );
      assert.match(
        srvMod.resolvePreloadJs({
          ANTIGRAVITY_SIDECAR_APP_DATA_DIR: sidecarAppData,
          ANTIGRAVITY_PATH: legacyAgyPath,
          USERPROFILE: dir,
          HOME: dir,
        }),
        /SIDECAR_APPDATA_238/
      );
      // Relative ANTIGRAVITY_SIDECAR_APP_DATA_DIR must be rejected and never poison preloadCache across chdir
      assert.match(
        srvMod.resolvePreloadJs({
          ANTIGRAVITY_SIDECAR_APP_DATA_DIR: '../relative-appdata',
          ANTIGRAVITY_PATH: legacyAgyPath,
          USERPROFILE: dir,
          HOME: dir,
        }),
        /LEGACY_PATH/
      );

      // 2. FALLBACK_PRELOAD_JS honors __ANTIGRAVITY_SIDECAR_CONFIG__ (remoteHost skips eager fetch), retries resolveProjectId, ignores child-frame spoofing, and posts sidecarViewLink + setTabTitle
      const posted = [];
      const fetchCalls = [];
      const cssVarsApplied = [];
      let metaAttempt = 0;
      let fallbackMsgListener = null;
      const parentWin = { postMessage: (msg, origin) => posted.push({ msg, origin }) };
      const win = {
        __ANTIGRAVITY_SIDECAR_CONFIG__: {
          token: 'cfg-tok-238',
          conversationId: 'conv-boot-238',
          remoteHost: true,
        },
        __ANTIGRAVITY_SIDECAR_SEARCH__: 'extra=1',
        location: { search: '' },
        parent: parentWin,
        addEventListener(ev, fn) {
          if (ev === 'message') fallbackMsgListener = fn;
        },
      };
      const doc = {
        documentElement: {
          style: { setProperty: (k, v) => cssVarsApplied.push([k, v]) },
        },
      };
      vm.runInNewContext(FALLBACK_PRELOAD_JS, {
        window: win,
        document: doc,
        location: win.location,
        URLSearchParams,
        Headers,
        Promise,
        setTimeout,
        fetch: async (url, opts) => {
          const body = opts?.body ? JSON.parse(opts.body) : null;
          fetchCalls.push({ url, token: opts?.headers?.get?.('X-Sidecar-Token'), body });
          if (url === '/_sidecar/get-conversation-metadata') {
            metaAttempt++;
            if (metaAttempt === 1) return { ok: false, text: async () => 'transient error' };
            return {
              ok: true,
              json: async () => ({ response: { conversationMetadata: { metadata: { projectId: 'proj-238' } } } }),
            };
          }
          return { ok: true, json: async () => ({ sent: true }) };
        },
      });

      // Child-frame messages must be ignored, and theme-change only applies --* custom properties from window.parent
      fallbackMsgListener({
        source: {},
        data: { type: 'workspace-change', payload: { workspaceUris: ['file:///spoofed'] } },
      });
      fallbackMsgListener({
        source: parentWin,
        data: {
          type: 'theme-change',
          payload: { cssVariables: { '--background': '#111', display: 'none' } },
        },
      });
      assert.deepEqual(Array.from(await win.sidecar.getWorkspaceUris()), []);
      assert.deepEqual(cssVarsApplied, [['--background', '#111']]);

      assert.equal(fetchCalls.length, 0, 'remoteHost: true skips eager metadata fetch at boot');
      assert.equal(win.sidecar.conversationId, 'conv-boot-238');

      // First sendMessage encounters transient metadata failure -> sends without projectId and resets cache
      await win.sidecar.agent.sendMessage('first try');
      assert.equal(fetchCalls[0].url, '/_sidecar/get-conversation-metadata');
      assert.equal(fetchCalls[0].token, 'cfg-tok-238');
      assert.deepEqual(fetchCalls[1].body, { conversationId: 'conv-boot-238', message: 'first try' });

      // Second sendMessage retries metadata resolution and attaches resolved projectId
      await win.sidecar.agent.sendMessage('second try');
      assert.deepEqual(fetchCalls.at(-1).body, {
        conversationId: 'conv-boot-238',
        message: 'second try',
        projectId: 'proj-238',
      });

      win.sidecar.ui.addArtifactComment({
        uri: 'file:///doc.md',
        comment: 'check line',
        selection: { content: 'target line', startLine: 1, endLine: 1 },
        pageTitle: 'Doc',
        sidecarViewLink: 'sidecar://notes/doc',
      });
      win.sidecar.ui.setTabTitle('Active Review');
      win.sidecar.ui.setTabTitle(null);
      assert.deepEqual(JSON.parse(JSON.stringify(posted)), [
        {
          msg: {
            type: 'add-artifact-comment',
            payload: {
              uri: 'file:///doc.md',
              comment: 'check line',
              selection: { content: 'target line', startLine: 1, endLine: 1 },
              pageTitle: 'Doc',
              sidecarViewLink: 'sidecar://notes/doc',
            },
          },
          origin: '*',
        },
        { msg: { type: 'set-tab-title', payload: { title: 'Active Review' } }, origin: '*' },
        { msg: { type: 'set-tab-title', payload: { title: null } }, origin: '*' },
      ]);

      // 3. StandaloneSidecarApp preserves config.projectId when 2.38.0 preload.js sends projectId: ""
      const seenOpts = [];
      const app = new srvMod.StandaloneSidecarApp({
        uiToken: 't',
        projectId: 'env-proj-keep',
        agentApiFn: async (_args, opts) => {
          seenOpts.push(opts);
          return { ok: true };
        },
      });
      await app.sendMessage('conv-1', 'hello', { projectId: '' });
      await app.startConversation('hello', { projectId: '   ' });
      assert.deepEqual(seenOpts.map((o) => o.projectId), ['env-proj-keep', 'env-proj-keep']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('VF-06, VF-10, VF-26, VF-27: FALLBACK_PRELOAD_JS rejects null source & editable/clipboard key chords, setupSidecarServer inherits app.uiToken, startConversation forwards --title, OPTIONS allows X-Sidecar-Background-Poll, and resolvePreloadJs validates USERPROFILE/HOME', async () => {
    const srvMod = await import('../lib/server.mjs');
    const dir = mkdtempSync(join(tmpdir(), 'kit-vf27-srv-'));
    let app = null;
    try {
      // VF-26: resolvePreloadJs ignores relative USERPROFILE/HOME instead of reading relative cwd
      const validHome = join(dir, 'valid-home');
      mkdirSync(join(validHome, '.gemini', 'antigravity', 'lib', 'node_modules', 'sidecar_sdk'), { recursive: true });
      writeFileSync(
        join(validHome, '.gemini', 'antigravity', 'lib', 'node_modules', 'sidecar_sdk', 'preload.js'),
        '/* VALID_HOME_PRELOAD */\n',
        'utf8'
      );
      assert.match(
        srvMod.resolvePreloadJs({
          USERPROFILE: '../relative-bad-profile',
          HOME: validHome,
        }),
        /VALID_HOME_PRELOAD/
      );

      // VF-06 & VF-27: FALLBACK_PRELOAD_JS rejects ev.source === null and blocks Ctrl+A/Z/Y, Ctrl+Shift+V, AltGraph, defaultPrevented, editable keys, and clears tracked keys on blur
      const posted = [];
      const winListeners = {};
      const parentWin = { postMessage: (msg, origin) => posted.push({ msg, origin }) };
      const win = {
        location: { search: '?token=t1' },
        parent: parentWin,
        addEventListener(ev, fn) {
          (winListeners[ev] = winListeners[ev] || []).push(fn);
        },
      };
      const cssVars = [];
      const doc = {
        documentElement: {
          style: { setProperty: (k, v) => cssVars.push([k, v]) },
        },
      };
      vm.runInNewContext(FALLBACK_PRELOAD_JS, {
        window: win,
        document: doc,
        location: win.location,
        URLSearchParams,
        Headers,
        Promise,
        setTimeout,
        fetch: async () => ({ ok: true, json: async () => ({}) }),
      });

      // Null/undefined source MUST be rejected (VF-06)
      for (const fn of winListeners.message || []) {
        fn({ source: null, data: { type: 'theme-change', payload: { cssVariables: { '--x': '1' } } } });
        fn({ source: undefined, data: { type: 'workspace-change', payload: { workspaceUris: ['file:///bad'] } } });
      }
      assert.deepEqual(cssVars, []);
      assert.deepEqual(Array.from(await win.sidecar.getWorkspaceUris()), []);

      const fireKey = (type, props) => {
        for (const fn of winListeners[type] || []) fn({ type, ...props });
      };
      const inputTarget = { tagName: 'INPUT', type: 'text', disabled: false, readOnly: false };

      // Ignored keydowns
      fireKey('keydown', { key: 'b', code: 'KeyB', ctrlKey: true, defaultPrevented: true });
      fireKey('keydown', { key: 'AltGraph', code: 'AltRight', altKey: true });
      fireKey('keydown', { key: 'e', code: 'KeyE', ctrlKey: true, altKey: true, getModifierState: (m) => m === 'AltGraph' });
      fireKey('keydown', { key: 'V', code: 'KeyV', ctrlKey: true, shiftKey: true });
      fireKey('keydown', { key: 'a', code: 'KeyA', ctrlKey: true, target: inputTarget });
      fireKey('keydown', { key: 'z', code: 'KeyZ', ctrlKey: true, shiftKey: true, target: inputTarget });
      fireKey('keydown', { key: 'y', code: 'KeyY', ctrlKey: true, target: inputTarget });
      fireKey('keydown', { key: 'x', code: 'KeyX', altKey: true, target: inputTarget });
      assert.equal(posted.length, 0, 'blocked chords must not emit sidecar-key-event');

      // Allowed global shortcut (Ctrl+B inside <input>) forwards, and window blur clears tracked keyup state
      fireKey('keydown', { key: 'b', code: 'KeyB', ctrlKey: true, target: inputTarget });
      assert.equal(posted.length, 1);
      assert.equal(posted[0].msg.payload.eventType, 'keydown');
      for (const fn of winListeners.blur || []) fn();
      fireKey('keyup', { key: 'b', code: 'KeyB', ctrlKey: false });
      assert.equal(posted.length, 1, 'blur must clear tracked keys so stale keyup is not forwarded');

      // VF-27 & VF-10: setupSidecarServer inherits app.uiToken into createAssetHandler, startConversation forwards --title, OPTIONS allows X-Sidecar-Background-Poll
      writeFileSync(join(dir, 'index.html'), '<!doctype html><script src="/app.js"></script>', 'utf8');
      const seenAgentCalls = [];
      app = srvMod.createSidecarApp({
        port: 0,
        uiToken: 'inherited-app-tok',
        projectId: 'proj-1',
        agentApiFn: async (args, opts) => {
          seenAgentCalls.push({ args, opts });
          return { ok: true };
        },
      });
      srvMod.setupSidecarServer(app, { uiDir: dir });
      const server = await app.run();
      const base = `http://127.0.0.1:${server.address().port}`;

      const html = await (await fetch(`${base}/`)).text();
      assert.match(html, /\/app\.js\?token=inherited-app-tok/, 'setupSidecarServer must pass app.uiToken to createAssetHandler');

      const optRes = await fetch(`${base}/_sidecar/new-conversation`, {
        method: 'OPTIONS',
        headers: { Origin: 'http://127.0.0.1:3000' },
      });
      assert.equal(optRes.status, 204);
      assert.match(optRes.headers.get('access-control-allow-headers') || '', /X-Sidecar-Background-Poll/i);

      const badTitleRes = await fetch(`${base}/_sidecar/new-conversation`, {
        method: 'POST',
        headers: { 'X-Sidecar-Token': 'inherited-app-tok', 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'hi', title: '--evil-flag' }),
      });
      assert.equal(badTitleRes.status, 400);

      const okTitleRes = await fetch(`${base}/_sidecar/new-conversation`, {
        method: 'POST',
        headers: { 'X-Sidecar-Token': 'inherited-app-tok', 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'hello world', title: 'Review Thread', model: 'pro' }),
      });
      assert.equal(okTitleRes.status, 200);
      assert.deepEqual(seenAgentCalls.at(-1).args, [
        'new-conversation',
        '--model',
        'pro',
        '--title',
        'Review Thread',
        'hello world',
      ]);
    } finally {
      if (app) await app.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('2.39.0 FALLBACK_PRELOAD_JS, createSseStreamGuard, onBeforeLink, and normalizeHookEnvelope invocationNum parity', async () => {
    const srvMod = await import('../lib/server.mjs');
    const setupMod = await import('../lib/setup.mjs');
    const hooksMod = await import('../lib/hooks.mjs');

    // 1. normalizeHookEnvelope exposes invocationNum, initialNumSteps, and continuationActive
    const env0 = hooksMod.normalizeHookEnvelope({
      hookEventName: 'PreInvocation',
      conversationId: 'conv-239',
      invocationNum: 0,
      initialNumSteps: 12,
      continuationActive: true,
    });
    assert.equal(env0.invocationNum, 0);
    assert.equal(env0.initialNumSteps, 12);
    assert.equal(env0.continuationActive, true);

    // 2. FALLBACK_PRELOAD_JS: host-keybindings-change preventDefault, Alt+F1 & Ctrl+Shift+A/Y in inputs, and 2.39.0 ui methods
    const posted = [];
    const winListeners = new Map();
    const parentWin = { postMessage: (msg) => posted.push(msg) };
    const win = {
      parent: parentWin,
      location: { search: '?token=tok-239&conversationId=conv-239' },
      addEventListener(type, fn) {
        const arr = winListeners.get(type) || [];
        arr.push(fn);
        winListeners.set(type, arr);
      },
    };
    vm.runInNewContext(srvMod.FALLBACK_PRELOAD_JS, {
      window: win,
      document: { documentElement: { style: { setProperty() {} } } },
      location: win.location,
      URLSearchParams,
      Headers,
      Promise,
      setTimeout,
    });

    const dispatchMsg = (ev) => (winListeners.get('message') || []).forEach((fn) => fn(ev));
    const dispatchKey = (ev) => (winListeners.get('keydown') || []).forEach((fn) => fn(ev));

    dispatchMsg({
      source: parentWin,
      data: {
        type: 'host-keybindings-change',
        payload: { keybindings: [{ key: 'f', ctrl: true, shift: false, alt: false, meta: false }] },
      },
    });

    let prevented = false;
    dispatchKey({
      type: 'keydown',
      key: 'f',
      code: 'KeyF',
      ctrlKey: true,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      preventDefault() {
        prevented = true;
      },
      target: { tagName: 'DIV' },
    });
    assert.equal(prevented, true, 'matched synced host keybinding must synchronously preventDefault');

    // Inside editable INPUT: Alt+a (length 1) is ignored, Alt+F1 and Ctrl+Shift+A are forwarded
    const editInput = { tagName: 'INPUT', type: 'text', disabled: false, readOnly: false };
    const beforeLen = posted.length;
    dispatchKey({ type: 'keydown', key: 'a', code: 'KeyA', altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, target: editInput });
    assert.equal(posted.length, beforeLen, 'Alt + single printable char in input must stay local');
    dispatchKey({ type: 'keydown', key: 'F1', code: 'F1', altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, target: editInput });
    dispatchKey({ type: 'keydown', key: 'A', code: 'KeyA', altKey: false, ctrlKey: true, metaKey: false, shiftKey: true, target: editInput });
    assert.equal(posted.length, beforeLen + 2, 'Alt+F1 and Ctrl+Shift+A in input must forward');

    const removedIds = [];
    const unsub = win.sidecar.ui.onArtifactCommentRemoved((id) => removedIds.push(id));
    dispatchMsg({ source: parentWin, data: { type: 'artifact-comment-removed', payload: { id: 'c-1' } } });
    unsub();
    dispatchMsg({ source: parentWin, data: { type: 'artifact-comment-removed', payload: { id: 'c-2' } } });
    assert.deepEqual(removedIds, ['c-1']);

    win.sidecar.ui.closeConversation();
    win.sidecar.ui.addArtifactComment({ id: 'c-1', uri: 'u', comment: 'hi', fallbackConversationId: 'fb-1' });
    win.sidecar.ui.replaceArtifactComment({ id: 'c-1', uri: 'u', comment: 'hi2' });
    assert.deepEqual(JSON.parse(JSON.stringify(posted.slice(-3))), [
      { type: 'close-conversation' },
      { type: 'add-artifact-comment', payload: { id: 'c-1', uri: 'u', comment: 'hi', fallbackConversationId: 'fb-1' } },
      { type: 'replace-artifact-comment', payload: { id: 'c-1', uri: 'u', comment: 'hi2' } },
    ]);

    // 3. createSseStreamGuard caps streams at maxClients with FIFO eviction & clientId replacement
    const guard = srvMod.createSseStreamGuard({ maxClients: 2, heartbeatMs: 0 });
    const makeRes = () => {
      const chunks = [];
      return {
        chunks,
        writableEnded: false,
        destroyed: false,
        write(c) { chunks.push(c); },
        end() { this.writableEnded = true; },
        once() {},
      };
    };
    const r1 = makeRes();
    const r2 = makeRes();
    const r3 = makeRes();
    guard.register(r1, { clientId: 'tab-a' });
    guard.register(r2, { clientId: 'tab-b' });
    assert.equal(guard.size(), 2);
    guard.register(r3, { clientId: 'tab-c' });
    assert.equal(guard.size(), 2);
    assert.equal(r1.writableEnded, true, 'oldest SSE stream must be evicted when maxClients is reached');
    assert.ok(r1.chunks.some((c) => c.includes('sse_lease_expired')));
    guard.closeAll();
    assert.equal(guard.size(), 0);

    // 4. runSidecarSetup invokes onBeforeLink between resolvePermanentLinkSource and createSidecarLink
    const tmp = mkdtempSync(join(tmpdir(), 'kit-onbeforelink-'));
    try {
      const repo = join(tmp, 'repo');
      const sidecarsDir = join(tmp, 'sidecars');
      const cfgPath = join(tmp, 'config.json');
      mkdirSync(repo, { recursive: true });
      writeFileSync(join(repo, 'sidecar.json'), JSON.stringify({ command: 'node', args: ['server.mjs'] }));
      writeFileSync(join(repo, 'server.mjs'), '');
      let seenBeforeLink = null;
      await setupMod.runSidecarSetup({
        sidecarId: 'demo-hook',
        repoRoot: repo,
        args: ['--skip-tests'],
        globalSidecarsDir: sidecarsDir,
        configJsonPath: cfgPath,
        packagesDir: join(tmp, 'pkgs'),
        restartDelayMs: 0,
        onBeforeLink: ({ targetSourceDir, installMode }) => {
          seenBeforeLink = { targetSourceDir, installMode, linkedYet: existsSync(join(sidecarsDir, 'demo-hook')) };
        },
      });
      assert.deepEqual(seenBeforeLink, {
        targetSourceDir: realpathSync(repo),
        installMode: 'link',
        linkedYet: false,
      });
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('2.41.3 FALLBACK_PRELOAD_JS & AgyShell: stylesheet retry engine, removeArtifactComment, openExternal, and connectPlugin', async () => {
    const srvMod = await import('../lib/server.mjs');
    const shellMod = await import('../lib/shell.mjs');
    const vm = await import('node:vm');

    const posted = [];
    const opened = [];
    const timers = [];
    const docListeners = new Map();
    const winListeners = new Map();
    const parentWin = { postMessage: (m) => posted.push(m) };

    const makeLink = (href, attrs = {}) => {
      const node = {
        tagName: 'LINK',
        rel: attrs.rel ?? 'stylesheet',
        href,
        nonce: attrs.nonce ?? '',
        media: attrs.media ?? '',
        crossOrigin: attrs.crossOrigin ?? '',
        integrity: attrs.integrity ?? '',
        id: attrs.id ?? '',
        disabled: attrs.disabled ?? false,
        dataset: { ...(attrs.dataset || {}) },
        isConnected: true,
        sheet: attrs.sheet ?? null,
        replacedWith: null,
        getAttribute(name) {
          if (name === 'href') return this.href;
          if (name === 'rel') return this.rel;
          if (name === 'nonce') return this.nonce;
          return '';
        },
        setAttribute(name, val) {
          this[name] = val;
        },
        cloneNode() {
          return makeLink(this.href, {
            rel: this.rel,
            nonce: this.nonce,
            media: this.media,
            crossOrigin: this.crossOrigin,
            integrity: this.integrity,
            id: this.id,
            dataset: this.dataset,
          });
        },
        replaceWith(next) {
          this.replacedWith = next;
          this.isConnected = false;
        },
      };
      return node;
    };

    const doc = {
      documentElement: { style: { setProperty() {} } },
      addEventListener(type, fn) {
        if (!docListeners.has(type)) docListeners.set(type, []);
        docListeners.get(type).push(fn);
      },
      createElement: () => makeLink(''),
      querySelectorAll: () => [],
    };
    const win = {
      parent: parentWin,
      location: { protocol: 'plugin:', origin: 'null', host: 'demo-1234', hostname: 'demo-1234', href: 'plugin://demo-1234/?token=tok', search: '?token=tok' },
      addEventListener(type, fn) {
        if (!winListeners.has(type)) winListeners.set(type, []);
        winListeners.get(type).push(fn);
      },
      open(u, target, features) {
        opened.push({ u, target, features });
      },
      document: doc,
    };
    const sandbox = {
      window: win,
      document: doc,
      location: win.location,
      URL,
      URLSearchParams,
      Headers,
      navigator: { onLine: true },
      setTimeout: (fn, ms) => {
        timers.push({ fn, ms });
        return timers.length;
      },
      clearTimeout() {},
    };
    vm.runInNewContext(srvMod.FALLBACK_PRELOAD_JS, sandbox);

    // 1. removeArtifactComment (preserves raw untrimmed id & enforces <= 128 bound), openExternal, connectPlugin
    win.sidecar.ui.removeArtifactComment('  note:1  ');
    win.sidecar.ui.removeArtifactComment('   ');
    win.sidecar.ui.removeArtifactComment('x'.repeat(129));
    win.sidecar.ui.openExternal('https://example.com/docs?q=1');
    win.sidecar.ui.openExternal('javascript:alert(1)');
    win.sidecar.ui.openExternal('https://user:pass@example.com/secret');
    win.sidecar.ui.connectPlugin(['alpha-1', 'alpha-1', 'BAD_ID!', 'beta_2', 'gamma', 'delta', 'epsilon']);

    assert.deepEqual(JSON.parse(JSON.stringify(posted)), [
      { type: 'remove-artifact-comment', payload: { id: '  note:1  ' } },
      { type: 'open-external', payload: { url: 'https://example.com/docs?q=1' } },
      { type: 'connect-plugin', payload: { pluginIds: ['alpha-1', 'beta_2', 'gamma', 'delta'] } },
    ]);

    // 2. Stylesheet retry on opaque plugin:// origin ('null'): retries up to 3 times preserving id/nonce/dataset;
    //    blocks cross-origin, leading-whitespace cross-scheme smuggling, empty href="", and disabled links.
    const crossLink = makeLink('https://cdn.other.test/app.css');
    const smuggledLink = makeLink(' http://demo-1234/evil.css');
    const emptyHrefLink = makeLink('');
    const disabledLink = makeLink('/disabled.css', { disabled: true });
    for (const badLink of [crossLink, smuggledLink, emptyHrefLink, disabledLink]) {
      for (const fn of docListeners.get('error') || []) fn({ target: badLink });
    }
    assert.equal(timers.length, 0, 'cross-origin, smuggled, empty, and disabled links must not retry');

    let curLink = makeLink('/styles.css?token=tok', { nonce: 'abc123', id: 'main-css', dataset: { role: 'theme' } });
    for (let expectedAttempt = 1; expectedAttempt <= 3; expectedAttempt++) {
      for (const fn of docListeners.get('error') || []) fn({ target: curLink });
      assert.equal(timers.length, expectedAttempt);
      const { fn, ms } = timers[expectedAttempt - 1];
      assert.equal(ms, [500, 1500, 3000][expectedAttempt - 1]);
      fn();
      assert.ok(curLink.replacedWith, `attempt ${expectedAttempt} must replace link`);
      assert.equal(curLink.replacedWith.nonce, 'abc123');
      assert.equal(curLink.replacedWith.id, 'main-css');
      assert.equal(curLink.replacedWith.dataset.role, 'theme');
      assert.match(curLink.replacedWith.href, new RegExp(`^plugin://demo-1234/styles\\.css\\?token=tok&_sidecar_retry=${expectedAttempt}$`));
      curLink = curLink.replacedWith;
    }
    // 4th error must stop retrying
    for (const fn of docListeners.get('error') || []) fn({ target: curLink });
    assert.equal(timers.length, 3, 'must cap stylesheet retries at 3');

    // 3. Standalone openExternal uses window.open and blob: origin skips stylesheet retry hook
    const standaloneOpened = [];
    const blobDocListeners = [];
    const blobWin = {
      location: { protocol: 'blob:', origin: 'null', href: 'blob:null/123', search: '' },
      addEventListener() {},
      open(u, target, features) { standaloneOpened.push({ u, target, features }); },
    };
    blobWin.parent = blobWin;
    vm.runInNewContext(srvMod.FALLBACK_PRELOAD_JS, {
      window: blobWin,
      document: { addEventListener: (t) => blobDocListeners.push(t), documentElement: { style: { setProperty() {} } } },
      location: blobWin.location,
      URL,
      URLSearchParams,
      Headers,
    });
    assert.deepEqual(blobDocListeners, [], 'blob: origin must skip stylesheet retry listeners');
    blobWin.sidecar.ui.openExternal('https://example.org/path');
    assert.deepEqual(standaloneOpened, [{ u: 'https://example.org/path', target: '_blank', features: 'noopener,noreferrer' }]);

    // 4. window.AgyShell exports & delegates all 3 new helpers
    const shellPosted = [];
    const shellParent = { postMessage: (m) => shellPosted.push(m) };
    const shellWin = {
      parent: shellParent,
      location: { href: 'http://127.0.0.1:4000/', search: '' },
      addEventListener() {},
      removeEventListener() {},
      matchMedia: () => ({ matches: true }),
      document: {
        readyState: 'complete',
        documentElement: {
          dataset: {},
          style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
          classList: { contains: () => false },
          hasAttribute: () => false,
          toggleAttribute() {},
        },
        body: { setAttribute() {}, getAttribute: () => null, removeAttribute() {}, classList: { toggle() {} } },
      },
    };
    vm.runInNewContext(shellMod.AGY_CLIENT_JS, { window: shellWin, document: shellWin.document, URL, URLSearchParams });
    assert.equal(shellWin.AgyShell.removeArtifactComment('c-9'), true);
    assert.equal(shellWin.AgyShell.openExternal('https://example.com/a'), true);
    assert.equal(shellWin.AgyShell.openExternal('ftp://example.com/a'), false);
    assert.equal(shellWin.AgyShell.connectPlugin('my-plugin'), true);
    assert.deepEqual(JSON.parse(JSON.stringify(shellPosted)), [
      { type: 'remove-artifact-comment', payload: { id: 'c-9' } },
      { type: 'open-external', payload: { url: 'https://example.com/a' } },
      { type: 'connect-plugin', payload: { pluginIds: ['my-plugin'] } },
    ]);

    // M-1: When a pre-2.41.3 preload injected window.sidecar without ui.openExternal,
    // AgyShell.openExternal must fall back to window.open instead of posting an unhandled 'open-external' message.
    const oldHostPosted = [];
    const oldHostOpened = [];
    shellWin.sidecar = { ui: {} };
    shellWin.parent = { postMessage: (m) => oldHostPosted.push(m) };
    shellWin.open = (u, target, features) => oldHostOpened.push({ u, target, features });
    assert.equal(shellWin.AgyShell.openExternal('https://example.com/legacy'), true);
    assert.deepEqual(oldHostPosted, []);
    assert.deepEqual(oldHostOpened, [
      { u: 'https://example.com/legacy', target: '_blank', features: 'noopener,noreferrer' },
    ]);
  });

  it('2.42.0 FALLBACK_PRELOAD_JS & AgyShell: openHostRoute validation/handshake/timeout and editable Cmd/Ctrl+Enter guard', async () => {
    const shellMod = await import('../lib/shell.mjs');
    const preloadListeners = new Map();
    const preloadPosted = [];
    const preloadWin = {
      location: { protocol: 'http:', origin: 'http://127.0.0.1:4321', href: 'http://127.0.0.1:4321/', search: '?token=t1' },
      parent: {
        postMessage(msg) {
          preloadPosted.push(msg);
          if (msg?.type === 'open-host-route') {
            const onMsg = preloadListeners.get('message');
            if (msg.payload.path === '/customizations' && onMsg) {
              queueMicrotask(() => {
                onMsg({
                  source: preloadWin.parent,
                  data: {
                    type: 'open-host-route-result',
                    payload: { requestId: msg.payload.requestId, handled: true },
                  },
                });
              });
            } else if (msg.payload.path === '/unhandled' && onMsg) {
              queueMicrotask(() => {
                onMsg({
                  source: preloadWin.parent,
                  data: {
                    type: 'open-host-route-result',
                    payload: { requestId: msg.payload.requestId, handled: false },
                  },
                });
              });
            }
          }
        },
      },
      addEventListener(type, fn) {
        preloadListeners.set(type, fn);
      },
      removeEventListener() {},
      setTimeout,
      clearTimeout,
    };
    vm.runInNewContext(FALLBACK_PRELOAD_JS, {
      window: preloadWin,
      location: preloadWin.location,
      Headers,
      URL,
      URLSearchParams,
      setTimeout,
      clearTimeout,
      queueMicrotask,
    });

    // Editable Cmd/Ctrl+Enter and Cmd/Ctrl+Shift+Enter stay local; non-editable forwards
    const keydown = preloadListeners.get('keydown');
    assert.equal(typeof keydown, 'function');
    const beforeKeyCount = preloadPosted.length;
    keydown({
      type: 'keydown',
      key: 'Enter',
      code: 'Enter',
      ctrlKey: true,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      target: { tagName: 'TEXTAREA', disabled: false, readOnly: false },
    });
    keydown({
      type: 'keydown',
      key: 'Enter',
      code: 'Enter',
      ctrlKey: false,
      shiftKey: true,
      altKey: false,
      metaKey: true,
      target: { tagName: 'INPUT', type: 'text', disabled: false, readOnly: false },
    });
    assert.equal(preloadPosted.length, beforeKeyCount, 'Cmd/Ctrl(+Shift)+Enter in editable target must not forward to host');
    keydown({
      type: 'keydown',
      key: 'Enter',
      code: 'Enter',
      ctrlKey: true,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      target: { tagName: 'DIV' },
    });
    assert.equal(preloadPosted.length, beforeKeyCount + 1, 'Cmd/Ctrl+Enter outside editable target forwards to host');

    // Invalid paths reject cleanly to false without posting
    for (const bad of ['', 'customizations', '//evil.com', '/foo#bar', '/foo\\bar', '/foo\x00', ' /settings', '/' + 'a'.repeat(8192)]) {
      assert.equal(await preloadWin.sidecar.ui.openHostRoute(bad), false, `expected "${bad.slice(0, 24)}" to resolve false`);
    }
    assert.equal(await preloadWin.sidecar.ui.openHostRoute('/customizations'), true);
    assert.equal(await preloadWin.sidecar.ui.openHostRoute('/unhandled'), false);

    // Timeout settles to false when host never replies (e.g. pre-2.42.0 host)
    const t0 = Date.now();
    assert.equal(await preloadWin.sidecar.ui.openHostRoute('/silent-host'), false);
    assert.ok(Date.now() - t0 >= 350, 'must wait ~400ms before timing out');

    // AgyShell.openHostRoute delegates to window.sidecar.ui.openHostRoute and falls back to postMessage
    const shellListeners = new Set();
    const shellParent = {
      postMessage(msg) {
        if (msg?.type === 'open-host-route') {
          queueMicrotask(() => {
            for (const fn of [...shellListeners]) {
              fn({
                source: shellParent,
                data: {
                  type: 'open-host-route-result',
                  payload: { requestId: msg.payload.requestId, handled: msg.payload.path === '/settings' },
                },
              });
            }
          });
        }
      },
    };
    const shellWin = {
      location: { search: '' },
      parent: shellParent,
      addEventListener(type, fn) {
        if (type === 'message') shellListeners.add(fn);
      },
      removeEventListener(type, fn) {
        if (type === 'message') shellListeners.delete(fn);
      },
      document: {
        readyState: 'complete',
        documentElement: {
          dataset: {},
          style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
          classList: { contains: () => false },
          hasAttribute: () => false,
          toggleAttribute() {},
        },
        body: { setAttribute() {}, getAttribute: () => null, removeAttribute() {}, classList: { toggle() {} } },
      },
    };
    vm.runInNewContext(shellMod.AGY_CLIENT_JS, {
      window: shellWin,
      document: shellWin.document,
      URL,
      URLSearchParams,
      setTimeout,
      clearTimeout,
      queueMicrotask,
    });
    const baseMsgListenerCount = shellListeners.size;
    assert.equal(await shellWin.AgyShell.openHostRoute('//evil.com'), false);
    assert.equal(await shellWin.AgyShell.openHostRoute('/settings'), true);
    assert.equal(await shellWin.AgyShell.openHostRoute('/unknown'), false);
    assert.equal(
      shellListeners.size,
      baseMsgListenerCount,
      'AgyShell.openHostRoute must remove temporary message listeners on settle'
    );

    let delegatedArg = '';
    shellWin.sidecar = {
      ui: {
        openHostRoute: async (p) => {
          delegatedArg = p;
          return true;
        },
      },
    };
    assert.equal(await shellWin.AgyShell.openHostRoute('/plugins'), true);
    assert.equal(delegatedArg, '/plugins');

    // Without window.addEventListener and without window.sidecar, openHostRoute fails fast to false without waiting 400ms
    delete shellWin.sidecar;
    const savedAddEventListener = shellWin.addEventListener;
    delete shellWin.addEventListener;
    const fastBailStartMs = Date.now();
    assert.equal(await shellWin.AgyShell.openHostRoute('/settings'), false);
    assert.ok(Date.now() - fastBailStartMs < 100);
    shellWin.addEventListener = savedAddEventListener;
  });
});
