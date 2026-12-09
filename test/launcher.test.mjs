import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  LAUNCHER_META_NAME,
  USAGE_ERROR_EXIT_CODE,
  WEB_PORT_ENV_VAR,
  buildDiagnosticPageHtml,
  killChild,
  resolveNodeLoaderArgs,
  runSidecarLauncher,
  showPageUntilRetry,
} from '../lib/launcher.mjs';

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

describe('antigravity-sidecar-kit/launcher self-healing wrapper', () => {
  it('resolveNodeLoaderArgs forwards --import/--loader flags and strips --test', async () => {
    const args = resolveNodeLoaderArgs(['--test', '--import', 'file:///custom/loader.js']);
    assert.equal(args.includes('--test'), false);
    assert.equal(args.includes('file:///custom/loader.js'), true);

    const launcherMod = await import('../lib/launcher.mjs');
    assert.equal(typeof launcherMod.resolveNodeBinary, 'function');
    const resolved = launcherMod.resolveNodeBinary({ env: { ANTIGRAVITY_NODE_BIN: process.execPath } });
    assert.equal(resolved.command, process.execPath);

    // ASK-07: resolveNodeBinary searches PATH and sets ELECTRON_RUN_AS_NODE when Electron is used
    const pathHit = launcherMod.resolveNodeBinary({
      execPath: '/custom/host-app',
      versions: {},
      env: { PATH: `/custom/nvm/bin${process.platform === 'win32' ? ';' : ':'}/usr/bin` },
      existsFn: (p) => p.includes('nvm'),
    });
    assert.ok(pathHit.command.includes('nvm'));

    const electronHit = launcherMod.resolveNodeBinary({
      execPath: '/Applications/Antigravity.app/Contents/MacOS/Electron',
      versions: { electron: '33.0.0' },
      env: {},
    });
    assert.equal(electronHit.env.ELECTRON_RUN_AS_NODE, '1');

    let spawnedEnv = null;
    await runSidecarLauncher({
      targetPath: 'server.mjs',
      env: { TEST_BASE: '1' },
      commandCandidates: [{ command: '/Applications/Electron', args: ['server.mjs'], env: { ELECTRON_RUN_AS_NODE: '1' } }],
      spawnFn: (_cmd, _args, opts) => {
        spawnedEnv = opts.env;
        return {
          stdout: { on() {} },
          stderr: { on() {} },
          on(ev, cb) {
            if (ev === 'close') setImmediate(() => cb(0, null));
          },
        };
      },
    });
    assert.equal(spawnedEnv?.ELECTRON_RUN_AS_NODE, '1', 'runSidecarLauncher must merge candidate env');
  });

  it('buildDiagnosticPageHtml escapes HTML and embeds launcher metadata', () => {
    const html = buildDiagnosticPageHtml(
      {
        title: 'Failed <script>alert(1)</script>',
        intro: 'Check & verify',
        steps: ['Run <b>npm install</b>'],
        retryLabel: 'Retry Now',
      },
      'Error: <bad>'
    );
    assert.match(html, new RegExp(`name="${LAUNCHER_META_NAME}"`));
    assert.match(html, /Failed &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.match(html, /Run &lt;b&gt;npm install&lt;\/b&gt;/);
    assert.match(html, /Error: &lt;bad&gt;/);
  });

  it('showPageUntilRetry serves diagnostic HTML and resolves on POST /__launcher/retry', async () => {
    const port = await getFreePort();
    const waitPromise = showPageUntilRetry(port, '<html><body>diagnostic</body></html>');

    // Wait briefly for server to listen
    let html = '';
    for (let i = 0; i < 20; i++) {
      try {
        const getRes = await fetch(`http://127.0.0.1:${port}/`);
        assert.equal(getRes.status, 200);
        html = await getRes.text();
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 25));
      }
    }
    assert.match(html, /diagnostic/);

    const methodNotAllowed = await fetch(`http://127.0.0.1:${port}/`, { method: 'POST' });
    assert.equal(methodNotAllowed.status, 405);

    const crossOriginRetry = await fetch(`http://127.0.0.1:${port}/__launcher/retry`, {
      method: 'POST',
      headers: { Origin: 'https://attacker.tld' },
    });
    assert.equal(crossOriginRetry.status, 403);

    const retryRes = await fetch(`http://127.0.0.1:${port}/__launcher/retry`, { method: 'POST' });
    assert.equal(retryRes.status, 200);
    const retryJson = await retryRes.json();
    assert.equal(retryJson.ok, true);

    await waitPromise;

    // Also verify token enforcement on /__launcher/retry and win32 taskkill in killChild
    const tokenPort = await getFreePort();
    const tokenWait = showPageUntilRetry(tokenPort, '<html><body>auth</body></html>', { uiToken: 'tok-xyz' });
    for (let i = 0; i < 20; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${tokenPort}/`);
        if (r.ok) break;
      } catch {
        await new Promise((r) => setTimeout(r, 25));
      }
    }
    const noTokenRetry = await fetch(`http://127.0.0.1:${tokenPort}/__launcher/retry`, { method: 'POST' });
    assert.equal(noTokenRetry.status, 403);
    const okTokenRetry = await fetch(`http://127.0.0.1:${tokenPort}/__launcher/retry`, {
      method: 'POST',
      headers: { 'X-Sidecar-Token': 'tok-xyz', Origin: `http://127.0.0.1:${tokenPort}` },
    });
    assert.equal(okTokenRetry.status, 200);
    await tokenWait;

    const killCalls = [];
    killChild({ pid: 9876, kill: () => {} }, 'SIGTERM', {
      platform: 'win32',
      execFn: (cmd, args) => killCalls.push({ cmd, args }),
    });
    assert.deepEqual(killCalls, [{ cmd: 'taskkill', args: ['/T', '/F', '/PID', '9876'] }]);
  });

  it('runSidecarLauncher recovers from precheck/crash via /__launcher/retry and exits on code 0 or 64', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-launcher-test-'));
    try {
      const port = await getFreePort();
      const targetScript = join(dir, 'target.mjs');
      const flagFile = join(dir, 'healthy.flag');

      writeFileSync(
        targetScript,
        `import { existsSync } from 'node:fs';
if (!existsSync(${JSON.stringify(flagFile)})) {
  console.error('Simulated startup crash');
  process.exit(1);
}
process.exit(0);
`,
        'utf8'
      );

      let precheckRuns = 0;
      const launcherPromise = runSidecarLauncher({
        targetPath: targetScript,
        sidecarName: 'Test Sidecar',
        repoRoot: dir,
        env: { ...process.env, [WEB_PORT_ENV_VAR]: String(port) },
        precheck: () => {
          precheckRuns++;
          if (precheckRuns === 1) {
            return {
              title: 'Precheck blocked',
              intro: 'Waiting for first retry',
              steps: ['Click Retry'],
            };
          }
          return null;
        },
      });

      // 1st wait: precheck diagnostic page
      for (let i = 0; i < 30; i++) {
        try {
          const res = await fetch(`http://127.0.0.1:${port}/`);
          const text = await res.text();
          if (text.includes('Precheck blocked')) break;
        } catch {
          // retry
        }
        await new Promise((r) => setTimeout(r, 30));
      }
      await fetch(`http://127.0.0.1:${port}/__launcher/retry`, { method: 'POST' });

      // 2nd wait: child process crashes because healthy.flag is missing
      let crashText = '';
      for (let i = 0; i < 30; i++) {
        try {
          const res = await fetch(`http://127.0.0.1:${port}/`);
          const text = await res.text();
          if (text.includes('Simulated startup crash')) {
            crashText = text;
            break;
          }
        } catch {
          // retry
        }
        await new Promise((r) => setTimeout(r, 30));
      }
      assert.match(crashText, /Simulated startup crash/);

      // Heal the environment and trigger retry
      writeFileSync(flagFile, 'ok', 'utf8');
      await fetch(`http://127.0.0.1:${port}/__launcher/retry`, { method: 'POST' });

      const exitCode = await launcherPromise;
      assert.equal(exitCode, 0);

      // Verify USAGE_ERROR_EXIT_CODE (64) exits immediately without hanging on diagnostic page
      const usageScript = join(dir, 'usage-err.mjs');
      writeFileSync(usageScript, `process.exit(${USAGE_ERROR_EXIT_CODE});\n`, 'utf8');
      const code64 = await runSidecarLauncher({
        targetPath: usageScript,
        sidecarName: 'Usage Sidecar',
        repoRoot: dir,
        env: { ...process.env, [WEB_PORT_ENV_VAR]: String(port) },
      });
      assert.equal(code64, USAGE_ERROR_EXIT_CODE);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('serves /_sidecar/health, omits body on HEAD, redacts unauthenticated output, honours isOutdatedError(output, exitCode), and exits cleanly on SIGINT without leaking listeners', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-launcher-hardening-'));
    try {
      const port = await getFreePort();
      const crashScript = join(dir, 'crash-outdated.mjs');
      writeFileSync(
        crashScript,
        `console.error('SENSITIVE_DIAGNOSTIC_TOKEN=xyz-999 OLD_RUNTIME_MARKER');\nprocess.exit(2);\n`,
        'utf8'
      );

      const beforeListeners = {
        SIGINT: process.listenerCount('SIGINT'),
        SIGTERM: process.listenerCount('SIGTERM'),
        SIGHUP: process.listenerCount('SIGHUP'),
      };

      const outdatedCalls = [];
      let listeningPort = 0;
      const launcherPromise = runSidecarLauncher({
        entryScript: crashScript,
        title: 'Hardened Sidecar',
        cwd: dir,
        forwardOutput: false,
        registerSignalHandlers: true,
        env: {
          ...process.env,
          [WEB_PORT_ENV_VAR]: String(port),
          ANTIGRAVITY_SIDECAR_UI_TOKEN: 'secret-ui-tok',
        },
        isOutdatedError: (output, exitCode) => {
          outdatedCalls.push({ outputType: typeof output, hasMarker: output.includes('OLD_RUNTIME_MARKER'), exitCode });
          return output.includes('OLD_RUNTIME_MARKER') && exitCode === 2;
        },
        onDiagnosticListening: ({ port: p }) => {
          listeningPort = p;
        },
      });

      for (let i = 0; i < 40 && !listeningPort; i++) {
        await new Promise((r) => setTimeout(r, 25));
      }
      assert.equal(listeningPort, port);
      assert.deepEqual(outdatedCalls, [{ outputType: 'string', hasMarker: true, exitCode: 2 }]);

      // 1. GET /_sidecar/health returns 200 JSON { ok: false, launcher: true }
      const healthRes = await fetch(`http://127.0.0.1:${port}/_sidecar/health`);
      assert.equal(healthRes.status, 200);
      assert.match(healthRes.headers.get('content-type') || '', /application\/json/i);
      assert.deepEqual(await healthRes.json(), { ok: false, launcher: true });

      // 2. HEAD / and HEAD /_sidecar/health return 200 with empty body
      const headRoot = await fetch(`http://127.0.0.1:${port}/`, { method: 'HEAD' });
      assert.equal(headRoot.status, 200);
      assert.equal(await headRoot.text(), '');

      const headHealth = await fetch(`http://127.0.0.1:${port}/_sidecar/health`, { method: 'HEAD' });
      assert.equal(headHealth.status, 200);
      assert.equal(await headHealth.text(), '');

      // 3. Outdated page served; now test failed page output redaction with custom env token
      const unauthOutdated = await (await fetch(`http://127.0.0.1:${port}/`)).text();
      assert.match(unauthOutdated, /needs to be updated/);

      // Switch script to generic crash (exit 1) so <pre class="output"> is rendered when authorized
      writeFileSync(
        crashScript,
        `console.error('SENSITIVE_DIAGNOSTIC_TOKEN=xyz-999');\nprocess.exit(1);\n`,
        'utf8'
      );

      // Unauthenticated retry must be rejected because env.ANTIGRAVITY_SIDECAR_UI_TOKEN was forwarded
      const unauthRetry = await fetch(`http://127.0.0.1:${port}/__launcher/retry`, { method: 'POST' });
      assert.equal(unauthRetry.status, 403);

      listeningPort = 0;
      const authRetry = await fetch(`http://127.0.0.1:${port}/__launcher/retry`, {
        method: 'POST',
        headers: { 'X-Sidecar-Token': 'secret-ui-tok', Origin: `http://127.0.0.1:${port}` },
      });
      assert.equal(authRetry.status, 200);

      for (let i = 0; i < 40 && !listeningPort; i++) {
        await new Promise((r) => setTimeout(r, 25));
      }
      assert.equal(listeningPort, port);

      // Unauthenticated GET / omits <pre class="output"> while keeping diagnostic card + Retry button
      const unauthFailed = await (await fetch(`http://127.0.0.1:${port}/`)).text();
      assert.match(unauthFailed, /Hardened Sidecar stopped/);
      assert.match(unauthFailed, /id="retry"/);
      assert.equal(unauthFailed.includes('SENSITIVE_DIAGNOSTIC_TOKEN'), false);
      assert.equal(unauthFailed.includes('<pre class="output">'), false);

      // Authenticated GET /?token=... includes <pre class="output">
      const authFailed = await (await fetch(`http://127.0.0.1:${port}/?token=secret-ui-tok`)).text();
      assert.match(authFailed, /SENSITIVE_DIAGNOSTIC_TOKEN=xyz-999/);
      assert.match(authFailed, /<pre class="output">/);

      // 4. Emit SIGINT while child === null (diagnostic HTTP server waiting) -> must resolve 0 and clean up listeners
      process.emit('SIGINT', 'SIGINT');
      const sigintExitCode = await launcherPromise;
      assert.equal(sigintExitCode, 0);

      assert.equal(process.listenerCount('SIGINT'), beforeListeners.SIGINT);
      assert.equal(process.listenerCount('SIGTERM'), beforeListeners.SIGTERM);
      assert.equal(process.listenerCount('SIGHUP'), beforeListeners.SIGHUP);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('VF-09 & VF-26: diagnostic page normalizes search, uses window.sidecar.fetch + X-Sidecar-Background-Poll + blob: URL_CHANGED, handles OPTIONS CORS, and forwards env to resolveNodeLoaderArgs', async () => {
    const { mkdirSync } = await import('node:fs');
    const vm = await import('node:vm');
    const dir = mkdtempSync(join(tmpdir(), 'kit-launcher-vf09-'));
    try {
      // VF-26: resolveNodeLoaderArgs rejects ADS colons / padded paths / relative USERPROFILE and runSidecarLauncher forwards { env }
      const validSdkRoot = join(dir, 'custom-home', '.gemini', 'antigravity');
      mkdirSync(join(validSdkRoot, 'lib', 'node_modules', 'sidecar_sdk'), { recursive: true });
      writeFileSync(join(validSdkRoot, 'lib', 'node_modules', 'sidecar_sdk', 'register_loader.js'), '// ok\n', 'utf8');

      const loaderFromHome = resolveNodeLoaderArgs([], {
        env: {
          ANTIGRAVITY_SIDECAR_APP_DATA_DIR: 'C:\\bad:ads',
          ANTIGRAVITY_APP_DATA_DIR: ` ${validSdkRoot} `,
          USERPROFILE: '../relative-home',
          HOME: join(dir, 'custom-home'),
        },
      });
      assert.ok(
        loaderFromHome.some((a) => a.includes('custom-home') && a.includes('register_loader.js')),
        `expected HOME fallback loader, got ${JSON.stringify(loaderFromHome)}`
      );

      let spawnedArgs = null;
      await runSidecarLauncher({
        entryScript: 'server.mjs',
        env: {
          ANTIGRAVITY_NODE_BIN: process.execPath,
          ANTIGRAVITY_SIDECAR_APP_DATA_DIR: validSdkRoot,
        },
        spawnFn: (_cmd, cArgs) => {
          spawnedArgs = cArgs;
          return {
            stdout: { on() {} },
            stderr: { on() {} },
            on(ev, cb) {
              if (ev === 'close') setImmediate(() => cb(0, null));
            },
          };
        },
      });
      assert.ok(
        Array.isArray(spawnedArgs) && spawnedArgs.some((a) => a.includes('register_loader.js')),
        `expected runSidecarLauncher to forward { env } to resolveNodeLoaderArgs, got ${JSON.stringify(spawnedArgs)}`
      );

      // VF-09: showPageUntilRetry OPTIONS preflight + CORS headers + non-loopback 403 on GET
      const port = await getFreePort();
      const abortCtrl = new AbortController();
      let listening = false;
      const pageWait = showPageUntilRetry('missing-deps', { title: 'Notes' }, {
        port,
        uiToken: 'tok-vf09',
        signal: abortCtrl.signal,
        onListening: () => {
          listening = true;
        },
      });
      for (let i = 0; i < 30 && !listening; i++) {
        await new Promise((r) => setTimeout(r, 20));
      }

      try {
        const badGetOrigin = await fetch(`http://127.0.0.1:${port}/`, {
          headers: { Origin: 'https://evil.example' },
        });
        assert.equal(badGetOrigin.status, 403);

        const optRes = await fetch(`http://127.0.0.1:${port}/__launcher/retry`, {
          method: 'OPTIONS',
          headers: { Origin: 'http://127.0.0.1:4100' },
        });
        assert.equal(optRes.status, 204);
        assert.equal(optRes.headers.get('access-control-allow-origin'), 'http://127.0.0.1:4100');
        assert.match(optRes.headers.get('access-control-allow-headers') || '', /X-Sidecar-Background-Poll/i);
      } finally {
        abortCtrl.abort();
        await pageWait;
      }

      // VF-09: Execute diagnostic page inline script in VM simulating SafeContentFrame blob: with bare search 'token=t1'
      const diagHtml = buildDiagnosticPageHtml('failed', { title: 'Notes', exitCode: 1 }, { pageId: 'pid-vf09' });
      const openTag = '<script>';
      const closeTag = '</script>';
      const scriptStart = diagHtml.indexOf(openTag);
      const scriptEnd = scriptStart >= 0 ? diagHtml.indexOf(closeTag, scriptStart + openTag.length) : -1;
      assert.ok(scriptStart >= 0 && scriptEnd > scriptStart, 'diagnostic HTML must contain inline <script>');
      const inlineScript = diagHtml.slice(scriptStart + openTag.length, scriptEnd);

      let clickHandler = null;
      const sidecarFetches = [];
      const parentMessages = [];
      const scheduledPolls = [];
      let reloaded = false;
      const btn = {
        disabled: false,
        textContent: 'Retry',
        addEventListener(ev, fn) {
          if (ev === 'click') clickHandler = fn;
        },
      };
      const parentWin = {
        postMessage(msg, targetOrigin) {
          parentMessages.push({ msg, targetOrigin });
        },
      };
      const win = {
        parent: parentWin,
        __ANTIGRAVITY_SIDECAR_SEARCH__: 'token=t1',
        sidecar: {
          async fetch(u, init) {
            sidecarFetches.push({ url: u, init });
            if (String(u).startsWith('/__launcher/retry')) {
              return { ok: true, text: async () => '{"ok":true}' };
            }
            return {
              ok: true,
              url: 'http://127.0.0.1:51234/?token=t1',
              text: async () => '<!doctype html><html><body>Recovered UI</body></html>',
            };
          },
        },
      };
      const loc = {
        protocol: 'blob:',
        href: 'blob:https://abc.scf.usercontent.goog/1234',
        search: '',
        reload() {
          reloaded = true;
        },
      };
      win.location = loc;

      vm.runInNewContext(inlineScript, {
        window: win,
        location: loc,
        document: { getElementById: (id) => (id === 'retry' ? btn : null) },
        URLSearchParams,
        fetch: async () => assert.fail('must prefer window.sidecar.fetch when available'),
        setTimeout: (fn) => {
          scheduledPolls.push(fn);
          return 1;
        },
      });

      assert.equal(typeof clickHandler, 'function');
      await clickHandler();
      assert.equal(sidecarFetches[0]?.url, '/__launcher/retry?token=t1');
      assert.equal(sidecarFetches[0]?.init?.headers?.['X-Sidecar-Token'], 't1');
      assert.equal(scheduledPolls.length, 1);

      await scheduledPolls[0]();
      assert.equal(sidecarFetches[1]?.url, './?token=t1');
      assert.equal(sidecarFetches[1]?.init?.headers?.['X-Sidecar-Token'], 't1');
      assert.equal(sidecarFetches[1]?.init?.headers?.['X-Sidecar-Background-Poll'], '1');
      assert.equal(reloaded, false, 'blob: frame must post URL_CHANGED instead of reloading revoked blob');
      assert.deepEqual(JSON.parse(JSON.stringify(parentMessages)), [
        {
          msg: { type: 'URL_CHANGED', path: 'http://127.0.0.1:51234/?token=t1' },
          targetOrigin: '*',
        },
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
