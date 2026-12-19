import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  callLsRpc,
  getLsConfig,
  persistSidecarRuntime,
  killSidecarProcessByPortOrPid,
  getSidecars,
  manageSidecar,
  getAllTrajectories,
  getUserStatus,
  createLsRpcCache,
} from '../lib/rpc.mjs';

// Fakes the PowerShell / lsof / ps lookups used by findListeningPids and isNodeProcess
function fakeExec({ owners = {}, names = {} }) {
  return (cmd, args) => {
    const line = [cmd, ...args].join(' ');
    const port = line.match(/LocalPort (\d+)|tcp:(\d+)/);
    if (port) return (owners[port[1] || port[2]] || []).join('\n') + '\n';
    const pid = line.match(/-Id (\d+)|-p (\d+)/);
    if (pid) return `${names[pid[1] || pid[2]] || ''}\n`;
    throw new Error(`unexpected command: ${line}`);
  };
}

describe('antigravity-sidecar-kit/rpc client, credential cache, and process restarter', () => {
  it('persists and reads runtime.json credentials when env vars are absent', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-rpc-cache-'));
    try {
      const saved = persistSidecarRuntime('hangar', {
        sidecarDataRoot: dir,
        env: {
          ANTIGRAVITY_SIDECAR_WEB_PORT: '51234',
          ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:59999',
          ANTIGRAVITY_CSRF_TOKEN: 'cached-token-abc',
        },
      });
      assert.equal(saved, true);

      const cfg = getLsConfig({ sidecarDataRoot: dir, env: {} });
      assert.equal(cfg.lsAddress, '127.0.0.1:59999');
      assert.equal(cfg.csrfToken, 'cached-token-abc');

      // Non-loopback addresses and malformed tokens in runtime.json are ignored
      writeFileSync(
        join(dir, 'hangar', 'data', 'runtime.json'),
        JSON.stringify({ lsAddress: 'evil.example.com:80', csrfToken: 'cached-token-abc' }),
        'utf8'
      );
      assert.deepEqual(getLsConfig({ sidecarDataRoot: dir, env: {} }), { lsAddress: '', csrfToken: '' });

      writeFileSync(
        join(dir, 'hangar', 'data', 'runtime.json'),
        JSON.stringify({ lsAddress: '127.0.0.1:59999', csrfToken: 'bad\r\ntoken' }),
        'utf8'
      );
      assert.deepEqual(getLsConfig({ sidecarDataRoot: dir, env: {} }), { lsAddress: '', csrfToken: '' });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('killSidecarProcessByPortOrPid only kills a runtime.json PID that still owns the sidecar port', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-rpc-kill-'));
    try {
      const dataDir = join(dir, 'demo-sc', 'data');
      mkdirSync(dataDir, { recursive: true });
      writeFileSync(join(dataDir, 'runtime.json'), JSON.stringify({ pid: 4242, webPort: 51234 }), 'utf8');

      // Stale PID: nothing listens on the recorded port, so the PID may belong to anything
      const killed = [];
      const stale = killSidecarProcessByPortOrPid('demo-sc', {
        sidecarDataRoot: dir,
        execFn: fakeExec({ owners: {} }),
        killFn: (pid) => killed.push(pid),
      });
      assert.deepEqual(stale, { restarted: false, reason: 'stale runtime.json' });
      assert.deepEqual(killed, []);

      // Port reused by another process: still not the sidecar
      const reused = killSidecarProcessByPortOrPid('demo-sc', {
        sidecarDataRoot: dir,
        execFn: fakeExec({ owners: { 51234: [7777] } }),
        killFn: (pid) => killed.push(pid),
      });
      assert.equal(reused.restarted, false);
      assert.deepEqual(killed, []);

      // Recorded PID still owns the port: safe to restart
      const live = killSidecarProcessByPortOrPid('demo-sc', {
        sidecarDataRoot: dir,
        execFn: fakeExec({ owners: { 51234: [4242] } }),
        killFn: (pid, sig) => killed.push({ pid, sig }),
      });
      assert.deepEqual(live, { restarted: true, method: 'pid:4242' });
      assert.deepEqual(killed, [{ pid: 4242, sig: 'SIGTERM' }]);

      // ASK-08: Stale/recycled non-Node launcherPid must NOT be killed when runtimePid is restarted
      writeFileSync(
        join(dataDir, 'runtime.json'),
        JSON.stringify({ pid: 4242, launcherPid: 9999, webPort: 51234 }),
        'utf8'
      );
      const killedWithLauncher = [];
      killSidecarProcessByPortOrPid('demo-sc', {
        sidecarDataRoot: dir,
        execFn: fakeExec({ owners: { 51234: [4242] }, names: { 9999: 'explorer', 4242: 'node' } }),
        killFn: (pid) => killedWithLauncher.push(pid),
        platform: 'linux',
      });
      assert.deepEqual(killedWithLauncher, [4242], 'must not kill non-Node recycled launcherPid 9999');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('killSidecarProcessByPortOrPid falls back to the logged port but only kills node processes', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-rpc-kill-log-'));
    try {
      const logsDir = join(dir, 'demo-sc', 'logs');
      mkdirSync(logsDir, { recursive: true });
      writeFileSync(
        join(logsDir, 'sidecar.log'),
        '[sidecar] listening on 127.0.0.1:61111\n[sidecar] listening on 127.0.0.1:62222\n',
        'utf8'
      );

      const notNode = [];
      const resNotNode = killSidecarProcessByPortOrPid('demo-sc', {
        sidecarDataRoot: dir,
        execFn: fakeExec({ owners: { 62222: [888888] }, names: { 888888: 'chrome' } }),
        killFn: (pid) => notNode.push(pid),
      });
      assert.equal(resNotNode.restarted, false);
      assert.deepEqual(notNode, []);

      const portKilled = [];
      const res = killSidecarProcessByPortOrPid('demo-sc', {
        sidecarDataRoot: dir,
        execFn: fakeExec({ owners: { 62222: [888888] }, names: { 888888: '/usr/local/bin/node' } }),
        killFn: (pid) => portKilled.push(pid),
      });
      assert.deepEqual(res, { restarted: true, method: 'port:62222->pid:888888' });
      assert.deepEqual(portKilled, [888888]);

      // No runtime.json and no log: never kill anything
      const none = killSidecarProcessByPortOrPid('missing-sc', {
        sidecarDataRoot: dir,
        execFn: () => assert.fail('should not query processes'),
        killFn: () => assert.fail('should not kill'),
      });
      assert.deepEqual(none, { restarted: false });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('persists runtime.json owner-only and never pairs an address with a token cached for another server', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-rpc-perm-'));
    try {
      persistSidecarRuntime('a', {
        sidecarDataRoot: dir,
        env: {
          ANTIGRAVITY_SIDECAR_WEB_PORT: '1',
          ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:1111',
          ANTIGRAVITY_CSRF_TOKEN: 'token-for-1111',
        },
      });
      persistSidecarRuntime('b', {
        sidecarDataRoot: dir,
        env: {
          ANTIGRAVITY_SIDECAR_WEB_PORT: '2',
          ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:2222',
          ANTIGRAVITY_CSRF_TOKEN: 'token-for-2222',
        },
      });

      const cfg = getLsConfig({ sidecarDataRoot: dir, env: { ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:2222' } });
      assert.deepEqual(cfg, { lsAddress: '127.0.0.1:2222', csrfToken: 'token-for-2222' });
      const unknown = getLsConfig({ sidecarDataRoot: dir, env: { ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:3333' } });
      assert.equal(unknown.csrfToken, '');

      // KIT-03: In ANTIGRAVITY_AGENT=1 run_command shells, prefer sidecar runtime.json credentials
      const agentCfg = getLsConfig({
        sidecarDataRoot: dir,
        sidecarId: 'b',
        env: {
          ANTIGRAVITY_AGENT: '1',
          ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:9999',
          ANTIGRAVITY_CSRF_TOKEN: 'run-command-restricted-token',
        },
      });
      assert.deepEqual(agentCfg, { lsAddress: '127.0.0.1:2222', csrfToken: 'token-for-2222' });

      // Sidecar processes themselves (with ANTIGRAVITY_SIDECAR_WEB_PORT set) still honor their own env
      const sidecarOwnCfg = getLsConfig({
        sidecarDataRoot: dir,
        env: {
          ANTIGRAVITY_AGENT: '1',
          ANTIGRAVITY_SIDECAR_WEB_PORT: '55000',
          ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:4444',
          ANTIGRAVITY_CSRF_TOKEN: 'own-sidecar-token',
        },
      });
      assert.deepEqual(sidecarOwnCfg, { lsAddress: '127.0.0.1:4444', csrfToken: 'own-sidecar-token' });

      // KIT-09: 2-level <plugin>/<sidecar>/data/runtime.json and ANTIGRAVITY_EXECUTABLE_DATA_DIR
      const execDir = join(dir, 'custom-exec-data');
      persistSidecarRuntime('agy-plugin-porter/cockpit', {
        env: {
          ANTIGRAVITY_EXECUTABLE_DATA_DIR: execDir,
          ANTIGRAVITY_SIDECAR_WEB_PORT: '53821',
          ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:7777',
          ANTIGRAVITY_CSRF_TOKEN: 'plugin-tok-7777',
        },
      });
      const twoLevelCfg = getLsConfig({
        sidecarId: 'agy-plugin-porter--cockpit',
        env: { ANTIGRAVITY_EXECUTABLE_DATA_DIR: execDir },
      });
      assert.deepEqual(twoLevelCfg, { lsAddress: '127.0.0.1:7777', csrfToken: 'plugin-tok-7777' });

      if (process.platform === 'win32') {
        t.diagnostic('POSIX file modes not applicable on Windows');
        return;
      }
      assert.equal(statSync(join(dir, 'a', 'data', 'runtime.json')).mode & 0o777, 0o600);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('callLsRpc and convenience wrappers send CSRF header and handle HTTP errors', async () => {
    const calls = [];
    const mockFetch = async (url, init) => {
      calls.push({ url, init });
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true }),
      };
    };
    const opts = { lsAddress: '127.0.0.1:50000', csrfToken: 'tok-1', fetchFn: mockFetch };

    await getSidecars(opts);
    await manageSidecar('context-monitor', 'SIDECAR_ACTION_RESTART', opts);
    await getAllTrajectories(opts);
    await getUserStatus(opts);

    assert.equal(calls.length, 4);
    assert.ok(calls[0].url.endsWith('/GetSidecars'));
    assert.ok(calls[1].url.endsWith('/ManageSidecar'));
    assert.equal(calls[1].init.headers['x-codeium-csrf-token'], 'tok-1');
    assert.deepEqual(JSON.parse(calls[1].init.body), {
      action: 'SIDECAR_ACTION_RESTART',
      sidecarId: 'context-monitor',
    });

    const rpcMod = await import('../lib/rpc.mjs');
    const streamMockFetch = async (url, init) => {
      calls.push({ url, init });
      const bodyFrames = rpcMod.encodeConnectFrame({ logs: 'line 1\nline 2\n' }, 0);
      return {
        ok: true,
        status: 200,
        arrayBuffer: async () => bodyFrames.buffer.slice(bodyFrames.byteOffset, bodyFrames.byteOffset + bodyFrames.byteLength),
      };
    };
    const logsRes = await rpcMod.getSidecarLogs('hangar', {
      ...opts,
      fetchFn: streamMockFetch,
      logFileName: 'sidecar.log',
      maxLines: 50,
    });
    assert.equal(logsRes.logs, 'line 1\nline 2\n');
    await rpcMod.getSidecarEvents('hangar', opts);
    await rpcMod.listSidecarLogFiles('hangar', opts);
    await rpcMod.resolveSidecarConfig('hangar', {
      ...opts,
      argumentValues: { LOG_LEVEL: 'debug' },
    });
    assert.ok(calls[4].url.endsWith('/GetSidecarLogs'));
    assert.equal(calls[4].init.headers['Content-Type'], 'application/connect+json');
    assert.equal(calls[4].init.headers['Connect-Protocol-Version'], '1');
    const decodedLogReq = rpcMod.parseConnectFrames(calls[4].init.body).frames[0];
    assert.deepEqual(decodedLogReq.data, {
      sidecarId: 'hangar',
      logFilename: 'sidecar.log',
      tailLines: 50,
    });
    assert.ok(calls[5].url.endsWith('/GetSidecarEvents'));
    assert.ok(calls[6].url.endsWith('/ListSidecarLogFiles'));
    assert.ok(calls[7].url.endsWith('/ResolveSidecarConfig'));
    assert.deepEqual(JSON.parse(calls[7].init.body), {
      sidecarId: 'hangar',
      argumentValues: { LOG_LEVEL: 'debug' },
    });

    // KIT-10: getTrajectorySummaries merges multi-frame JetboxSubscribeToSummaries updates
    const batchA = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`c-${i}`, { summary: `S${i}` }]));
    const batchB = { 'c-100': { summary: 'S100' } };
    const sumOut = await rpcMod.getTrajectorySummaries({
      ...opts,
      fetchFn: async (url, init) => {
        calls.push({ url, init });
        const joined = Buffer.concat([
          rpcMod.encodeConnectFrame({ updates: batchA, deletes: [] }, 0),
          rpcMod.encodeConnectFrame({ updates: batchB, deletes: ['c-0'] }, 0),
        ]);
        return {
          ok: true,
          status: 200,
          arrayBuffer: async () => joined.buffer.slice(joined.byteOffset, joined.byteOffset + joined.byteLength),
        };
      },
    });
    assert.ok(calls[8].url.endsWith('/JetboxSubscribeToSummaries'));
    assert.equal(Object.keys(sumOut.trajectorySummaries).length, 100);
    assert.equal(sumOut.trajectorySummaries['c-0'], undefined);
    assert.equal(sumOut.trajectorySummaries['c-100'].summary, 'S100');

    await assert.rejects(
      () =>
        rpcMod.getSidecarLogs('hangar', {
          lsAddress: '127.0.0.1:50000',
          csrfToken: 'tok-1',
          fetchFn: async () => {
            const errFrame = rpcMod.encodeConnectFrame(
              { error: { code: 'invalid_argument', message: 'unknown sidecar' } },
              0x02
            );
            return {
              ok: true,
              status: 200,
              arrayBuffer: async () => errFrame.buffer.slice(errFrame.byteOffset, errFrame.byteOffset + errFrame.byteLength),
            };
          },
        }),
      /LanguageServerService\/GetSidecarLogs failed: unknown sidecar/
    );

    await assert.rejects(
      () =>
        callLsRpc(
          'GetSidecars',
          {},
          {
            lsAddress: '127.0.0.1:50000',
            csrfToken: 'tok-1',
            fetchFn: async () => ({
              ok: false,
              status: 500,
              text: async () => JSON.stringify({ message: 'internal failure' }),
            }),
          }
        ),
      /LanguageServerService\/GetSidecars failed: internal failure/
    );
  });

  describe('createLsRpcCache', () => {
    const lsOpts = { lsAddress: '127.0.0.1:50000', csrfToken: 'tok-1' };

    // rpcFn whose calls stay pending until the test settles them
    function deferredRpc() {
      const calls = [];
      const rpcFn = (method, body) =>
        new Promise((resolve, reject) => calls.push({ method, body, resolve, reject }));
      return { calls, rpcFn };
    }
    const flush = () => new Promise((r) => setImmediate(r));

    it('merges concurrent identical calls into one request', async () => {
      const { calls, rpcFn } = deferredRpc();
      const cache = createLsRpcCache({ rpcFn });
      const a = cache.call('GetCascadeTrajectorySteps', { cascadeId: 'c1' }, lsOpts);
      const b = cache.call('GetCascadeTrajectorySteps', { cascadeId: 'c1' }, lsOpts);
      const other = cache.call('GetCascadeTrajectorySteps', { cascadeId: 'c2' }, lsOpts);
      await flush();
      assert.equal(calls.length, 2);
      calls[0].resolve({ steps: [1] });
      calls[1].resolve({ steps: [2] });
      assert.deepEqual(await a, { steps: [1] });
      assert.equal(await b, await a);
      assert.deepEqual(await other, { steps: [2] });

      // Default TTL is 0: once settled, the next call goes back to the server
      cache.call('GetCascadeTrajectorySteps', { cascadeId: 'c1' }, lsOpts);
      await flush();
      assert.equal(calls.length, 3);
    });

    it('caches per method TTL and keys by Language Server address', async () => {
      let t = 1000;
      const calls = [];
      const cache = createLsRpcCache({
        ttlMs: { GetUserStatus: 30_000 },
        defaultTtlMs: 2000,
        now: () => t,
        rpcFn: async (method, _body, opts) => {
          calls.push(`${opts.lsAddress}/${method}`);
          return { n: calls.length };
        },
      });

      assert.deepEqual(await cache.call('GetUserStatus', {}, lsOpts), { n: 1 });
      assert.deepEqual(await cache.call('GetMcpServerStates', {}, lsOpts), { n: 2 });
      t += 1999;
      assert.deepEqual(await cache.call('GetUserStatus', {}, lsOpts), { n: 1 });
      assert.deepEqual(await cache.call('GetMcpServerStates', {}, lsOpts), { n: 2 });
      t += 1;
      assert.deepEqual(await cache.call('GetMcpServerStates', {}, lsOpts), { n: 3 });
      assert.deepEqual(await cache.call('GetUserStatus', {}, lsOpts), { n: 1 });
      t += 28_000;
      assert.deepEqual(await cache.call('GetUserStatus', {}, lsOpts), { n: 4 });

      const otherLs = { lsAddress: '127.0.0.1:50001', csrfToken: 'tok-2' };
      assert.deepEqual(await cache.call('GetUserStatus', {}, otherLs), { n: 5 });
      assert.deepEqual(calls.slice(-1), ['127.0.0.1:50001/GetUserStatus']);
    });

    it('never caches failures', async () => {
      let fail = true;
      let count = 0;
      const cache = createLsRpcCache({
        defaultTtlMs: 60_000,
        rpcFn: async () => {
          count++;
          if (fail) throw new Error('LS busy');
          return { ok: true };
        },
      });
      await assert.rejects(() => cache.call('GetUserStatus', {}, lsOpts), /LS busy/);
      fail = false;
      assert.deepEqual(await cache.call('GetUserStatus', {}, lsOpts), { ok: true });
      assert.deepEqual(await cache.call('GetUserStatus', {}, lsOpts), { ok: true });
      assert.equal(count, 2);
    });

    it('invalidate drops chosen methods, or everything, including in-flight calls', async () => {
      const { calls, rpcFn } = deferredRpc();
      const cache = createLsRpcCache({ defaultTtlMs: 60_000, rpcFn });

      const first = cache.call('GetMcpServerStates', {}, lsOpts);
      cache.call('GetUserStatus', {}, lsOpts);
      await flush();
      calls[1].resolve({ user: 1 });
      await flush();

      // Invalidated mid-flight: the late answer still reaches its caller but is not cached
      cache.invalidate('GetMcpServerStates');
      calls[0].resolve({ states: 'stale' });
      assert.deepEqual(await first, { states: 'stale' });
      const fresh = cache.call('GetMcpServerStates', {}, lsOpts);
      await flush();
      assert.equal(calls.length, 3);
      calls[2].resolve({ states: 'fresh' });
      assert.deepEqual(await fresh, { states: 'fresh' });

      // Untouched methods stay cached
      assert.deepEqual(await cache.call('GetUserStatus', {}, lsOpts), { user: 1 });
      assert.equal(calls.length, 3);

      cache.invalidate();
      cache.call('GetUserStatus', {}, lsOpts);
      cache.call('GetMcpServerStates', {}, lsOpts);
      await flush();
      assert.equal(calls.length, 5);
    });

    it('defaults to callLsRpc over HTTP', async () => {
      let hits = 0;
      const fetchFn = async () => {
        hits++;
        return { ok: true, status: 200, text: async () => '{"sidecars":[]}' };
      };
      const cache = createLsRpcCache({ defaultTtlMs: 60_000 });
      const opts = { ...lsOpts, fetchFn };
      const [a, b] = await Promise.all([cache.call('GetSidecars', {}, opts), cache.call('GetSidecars', {}, opts)]);
      assert.deepEqual(a, { sidecars: [] });
      assert.equal(a, b);
      assert.equal(hits, 1);
    });
  });

  it('exposes createSingleFlightPoller and extractCsrfToken (F-08, F-10, XREPO-02)', async () => {
    const rpcMod = await import('../lib/rpc.mjs');
    assert.equal(typeof rpcMod.createSingleFlightPoller, 'function');
    assert.equal(typeof rpcMod.extractCsrfToken, 'function');
    assert.equal(rpcMod.extractCsrfToken('--csrf_token="abc.def/123+456="'), 'abc.def/123+456=');
    assert.equal(rpcMod.extractCsrfToken("--csrf-token 'tok_99.1'"), 'tok_99.1');

    let inFlight = 0;
    let maxInFlight = 0;
    let errors = 0;
    let runs = 0;
    const poller = rpcMod.createSingleFlightPoller(
      async () => {
        runs++;
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 25));
        inFlight--;
        if (runs === 1) throw new Error('boom');
      },
      { intervalMs: 20, onError: () => { errors++; } }
    );
    poller.start();
    await Promise.all([poller.trigger(), poller.trigger()]);
    poller.stop();
    assert.equal(maxInFlight, 1);
    assert.equal(errors, 1);
  });

  it('resolves browser DevTools WebSocket URL from AGY_BROWSER_WS_URL or AGY_BROWSER_ACTIVE_PORT_FILE [KIT-17]', async () => {
    const rpcMod = await import('../lib/rpc.mjs');
    assert.equal(
      rpcMod.resolveBrowserWsUrl({ env: { AGY_BROWSER_WS_URL: 'ws://127.0.0.1:9333/devtools/browser/abc' } }),
      'ws://127.0.0.1:9333/devtools/browser/abc'
    );
    const dir = mkdtempSync(join(tmpdir(), 'kit-browser-port-'));
    try {
      const portFile = join(dir, 'DevToolsActivePort');
      writeFileSync(portFile, '9222\n/devtools/browser/uuid-2312\n', 'utf8');
      assert.equal(
        rpcMod.resolveBrowserWsUrl({ env: { AGY_BROWSER_ACTIVE_PORT_FILE: portFile } }),
        'ws://127.0.0.1:9222/devtools/browser/uuid-2312'
      );
      assert.equal(rpcMod.resolveBrowserWsUrl({ env: {} }), '');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('prefers live-PID and newest-mtime runtime.json over stale alphabetical entries', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-rpc-liveness-'));
    try {
      const writeRuntime = (name, payload, mtimeSec) => {
        const dataDir = join(dir, name, 'data');
        mkdirSync(dataDir, { recursive: true });
        const p = join(dataDir, 'runtime.json');
        writeFileSync(p, JSON.stringify(payload) + '\n', 'utf8');
        // Set deterministic mtime via fs.utimesSync imported dynamically or at top
        return p;
      };
      const pAlpha = writeRuntime('alpha-dead', {
        pid: 999999,
        launcherPid: 999998,
        webPort: 49001,
        lsAddress: '127.0.0.1:49279',
        csrfToken: 'dead-token-alpha',
      });
      const pBeta = writeRuntime('beta-old-live', {
        pid: process.pid,
        webPort: 50001,
        lsAddress: '127.0.0.1:50001',
        csrfToken: 'old-live-token',
      });
      const pZeta = writeRuntime('zeta-new-live', {
        pid: process.pid,
        webPort: 53336,
        lsAddress: '127.0.0.1:53336',
        csrfToken: 'new-live-token',
      });

      const nowSec = Math.floor(Date.now() / 1000);
      // Even give dead alpha the NEWEST mtime to prove live PID beats dead PID,
      // and zeta newer mtime than beta to prove mtime breaks ties among live PIDs!
      utimesSync(pAlpha, nowSec + 100, nowSec + 100);
      utimesSync(pBeta, nowSec - 60, nowSec - 60);
      utimesSync(pZeta, nowSec, nowSec);

      const killProbe = (pid) => {
        if (pid === process.pid) return true;
        const err = new Error('ESRCH');
        err.code = 'ESRCH';
        throw err;
      };

      const cfg = getLsConfig({
        sidecarDataRoot: dir,
        killFn: killProbe,
        env: {
          ANTIGRAVITY_AGENT: '1',
          ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:59000',
          ANTIGRAVITY_CSRF_TOKEN: 'restricted-agent-token',
        },
      });
      assert.deepEqual(cfg, { lsAddress: '127.0.0.1:53336', csrfToken: 'new-live-token' });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('advances past recycled-PID dead ports in both callLsRpc and callLsStreamRpc before agent gateway fallback', async () => {
    const rpcMod = await import('../lib/rpc.mjs');
    assert.equal(typeof rpcMod.isPidAlive, 'function');
    assert.equal(typeof rpcMod.listCachedLsCredentials, 'function');

    // EPERM counts as alive; ESRCH counts as dead
    assert.equal(
      rpcMod.isPidAlive(1234, {
        killFn: () => {
          const e = new Error('EPERM');
          e.code = 'EPERM';
          throw e;
        },
      }),
      true
    );
    assert.equal(
      rpcMod.isPidAlive(1234, {
        killFn: () => {
          const e = new Error('ESRCH');
          e.code = 'ESRCH';
          throw e;
        },
      }),
      false
    );

    const dir = mkdtempSync(join(tmpdir(), 'kit-rpc-fallback-'));
    try {
      const nowSec = Math.floor(Date.now() / 1000);
      for (const [name, port, tok, offset] of [
        ['alpha-recycled', 49279, 'stale-tok', 20],
        ['hangar', 53336, 'live-sidecar-tok', 10],
      ]) {
        const d = join(dir, name, 'data');
        mkdirSync(d, { recursive: true });
        const p = join(d, 'runtime.json');
        writeFileSync(p, JSON.stringify({ pid: process.pid, lsAddress: `127.0.0.1:${port}`, csrfToken: tok }), 'utf8');
        utimesSync(p, nowSec + offset, nowSec + offset);
      }

      const agentEnv = {
        ANTIGRAVITY_AGENT: '1',
        ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:59999',
        ANTIGRAVITY_CSRF_TOKEN: 'agent-gw-tok',
      };

      // 1. Unary + Stream advance from dead 49279 -> live 53336 without falling back to restricted 59999
      const seenUnary = [];
      const unaryRes = await getSidecars({
        sidecarDataRoot: dir,
        env: agentEnv,
        fetchFn: async (url, init) => {
          seenUnary.push({ url, tok: init.headers['x-codeium-csrf-token'] });
          if (url.includes(':49279/')) throw new TypeError('fetch failed');
          return { ok: true, status: 200, text: async () => JSON.stringify({ sidecars: ['ok'] }) };
        },
      });
      assert.deepEqual(unaryRes, { sidecars: ['ok'] });
      assert.deepEqual(
        seenUnary.map((x) => x.tok),
        ['stale-tok', 'live-sidecar-tok']
      );

      const seenStream = [];
      const logsRes = await rpcMod.getSidecarLogs('context-monitor', {
        sidecarDataRoot: dir,
        env: agentEnv,
        tailLines: 5,
        fetchFn: async (url, init) => {
          seenStream.push({ url, tok: init.headers['x-codeium-csrf-token'] });
          if (url.includes(':49279/')) throw new TypeError('fetch failed');
          const frame = rpcMod.encodeConnectFrame({ logs: 'ok-line\n' }, 0);
          return {
            ok: true,
            status: 200,
            arrayBuffer: async () => frame.buffer.slice(frame.byteOffset, frame.byteOffset + frame.byteLength),
          };
        },
      });
      assert.equal(logsRes.logs, 'ok-line\n');
      assert.deepEqual(
        seenStream.map((x) => x.tok),
        ['stale-tok', 'live-sidecar-tok']
      );

      // 2. If all cached sidecars fail connection, both fall back to allowAgentGateway (59999)
      const seenAllDead = [];
      const gwLogs = await rpcMod.getSidecarLogs('context-monitor', {
        sidecarDataRoot: dir,
        env: agentEnv,
        fetchFn: async (url, init) => {
          seenAllDead.push(init.headers['x-codeium-csrf-token']);
          if (!url.includes(':59999/')) throw new TypeError('fetch failed');
          const frame = rpcMod.encodeConnectFrame({ logs: 'from-gw\n' }, 0);
          return {
            ok: true,
            status: 200,
            arrayBuffer: async () => frame.buffer.slice(frame.byteOffset, frame.byteOffset + frame.byteLength),
          };
        },
      });
      assert.equal(gwLogs.logs, 'from-gw\n');
      assert.deepEqual(seenAllDead, ['stale-tok', 'live-sidecar-tok', 'agent-gw-tok']);

      // 3. Mid-stream error after >=1 frame must NOT replay the stream on another credential
      let midStreamCalls = 0;
      await assert.rejects(
        () =>
          rpcMod.callLsStreamRpc(
            'GetSidecarLogs',
            { sidecarId: 'context-monitor' },
            {
              sidecarDataRoot: dir,
              env: agentEnv,
              maxFrames: 5,
              fetchFn: async () => {
                midStreamCalls++;
                let step = 0;
                return {
                  ok: true,
                  status: 200,
                  body: {
                    getReader: () => ({
                      read: async () => {
                        step++;
                        if (step === 1) return { done: false, value: rpcMod.encodeConnectFrame({ logs: 'part1\n' }, 0) };
                        throw new Error('socket reset mid-stream');
                      },
                      cancel: async () => {},
                    }),
                  },
                };
              },
            }
          ),
        /socket reset mid-stream/
      );
      assert.equal(midStreamCalls, 1, 'must not replay stream once frames were already emitted');

      // 4. allowAgentGateway permission_denied before frames upgrades stream to cached sidecar credentials
      const seenPermUpgrade = [];
      const permLogs = await rpcMod.getSidecarLogs('hangar', {
        sidecarDataRoot: dir,
        sidecarId: 'hangar',
        allowAgentGateway: true,
        env: agentEnv,
        fetchFn: async (url, init) => {
          seenPermUpgrade.push(init.headers['x-codeium-csrf-token']);
          if (url.includes(':59999/')) {
            const errFrame = rpcMod.encodeConnectFrame(
              { error: { code: 'permission_denied', message: 'not allowed for principal run_command' } },
              0x02
            );
            return {
              ok: true,
              status: 200,
              arrayBuffer: async () => errFrame.buffer.slice(errFrame.byteOffset, errFrame.byteOffset + errFrame.byteLength),
            };
          }
          const okFrame = rpcMod.encodeConnectFrame({ logs: 'upgraded\n' }, 0);
          return {
            ok: true,
            status: 200,
            arrayBuffer: async () => okFrame.buffer.slice(okFrame.byteOffset, okFrame.byteOffset + okFrame.byteLength),
          };
        },
      });
      assert.equal(permLogs.logs, 'upgraded\n');
      assert.deepEqual(seenPermUpgrade, ['agent-gw-tok', 'live-sidecar-tok']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('resolves sidecar_data root without double-nesting ANTIGRAVITY_EXECUTABLE_DATA_DIR and recovers legacy 1.8.0 double-nested runtime.json', async () => {
    const { resolveSidecarDataRoot } = await import('../lib/config.mjs');
    const rpcMod = await import('../lib/rpc.mjs');
    const home = mkdtempSync(join(tmpdir(), 'kit-exec-data-'));
    try {
      const appDir = join(home, '.gemini', 'antigravity');
      const sidecarRoot = join(appDir, 'sidecar_data');
      // Real Antigravity 2.32.x sidecar env: ANTIGRAVITY_EXECUTABLE_DATA_DIR is <app_data_dir>/sidecar_data/<id>/data
      const hangarExecData = join(sidecarRoot, 'hangar', 'data');
      const cockpitExecData = join(sidecarRoot, 'agy-plugin-porter', 'cockpit', 'data');

      assert.equal(
        resolveSidecarDataRoot({
          ANTIGRAVITY_APP_DATA_DIR: appDir,
          ANTIGRAVITY_EXECUTABLE_DATA_DIR: hangarExecData,
        }),
        sidecarRoot
      );
      assert.equal(
        resolveSidecarDataRoot({
          ANTIGRAVITY_EXECUTABLE_DATA_DIR: cockpitExecData,
        }),
        sidecarRoot
      );

      // Persist inside Hangar sidecar process, then read from external agent shell without ANTIGRAVITY_EXECUTABLE_DATA_DIR
      persistSidecarRuntime('hangar', {
        env: {
          ANTIGRAVITY_APP_DATA_DIR: appDir,
          ANTIGRAVITY_EXECUTABLE_DATA_DIR: hangarExecData,
          ANTIGRAVITY_SIDECAR_WEB_PORT: '60548',
          ANTIGRAVITY_LS_ADDRESS: 'localhost:53336',
          ANTIGRAVITY_CSRF_TOKEN: 'live-hangar-tok',
        },
      });
      const fromAgentShell = getLsConfig({
        env: {
          USERPROFILE: home,
          HOME: home,
          ANTIGRAVITY_AGENT: '1',
          ANTIGRAVITY_LS_ADDRESS: 'localhost:53336',
          ANTIGRAVITY_CSRF_TOKEN: 'run-cmd-tok',
        },
      });
      assert.deepEqual(fromAgentShell, { lsAddress: 'localhost:53336', csrfToken: 'live-hangar-tok' });

      // Legacy 1.8.0 double-nested runtime.json (<sidecar_data>/context-monitor/data/sidecar_data/context-monitor/data/runtime.json)
      const legacyNested = join(sidecarRoot, 'context-monitor', 'data', 'sidecar_data', 'context-monitor', 'data');
      mkdirSync(legacyNested, { recursive: true });
      writeFileSync(
        join(legacyNested, 'runtime.json'),
        JSON.stringify({ pid: process.pid, webPort: 60545, lsAddress: 'localhost:53337', csrfToken: 'legacy-nested-tok' })
      );
      const list = rpcMod.listCachedLsCredentials(sidecarRoot, 'context-monitor');
      assert.equal(list[0].csrfToken, 'legacy-nested-tok');
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  it('2.39.0 callConversationServiceRpc, createHydrationGuard, and getTrajectorySummaries offlineRemoteControlCache filter', async () => {
    const rpcMod = await import('../lib/rpc.mjs');

    // 1. callConversationServiceRpc sends x-antigravity-csrf-token to /product.v1.ConversationService/<method>
    let seenReq = null;
    const convRes = await rpcMod.callConversationServiceRpc(
      'GetConversation',
      { id: 'conv-123' },
      {
        lsAddress: '127.0.0.1:59999',
        csrfToken: 'tok-cs',
        fetchFn: async (url, init) => {
          seenReq = { url, headers: init.headers, body: JSON.parse(init.body) };
          return { ok: true, status: 200, text: async () => JSON.stringify({ conversation: { id: 'conv-123' } }) };
        },
      }
    );
    assert.equal(seenReq.url, 'http://127.0.0.1:59999/product.v1.ConversationService/GetConversation');
    assert.equal(seenReq.headers['x-antigravity-csrf-token'], 'tok-cs');
    assert.equal(convRes.conversation.id, 'conv-123');

    // 2. getTrajectorySummaries skips offlineRemoteControlCache === true unless includeOfflineCache === true
    const frameBuf = rpcMod.encodeConnectFrame({
      updates: {
        'c-real': { summary: 'Real', offlineRemoteControlCache: false },
        'c-offline': { summary: 'Cached remote', offlineRemoteControlCache: true },
      },
    });
    const endBuf = rpcMod.encodeConnectFrame({}, 0x02);
    const makeStreamFetch = () => async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => Buffer.concat([frameBuf, endBuf]),
    });
    const filtered = await rpcMod.getTrajectorySummaries({
      lsAddress: '127.0.0.1:59999',
      csrfToken: 'tok-cs',
      fetchFn: makeStreamFetch(),
    });
    assert.deepEqual(Object.keys(filtered.trajectorySummaries), ['c-real']);
    const unfiltered = await rpcMod.getTrajectorySummaries({
      lsAddress: '127.0.0.1:59999',
      csrfToken: 'tok-cs',
      includeOfflineCache: true,
      fetchFn: makeStreamFetch(),
    });
    assert.deepEqual(Object.keys(unfiltered.trajectorySummaries).sort(), ['c-offline', 'c-real']);

    // 3. createHydrationGuard bypasses queue when inRam === true and serializes cold hydrations
    let peak = 0;
    let cur = 0;
    const guard = rpcMod.createHydrationGuard({ maxConcurrent: 1, cooldownMs: 5 });
    const coldJob = () =>
      guard.run(async () => {
        cur += 1;
        peak = Math.max(peak, cur);
        await new Promise((r) => setTimeout(r, 10));
        cur -= 1;
        return 'ok';
      });
    const [a, b, warm] = await Promise.all([coldJob(), coldJob(), guard.run(() => 'warm', { inRam: true })]);
    assert.deepEqual([a, b, warm], ['ok', 'ok', 'warm']);
    assert.equal(peak, 1, 'cold trajectory hydrations must never overlap');
  });

  it('2.41.3 revoked sidecar CSRF token: rotates fallbackQueue on HTTP 401 / unauthenticated in callLsRpc and callLsStreamRpc', async () => {
    const rpcMod = await import('../lib/rpc.mjs');
    const dir = mkdtempSync(join(tmpdir(), 'kit-rpc-revoked-'));
    try {
      const nowSec = Math.floor(Date.now() / 1000);
      for (const [name, port, tok, offset] of [
        ['disabled-sidecar', 54001, 'revoked-tok', 20],
        ['active-sidecar', 54002, 'valid-tok', 10],
      ]) {
        const d = join(dir, name, 'data');
        mkdirSync(d, { recursive: true });
        const p = join(d, 'runtime.json');
        writeFileSync(p, JSON.stringify({ pid: process.pid, lsAddress: `127.0.0.1:${port}`, csrfToken: tok }), 'utf8');
        utimesSync(p, nowSec + offset, nowSec + offset);
      }

      const env = { ANTIGRAVITY_AGENT: '1' };
      const unaryTokens = [];
      const unaryRes = await rpcMod.callLsRpc('GetAllSidecars', {}, {
        sidecarDataRoot: dir,
        env,
        killFn: () => true,
        fetchFn: async (_url, init) => {
          const tok = init.headers['x-codeium-csrf-token'];
          unaryTokens.push(tok);
          if (tok === 'revoked-tok') {
            return { ok: false, status: 401, text: async () => JSON.stringify({ code: 'unauthenticated', message: 'invalid CSRF token' }) };
          }
          return { ok: true, status: 200, text: async () => JSON.stringify({ sidecars: [{ sidecarId: 'active' }] }) };
        },
      });
      assert.deepEqual(unaryTokens, ['revoked-tok', 'valid-tok']);
      assert.deepEqual(unaryRes.sidecars, [{ sidecarId: 'active' }]);

      const streamTokens = [];
      const okFrame = rpcMod.encodeConnectFrame({ ok: true });
      const endFrame = rpcMod.encodeConnectFrame({}, 0x02);
      const errEndFrame = rpcMod.encodeConnectFrame({ error: { code: 'unauthenticated', message: 'invalid CSRF token' } }, 0x02);
      const streamRes = await rpcMod.callLsStreamRpc('JetboxSubscribeToSummaries', {}, {
        sidecarDataRoot: dir,
        env,
        killFn: () => true,
        fetchFn: async (_url, init) => {
          const tok = init.headers['x-codeium-csrf-token'];
          streamTokens.push(tok);
          if (tok === 'revoked-tok') {
            return { ok: true, status: 200, arrayBuffer: async () => errEndFrame };
          }
          return { ok: true, status: 200, arrayBuffer: async () => Buffer.concat([okFrame, endFrame]) };
        },
      });
      assert.deepEqual(streamTokens, ['revoked-tok', 'valid-tok']);
      assert.deepEqual(streamRes, [{ ok: true }]);

      // H-3: pinned ANTIGRAVITY_LS_ADDRESS in agentEnv must stay on same LS (no cross-LS bleed to newer window),
      // must not amplify TimeoutError across fallbackQueue, and must not loop back to revoked token on permission_denied.
      const dirPinned = mkdtempSync(join(tmpdir(), 'kit-rpc-pinned-'));
      try {
        for (const [name, port, tok, offset] of [
          ['lsA-disabled', 54101, 'revoked-A', 30],
          ['lsB-foreign-newer', 54202, 'foreign-B', 50],
          ['lsA-sibling', 54101, 'sibling-A', 10],
        ]) {
          const d = join(dirPinned, name, 'data');
          mkdirSync(d, { recursive: true });
          const p = join(d, 'runtime.json');
          writeFileSync(p, JSON.stringify({ pid: process.pid, lsAddress: `127.0.0.1:${port}`, csrfToken: tok }), 'utf8');
          utimesSync(p, nowSec + offset, nowSec + offset);
        }
        const pinnedEnv = {
          ANTIGRAVITY_AGENT: '1',
          ANTIGRAVITY_LS_ADDRESS: '127.0.0.1:54101',
          ANTIGRAVITY_CSRF_TOKEN: 'gw-A',
        };
        const hitUrls = [];
        await rpcMod.callLsRpc('GetAllSidecars', {}, {
          sidecarDataRoot: dirPinned,
          env: pinnedEnv,
          killFn: () => true,
          fetchFn: async (url, init) => {
            hitUrls.push(`${url}#${init.headers['x-codeium-csrf-token']}`);
            if (init.headers['x-codeium-csrf-token'] === 'revoked-A') {
              return { ok: false, status: 401, text: async () => JSON.stringify({ code: 'unauthenticated', message: 'invalid CSRF token' }) };
            }
            return { ok: true, status: 200, text: async () => JSON.stringify({ sidecars: [] }) };
          },
        });
        assert.deepEqual(hitUrls, [
          'http://127.0.0.1:54101/exa.language_server_pb.LanguageServerService/GetAllSidecars#revoked-A',
          'http://127.0.0.1:54101/exa.language_server_pb.LanguageServerService/GetAllSidecars#sibling-A',
        ]);

        // TimeoutError must not amplify across fallbackQueue
        let timeoutCalls = 0;
        await assert.rejects(
          () =>
            rpcMod.callLsRpc('GetAllSidecars', {}, {
              sidecarDataRoot: dirPinned,
              env: pinnedEnv,
              killFn: () => true,
              fetchFn: async () => {
                timeoutCalls++;
                const err = new Error('The operation was aborted due to timeout');
                err.name = 'TimeoutError';
                throw err;
              },
            }),
          /timeout/i
        );
        assert.equal(timeoutCalls, 1, 'TimeoutError must not retry fallbackQueue');

        // Exhausted sidecar tokens falling through to gateway permission_denied must surface permission_denied (not re-hit revoked-A)
        const exhaustedHits = [];
        await assert.rejects(
          () =>
            rpcMod.callLsRpc('CreateTerminal', {}, {
              sidecarDataRoot: dirPinned,
              env: pinnedEnv,
              killFn: () => true,
              fetchFn: async (_url, init) => {
                const tok = init.headers['x-codeium-csrf-token'];
                exhaustedHits.push(tok);
                if (tok === 'gw-A') {
                  return { ok: false, status: 403, text: async () => JSON.stringify({ code: 'permission_denied', message: 'not allowed for principal run_command' }) };
                }
                return { ok: false, status: 401, text: async () => JSON.stringify({ code: 'unauthenticated', message: 'invalid CSRF token' }) };
              },
            }),
          /not allowed for principal run_command/
        );
        assert.deepEqual(exhaustedHits, ['revoked-A', 'sibling-A', 'gw-A']);
      } finally {
        rmSync(dirPinned, { recursive: true, force: true });
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
