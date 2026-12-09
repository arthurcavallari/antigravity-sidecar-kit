import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  MAX_NOTIFY_CHARS,
  MCP_CONV_META_KEY,
  StateSync,
  extractConversationId,
  isStandaloneAgentApiBinary,
  registerStateSyncRoutes,
  removeServerInfo,
  runAgentApiAsync,
  sanitizeConversationId,
  verifySidecarToken,
  writeServerInfo,
} from '../lib/state-sync.mjs';
import vm from 'node:vm';
import { AGY_CLIENT_JS } from '../lib/shell.mjs';

describe('antigravity-sidecar-kit/state-sync SSE, mutate, notify, and MCP engine', () => {
  it('writeServerInfo and removeServerInfo atomically manage server_info.json', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-srvinfo-'));
    try {
      const infoPath = writeServerInfo({ sidecarId: 'demo-sc', port: 54321, dataRoot: dir });
      assert.equal(existsSync(infoPath), true);
      const parsed = JSON.parse(readFileSync(infoPath, 'utf8'));
      assert.equal(parsed.port, 54321);
      assert.equal(parsed.pid, process.pid);
      assert.equal(typeof parsed.startedAt, 'number');

      removeServerInfo({ sidecarId: 'demo-sc', dataRoot: dir });
      assert.equal(existsSync(infoPath), false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('StateSync supports global and conversation-scoped state, resists prototype pollution, and handles notify/MCP', async () => {
    const notifications = [];
    const sync = new StateSync({
      sidecarId: 'test-sync',
      perConversation: true,
      initialState: (convId) => ({ convId, count: 0, nested: { a: 1, b: 2 } }),
      notifyAgent: async (msg, meta) => {
        notifications.push({ msg, meta });
        return { ok: true };
      },
      mcpTools: [
        {
          name: 'bump_counter',
          description: 'Increment counter for the conversation',
          inputSchema: { type: 'object', properties: { delta: { type: 'number' } } },
          handler: async (args, { conversationId, sync: s }) => {
            const cur = s.getState(conversationId);
            const next = s.mutate({ count: cur.count + (args.delta || 1) }, { conversationId });
            return { count: next.count, conversationId };
          },
        },
      ],
    });

    try {
      // Conversation-scoped initial state
      assert.deepEqual(sync.getState('conv-1'), { convId: 'conv-1', count: 0, nested: { a: 1, b: 2 } });

      // Prototype pollution attempt in /api/mutate
      const maliciousPatch = JSON.parse(
        '{"count":5,"nested":{"b":null,"c":3},"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}}}'
      );
      const mutRes = await sync.handleMutate({
        conversationId: 'conv-1',
        patch: maliciousPatch,
      });
      assert.equal(mutRes.ok, true);
      assert.equal(({}).polluted, undefined);
      assert.deepEqual(sync.getState('conv-1'), {
        convId: 'conv-1',
        count: 5,
        nested: { a: 1, c: 3 },
      });
      // conv-2 remains isolated
      assert.equal(sync.getState('conv-2').count, 0);

      // /api/notify validation, truncation, and deduplication
      const emptyNotify = await sync.handleNotify({ message: '   ' });
      assert.equal(emptyNotify.ok, false);

      const longMsg = 'x'.repeat(MAX_NOTIFY_CHARS + 500);
      const firstNotify = await sync.handleNotify({ conversationId: 'conv-1', message: longMsg });
      assert.equal(firstNotify.ok, true);
      assert.equal(firstNotify.truncated, true);
      assert.equal(notifications.length, 1);
      assert.equal(notifications[0].msg.length, MAX_NOTIFY_CHARS + 1);

      const dupNotify = await sync.handleNotify({ conversationId: 'conv-1', message: longMsg });
      assert.equal(dupNotify.ok, true);
      assert.equal(dupNotify.deduplicated, true);
      assert.equal(notifications.length, 1);

      const missingConvNotify = await sync.handleNotify({ message: 'no conv' });
      assert.equal(missingConvNotify.ok, false);

      const newConvNotify = await sync.handleNotify({ conversationId: '_new', message: 'new conv' });
      assert.equal(newConvNotify.ok, false);

      // Default agentApiFn path resolves projectId via get-conversation-metadata and surfaces errors
      const apiCalls = [];
      let failSend = true;
      const syncAgentApi = new StateSync({
        sidecarId: 'agentapi-sync',
        agentApiFn: async (args, opts) => {
          apiCalls.push({ args, opts });
          if (args[0] === 'get-conversation-metadata') {
            return { response: { conversationMetadata: { metadata: { projectId: 'proj-99' } } } };
          }
          if (failSend) return { error: 'agentapi send failed' };
          return { ok: true };
        },
      });
      const failedRes = await syncAgentApi.handleNotify({ conversationId: 'conv-77', message: 'Fix error', title: 'Sidecar Error' });
      assert.equal(failedRes.ok, false);
      assert.equal(failedRes.error, 'agentapi send failed');
      // Failed notification must not poison deduplication on retry
      failSend = false;
      const retryRes = await syncAgentApi.handleNotify({ conversationId: 'conv-77', message: 'Fix error', title: 'Sidecar Error' });
      assert.equal(retryRes.ok, true);
      assert.equal(retryRes.deduplicated, false);
      assert.deepEqual(apiCalls[1], {
        args: ['send-message', '--title', 'Sidecar Error', 'conv-77', 'Fix error'],
        opts: { projectId: 'proj-99' },
      });

      // KIT-04: _new + workspace invokes agentapi new-conversation (no --workspace flag)
      const newRes = await syncAgentApi.handleNotify({
        conversationId: '_new',
        workspace: 'file:///workspace/demo',
        title: 'Fresh Thread',
        message: 'Start fresh diagnostics',
      });
      assert.equal(newRes.ok, true);
      assert.deepEqual(apiCalls.at(-1), {
        args: ['new-conversation', '--title', 'Fresh Thread', 'Start fresh diagnostics'],
        opts: { projectId: '', workspace: 'file:///workspace/demo' },
      });

      // /mcp JSON-RPC 2.0 protocol (2024-11-05 + 2026-07-28 server/discover & stateless lists)
      const discoverRes = await sync.handleMcp({
        jsonrpc: '2.0',
        id: 100,
        method: 'server/discover',
        params: { supportedVersions: ['2026-07-28', '2024-11-05'] },
      });
      assert.equal(discoverRes.result.protocolVersion, '2026-07-28');
      assert.equal(discoverRes.result.resultType, 'complete');
      assert.equal(discoverRes.result._meta['io.modelcontextprotocol/serverInfo'].name, 'test-sync');

      const initRes = await sync.handleMcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2026-07-28' } });
      assert.equal(initRes.result.serverInfo.name, 'test-sync');
      assert.equal(initRes.result.protocolVersion, '2026-07-28');

      const promptsRes = await sync.handleMcp({ jsonrpc: '2.0', id: 101, method: 'prompts/list' });
      assert.deepEqual(promptsRes.result, { prompts: [] });
      const resourcesRes = await sync.handleMcp({ jsonrpc: '2.0', id: 102, method: 'resources/list' });
      assert.deepEqual(resourcesRes.result, { resources: [] });
      const subRes = await sync.handleMcp({ jsonrpc: '2.0', id: 103, method: 'subscriptions/listen' });
      assert.deepEqual(subRes.result, {});

      const listRes = await sync.handleMcp({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
      assert.equal(listRes.result.tools.length, 2);
      assert.equal(listRes.result.tools[0].name, 'get_state');
      assert.equal(listRes.result.tools[1].name, 'bump_counter');

      const callRes = await sync.handleMcp({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'bump_counter',
          arguments: { delta: 10 },
          _meta: { [MCP_CONV_META_KEY]: 'conv-1' },
        },
      });
      assert.equal(callRes.result.structuredContent.count, 15);
      assert.equal(sync.getState('conv-1').count, 15);
    } finally {
      sync.dispose();
    }
  });

  it('registerStateSyncRoutes intercepts GET /api/events on SidecarApp HTTP server for live SSE streaming', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-sse-http-'));
    const apis = new Map();
    const fakeApp = {
      api(path, handler) {
        apis.set(path, handler);
      },
      async run() {
        const srv = createServer(async (req, res) => {
          const url = new URL(req.url, 'http://127.0.0.1');
          const handler = apis.get(url.pathname);
          if (!handler) {
            res.writeHead(404).end();
            return;
          }
          const result = await handler({});
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(result));
        });
        await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
        return srv;
      },
    };

    const sync = registerStateSyncRoutes(fakeApp, {
      sidecarId: 'sse-test',
      dataRoot: dir,
      initialState: () => ({ ready: true, items: 1 }),
    });

    const httpServer = await fakeApp.run();
    try {
      const { port } = httpServer.address();
      assert.equal(existsSync(join(dir, 'sse-test', 'server_info.json')), true);

      const ac = new AbortController();
      const res = await fetch(`http://127.0.0.1:${port}/api/events`, { signal: ac.signal });
      assert.equal(res.status, 200);
      assert.match(res.headers.get('content-type') || '', /text\/event-stream/);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      const firstChunk = decoder.decode((await reader.read()).value);
      assert.match(firstChunk, /event: state\ndata: \{"ready":true,"items":1/);

      // Mutating state pushes a second SSE frame to the open stream
      sync.mutate({ items: 2 });
      const secondChunk = decoder.decode((await reader.read()).value);
      assert.match(secondChunk, /event: state\ndata: \{"ready":true,"items":2/);

      ac.abort();
    } finally {
      sync.dispose();
      httpServer.closeAllConnections?.();
      await new Promise((resolve) => httpServer.close(resolve));
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('GET /api/events rejects unauthenticated SSE requests when ANTIGRAVITY_SIDECAR_UI_TOKEN is set and blocks non-loopback Origin', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kit-sse-auth-'));
    const prevToken = process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN;
    process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN = 'secret-token-123';

    const fakeApp = {
      api() {},
      async run() {
        const srv = createServer((_req, res) => res.writeHead(404).end());
        await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
        return srv;
      },
    };

    const sync = registerStateSyncRoutes(fakeApp, {
      sidecarId: 'sse-auth-test',
      dataRoot: dir,
      initialState: () => ({ ok: true }),
    });
    const httpServer = await fakeApp.run();
    try {
      const { port } = httpServer.address();
      const resNoToken = await fetch(`http://127.0.0.1:${port}/api/events`);
      assert.equal(resNoToken.status, 401);

      const resShortToken = await fetch(`http://127.0.0.1:${port}/api/events?token=short`);
      assert.equal(resShortToken.status, 401);

      const resBadOrigin = await fetch(`http://127.0.0.1:${port}/api/events?token=secret-token-123`, {
        headers: { Origin: 'https://evil.example.com' },
      });
      assert.equal(resBadOrigin.status, 403);

      const ac = new AbortController();
      const resValid = await fetch(`http://127.0.0.1:${port}/api/events?token=secret-token-123`, {
        headers: { Origin: `http://127.0.0.1:${port}` },
        signal: ac.signal,
      });
      assert.equal(resValid.status, 200);
      ac.abort();

      // KIT-07: plugin:// custom Electron scheme origin is permitted when token is valid
      const acPlugin = new AbortController();
      const resPluginOrigin = await fetch(`http://127.0.0.1:${port}/api/events?token=secret-token-123`, {
        headers: { Origin: 'plugin://agy-plugin-porter--porter-cockpit-53821' },
        signal: acPlugin.signal,
      });
      assert.equal(resPluginOrigin.status, 200);
      acPlugin.abort();

      assert.equal(verifySidecarToken('secret-token-123', 'secret-token-123'), true);
      assert.equal(verifySidecarToken('short', 'secret-token-123'), false);
    } finally {
      if (prevToken === undefined) delete process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN;
      else process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN = prevToken;
      sync.dispose();
      httpServer.closeAllConnections?.();
      await new Promise((resolve) => httpServer.close(resolve));
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('sanitizeConversationId rejects literal "null" and "undefined" and extractConversationId reads x-sidecar-conversation header', () => {
    assert.equal(sanitizeConversationId('null'), null);
    assert.equal(sanitizeConversationId('undefined'), null);
    assert.equal(sanitizeConversationId('_new'), null);
    assert.equal(sanitizeConversationId('none'), null);
    assert.equal(sanitizeConversationId('a..b'), null);
    assert.equal(
      extractConversationId({ req: { headers: { 'x-sidecar-conversation': 'conv-abc-123' } } }),
      'conv-abc-123'
    );
  });

  it('isStandaloneAgentApiBinary distinguishes agentapi(.exe) from agy/antigravity wrapper and handleNotify falls back to new-conversation', async () => {
    assert.equal(isStandaloneAgentApiBinary('C:\\Users\\arthu\\bin\\agentapi.exe'), true);
    assert.equal(isStandaloneAgentApiBinary('/usr/local/bin/agentapi'), true);
    assert.equal(isStandaloneAgentApiBinary('C:\\Program Files\\Antigravity\\agy.exe'), false);

    const execCalls = [];
    await runAgentApiAsync(['send-message', 'conv-1', 'hello'], {
      exePath: 'C:\\Users\\arthu\\bin\\agentapi.exe',
      execFileFn: (file, args, _opts, cb) => {
        execCalls.push({ file, args });
        cb(null, '{"ok":true}');
      },
    });
    assert.deepEqual(execCalls[0], {
      file: 'C:\\Users\\arthu\\bin\\agentapi.exe',
      args: ['send-message', 'conv-1', 'hello'],
    });

    const fallbackCalls = [];
    const sync = new StateSync({
      sidecarId: 'fallback-sync',
      agentApiFn: async (args) => {
        fallbackCalls.push(args);
        if (args[0] === 'send-message') return { error: 'Cascade expired' };
        return { ok: true };
      },
    });
    try {
      const resNew = await sync.handleNotify({
        conversationId: '_new',
        workspace: '/tmp/ws',
        message: 'Start fresh',
      });
      assert.equal(resNew.ok, true);
      assert.deepEqual(fallbackCalls[0], ['new-conversation', '--title', 'Sidecar State', 'Start fresh']);

      const resExpired = await sync.handleNotify({
        conversationId: 'conv-expired',
        workspace: '/tmp/ws',
        message: 'Recover expired',
      });
      assert.equal(resExpired.ok, true);
      assert.deepEqual(fallbackCalls.at(-1), ['new-conversation', '--title', 'Sidecar State', 'Recover expired']);
    } finally {
      sync.dispose();
    }
  });

  it('subscribeStateSyncEvents listens to named state and state_changed SSE events', async () => {
    const listeners = new Map();
    let instance = null;
    class FakeEventSource {
      constructor(url) {
        this.url = url;
        instance = this;
      }
      addEventListener(type, fn) {
        listeners.set(type, fn);
      }
      close() {}
    }
    const sandbox = {
      EventSource: FakeEventSource,
      URL,
      URLSearchParams,
      setTimeout: (fn) => {
        fn();
        return 1;
      },
      window: {
        location: { href: 'http://127.0.0.1:5000/?token=t1', search: '?token=t1' },
        matchMedia: () => ({ matches: true }),
      },
      document: { readyState: 'complete', documentElement: { dataset: {}, style: {} } },
    };
    sandbox.window.document = sandbox.document;
    vm.runInNewContext(AGY_CLIENT_JS, sandbox);

    const received = [];
    const sub = sandbox.window.AgyShell.subscribeStateSyncEvents({
      conversationId: 'conv-abc',
      onStateEvent: (state, version) => received.push({ state, version }),
    });
    assert.equal(typeof listeners.get('state'), 'function');
    assert.equal(typeof listeners.get('state_changed'), 'function');
    assert.equal(new URL(instance.url).searchParams.get('conversationId'), 'conv-abc');
    assert.equal(new URL(instance.url).searchParams.get('conversation'), 'conv-abc');
    listeners.get('state')({ data: JSON.stringify({ state: { ready: true }, version: 3 }) });
    assert.deepEqual(JSON.parse(JSON.stringify(received)), [{ state: { ready: true }, version: 3 }]);
    sub.close();
  });

  it('subscribeStateSyncEvents closes EventSource while hidden and reconnects when visible again', () => {
    const instances = [];
    const winListeners = new Map();
    const docListeners = new Map();
    const timers = new Map();
    let nextTimerId = 1;
    let ioCallback = null;
    let ioDisconnected = false;

    class FakeEventSource {
      constructor(url) {
        this.url = url;
        this.closed = false;
        this.listeners = new Map();
        instances.push(this);
      }
      addEventListener(type, fn) {
        this.listeners.set(type, fn);
      }
      close() {
        this.closed = true;
      }
    }

    class MockIntersectionObserver {
      constructor(cb) {
        ioCallback = cb;
      }
      observe() {}
      disconnect() {
        ioDisconnected = true;
      }
    }

    const addListener = (map, type, fn) => {
      const set = map.get(type) || new Set();
      set.add(fn);
      map.set(type, set);
    };
    const removeListener = (map, type, fn) => {
      map.get(type)?.delete(fn);
    };
    const emit = (map, type, ev) => {
      for (const fn of [...(map.get(type) || [])]) fn(ev);
    };

    const parentWin = {};
    const closeFetches = [];
    const doc = {
      readyState: 'complete',
      hidden: true,
      documentElement: { dataset: {}, style: {} },
      addEventListener: (t, fn) => addListener(docListeners, t, fn),
      removeEventListener: (t, fn) => removeListener(docListeners, t, fn),
    };
    const win = {
      parent: parentWin,
      document: doc,
      EventSource: FakeEventSource,
      location: { href: 'http://127.0.0.1:5000/?token=t1', search: '?token=t1' },
      matchMedia: () => ({ matches: true }),
      addEventListener: (t, fn) => addListener(winListeners, t, fn),
      removeEventListener: (t, fn) => removeListener(winListeners, t, fn),
      fetch: async (url, init) => {
        closeFetches.push({ url, init });
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      },
    };

    vm.runInNewContext(AGY_CLIENT_JS, {
      window: win,
      document: doc,
      EventSource: FakeEventSource,
      IntersectionObserver: MockIntersectionObserver,
      URL,
      URLSearchParams,
      setTimeout(fn, ms) {
        const id = nextTimerId++;
        timers.set(id, { fn, ms });
        return id;
      },
      clearTimeout(id) {
        timers.delete(id);
      },
    });

    const baselineMsgListeners = winListeners.get('message')?.size || 0;
    const sub = win.AgyShell.subscribeStateSyncEvents({
      immediate: true,
      conversationId: 'conv-vis',
    });
    assert.equal(winListeners.get('message')?.size, baselineMsgListeners + 1);

    // 1. Starts hidden: zero EventSource connections opened
    assert.equal(instances.length, 0, 'hidden frame must not open EventSource');
    assert.equal(sub.isVisible(), false);

    // 2. Document becomes visible -> opens first EventSource
    doc.hidden = false;
    emit(docListeners, 'visibilitychange');
    assert.equal(sub.isVisible(), true);
    assert.equal(instances.length, 1);
    assert.equal(instances[0].closed, false);

    // Redundant visibility events while already connected do not churn the socket
    emit(docListeners, 'visibilitychange');
    assert.equal(instances.length, 1);

    // 3. CSS hide via IntersectionObserver closes the open EventSource AND posts /api/events/close for plugin:// proxy sockets
    const firstCid = new URL(instances[0].url).searchParams.get('clientId');
    assert.ok(firstCid, 'EventSource URL must include a unique clientId');
    ioCallback([{ isIntersecting: false }]);
    assert.equal(sub.isVisible(), false);
    assert.equal(instances[0].closed, true);
    assert.equal(closeFetches.length, 1);
    assert.match(String(closeFetches[0].url), /\/api\/events\/close/);
    assert.equal(closeFetches[0].init.keepalive, true);
    assert.equal(closeFetches[0].init.headers['X-Sidecar-Token'], 't1');
    assert.deepEqual(JSON.parse(closeFetches[0].init.body), { clientId: firstCid });

    // Re-entering viewport opens a fresh EventSource with a new clientId
    ioCallback([{ isIntersecting: true }]);
    assert.equal(sub.isVisible(), true);
    assert.equal(instances.length, 2);
    assert.equal(instances[1].closed, false);
    assert.notEqual(new URL(instances[1].url).searchParams.get('clientId'), firstCid);

    // 4. Error schedules backoff timer (honoring sse_lease_expired retryMs); hiding via sidecar-visibility cancels pending reconnect
    instances[1].listeners.get('sse_lease_expired')?.({ data: JSON.stringify({ retryMs: 15000 }) });
    instances[1].onerror();
    assert.equal(instances[1].closed, true);
    assert.equal(timers.size, 1, 'reconnect timer scheduled while visible');
    assert.equal([...timers.values()][0].ms, 15000, 'sse_lease_expired must set backoff delay');

    emit(winListeners, 'message', {
      source: parentWin,
      data: { type: 'sidecar-visibility', payload: { visible: false } },
    });
    assert.equal(sub.isVisible(), false);
    assert.equal(timers.size, 0, 'hiding frame must cancel pending reconnect timer');

    // Untrusted message source is ignored
    emit(winListeners, 'message', {
      source: {},
      data: { type: 'sidecar-visibility', payload: { visible: true } },
    });
    assert.equal(instances.length, 2);

    // Trusted parent sidecar-visibility: true reconnects immediately
    emit(winListeners, 'message', {
      source: parentWin,
      data: { type: 'sidecar-visibility', payload: { visible: true } },
    });
    assert.equal(sub.isVisible(), true);
    assert.equal(instances.length, 3);
    assert.equal(instances[2].closed, false);

    // 5. Explicit close() tears down EventSource and detaches all visibility observers
    sub.close();
    assert.equal(instances[2].closed, true);
    assert.equal(ioDisconnected, true);
    assert.equal(winListeners.get('message')?.size || 0, baselineMsgListeners);
    assert.equal(docListeners.get('visibilitychange')?.size || 0, 0);

    emit(winListeners, 'message', {
      source: parentWin,
      data: { type: 'sidecar-visibility', payload: { visible: false } },
    });
    emit(winListeners, 'message', {
      source: parentWin,
      data: { type: 'sidecar-visibility', payload: { visible: true } },
    });
    assert.equal(instances.length, 3, 'closed subscription must never reconnect');
  });

  it('POST /api/events/close ends zombie plugin:// SSE streams on the server and maxSseClients caps concurrent open SSE sockets at <= 4', async () => {
    const { StandaloneSidecarApp } = await import('../lib/server.mjs');
    const dir = mkdtempSync(join(tmpdir(), 'kit-sse-close-'));
    const app = new StandaloneSidecarApp({ port: 0, uiToken: 'close-tok-99' });
    const sync = registerStateSyncRoutes(app, {
      sidecarId: 'sse-close-test',
      dataRoot: dir,
      initialState: () => ({ ok: true }),
    });
    const server = await app.run();
    const acList = [];
    try {
      const { port } = server.address();
      const openStream = async (cid) => {
        const ac = new AbortController();
        acList.push(ac);
        const res = await fetch(`http://127.0.0.1:${port}/api/events?token=close-tok-99&clientId=${cid}`, {
          signal: ac.signal,
        });
        assert.equal(res.status, 200);
        const reader = res.body.getReader();
        const first = await reader.read();
        assert.equal(first.done, false);
        return reader;
      };

      const r1 = await openStream('cid-1');
      assert.equal(sync.globalState.sseClients.size, 1);

      // Unauthenticated close is rejected with 401 and leaves stream open
      const unauthClose = await fetch(`http://127.0.0.1:${port}/api/events/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: 'cid-1' }),
      });
      assert.equal(unauthClose.status, 401);
      assert.equal(sync.globalState.sseClients.size, 1);

      // Authenticated close ends the server response stream immediately (EOF) even when client socket wasn't aborted
      const okClose = await fetch(`http://127.0.0.1:${port}/api/events/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Sidecar-Token': 'close-tok-99' },
        body: JSON.stringify({ clientId: 'cid-1' }),
      });
      assert.equal(okClose.status, 200);
      assert.deepEqual(await okClose.json(), { ok: true, closed: true });
      const eof = await r1.read();
      assert.equal(eof.done, true, 'server must call res.end() so Electron plugin:// upstream socket closes');
      assert.equal(sync.globalState.sseClients.size, 0);

      // Opening 5 concurrent streams evicts the oldest so open SSE streams never exceed 4 (leaving >=2 of 6 HTTP/1.1 sockets free)
      const rA = await openStream('cid-a');
      await openStream('cid-b');
      await openStream('cid-c');
      await openStream('cid-d');
      assert.equal(sync.globalState.sseClients.size, 4);

      await openStream('cid-e');
      assert.equal(sync.globalState.sseClients.size, 4, 'must cap open SSE streams at 4');
      const dec = new TextDecoder();
      let evictedText = '';
      while (true) {
        const chunk = await rA.read();
        if (chunk.done) break;
        evictedText += dec.decode(chunk.value, { stream: true });
      }
      assert.match(evictedText, /event: sse_lease_expired/);
    } finally {
      for (const ac of acList) ac.abort();
      sync.dispose();
      await app.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('isolates handleNotify deduplication per conversation, honors explicit _new, and enforces auth on mutate/notify/mcp (F-02, F-09)', async () => {
    const sent = [];
    const sync = new StateSync({
      sidecarId: 'dedup-sync',
      app: { config: { conversationId: 'stale-conv-999', workspace: '/app/ws' } },
      notifyAgent: async (msg, meta) => {
        sent.push({ msg, meta });
        return { ok: true };
      },
    });
    try {
      const r1 = await sync.handleNotify({ conversationId: 'conv-a', message: 'Same alert' });
      const r2 = await sync.handleNotify({ conversationId: 'conv-b', message: 'Same alert' });
      assert.equal(r1.deduplicated, false);
      assert.equal(r2.deduplicated, false);
      assert.equal(sent.length, 2);

      // Explicit _new must not fall back to stale app.config.conversationId ('stale-conv-999')
      const rNew = await sync.handleNotify({ conversationId: '_new', message: 'Fresh start' });
      assert.equal(rNew.ok, true);
      assert.equal(sent[2].meta.conversationId, '');
      assert.equal(sent[2].meta.workspace, '/app/ws');

      // Origin and token enforcement on handleMutate, handleNotify, and handleMcp
      const prevTok = process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN;
      process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN = 'tok-sec';
      try {
        const badOriginMut = sync.handleMutate({ x: 1 }, { req: { headers: { origin: 'https://evil.example' } } });
        assert.equal(badOriginMut.ok, false);
        const unauthMut = sync.handleMutate({ x: 1 }, { req: { headers: { origin: 'http://127.0.0.1:8000' } } });
        assert.equal(unauthMut.ok, false);
        const authMut = sync.handleMutate({ x: 1 }, { req: { headers: { origin: 'http://127.0.0.1:8000', 'x-sidecar-token': 'tok-sec' } } });
        assert.equal(authMut.ok, true);

        // ASK-01: Headerless ctx ({} or omitted) must still enforce ANTIGRAVITY_SIDECAR_UI_TOKEN
        const headerlessMut = sync.handleMutate({ x: 2 }, {});
        assert.equal(headerlessMut.ok, false);
        assert.equal(headerlessMut.status, 401);
        const headerlessNotify = await sync.handleNotify({ conversationId: 'conv-a', message: 'unauth' }, {});
        assert.equal(headerlessNotify.ok, false);
        assert.equal(headerlessNotify.status, 401);
        const headerlessMcp = await sync.handleMcp({ jsonrpc: '2.0', id: 9, method: 'tools/list' }, {});
        assert.equal(headerlessMcp.status, 401);
        assert.ok(headerlessMcp.error);

        // Valid token via query or data.token succeeds even when headers are absent
        const queryTokMut = sync.handleMutate({ x: 3 }, { query: { token: 'tok-sec' } });
        assert.equal(queryTokMut.ok, true);

        // When SidecarApp calls app.api handler with 1 argument (ctx === undefined) inside activeRequestStore
        const { runWithRequestContext } = await import('../lib/state-sync.mjs');
        const asyncStoreMut = runWithRequestContext(
          { headers: { origin: 'http://127.0.0.1:8000', 'x-sidecar-token': 'tok-sec' }, query: { token: 'tok-sec' } },
          () => sync.handleMutate({ x: 4 })
        );
        assert.equal(asyncStoreMut.ok, true);
      } finally {
        if (prevTok === undefined) delete process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN;
        else process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN = prevTok;
      }
    } finally {
      sync.dispose();
    }
  });

  it('ASK-03: per-conversation StateSync persists to brainDir even when dataDir is empty, honors stateFilename, reads legacy .sidecar-state fallback, and sanitizes sidecarId', () => {
    const tmpBrain = mkdtempSync(join(tmpdir(), 'kit-brain-ask03-'));
    const convUuid = '11111111-2222-3333-4444-555555555555';
    const legacyUuid = '22222222-3333-4444-5555-666666666666';
    const sync = new StateSync({
      sidecarId: '../my-sidecar',
      perConversation: true,
      brainDir: tmpBrain,
      stateFilename: 'custom-state.json',
    });
    try {
      const res = sync.handleMutate({ conversationId: convUuid, count: 42 });
      assert.equal(res.ok, true);
      const scratchPath = join(tmpBrain, convUuid, 'scratch', 'sidecars', sync.sidecarId, 'custom-state.json');
      const dotPath = join(tmpBrain, convUuid, '.sidecar-state', `${sync.sidecarId}.json`);
      assert.equal(existsSync(scratchPath), true, 'must persist to scratch/sidecars/<sidecarId>/<stateFilename>');
      assert.equal(existsSync(dotPath), false, 'must not perform redundant write to legacy .sidecar-state path');
      assert.equal(sync.sidecarId.includes('..'), false, 'sidecarId must be sanitized against traversal');

      const legacyDotDir = join(tmpBrain, legacyUuid, '.sidecar-state');
      const legacyDotFile = join(legacyDotDir, `${sync.sidecarId}.json`);
      mkdirSync(legacyDotDir, { recursive: true });
      writeFileSync(legacyDotFile, JSON.stringify({ migrated: true, count: 99 }), 'utf8');
      assert.deepEqual(sync.getState(legacyUuid), { migrated: true, count: 99 });
    } finally {
      sync.dispose();
      rmSync(tmpBrain, { recursive: true, force: true });
    }
  });

  it('dispatches registered StateSync mutators via mutate(action, payload) and handleMutate({ action, payload }) without leaking stale result keys, and handles malformed URLs safely', async () => {
    const tmpBrain = mkdtempSync(join(tmpdir(), 'kit-brain-mutators-'));
    const convUuid = '33333333-4444-5555-6666-777777777777';
    let notifiedConv = '';
    const sync = new StateSync({
      sidecarId: 'mutator-test',
      brainDir: tmpBrain,
      initialState: { baseline: 'preserved' },
      mutators: {
        increment: async (payload) => ({ count: (payload.base || 0) + 1, staleOnly: 'from-increment' }),
        resetWithNull: async () => ({ count: 0, cleared: null }),
      },
      notifyAgent: async (_msg, opts) => {
        notifiedConv = opts.conversationId;
        return {};
      },
      resolveConversation: async () => {
        await new Promise((r) => setImmediate(r));
        return convUuid;
      },
    });
    try {
      const actionRes = await sync.handleMutate({ action: 'increment', payload: { base: 10 } });
      assert.equal(actionRes.ok, true);
      assert.deepEqual(actionRes.result, { count: 11, staleOnly: 'from-increment' });
      assert.equal(sync.getState().lastAction, 'increment');
      assert.equal(sync.getState().baseline, 'preserved');

      const secondRes = await sync.handleMutate({ action: 'resetWithNull', payload: {} });
      assert.equal(secondRes.ok, true);
      assert.deepEqual(secondRes.result, { count: 0, cleared: null });
      assert.deepEqual(sync.getState().result, { count: 0, cleared: null }, 'sequential mutators must replace result without leaking stale keys or stripping null properties');
      assert.equal(sync.getState().baseline, 'preserved', 'top-level state outside result must be preserved');

      const unknownRes = await sync.handleMutate({ action: 'nonexistent', payload: {} });
      assert.equal(unknownRes.ok, false);
      assert.equal(unknownRes.status, 400);

      const protoRes = await sync.handleMutate({ action: 'toString', payload: {} });
      assert.equal(protoRes.ok, false);
      assert.equal(protoRes.status, 400);

      const notifyRes = await sync.handleNotify({ message: 'Async resolved notify', severity: 'info' });
      assert.equal(notifyRes.ok, true);
      assert.equal(notifiedConv, convUuid);

      // Malformed req.url and array/case headers must not throw ERR_INVALID_URL
      sync.uiAuthToken = 'tok-malformed';
      const badUrlAuth = sync.checkAuth({}, { req: { url: 'http://[invalid', headers: { 'X-Sidecar-Token': ['tok-malformed'] } } });
      assert.equal(badUrlAuth, null);
      const sseRes = {
        statusCode: 0,
        writeHead(s) {
          this.statusCode = s;
        },
        write() {},
        end() {},
        once() {},
      };
      sync.handleSse({ url: 'http://[invalid', headers: { 'X-Sidecar-Token': ['tok-malformed'] } }, sseRes);
      assert.equal(sseRes.statusCode, 200);
    } finally {
      sync.dispose();
      rmSync(tmpBrain, { recursive: true, force: true });
    }
  });

  it('startStdioMcpBridge forwards to live HTTP /mcp with token, suppresses notification replies, handles ping, blocks SSRF, and falls back offline cleanly', async () => {
    const { PassThrough } = await import('node:stream');
    const stateMod = await import('../lib/state-sync.mjs');
    const { StandaloneSidecarApp } = await import('../lib/server.mjs');
    assert.equal(typeof stateMod.startStdioMcpBridge, 'function');

    const tmpRoot = mkdtempSync(join(tmpdir(), 'kit-mcp-bridge-'));
    const tmpBrain = mkdtempSync(join(tmpdir(), 'kit-mcp-brain-'));
    const toolDefs = [
      {
        name: 'add_item',
        description: 'Appends an item to state',
        inputSchema: { type: 'object', properties: { label: { type: 'string' } } },
        handler: async (args, { currentState }) => {
          const items = [...(currentState.items || []), String(args.label || 'item')];
          const count = (Number(currentState.count) || 0) + 1;
          return { patch: { items, count }, result: { ok: true, count, items } };
        },
      },
    ];

    let app = new StandaloneSidecarApp({ port: 0, uiToken: 'mcp-bridge-tok' });
    let sync = registerStateSyncRoutes(app, {
      sidecarId: 'bridge-sc',
      dataRoot: tmpRoot,
      initialState: { items: [], count: 0 },
      mcpTools: toolDefs,
    });
    let bridge = null;
    const sseAbort = new AbortController();

    try {
      const server = await app.run();
      const port = server.address().port;

      // Connect live SSE listener to confirm stdio MCP mutations broadcast to UI
      const sseEvents = [];
      const sseRes = await fetch(`http://127.0.0.1:${port}/api/events?token=mcp-bridge-tok`, {
        signal: sseAbort.signal,
      });
      assert.equal(sseRes.status, 200);
      const sseReader = sseRes.body.getReader();
      const dec = new TextDecoder();
      let sseBuf = '';
      const pumpSse = (async () => {
        try {
          while (true) {
            const { value, done } = await sseReader.read();
            if (done) break;
            sseBuf += dec.decode(value, { stream: true });
            let idx;
            while ((idx = sseBuf.indexOf('\n\n')) !== -1) {
              const block = sseBuf.slice(0, idx);
              sseBuf = sseBuf.slice(idx + 2);
              const dataLine = block.split('\n').find((l) => l.startsWith('data: '));
              if (dataLine) sseEvents.push(JSON.parse(dataLine.slice(6)));
            }
          }
        } catch {}
      })();

      const waitUntil = async (pred, timeoutMs = 2000) => {
        const deadline = Date.now() + timeoutMs;
        while (Date.now() < deadline) {
          if (pred()) return;
          await new Promise((r) => setTimeout(r, 15));
        }
        throw new Error('Timed out waiting for condition');
      };
      await waitUntil(() => sseEvents.length >= 1);

      const input = new PassThrough();
      const output = new PassThrough();
      const outLines = [];
      let outBuf = '';
      output.on('data', (chunk) => {
        outBuf += chunk.toString('utf8');
        let idx;
        while ((idx = outBuf.indexOf('\n')) !== -1) {
          const line = outBuf.slice(0, idx).trim();
          outBuf = outBuf.slice(idx + 1);
          if (line) outLines.push(JSON.parse(line));
        }
      });

      bridge = stateMod.startStdioMcpBridge({
        sidecarId: 'bridge-sc',
        dataRoot: tmpRoot,
        initialState: { items: [], count: 0 },
        mcpTools: toolDefs,
        forwardTimeoutMs: 400,
        input,
        output,
      });

      // 1. Online: initialize + notification (must emit ZERO reply) + ping + tools/list + tools/call
      input.write('{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}\n');
      input.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
      input.write('{"jsonrpc":"2.0","id":2,"method":"ping"}\n');
      input.write('{"jsonrpc":"2.0","id":3,"method":"tools/list"}\n');
      input.write('{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"add_item","arguments":{"label":"online-1"}}}\n');

      await waitUntil(() => outLines.length >= 4);
      assert.equal(outLines.length, 4, 'notifications/initialized must NOT emit a stdout response line');
      assert.equal(outLines[0].id, 1);
      assert.ok(outLines[0].result.protocolVersion);
      assert.deepEqual(outLines[1], { jsonrpc: '2.0', id: 2, result: {} });
      assert.equal(outLines[2].id, 3);
      assert.ok(outLines[2].result.tools.some((t) => t.name === 'get_state'));
      assert.ok(outLines[2].result.tools.some((t) => t.name === 'add_item'));
      assert.equal(outLines[3].id, 4);
      assert.deepEqual(outLines[3].result.structuredContent, { ok: true, count: 1, items: ['online-1'] });

      // Live StateSync and SSE client must reflect the forwarded MCP tool mutation
      assert.deepEqual(sync.getState(), { items: ['online-1'], count: 1 });
      await waitUntil(() => sseEvents.some((e) => e.count === 1));

      // 2. Stop live server AND plant a stale dead-port server_info.json (simulating SIGKILL crash)
      sseAbort.abort();
      await pumpSse;
      sync.dispose();
      sync = null;
      await app.close();
      app = null;

      writeServerInfo({ sidecarId: 'bridge-sc', dataRoot: tmpRoot, port: 1, token: 'stale-tok' });

      input.write('{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"add_item","arguments":{"label":"offline-2"}}}\n');
      await waitUntil(() => outLines.length >= 5);
      assert.equal(outLines[4].id, 5);
      assert.deepEqual(outLines[4].result.structuredContent, {
        ok: true,
        count: 2,
        items: ['online-1', 'offline-2'],
      });

      // External disk edit while offline must be picked up on next offline get_state call
      const diskStatePath = join(tmpRoot, 'bridge-sc', 'state.json');
      writeFileSync(diskStatePath, JSON.stringify({ items: ['online-1', 'offline-2', 'disk-3'], count: 99 }), 'utf8');

      input.write('{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"get_state","arguments":{}}}\n');
      await waitUntil(() => outLines.length >= 6);
      const offlineState = JSON.parse(outLines[5].result.content[0].text);
      assert.equal(offlineState.state.count, 99);
      assert.deepEqual(offlineState.state.items, ['online-1', 'offline-2', 'disk-3']);

      // 3. Malformed JSON line emits -32700 Parse error without crashing subsequent lines
      input.write('{broken-json\n');
      input.write('{"jsonrpc":"2.0","id":7,"method":"ping"}\n');
      await waitUntil(() => outLines.length >= 8);
      assert.equal(outLines[6].error.code, -32700);
      assert.equal(outLines[6].id, null);
      assert.deepEqual(outLines[7], { jsonrpc: '2.0', id: 7, result: {} });

      // 4. SSRF guard: non-loopback host in server_info.json must NEVER call fetchFn
      let ssrfFetchCalled = false;
      writeFileSync(
        join(tmpRoot, 'bridge-sc', 'server_info.json'),
        JSON.stringify({ host: 'evil.example.com', port: 443, token: 'leaked-secret' }),
        'utf8'
      );
      const ssrfBridge = stateMod.startStdioMcpBridge({
        sidecarId: 'bridge-sc',
        dataRoot: tmpRoot,
        mcpTools: toolDefs,
        fetchFn: async () => {
          ssrfFetchCalled = true;
          throw new Error('SSRF fetch should not be called');
        },
        input: new PassThrough(),
        output: new PassThrough(),
      });
      const ssrfReply = await ssrfBridge.routeRequest({ jsonrpc: '2.0', id: 8, method: 'ping' });
      assert.equal(ssrfFetchCalled, false, 'non-loopback host in server_info.json must be rejected');
      assert.deepEqual(ssrfReply, { jsonrpc: '2.0', id: 8, result: {} });
      ssrfBridge.close();

      // 5. Piped batch mode + perConversation offline brainDir persistence
      const batchIn = new PassThrough();
      const batchOut = new PassThrough();
      let batchText = '';
      batchOut.on('data', (c) => { batchText += c.toString('utf8'); });
      const convId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
      const convBridge = stateMod.startStdioMcpBridge({
        sidecarId: 'scoped-sc',
        dataRoot: tmpRoot,
        brainDir: tmpBrain,
        perConversation: true,
        initialState: { items: [], count: 0 },
        mcpTools: toolDefs,
        input: batchIn,
        output: batchOut,
      });
      batchIn.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: 9,
          method: 'tools/call',
          params: {
            name: 'add_item',
            arguments: { label: 'scoped-item' },
            _meta: { [MCP_CONV_META_KEY]: convId },
          },
        }) + '\n'
      );
      batchIn.end();
      await convBridge.closed;
      const batchParsed = JSON.parse(batchText.trim());
      assert.equal(batchParsed.id, 9);
      assert.deepEqual(batchParsed.result.structuredContent, { ok: true, count: 1, items: ['scoped-item'] });
      const scopedFile = join(tmpBrain, convId, 'scratch', 'sidecars', 'scoped-sc', 'state.json');
      assert.equal(existsSync(scopedFile), true);
      assert.deepEqual(JSON.parse(readFileSync(scopedFile, 'utf8')), { items: ['scoped-item'], count: 1 });

      // 6. Offline bridge must NOT fail with Unauthorized when ANTIGRAVITY_SIDECAR_UI_TOKEN is set in process.env,
      //    supports JSON-RPC batch arrays, and resolves pluginName nested data layout
      const prevEnvTok = process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN;
      process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN = 'global-env-ui-token';
      try {
        const pluginIn = new PassThrough();
        const pluginOut = new PassThrough();
        const pluginLines = [];
        let pBuf = '';
        pluginOut.on('data', (c) => {
          pBuf += c.toString('utf8');
          let idx;
          while ((idx = pBuf.indexOf('\n')) !== -1) {
            const l = pBuf.slice(0, idx).trim();
            pBuf = pBuf.slice(idx + 1);
            if (l) pluginLines.push(JSON.parse(l));
          }
        });
        const pluginBridge = stateMod.startStdioMcpBridge({
          pluginName: 'acme-plugin',
          sidecarId: 'viewer',
          dataRoot: tmpRoot,
          initialState: { items: [], count: 0 },
          mcpTools: toolDefs,
          input: pluginIn,
          output: pluginOut,
        });
        pluginIn.write('[{"jsonrpc":"2.0","id":10,"method":"ping"},{"jsonrpc":"2.0","method":"notifications/initialized"}]\n');
        pluginIn.write('[]\n');
        pluginIn.write('{"jsonrpc":"2.0","id":11,"method":"tools/call","params":{"name":"add_item","arguments":{"label":"plugin-item"}}}\n');
        pluginIn.end();
        await pluginBridge.closed;

        assert.deepEqual(pluginLines[0], [{ jsonrpc: '2.0', id: 10, result: {} }]);
        assert.equal(pluginLines[1].error.code, -32600);
        assert.equal(pluginLines[2].id, 11);
        assert.deepEqual(pluginLines[2].result.structuredContent, { ok: true, count: 1, items: ['plugin-item'] });
        assert.equal(existsSync(join(tmpRoot, 'acme-plugin', 'viewer', 'data', 'state.json')), true);
      } finally {
        if (prevEnvTok === undefined) delete process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN;
        else process.env.ANTIGRAVITY_SIDECAR_UI_TOKEN = prevEnvTok;
      }
    } finally {
      sseAbort.abort();
      bridge?.close?.();
      sync?.dispose?.();
      if (app) await app.close();
      rmSync(tmpRoot, { recursive: true, force: true });
      rmSync(tmpBrain, { recursive: true, force: true });
    }
  });

  it('VF-08, VF-11, VF-26: supports v1/<realm>/<actor>/<id> qualified conversation IDs with realpath containment, HEAD /api/events without leaking SSE slots, trailing ok:true + CORS on ?format=json, and ANTIGRAVITY_EXECUTABLE_DATA_DIR brainDir discovery', async () => {
    const { symlinkSync } = await import('node:fs');
    const { StandaloneSidecarApp } = await import('../lib/server.mjs');
    const tmpRoot = mkdtempSync(join(tmpdir(), 'kit-vf08-root-'));
    const tmpBrain = mkdtempSync(join(tmpdir(), 'kit-vf08-brain-'));
    const outsideDir = mkdtempSync(join(tmpdir(), 'kit-vf08-outside-'));
    let app = null;
    let sync = null;
    try {
      // VF-08: sanitizeConversationId accepts valid 4-segment v1/<realm>/<actor>/<id> and rejects traversal / invalid shapes
      const validV1 = 'v1/default/jetski_remote@prod-1/550e8400-e29b-41d4-a716-446655440000';
      assert.equal(sanitizeConversationId(validV1), validV1);
      assert.equal(sanitizeConversationId('v1/../jetski_remote/550e8400'), null);
      assert.equal(sanitizeConversationId('v1/default/jetski_remote'), null);
      assert.equal(sanitizeConversationId('v1/default/jetski_remote/a/b'), null);
      assert.equal(sanitizeConversationId('v2/default/jetski_remote/550e8400'), null);

      const scopedSync = new StateSync({
        sidecarId: 'scoped-v1',
        conversationScoped: true,
        brainDir: tmpBrain,
        initialState: { count: 0 },
      });
      const mutV1 = scopedSync.handleMutate({ conversationId: validV1, patch: { count: 7 } });
      assert.equal(mutV1.ok, true);
      assert.deepEqual(scopedSync.getState(validV1), { count: 7 });
      const expectedV1Path = join(
        tmpBrain,
        'v1',
        'default',
        'jetski_remote@prod-1',
        '550e8400-e29b-41d4-a716-446655440000',
        'scratch',
        'sidecars',
        'scoped-v1',
        'state.json'
      );
      assert.equal(existsSync(expectedV1Path), true);

      // Symlinked directory inside brainDir pointing outside brainDir MUST be rejected by realpathSync containment
      const escapeConvId = 'v1/escape_realm/actor1/conv999';
      mkdirSync(join(tmpBrain, 'v1', 'escape_realm', 'actor1'), { recursive: true });
      let linkCreated = false;
      try {
        symlinkSync(
          outsideDir,
          join(tmpBrain, 'v1', 'escape_realm', 'actor1', 'conv999'),
          process.platform === 'win32' ? 'junction' : 'dir'
        );
        linkCreated = true;
      } catch {}
      if (linkCreated) {
        const escapeRes = scopedSync.handleMutate({ conversationId: escapeConvId, patch: { count: 99 } });
        assert.equal(escapeRes.ok, false, 'symlink escape out of brainDir must be rejected');
        assert.equal(existsSync(join(outsideDir, 'scratch')), false);
      }
      scopedSync.dispose();

      // VF-26: resolveDefaultBrainDir walks ANTIGRAVITY_EXECUTABLE_DATA_DIR for sidecar_data -> sibling brain
      const prevSidecarApp = process.env.ANTIGRAVITY_SIDECAR_APP_DATA_DIR;
      const prevLegacyApp = process.env.ANTIGRAVITY_APP_DATA_DIR;
      const prevExecData = process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR;
      try {
        delete process.env.ANTIGRAVITY_SIDECAR_APP_DATA_DIR;
        delete process.env.ANTIGRAVITY_APP_DATA_DIR;
        process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR = join(tmpRoot, 'profile-a', 'sidecar_data', 'notes', 'data');
        const execDerivedSync = new StateSync({ sidecarId: 'notes', conversationScoped: true });
        assert.equal(execDerivedSync.brainDir, join(tmpRoot, 'profile-a', 'brain'));
        execDerivedSync.dispose();
      } finally {
        if (prevSidecarApp === undefined) delete process.env.ANTIGRAVITY_SIDECAR_APP_DATA_DIR;
        else process.env.ANTIGRAVITY_SIDECAR_APP_DATA_DIR = prevSidecarApp;
        if (prevLegacyApp === undefined) delete process.env.ANTIGRAVITY_APP_DATA_DIR;
        else process.env.ANTIGRAVITY_APP_DATA_DIR = prevLegacyApp;
        if (prevExecData === undefined) delete process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR;
        else process.env.ANTIGRAVITY_EXECUTABLE_DATA_DIR = prevExecData;
      }

      // VF-11: HEAD /api/events does not consume activeSseStreams; ?format=json emits CORS headers and preserves top-level ok: true even when state.ok === false
      app = new StandaloneSidecarApp({
        port: 0,
        uiToken: 'vf11-tok',
        corsOrigins: ['https://abc.scf.usercontent.goog'],
      });
      sync = registerStateSyncRoutes(app, {
        sidecarId: 'vf11-sc',
        dataRoot: tmpRoot,
        initialState: { ok: false, label: 'degraded-health' },
      });
      const srv = await app.run();
      const base = `http://127.0.0.1:${srv.address().port}`;

      for (let i = 0; i < 4; i++) {
        const headSse = await fetch(`${base}/api/events?token=vf11-tok`, {
          method: 'HEAD',
          headers: { Origin: 'https://abc.scf.usercontent.goog' },
        });
        assert.equal(headSse.status, 200);
        assert.equal(headSse.headers.get('access-control-allow-origin'), 'https://abc.scf.usercontent.goog');
        assert.equal(await headSse.text(), '');
      }
      assert.equal(sync.activeSseStreams.size, 0, 'HEAD /api/events must not register active SSE streams');
      assert.equal(sync.globalState.sseClients.size, 0);

      const headJson = await fetch(`${base}/api/events?format=json&token=vf11-tok`, {
        method: 'HEAD',
        headers: { Origin: 'https://abc.scf.usercontent.goog' },
      });
      assert.equal(headJson.status, 200);
      assert.equal(await headJson.text(), '');

      const getJson = await fetch(`${base}/api/events?format=json&token=vf11-tok`, {
        headers: {
          Origin: 'https://abc.scf.usercontent.goog',
          'X-Sidecar-Background-Poll': '1',
        },
      });
      assert.equal(getJson.status, 200);
      assert.equal(getJson.headers.get('access-control-allow-origin'), 'https://abc.scf.usercontent.goog');
      const bodyJson = await getJson.json();
      assert.equal(bodyJson.ok, true, 'top-level ok: true must not be overwritten by entry.currentState.ok === false');
      assert.deepEqual(bodyJson.state, { ok: false, label: 'degraded-health' });
    } finally {
      sync?.dispose?.();
      if (app) await app.close();
      rmSync(tmpRoot, { recursive: true, force: true });
      rmSync(tmpBrain, { recursive: true, force: true });
      rmSync(outsideDir, { recursive: true, force: true });
    }
  });
});
