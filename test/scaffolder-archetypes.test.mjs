import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { PassThrough } from 'node:stream';
import { pathToFileURL } from 'node:url';
import * as kitBarrel from '../lib/index.mjs';
import { lintPluginOrSidecar } from '../lib/manifest-validator.mjs';
import { bundleSidecarKit, removeLinkOrDir } from '../lib/setup.mjs';
import { buildSidecarGitHooks, scaffoldProject, scaffoldSidecarProject } from '../lib/scaffolder.mjs';
import { buildSidecarGitHooks as buildSidecarGitHooksDirect } from '../lib/scaffolder/sidecar-layers.mjs';

const GIT_ENV_KEYS = [
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_COMMON_DIR',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
];

function makeCleanGitEnv(extra = {}) {
  const next = { ...process.env };
  delete next.NODE_TEST_CONTEXT;
  for (const k of GIT_ENV_KEYS) delete next[k];
  return { ...next, ...extra };
}

function createLineReader(stream) {
  const rl = createInterface({ input: stream, crlfDelay: Infinity, terminal: false });
  const buffered = [];
  const waiters = [];
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const parsed = JSON.parse(trimmed);
    const waiter = waiters.shift();
    if (waiter) waiter(parsed);
    else buffered.push(parsed);
  });
  return {
    next() {
      if (buffered.length > 0) return Promise.resolve(buffered.shift());
      return new Promise((resolve) => waiters.push(resolve));
    },
    close() {
      rl.close();
    },
  };
}

describe('scaffoldProject archetypes (Task 3)', () => {
  it('1. sidecar-ui: scaffolds clean files, sandbox & permissions, passes strict lint, and boots server.mjs', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'agy-arch-ui-'));
    try {
      const outDir = join(tmp, 'antigravity-notes-ui');
      const res = scaffoldProject({
        name: 'notes-ui',
        archetype: 'sidecar-ui',
        targetDir: outDir,
        author: 'Jane Doe',
      });

      assert.equal(res.id, 'notes-ui');
      assert.equal(res.archetype, 'sidecar-ui');
      assert.equal(res.pkgName, 'antigravity-notes-ui');
      assert.equal(res.displayName, 'Notes Ui');
      assert.equal(res.outDir, outDir);

      const pkg = JSON.parse(readFileSync(join(outDir, 'package.json'), 'utf8'));
      assert.equal(Array.isArray(pkg.files), true);
      assert.equal(pkg.files.includes('test'), false, 'package.json#files must exclude test');
      assert.equal(pkg.files.includes('mcp.mjs'), false);
      assert.deepEqual(pkg.bin, {
        'antigravity-notes-ui': './setup.mjs',
        'agy-notes-ui': './setup.mjs',
      });

      const sidecar = JSON.parse(readFileSync(join(outDir, 'sidecar.json'), 'utf8'));
      assert.deepEqual(sidecar.sandbox, { disable_sandbox: true });
      assert.deepEqual(sidecar.agent_permissions, { workspace_uris: [] });
      assert.equal('allows_user_interactions' in sidecar.agent_permissions, false);

      const hub = JSON.parse(readFileSync(join(outDir, 'hub-manifest.json'), 'utf8'));
      assert.equal(hub.capabilityTier, 'TIER_1_TELEMETRY');

      const lint = lintPluginOrSidecar(outDir, { strict: true });
      assert.equal(lint.valid, true, JSON.stringify(lint));
      assert.equal(lint.errors.length, 0);
      assert.equal(lint.warnings.length, 0);

      bundleSidecarKit(outDir);
      execFileSync(process.execPath, ['--test', join(outDir, 'test', 'smoke.test.mjs')], {
        cwd: outDir,
        env: makeCleanGitEnv(),
        stdio: 'pipe',
      });

      const { createServer } = await import(pathToFileURL(join(outDir, 'server.mjs')).href);
      const srv = await createServer({ port: 0, uiToken: 'tok' });
      try {
        assert.ok(srv.port > 0);
        const healthRes = await fetch(`http://127.0.0.1:${srv.port}/_sidecar/health`);
        assert.equal(healthRes.status, 200);
        const healthJson = await healthRes.json();
        assert.equal(healthJson.ok, true);

        const htmlRes = await fetch(`http://127.0.0.1:${srv.port}/index.html?token=tok`);
        assert.equal(htmlRes.status, 200);
        const htmlBody = await htmlRes.text();
        assert.match(htmlBody, /Notes Ui/);

        const unauthApi = await fetch(`http://127.0.0.1:${srv.port}/api/status`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        });
        assert.equal(unauthApi.status, 401);

        const authApi = await fetch(`http://127.0.0.1:${srv.port}/api/status`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Sidecar-Token': 'tok' },
          body: '{}',
        });
        assert.equal(authApi.status, 200);
        const statusJson = await authApi.json();
        assert.equal(statusJson.ok, true);
        assert.equal(statusJson.sidecarId, 'notes-ui');
      } finally {
        await srv.close();
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('2. sidecar-mcp: sets TIER_2_LOCAL_TOOLING, includes mcp.mjs, mutates state via startMcpStdio, and syncs mcp_config in setup.mjs', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'agy-arch-mcp-'));
    try {
      const outDir = join(tmp, 'antigravity-stash');
      const res = scaffoldProject({
        name: 'stash',
        archetype: 'sidecar-mcp',
        targetDir: outDir,
        author: 'Jane Doe',
        github: 'octocat',
      });

      assert.equal(res.id, 'stash');
      assert.equal(res.archetype, 'sidecar-mcp');

      const pkg = JSON.parse(readFileSync(join(outDir, 'package.json'), 'utf8'));
      assert.equal(pkg.files.includes('mcp.mjs'), true);
      assert.equal(pkg.files.includes('test'), false);
      assert.equal(pkg.repository.url, 'git+https://github.com/octocat/antigravity-stash.git');

      const hub = JSON.parse(readFileSync(join(outDir, 'hub-manifest.json'), 'utf8'));
      assert.equal(hub.capabilityTier, 'TIER_2_LOCAL_TOOLING');

      const lint = lintPluginOrSidecar(outDir, { strict: true });
      assert.equal(lint.valid, true, JSON.stringify(lint));

      bundleSidecarKit(outDir);
      execFileSync(process.execPath, ['--test', join(outDir, 'test', 'smoke.test.mjs')], {
        cwd: outDir,
        env: makeCleanGitEnv(),
        stdio: 'pipe',
      });

      const { startMcpStdio } = await import(pathToFileURL(join(outDir, 'mcp.mjs')).href);
      const { createServer } = await import(pathToFileURL(join(outDir, 'server.mjs')).href);

      const dataDir = join(tmp, 'mcp-data');
      const input = new PassThrough();
      const output = new PassThrough();
      const reader = createLineReader(output);
      const bridge = startMcpStdio({ dataDir, input, output });

      try {
        input.write(
          `${JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: { protocolVersion: '2025-06-18' },
          })}\n`
        );
        const initReply = await reader.next();
        assert.equal(initReply.id, 1);
        assert.equal(initReply.result.serverInfo.name, 'stash');

        input.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })}\n`);
        const listReply = await reader.next();
        const toolNames = listReply.result.tools.map((t) => t.name);
        assert.ok(toolNames.includes('status'), `expected status in ${JSON.stringify(toolNames)}`);
        assert.ok(toolNames.includes('add_item'), `expected add_item in ${JSON.stringify(toolNames)}`);

        input.write(
          `${JSON.stringify({
            jsonrpc: '2.0',
            id: 3,
            method: 'tools/call',
            params: { name: 'add_item', arguments: { text: 'ship archetype scaffolder' } },
          })}\n`
        );
        const callReply = await reader.next();
        assert.equal(callReply.id, 3);
        assert.equal(callReply.error, undefined);
        const payload = JSON.parse(callReply.result.content[0].text);
        assert.equal(payload.ok, true);
        assert.equal(payload.items.length, 1);
        assert.equal(payload.items[0].text, 'ship archetype scaffolder');

        const persisted = JSON.parse(readFileSync(join(dataDir, 'state.json'), 'utf8'));
        assert.equal(persisted.items.length, 1);
        assert.equal(persisted.items[0].text, 'ship archetype scaffolder');
        assert.equal(typeof persisted.updatedAt, 'string');

        input.write(
          `${JSON.stringify({
            jsonrpc: '2.0',
            id: 4,
            method: 'tools/call',
            params: { name: 'status', arguments: {} },
          })}\n`
        );
        const statusReply = await reader.next();
        const statusPayload = JSON.parse(statusReply.result.content[0].text);
        assert.equal(statusPayload.count, 1);
      } finally {
        reader.close();
        input.end();
        bridge.close();
        await bridge.closed;
      }

      // Verify live HTTP forwarding over /api/mcp when server.mjs is running
      const liveDataDir = join(tmp, 'mcp-live-data');
      const liveSrv = await createServer({ port: 0, uiToken: 'live-tok', dataDir: liveDataDir });
      const liveIn = new PassThrough();
      const liveOut = new PassThrough();
      const liveReader = createLineReader(liveOut);
      const liveBridge = startMcpStdio({ dataDir: liveDataDir, input: liveIn, output: liveOut });
      try {
        liveIn.write(
          `${JSON.stringify({
            jsonrpc: '2.0',
            id: 10,
            method: 'tools/call',
            params: { name: 'add_item', arguments: { text: 'forwarded live' } },
          })}\n`
        );
        const liveReply = await liveReader.next();
        assert.equal(liveReply.id, 10);
        assert.equal(liveSrv.stateSync.getState().items.length, 1);
        assert.equal(liveSrv.stateSync.getState().items[0].text, 'forwarded live');
      } finally {
        liveReader.close();
        liveIn.end();
        liveBridge.close();
        await liveBridge.closed;
        await liveSrv.close();
      }

      // Regression: server.mjs (with ANTIGRAVITY_EXECUTABLE_DATA_DIR=.../sidecar_data/stash/data)
      // and mcp.mjs (without ANTIGRAVITY_EXECUTABLE_DATA_DIR) resolve the exact same state.json path
      const fakeHome = join(tmp, 'fake-home');
      const expectedStateFile = join(
        fakeHome,
        '.gemini',
        'antigravity',
        'sidecar_data',
        'stash',
        'state.json'
      );
      const offlineEnvIn = new PassThrough();
      const offlineEnvOut = new PassThrough();
      const offlineEnvReader = createLineReader(offlineEnvOut);
      const offlineEnvBridge = startMcpStdio({
        env: { HOME: fakeHome, USERPROFILE: fakeHome },
        input: offlineEnvIn,
        output: offlineEnvOut,
      });
      try {
        offlineEnvIn.write(
          `${JSON.stringify({
            jsonrpc: '2.0',
            id: 20,
            method: 'tools/call',
            params: { name: 'add_item', arguments: { text: 'persisted-offline' } },
          })}\n`
        );
        const offlineEnvReply = await offlineEnvReader.next();
        assert.equal(offlineEnvReply.id, 20);
      } finally {
        offlineEnvReader.close();
        offlineEnvIn.end();
        offlineEnvBridge.close();
        await offlineEnvBridge.closed;
      }
      assert.equal(existsSync(expectedStateFile), true);

      const execDataDir = join(fakeHome, '.gemini', 'antigravity', 'sidecar_data', 'stash', 'data');
      const envSrv = await createServer({
        port: 0,
        uiToken: 'env-tok',
        env: {
          HOME: fakeHome,
          USERPROFILE: fakeHome,
          ANTIGRAVITY_EXECUTABLE_DATA_DIR: execDataDir,
        },
      });
      try {
        assert.equal(envSrv.stateSync.globalState.statePath, expectedStateFile);
        assert.equal(envSrv.stateSync.getState().items.length, 1);
        assert.equal(envSrv.stateSync.getState().items[0].text, 'persisted-offline');
        assert.equal(existsSync(join(execDataDir, 'state.json')), false);
      } finally {
        await envSrv.close();
      }

      // Verify generated setup.mjs --with-mcp (default), --no-mcp, and --uninstall
      const { runSetup } = await import(pathToFileURL(join(outDir, 'setup.mjs')).href);
      const sandboxDir = join(tmp, 'sandbox');
      const configJsonPath = join(sandboxDir, 'config.json');
      const mcpConfigPath = join(sandboxDir, 'mcp_config.json');
      const globalSidecarsDir = join(sandboxDir, 'sidecars');
      const packagesDir = join(sandboxDir, 'packages');

      await runSetup(['--skip-tests', '--no-mcp'], {
        configJsonPath,
        mcpConfigPath,
        globalSidecarsDir,
        packagesDir,
        rpcOptions: { lsAddress: '', csrfToken: '' },
        restartDelayMs: 0,
      });
      assert.equal(existsSync(mcpConfigPath), false, '--no-mcp must skip mcp_config.json creation');

      await runSetup(['--skip-tests'], {
        configJsonPath,
        mcpConfigPath,
        globalSidecarsDir,
        packagesDir,
        rpcOptions: { lsAddress: '', csrfToken: '' },
        restartDelayMs: 0,
      });
      const mcpCfg = JSON.parse(readFileSync(mcpConfigPath, 'utf8'));
      assert.equal(mcpCfg.mcpServers.stash.disabled, false);

      await runSetup(['--uninstall'], {
        configJsonPath,
        mcpConfigPath,
        globalSidecarsDir,
        packagesDir,
        rpcOptions: { lsAddress: '', csrfToken: '' },
      });
      const mcpCfgAfter = JSON.parse(readFileSync(mcpConfigPath, 'utf8'));
      assert.equal('stash' in (mcpCfgAfter.mcpServers || {}), false);

      // Regression (I4): setupOpts.callLsRpcFn receives 'RefreshMcpServers' on install & uninstall,
      // and no live RPC fires against ambient LS when sandboxed without setupOpts.callLsRpcFn
      const refreshCalls = [];
      await runSetup(['--skip-tests'], {
        configJsonPath,
        mcpConfigPath,
        globalSidecarsDir,
        packagesDir,
        callLsRpcFn: async (method, body, opts) => {
          refreshCalls.push({ phase: 'install', method, body, opts });
          return { ok: true };
        },
        restartDelayMs: 0,
      });
      assert.equal(refreshCalls.length, 1);
      assert.equal(refreshCalls[0].method, 'RefreshMcpServers');
      assert.equal(refreshCalls[0].opts.sidecarId, 'stash');

      await runSetup(['--uninstall'], {
        configJsonPath,
        mcpConfigPath,
        globalSidecarsDir,
        packagesDir,
        callLsRpcFn: async (method, body, opts) => {
          refreshCalls.push({ phase: 'uninstall', method, body, opts });
          return { ok: true };
        },
      });
      assert.equal(refreshCalls.length, 2);
      assert.equal(refreshCalls[1].method, 'RefreshMcpServers');

      const ambientRequests = [];
      const dummyLs = createHttpServer((req, res) => {
        ambientRequests.push(req.url);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{}');
      });
      await new Promise((resolve) => dummyLs.listen(0, '127.0.0.1', resolve));
      const prevLs = process.env.ANTIGRAVITY_LS_ADDRESS;
      const prevCsrf = process.env.ANTIGRAVITY_CSRF_TOKEN;
      try {
        process.env.ANTIGRAVITY_LS_ADDRESS = `127.0.0.1:${dummyLs.address().port}`;
        process.env.ANTIGRAVITY_CSRF_TOKEN = 'ambient-mcp-csrf';
        await runSetup(['--skip-tests'], {
          configJsonPath,
          mcpConfigPath,
          globalSidecarsDir,
          packagesDir,
          restartDelayMs: 0,
        });
        await runSetup(['--uninstall'], {
          configJsonPath,
          mcpConfigPath,
          globalSidecarsDir,
          packagesDir,
        });
        assert.deepEqual(
          ambientRequests,
          [],
          'sandboxed sidecar-mcp setup without callLsRpcFn must not fire live RPCs'
        );
      } finally {
        if (prevLs === undefined) delete process.env.ANTIGRAVITY_LS_ADDRESS;
        else process.env.ANTIGRAVITY_LS_ADDRESS = prevLs;
        if (prevCsrf === undefined) delete process.env.ANTIGRAVITY_CSRF_TOKEN;
        else process.env.ANTIGRAVITY_CSRF_TOKEN = prevCsrf;
        await new Promise((resolve) => dummyLs.close(resolve));
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('3. plugin: scaffolds all 5 components on a 28-char name with 0 MCP-NAME-01/VAR-HOOK-01 warnings and rejects empty components on pure plugin', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'agy-arch-plugin-'));
    try {
      const longName = 'enterprise-observability-pack';
      assert.ok(longName.length >= 28);
      const outDir = join(tmp, 'agy-enterprise-observability-pack');
      const res = scaffoldProject({
        name: longName,
        archetype: 'plugin',
        targetDir: outDir,
        components: ['skills', 'mcp', 'rules', 'hooks', 'agents'],
        author: 'Octo Cat',
        github: 'octocat',
      });

      assert.equal(res.id, longName);
      assert.equal(res.archetype, 'plugin');
      assert.equal(res.pkgName, `agy-${longName}`);
      assert.equal(res.pluginName, `agy-${longName}`);

      const pkg = JSON.parse(readFileSync(join(outDir, 'package.json'), 'utf8'));
      assert.equal(pkg.private, true);
      assert.deepEqual(pkg.agyPlugin, {
        pluginDir: 'plugin',
        outDir: 'dist/plugin',
        copy: ['LICENSE'],
        bundleKit: true,
      });

      const pluginManifest = JSON.parse(readFileSync(join(outDir, 'plugin', 'plugin.json'), 'utf8'));
      assert.equal(pluginManifest.name, res.pluginName);
      assert.equal(pluginManifest.version, '1.0.0');

      const hooksJson = JSON.parse(readFileSync(join(outDir, 'plugin', 'hooks.json'), 'utf8'));
      assert.deepEqual(hooksJson, {
        [res.pluginName]: {
          SessionStart: [
            {
              type: 'command',
              command: 'node scripts/session-start.mjs',
              timeout: 10,
            },
          ],
        },
      });

      const mcpJson = JSON.parse(readFileSync(join(outDir, 'plugin', 'mcp_config.json'), 'utf8'));
      assert.deepEqual(mcpJson, {
        mcpServers: {
          mcp: {
            command: 'node',
            args: ['${PLUGIN_ROOT}/mcp/server.mjs'],
          },
        },
      });

      assert.equal(existsSync(join(outDir, 'plugin', 'skills', longName, 'SKILL.md')), true);
      assert.equal(existsSync(join(outDir, 'plugin', 'rules', 'AGENTS.md')), true);
      assert.equal(existsSync(join(outDir, 'plugin', 'agents', `${longName}.md`)), true);
      assert.equal(existsSync(join(outDir, 'plugin', 'scripts', 'session-start.mjs')), true);
      assert.equal(existsSync(join(outDir, 'plugin', 'mcp', 'server.mjs')), true);

      const rootLint = lintPluginOrSidecar(outDir, { strict: true });
      assert.equal(rootLint.valid, true, JSON.stringify(rootLint));
      assert.equal(rootLint.errors.length, 0);
      assert.equal(rootLint.warnings.length, 0);

      const pluginLint = lintPluginOrSidecar(join(outDir, 'plugin'), { strict: true });
      assert.equal(pluginLint.valid, true, JSON.stringify(pluginLint));
      assert.equal(pluginLint.errors.length, 0);
      assert.equal(
        pluginLint.warnings.filter((w) => w.ruleId === 'MCP-NAME-01' || w.ruleId === 'VAR-HOOK-01').length,
        0
      );
      assert.equal(pluginLint.warnings.length, 0);

      // Exercise generated smoke.test.mjs on the 5-component plugin
      bundleSidecarKit(outDir);
      execFileSync(process.execPath, ['--test', join(outDir, 'test', 'smoke.test.mjs')], {
        cwd: outDir,
        env: makeCleanGitEnv(),
        stdio: 'pipe',
      });

      // Exercise generated zero-dep plugin MCP server ('ping' tool)
      const { TOOLS, startPluginMcpStdio } = await import(
        pathToFileURL(join(outDir, 'plugin', 'mcp', 'server.mjs')).href
      );
      assert.equal(TOOLS.some((t) => t.name === 'ping'), true);
      const mcpIn = new PassThrough();
      const mcpOut = new PassThrough();
      const mcpReader = createLineReader(mcpOut);
      const mcpSrv = startPluginMcpStdio({ input: mcpIn, output: mcpOut });
      try {
        mcpIn.write(`${JSON.stringify({ jsonrpc: '2.0', id: 100, method: 'server/discover', params: {} })}\n`);
        const discoverRes = await mcpReader.next();
        assert.equal(discoverRes.result.protocolVersion, '2026-07-28');
        assert.equal(Array.isArray(discoverRes.result.supportedVersions), true);

        mcpIn.write(
          `${JSON.stringify({
            jsonrpc: '2.0',
            id: 101,
            method: 'initialize',
            params: { protocolVersion: '' },
          })}\n`
        );
        const emptyInitRes = await mcpReader.next();
        assert.equal(emptyInitRes.result.protocolVersion, '2025-06-18');

        mcpIn.write(
          `${JSON.stringify({
            jsonrpc: '2.0',
            id: 102,
            method: 'initialize',
            params: { protocolVersion: '1999-01-01' },
          })}\n`
        );
        const unsupportedInitRes = await mcpReader.next();
        assert.equal(unsupportedInitRes.result.protocolVersion, '2025-06-18');

        mcpIn.write(
          `${JSON.stringify({
            jsonrpc: '2.0',
            id: 103,
            method: 'initialize',
            params: { protocolVersion: '2026-07-28' },
          })}\n`
        );
        const negotiatedInitRes = await mcpReader.next();
        assert.equal(negotiatedInitRes.result.protocolVersion, '2026-07-28');

        mcpIn.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })}\n`);
        const toolsRes = await mcpReader.next();
        assert.deepEqual(toolsRes.result.tools.map((t) => t.name), ['ping']);

        mcpIn.write(
          `${JSON.stringify({
            jsonrpc: '2.0',
            id: 2,
            method: 'tools/call',
            params: { name: 'ping', arguments: { message: 'hi' } },
          })}\n`
        );
        const pingRes = await mcpReader.next();
        assert.match(pingRes.result.content[0].text, /hi/);
      } finally {
        mcpReader.close();
        mcpIn.end();
        mcpSrv.close();
      }

      // Pure plugin without hooks sets bundleKit: false
      const noHooksDir = join(tmp, 'agy-no-hooks');
      scaffoldProject({
        name: 'no-hooks',
        archetype: 'plugin',
        targetDir: noHooksDir,
        components: ['skills'],
      });
      const noHooksPkg = JSON.parse(readFileSync(join(noHooksDir, 'package.json'), 'utf8'));
      assert.equal(noHooksPkg.agyPlugin.bundleKit, false);
      assert.equal(existsSync(join(noHooksDir, 'plugin', 'hooks.json')), false);

      // Pure plugin with empty components throws validation error
      assert.throws(
        () =>
          scaffoldProject({
            name: 'empty-plug',
            archetype: 'plugin',
            targetDir: join(tmp, 'empty-plug'),
            components: [],
          }),
        /component/i
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('4. plugin-sidecar: omits agent_permissions on embedded sidecar.json, sets copy: [lib, LICENSE] and bundleKit: true, supports components: [], and boots server.mjs', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'agy-arch-plug-sc-'));
    try {
      const outDir = join(tmp, 'agy-cockpit');
      const res = scaffoldProject({
        name: 'cockpit',
        archetype: 'plugin-sidecar',
        targetDir: outDir,
        components: [],
        entrypoint: 'sidebar',
        hideTitleBar: true,
        author: 'Octo Cat',
      });

      assert.equal(res.id, 'cockpit');
      assert.equal(res.archetype, 'plugin-sidecar');
      assert.equal(res.pkgName, 'agy-cockpit');
      assert.equal(res.pluginName, 'agy-cockpit');

      const pkg = JSON.parse(readFileSync(join(outDir, 'package.json'), 'utf8'));
      assert.equal(pkg.private, true);
      assert.deepEqual(pkg.agyPlugin, {
        pluginDir: 'plugin',
        outDir: 'dist/plugin',
        copy: ['lib', 'LICENSE'],
        bundleKit: true,
      });
      assert.equal(existsSync(join(outDir, 'lib', 'shared.mjs')), true);

      const embeddedSidecarPath = join(outDir, 'plugin', 'sidecars', 'cockpit', 'sidecar.json');
      assert.equal(existsSync(embeddedSidecarPath), true);
      const sidecar = JSON.parse(readFileSync(embeddedSidecarPath, 'utf8'));
      assert.equal('agent_permissions' in sidecar, false, 'plugin-sidecar must omit agent_permissions');
      assert.deepEqual(sidecar.sandbox, { disable_sandbox: true });
      assert.deepEqual(sidecar.ui_config.views, [
        {
          entrypoint: 'SIDECAR_UI_ENTRYPOINT_SIDEBAR',
          path: '/',
          title: 'Cockpit',
          title_bar_style: 'SIDECAR_UI_TITLE_BAR_STYLE_HIDDEN',
        },
      ]);

      const rootLint = lintPluginOrSidecar(outDir, { strict: true });
      assert.equal(rootLint.valid, true, JSON.stringify(rootLint));
      const pluginLint = lintPluginOrSidecar(join(outDir, 'plugin'), { strict: true });
      assert.equal(pluginLint.valid, true, JSON.stringify(pluginLint));
      assert.equal(pluginLint.errors.length, 0);
      assert.equal(pluginLint.warnings.length, 0);

      bundleSidecarKit(outDir);
      execFileSync(process.execPath, ['--test', join(outDir, 'test', 'smoke.test.mjs')], {
        cwd: outDir,
        env: makeCleanGitEnv(),
        stdio: 'pipe',
      });

      const { createServer } = await import(
        pathToFileURL(join(outDir, 'plugin', 'sidecars', 'cockpit', 'server.mjs')).href
      );
      const srv = await createServer({
        port: 0,
        uiToken: 'plug-tok',
        env: { HOME: join(tmp, 'plug-home'), USERPROFILE: join(tmp, 'plug-home') },
      });
      try {
        assert.equal(
          srv.stateSync.globalState.statePath,
          join(
            tmp,
            'plug-home',
            '.gemini',
            'antigravity',
            'sidecar_data',
            'agy-cockpit--cockpit',
            'state.json'
          )
        );
        const healthRes = await fetch(`http://127.0.0.1:${srv.port}/_sidecar/health`);
        assert.equal(healthRes.status, 200);
        const statusRes = await fetch(`http://127.0.0.1:${srv.port}/api/status`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Sidecar-Token': 'plug-tok' },
          body: '{}',
        });
        assert.equal(statusRes.status, 200);
        const statusBody = await statusRes.json();
        assert.equal(statusBody.pluginName, 'agy-cockpit');
        assert.equal(statusBody.sidecarId, 'cockpit');
      } finally {
        await srv.close();
      }

      // Backward compatibility check for scaffoldSidecarProject + barrel export + special-char title escaping
      assert.equal(kitBarrel.scaffoldProject, scaffoldProject);
      assert.equal(kitBarrel.scaffoldSidecarProject, scaffoldSidecarProject);
      const compatDir = join(tmp, 'compat-sidecar');
      const compatRes = scaffoldSidecarProject({
        name: 'compat-sidecar',
        targetDir: compatDir,
        title: 'Ops: Metrics & <Logs>',
      });
      assert.equal(compatRes.id, 'compat-sidecar');
      assert.equal(compatRes.archetype, 'sidecar-ui');
      const compatHtml = readFileSync(join(compatDir, 'ui', 'index.html'), 'utf8');
      assert.match(compatHtml, /Ops: Metrics &amp; &lt;Logs&gt;/);
      assert.equal(compatHtml.includes('<Logs>'), false);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('5. hardens scaffoldProject pre-flight containment, staging rollback, --force cleanup, plugin package.json#files, launch remediation, and MCP BOM parsing', async () => {
    const { lstatSync, mkdirSync, symlinkSync, writeFileSync } = await import('node:fs');
    const { runPackSmoke } = await import('../lib/cli/pack-smoke.mjs');
    const { removeLinkOrDir, KIT_ROOT } = await import('../lib/setup.mjs');
    const tmp = mkdtempSync(join(tmpdir(), 'agy-arch-harden-'));
    try {
      // Cross-archetype options rejected on direct programmatic calls
      assert.throws(
        () => scaffoldProject({ name: 'app', archetype: 'sidecar-ui', targetDir: join(tmp, 'bad1'), components: ['hooks'] }),
        /components/i
      );
      assert.throws(
        () => scaffoldProject({ name: 'plug', archetype: 'plugin', targetDir: join(tmp, 'bad2'), hideTitleBar: true }),
        /hide-title-bar|hideTitleBar|plugin/i
      );
      assert.throws(
        () => scaffoldProject({ name: 'plug', archetype: 'plugin', targetDir: join(tmp, 'bad3'), entrypoint: 'sidebar' }),
        /entrypoint|plugin/i
      );

      // P0-2a: Non-package.json directory with existing README.md rejected without --force
      const nonPkgRepo = join(tmp, 'existing-readme-repo');
      mkdirSync(nonPkgRepo, { recursive: true });
      writeFileSync(join(nonPkgRepo, 'README.md'), 'KEEP_ORIGINAL', 'utf8');
      assert.throws(() => scaffoldProject({ name: 'notes', targetDir: nonPkgRepo }), /already exists/i);
      assert.equal(readFileSync(join(nonPkgRepo, 'README.md'), 'utf8'), 'KEEP_ORIGINAL');

      // P0-2b: Symlink/junction outDir rejected even with --force
      const realDir = join(tmp, 'real-dir');
      mkdirSync(realDir, { recursive: true });
      const linkedOut = join(tmp, 'linked-out');
      symlinkSync(realDir, linkedOut, process.platform === 'win32' ? 'junction' : 'dir');
      assert.throws(
        () => scaffoldProject({ name: 'notes', targetDir: linkedOut, force: true }),
        /symbolic link|symlink/i
      );

      // P0-2c: Symlinked file inside outDir rejected without --force, and unlinked (never written through) with --force
      const victimFile = join(tmp, 'victim-readme.md');
      writeFileSync(victimFile, 'VICTIM_SECRET', 'utf8');
      const symFileRepo = join(tmp, 'sym-file-repo');
      mkdirSync(symFileRepo, { recursive: true });
      try {
        symlinkSync(victimFile, join(symFileRepo, 'README.md'), 'file');
        assert.throws(() => scaffoldProject({ name: 'notes', targetDir: symFileRepo }), /exists|symlink/i);
        assert.equal(readFileSync(victimFile, 'utf8'), 'VICTIM_SECRET');
        scaffoldProject({ name: 'notes', targetDir: symFileRepo, force: true });
        assert.equal(readFileSync(victimFile, 'utf8'), 'VICTIM_SECRET', 'external symlink target must remain untouched');
        assert.equal(lstatSync(join(symFileRepo, 'README.md')).isSymbolicLink(), false);
      } catch (err) {
        if (err?.code !== 'EPERM') throw err;
      }

      // P0-2d: Strict-lint failures abort in staging without creating outDir
      const dirtyLong = join(tmp, 'dirty-long');
      assert.throws(
        () =>
          scaffoldProject({
            name: 'enterprise-observability-telemetry-helper',
            archetype: 'plugin',
            targetDir: dirtyLong,
          }),
        /MCP-NAME-01/
      );
      assert.equal(existsSync(dirtyLong), false, 'failed staging lint must not create outDir');

      const dirtyRuleVar = join(tmp, 'dirty-rule-var');
      assert.throws(
        () =>
          scaffoldProject({
            name: 'demo',
            archetype: 'plugin',
            components: ['rules'],
            title: 'My ${PLUGIN_ROOT} Tool',
            targetDir: dirtyRuleVar,
          }),
        /VAR-RULE-01/
      );
      assert.equal(existsSync(dirtyRuleVar), false, 'failed staging lint must not create outDir');

      // P0-2e: --force archetype/version transitions clean stale files while preserving user lib/custom.mjs
      const morphDir = join(tmp, 'morph');
      scaffoldProject({ name: 'notes', archetype: 'sidecar-mcp', targetDir: morphDir });
      const bumpedHub = JSON.parse(readFileSync(join(morphDir, 'hub-manifest.json'), 'utf8'));
      bumpedHub.version = '2.0.0';
      writeFileSync(join(morphDir, 'hub-manifest.json'), JSON.stringify(bumpedHub, null, 2));

      scaffoldProject({ name: 'notes', archetype: 'plugin-sidecar', targetDir: morphDir, force: true });
      assert.equal(existsSync(join(morphDir, 'hub-manifest.json')), false);
      assert.equal(existsSync(join(morphDir, 'sidecar.json')), false);
      assert.equal(existsSync(join(morphDir, 'mcp.mjs')), false);
      assert.equal(existsSync(join(morphDir, 'lib', 'shared.mjs')), true);
      // P2-5: plugin-sidecar launch.mjs remediation command uses build:plugin + agy plugin install
      const hybridLaunch = readFileSync(join(morphDir, 'plugin', 'sidecars', 'notes', 'launch.mjs'), 'utf8');
      assert.match(hybridLaunch, /remediationCommand:.*agy plugin install \.\/dist\/plugin\/agy-notes/);

      writeFileSync(join(morphDir, 'lib', 'custom.mjs'), 'export const userOwned = true;\n', 'utf8');
      scaffoldProject({ name: 'notes', archetype: 'plugin', targetDir: morphDir, force: true });
      assert.equal(existsSync(join(morphDir, 'lib', 'shared.mjs')), false);
      assert.equal(existsSync(join(morphDir, 'lib', 'custom.mjs')), true, 'user lib/custom.mjs preserved');

      scaffoldProject({ name: 'notes', archetype: 'sidecar-ui', targetDir: morphDir, force: true });
      assert.equal(existsSync(join(morphDir, 'plugin')), false);

      // P1-4: plugin & plugin-sidecar include package.json#files and pass pack-smoke when private: false
      const pubPlugDir = join(tmp, 'pub-plug');
      scaffoldProject({ name: 'pub-plug', archetype: 'plugin', targetDir: pubPlugDir, components: ['mcp'] });
      const pubPkg = JSON.parse(readFileSync(join(pubPlugDir, 'package.json'), 'utf8'));
      assert.deepEqual(pubPkg.files, ['plugin']);
      pubPkg.private = false;
      writeFileSync(join(pubPlugDir, 'package.json'), JSON.stringify(pubPkg, null, 2) + '\n', 'utf8');
      const smokeRes = await runPackSmoke({ repoRoot: pubPlugDir, kitRoot: KIT_ROOT, agyValidate: false });
      assert.ok(smokeRes.npmTarball);
      assert.ok(smokeRes.pluginTarball);

      // P3-1: generated plugin/mcp/server.mjs strips UTF-8 BOM from plugin.json
      const rawPlugJson = readFileSync(join(pubPlugDir, 'plugin', 'plugin.json'), 'utf8');
      writeFileSync(join(pubPlugDir, 'plugin', 'plugin.json'), `\uFEFF${rawPlugJson}`, 'utf8');
      const mcpMod = await import(`${pathToFileURL(join(pubPlugDir, 'plugin', 'mcp', 'server.mjs')).href}?bom=1`);
      assert.equal(Array.isArray(mcpMod.TOOLS), true);

      // Peer review #1: --force stale cleanup must NOT traverse symlinked outDir/lib and delete external shared.mjs
      const victimLibDir = join(tmp, 'victim-lib');
      mkdirSync(victimLibDir, { recursive: true });
      writeFileSync(join(victimLibDir, 'shared.mjs'), 'export const victim = true;\n', 'utf8');
      const evilLibDir = join(tmp, 'evil-lib-repo');
      mkdirSync(evilLibDir, { recursive: true });
      symlinkSync(victimLibDir, join(evilLibDir, 'lib'), process.platform === 'win32' ? 'junction' : 'dir');
      scaffoldProject({ name: 'notes', archetype: 'sidecar-ui', targetDir: evilLibDir, force: true });
      assert.equal(
        existsSync(join(victimLibDir, 'shared.mjs')),
        true,
        '--force stale cleanup must never delete external shared.mjs through symlinked outDir/lib'
      );
    } finally {
      removeLinkOrDir(tmp);
    }
  });

  it('6. sidecar .githooks & smoke.test.mjs: blocks staged sidecar.json leaks while allowing unstaged live-junction workspace_uris on disk, and syncs deps on post-merge / post-checkout', () => {
    assert.equal(buildSidecarGitHooks, buildSidecarGitHooksDirect);
    const hooks = buildSidecarGitHooks();
    assert.match(hooks.preCommit, /^#!\/usr\/bin\/env sh\n/);
    assert.match(hooks.postMerge, /^#!\/usr\/bin\/env sh\n/);
    assert.match(hooks.postCheckout, /^#!\/usr\/bin\/env sh\n/);
    assert.match(hooks.postMerge, /git diff-tree -r --name-only --no-commit-id ORIG_HEAD HEAD/);
    assert.match(hooks.postMerge, /npm ci --no-audit --no-fund \|\| npm install --no-audit --no-fund/);
    assert.match(hooks.postCheckout, /\[ "\$3" = "1" \]/);
    assert.match(hooks.postCheckout, /git diff-tree -r --name-only --no-commit-id "\$1" "\$2"/);

    const tmp = mkdtempSync(join(tmpdir(), 'agy-arch-githooks-'));
    try {
      const repoDir = join(tmp, 'antigravity-guard');
      scaffoldProject({
        name: 'guard',
        archetype: 'sidecar-ui',
        targetDir: repoDir,
        author: 'Jane Doe',
      });
      bundleSidecarKit(repoDir);

      const pkg = JSON.parse(readFileSync(join(repoDir, 'package.json'), 'utf8'));
      assert.equal(pkg.scripts.prepare, 'git config core.hooksPath .githooks || true');
      for (const hookName of ['pre-commit', 'post-merge', 'post-checkout']) {
        assert.equal(existsSync(join(repoDir, '.githooks', hookName)), true, `missing .githooks/${hookName}`);
      }

      const gitEnv = makeCleanGitEnv();
      const runGit = (args, env = gitEnv) =>
        execFileSync('git', args, { cwd: repoDir, env, stdio: 'pipe' });
      const spawnGit = (args, env = gitEnv) =>
        spawnSync('git', args, { cwd: repoDir, env, encoding: 'utf8' });

      runGit(['init']);
      runGit(['config', 'commit.gpgsign', 'false']);
      runGit(['config', 'user.name', 'Test User']);
      runGit(['config', 'user.email', 'test@example.com']);
      runGit(['config', 'core.hooksPath', '.githooks']);

      runGit(['add', '.']);
      runGit(['commit', '-m', 'Initial clean scaffold']);

      // Simulate Antigravity Language Server writing workspace_uris to working-tree sidecar.json (UNSTAGED)
      const scPath = join(repoDir, 'sidecar.json');
      const cleanScRaw = readFileSync(scPath, 'utf8');
      const dirtySc = JSON.parse(cleanScRaw);
      dirtySc.agent_permissions = { workspace_uris: ['file:///c:/Users/alice/live-repo'] };
      writeFileSync(scPath, `${JSON.stringify(dirtySc, null, 2)}\n`, 'utf8');

      const makeTestEnv = (ciVal) => {
        const next = makeCleanGitEnv();
        if (ciVal) next.CI = ciVal;
        else delete next.CI;
        return next;
      };

      // 1. Unstaged dirty sidecar.json does NOT break npm test locally (!process.env.CI)
      const localSmokeOk = spawnSync(
        process.execPath,
        ['--test', 'test/smoke.test.mjs'],
        { cwd: repoDir, env: makeTestEnv(''), encoding: 'utf8' }
      );
      assert.equal(localSmokeOk.status, 0, localSmokeOk.stderr || localSmokeOk.stdout);
      assert.match(localSmokeOk.stdout, /manifests pass strict validation/);

      // 2. In CI (CI=true), working-tree leak DOES fail smoke.test.mjs
      const ciSmokeFail = spawnSync(
        process.execPath,
        ['--test', 'test/smoke.test.mjs'],
        { cwd: repoDir, env: makeTestEnv('true'), encoding: 'utf8' }
      );
      assert.notEqual(ciSmokeFail.status, 0, ciSmokeFail.stdout);

      // 3. Committing an unrelated file while sidecar.json is unstaged SUCCEEDS through .githooks/pre-commit
      writeFileSync(join(repoDir, 'README.md'), '# Updated\n', 'utf8');
      runGit(['add', 'README.md']);
      const commitUnrelated = spawnGit(['commit', '-m', 'docs update']);
      assert.equal(commitUnrelated.status, 0, commitUnrelated.stderr);

      // 4. Staging the leaked sidecar.json BLOCKS git commit AND fails local smoke.test.mjs!
      runGit(['add', 'sidecar.json']);
      // Even if working-tree sidecar.json is restored to clean, staged index (:sidecar.json) must STILL block!
      writeFileSync(scPath, cleanScRaw, 'utf8');

      const blockedCommit = spawnGit(['commit', '-m', 'accidental leak']);
      assert.notEqual(blockedCommit.status, 0);
      assert.match(
        `${blockedCommit.stderr}\n${blockedCommit.stdout}`,
        /Blocked commit: staged sidecar\.json contains workspace_uris or machine-local paths\. Run: git restore --staged sidecar\.json/
      );

      const stagedSmokeFail = spawnSync(
        process.execPath,
        ['--test', 'test/smoke.test.mjs'],
        { cwd: repoDir, env: makeTestEnv(''), encoding: 'utf8' }
      );
      assert.notEqual(stagedSmokeFail.status, 0, stagedSmokeFail.stdout);

      // 5. Restoring staged sidecar.json unblocks both smoke.test.mjs and git commit
      runGit(['restore', '--staged', 'sidecar.json']);
      const restoredSmokeOk = spawnSync(
        process.execPath,
        ['--test', 'test/smoke.test.mjs'],
        { cwd: repoDir, env: makeTestEnv(''), encoding: 'utf8' }
      );
      assert.equal(restoredSmokeOk.status, 0, restoredSmokeOk.stderr || restoredSmokeOk.stdout);
      assert.match(restoredSmokeOk.stdout, /manifests pass strict validation/);

      // 6. Also block staged machine-local path in env when workspace_uris is empty
      const envLeakSc = JSON.parse(cleanScRaw);
      envLeakSc.env = { SECRET_CFG: 'C:\\Users\\alice\\secret.json' };
      writeFileSync(scPath, `${JSON.stringify(envLeakSc, null, 2)}\n`, 'utf8');
      runGit(['add', 'sidecar.json']);
      writeFileSync(scPath, cleanScRaw, 'utf8');
      const blockedEnvLeak = spawnGit(['commit', '-m', 'env path leak']);
      assert.notEqual(blockedEnvLeak.status, 0);
      assert.match(
        `${blockedEnvLeak.stderr}\n${blockedEnvLeak.stdout}`,
        /Blocked commit: staged sidecar\.json contains workspace_uris or machine-local paths/
      );
      runGit(['restore', '--staged', 'sidecar.json']);

      // 7. post-checkout runs npm ci when switching branches ($3 = 1) across a package.json change, and skips file checkouts ($3 = 0)
      const stubBin = join(tmp, 'stub-bin');
      const npmLog = join(tmp, 'npm-calls.log');
      mkdirSync(stubBin, { recursive: true });
      const npmShim = `#!/usr/bin/env sh\nprintf '%s\\n' "$*" >> "${npmLog.replace(/\\/g, '/')}"\n`;
      writeFileSync(join(stubBin, 'npm'), npmShim, 'utf8');
      chmodSync(join(stubBin, 'npm'), 0o755);
      if (process.platform === 'win32') {
        writeFileSync(
          join(stubBin, 'npm.cmd'),
          `@echo off\r\necho %*>> "${npmLog}"\r\n`,
          'utf8'
        );
      }
      const hookEnv = makeCleanGitEnv({
        PATH: `${stubBin}${process.platform === 'win32' ? ';' : ':'}${process.env.PATH || process.env.Path || ''}`,
      });

      runGit(['checkout', '-b', 'feat-deps'], hookEnv);
      const updatedPkg = { ...pkg, description: 'Updated description triggering package.json diff' };
      writeFileSync(join(repoDir, 'package.json'), `${JSON.stringify(updatedPkg, null, 2)}\n`, 'utf8');
      runGit(['add', 'package.json']);
      runGit(['commit', '-m', 'bump pkg desc']);

      // Switching back to original branch triggers post-checkout ($3 = 1) with package.json diff
      const prevBranch = execFileSync('git', ['branch', '--list'], {
        cwd: repoDir,
        env: gitEnv,
        encoding: 'utf8',
      })
        .split(/\r?\n/)
        .map((l) => l.replace(/^\*?\s+/, '').trim())
        .find((b) => b && b !== 'feat-deps');
      runGit(['checkout', prevBranch], hookEnv);
      assert.match(
        readFileSync(npmLog, 'utf8'),
        /ci --no-audit --no-fund/,
        'post-checkout must invoke npm when package.json changed'
      );

      // Merging feat-deps triggers post-merge with package.json diff
      writeFileSync(npmLog, '', 'utf8');
      runGit(['merge', '--no-ff', 'feat-deps', '-m', 'merge feat-deps'], hookEnv);
      assert.match(readFileSync(npmLog, 'utf8'), /ci --no-audit --no-fund/);
    } finally {
      removeLinkOrDir(tmp);
    }
  });
});
