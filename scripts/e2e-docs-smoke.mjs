#!/usr/bin/env node
/**
 * @fileoverview End-to-end "docs-as-code" and packed consumer verification:
 *   1. Validates V8 ESM syntax, JSON grammar, and HTML/Custom-Element structure across all 38 docs pages.
 *   2. Packs antigravity-sidecar-kit into a tarball, installs it into an isolated temp workspace, and boots
 *      the documented ui/setup + state-sync + binary-stream server, exercising <head> /shell.js Onyx sync,
 *      live stdio MCP -> HTTP /mcp -> SSE push, WebSocket Origin/token/echo, and offline MCP fallback.
 *   3. Scaffolds a native plugin, injects the documented skill-router hook and validator snippets, verifies
 *      non-false-green validation, builds the plugin bundle, and runs hook routing across Antigravity & Claude envelopes.
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';
import { parseNpmPackJson, runNpm } from '../lib/cli/pack-smoke.mjs';
import { removeLinkOrDir } from '../lib/setup.mjs';
import { PAGES } from '../site/registry.mjs';

const execFileAsync = promisify(execFile);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VALID_CUSTOM_ELEMENTS = new Set([
  'agy-tab',
  'agy-tab-strip',
  'agy-toggle-group',
  'agy-split-sash',
  'agy-switch',
]);

function collectAllSnippets() {
  const out = [];
  for (const page of PAGES) {
    for (const sec of page.sections || []) {
      for (const blk of sec.blocks || []) {
        if (blk.type === 'code') {
          out.push({ route: page.route, label: blk.label || sec.heading, lang: blk.lang || 'js', code: blk.code });
        }
      }
    }
    for (const demo of page.demos || []) {
      for (const snip of demo.snippets || []) {
        out.push({ route: page.route, label: `${demo.id}:${snip.label}`, lang: snip.lang || 'js', code: snip.code });
      }
    }
  }
  return out;
}

function findCodeBlock(route, label) {
  const page = PAGES.find((p) => p.route === route);
  assert.ok(page, `Missing page ${route}`);
  for (const sec of page.sections || []) {
    for (const blk of sec.blocks || []) {
      if (blk.type === 'code' && blk.label === label) return blk.code;
    }
  }
  throw new Error(`Missing code block "${label}" on ${route}`);
}

function buildMaskedWsTextFrame(text, maskKey = [0x12, 0x34, 0x56, 0x78]) {
  const payload = Buffer.from(text, 'utf8');
  const hdr = Buffer.from([0x81, 0x80 | payload.length]);
  const masked = Buffer.alloc(payload.length);
  for (let i = 0; i < payload.length; i++) masked[i] = payload[i] ^ maskKey[i & 3];
  return Buffer.concat([hdr, Buffer.from(maskKey), masked]);
}

async function verifyAllPageSnippets(workDir) {
  const snippets = collectAllSnippets();
  const jsDir = join(workDir, 'snippets');
  mkdirSync(jsDir, { recursive: true });
  const jsJobs = [];
  let jsonCount = 0;
  let htmlCount = 0;

  snippets.forEach((s, idx) => {
    const loc = `${s.route} [${s.label}]`;
    if (s.lang === 'js') {
      const file = join(jsDir, `snip-${idx}.mjs`);
      writeFileSync(file, `${s.code}\n`, 'utf8');
      jsJobs.push({ loc, file });
    } else if (s.lang === 'json') {
      jsonCount++;
      assert.doesNotThrow(() => JSON.parse(s.code), `Invalid JSON snippet at ${loc}`);
    } else if (s.lang === 'html') {
      htmlCount++;
      const { document } = parseHTML(`<!DOCTYPE html><html><body>${s.code}</body></html>`);
      for (const svg of document.querySelectorAll('svg')) {
        assert.doesNotMatch(svg.textContent || '', /<svg\b/i, `Escaped <svg> text inside <svg> at ${loc}`);
      }
      for (const anchorBtn of document.querySelectorAll('a.agy-btn')) {
        assert.ok(anchorBtn.hasAttribute('href'), `<a class="agy-btn"> missing href at ${loc}`);
      }
      for (const el of document.querySelectorAll('*')) {
        const tag = el.tagName.toLowerCase();
        if (tag.startsWith('agy-')) {
          assert.ok(VALID_CUSTOM_ELEMENTS.has(tag), `Unknown custom element <${tag}> at ${loc}`);
        }
      }
    }
  });

  for (let i = 0; i < jsJobs.length; i += 8) {
    const batch = jsJobs.slice(i, i + 8);
    await Promise.all(
      batch.map(async ({ loc, file }) => {
        try {
          await execFileAsync(process.execPath, ['--check', file], { windowsHide: true });
        } catch (err) {
          throw new Error(`JS syntax error in ${loc}:\n${err.stderr || err.message}`);
        }
      })
    );
  }
  return { jsCount: jsJobs.length, jsonCount, htmlCount };
}

async function runMcpSession(appDir, env, requests) {
  const child = spawn(process.execPath, ['mcp.mjs'], {
    cwd: appDir,
    env,
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  });
  const rl = createInterface({ input: child.stdout, crlfDelay: Infinity });
  const responses = [];
  const lineIter = rl[Symbol.asyncIterator]();
  try {
    for (const req of requests) {
      child.stdin.write(`${JSON.stringify(req)}\n`);
      const next = await lineIter.next();
      assert.equal(next.done, false, 'MCP bridge closed stdout unexpectedly');
      responses.push(JSON.parse(next.value));
    }
  } finally {
    child.stdin.end();
    rl.close();
    await new Promise((r) => child.once('close', r));
  }
  return responses;
}

const work = mkdtempSync(join(tmpdir(), 'agy-e2e-docs-'));

try {
  // 1. Validate all JS, JSON, and HTML snippets across all 38 docs pages
  const snipStats = await verifyAllPageSnippets(work);
  console.log(
    `[e2e] Verified ${snipStats.jsCount} JS, ${snipStats.jsonCount} JSON, and ${snipStats.htmlCount} HTML snippets across ${PAGES.length} pages`
  );

  // 2. Pack kit and install into an isolated consumer directory with sandboxed HOME/APPDATA/TEMP
  const fakeHome = join(work, 'home');
  const fakeTmp = join(work, 'tmp');
  const appDataDir = join(fakeHome, '.gemini', 'antigravity');
  mkdirSync(appDataDir, { recursive: true });
  mkdirSync(fakeTmp, { recursive: true });
  const isolatedEnv = {
    ...process.env,
    HOME: fakeHome,
    USERPROFILE: fakeHome,
    APPDATA: join(fakeHome, 'AppData', 'Roaming'),
    XDG_CONFIG_HOME: join(fakeHome, '.config'),
    TMP: fakeTmp,
    TEMP: fakeTmp,
    TMPDIR: fakeTmp,
    ANTIGRAVITY_APP_DATA_DIR: appDataDir,
    ANTIGRAVITY_SIDECAR_UI_TOKEN: 'e2e-tok-999',
  };

  const [{ filename }] = parseNpmPackJson(
    runNpm(['pack', '--ignore-scripts', '--json', '--pack-destination', work], {
      cwd: ROOT,
      env: isolatedEnv,
    }),
    ROOT
  );
  const appDir = join(work, 'consumer');
  mkdirSync(join(appDir, 'ui'), { recursive: true });
  writeFileSync(join(appDir, 'package.json'), JSON.stringify({ name: 'e2e-consumer', private: true, type: 'module' }));
  runNpm(['install', '--ignore-scripts', '--no-audit', '--no-fund', join(work, filename)], {
    cwd: appDir,
    env: isolatedEnv,
  });

  // 3. Boot documented ui/setup + state-sync + binary-stream server & exercise live SSE + MCP + WS
  writeFileSync(join(appDir, 'ui', 'index.html'), findCodeBlock('/ui/setup/', 'ui/index.html'), 'utf8');
  writeFileSync(join(appDir, 'ui', 'styles.css'), 'body { margin: 0; }\n', 'utf8');
  writeFileSync(join(appDir, 'ui', 'app.js'), 'window.__appLoaded = true;\n', 'utf8');
  writeFileSync(join(appDir, 'tools.mjs'), findCodeBlock('/sdk/state-sync/', 'tools.mjs'), 'utf8');
  writeFileSync(join(appDir, 'mcp.mjs'), findCodeBlock('/sdk/state-sync/', 'mcp.mjs'), 'utf8');
  writeFileSync(
    join(appDir, 'server.mjs'),
    `import { fileURLToPath } from 'node:url';
import { createSidecarApp, setupSidecarServer } from 'antigravity-sidecar-kit/server';
import { attachWebSocketRoute } from 'antigravity-sidecar-kit/binary-stream';
import { initialState, mcpTools } from './tools.mjs';

const app = createSidecarApp();
const { sync } = setupSidecarServer(app, {
  uiDir: fileURLToPath(new URL('./ui', import.meta.url)),
  uiModules: ['core', 'tabs', 'controls', 'surfaces', 'overlays'],
  assets: {
    '/': ['index.html', 'text/html; charset=utf-8'],
    '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
    '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  },
  stateSyncOptions: { sidecarId: 'my-sidecar', initialState, mcpTools },
});
const httpServer = await app.run();
attachWebSocketRoute(httpServer, '/ws/stream', {
  onConnection(client) {
    client.sendJson({ type: 'hello' });
    client.onMessage((payload) => client.sendText(String(payload)));
  },
});
console.log(JSON.stringify({ port: app.port }));
process.on('SIGTERM', () => { sync.stop(); app.close(() => process.exit(0)); });
`,
    'utf8'
  );

  const srvProc = spawn(process.execPath, ['server.mjs'], {
    cwd: appDir,
    env: isolatedEnv,
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  });
  const srvPort = await new Promise((resolvePort, rejectPort) => {
    const rl = createInterface({ input: srvProc.stdout });
    rl.once('line', (line) => {
      rl.close();
      resolvePort(JSON.parse(line).port);
    });
    srvProc.once('exit', (code) => rejectPort(new Error(`server.mjs exited early (${code})`)));
  });

  try {
    // 3a. Verify served ui/index.html token injection and <head> /shell.js Onyx body sync (P0-1)
    const indexHtml = await (await fetch(`http://127.0.0.1:${srvPort}/?token=e2e-tok-999`)).text();
    assert.match(indexHtml, /\/shell\.js\?[^"]*token=e2e-tok-999/);
    const shellJs = await (await fetch(`http://127.0.0.1:${srvPort}/shell.js?token=e2e-tok-999`)).text();
    const { window: win, document: doc } = parseHTML('<!DOCTYPE html><html><head></head></html>');
    win.location = { href: `http://127.0.0.1:${srvPort}/?token=e2e-tok-999`, search: '?token=e2e-tok-999' };
    win.matchMedia = (q) => ({ matches: String(q).includes('dark') });
    vm.runInNewContext(shellJs, { window: win, document: doc, URLSearchParams, URL, setTimeout, clearTimeout });
    const bodyEl = doc.createElement('body');
    doc.documentElement.appendChild(bodyEl);
    win.dispatchEvent(new win.Event('DOMContentLoaded'));
    assert.equal(doc.body.getAttribute('data-newux-theme'), 'onyx');

    // 3b. Open live SSE stream, run stdio mcp.mjs tool call, and verify real-time SSE state push
    const sseStates = [];
    let onNextSse = null;
    const sseReq = http.get(
      {
        host: '127.0.0.1',
        port: srvPort,
        path: '/api/events?clientId=e2e-sse',
        headers: { 'X-Sidecar-Token': 'e2e-tok-999' },
      },
      (res) => {
        res.setEncoding('utf8');
        let buf = '';
        res.on('data', (chunk) => {
          buf += chunk;
          const parts = buf.split('\n\n');
          buf = parts.pop() || '';
          for (const frame of parts) {
            const dataLine = frame.split('\n').find((l) => l.startsWith('data: '));
            if (dataLine) {
              const parsed = JSON.parse(dataLine.slice(6));
              sseStates.push(parsed);
              if (onNextSse) onNextSse(parsed);
            }
          }
        });
      }
    );
    await new Promise((r) => {
      if (sseStates.length > 0) r();
      else onNextSse = () => r();
    });
    assert.deepEqual(sseStates[0].tasks, []);

    const nextPush = new Promise((r) => {
      onNextSse = (st) => r(st);
    });
    const mcpLive = await runMcpSession(appDir, isolatedEnv, [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'add_task', arguments: { title: 'Live SSE task' } } },
    ]);
    assert.equal(JSON.parse(mcpLive[1].result.content[0].text).total, 1);
    const pushed = await nextPush;
    assert.deepEqual(pushed.tasks, [{ title: 'Live SSE task', done: false }]);
    sseReq.destroy();

    // 3c. Verify WebSocket 401/403 guards and authenticated RFC 6455 frame round-trip
    const { decodeWsFrames } = await import(
      pathToFileURL(join(appDir, 'node_modules', 'antigravity-sidecar-kit', 'lib', 'binary-stream.mjs')).href
    );
    const probeWsRaw = (pathStr, extraHeader = '') =>
      new Promise((resolveRaw, rejectRaw) => {
        const s = net.connect(srvPort, '127.0.0.1', () => {
          s.write(
            `GET ${pathStr} HTTP/1.1\r\nHost: 127.0.0.1:${srvPort}\r\n${extraHeader}Upgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n`
          );
        });
        let raw = '';
        s.on('data', (c) => {
          raw += c.toString('utf8');
        });
        s.on('close', () => resolveRaw(raw));
        s.on('error', rejectRaw);
      });
    assert.match(await probeWsRaw('/ws/stream?token=wrong'), /^HTTP\/1\.1 401\b/);
    assert.match(await probeWsRaw('/ws/stream?token=e2e-tok-999', 'Origin: https://evil.example\r\n'), /^HTTP\/1\.1 403\b/);
    const wsEcho = await new Promise((resolveWs, rejectWs) => {
      const wsKey = 'dGhlIHNhbXBsZSBub25jZQ==';
      const expectedAccept = createHash('sha1').update(`${wsKey}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
      const sock = net.connect(srvPort, '127.0.0.1', () => {
        sock.write(
          `GET /ws/stream?token=e2e-tok-999 HTTP/1.1\r\nHost: 127.0.0.1:${srvPort}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${wsKey}\r\n\r\n`
        );
      });
      let upgraded = false;
      let buf = Buffer.alloc(0);
      const msgs = [];
      sock.on('data', (chunk) => {
        buf = Buffer.concat([buf, chunk]);
        if (!upgraded) {
          const end = buf.indexOf('\r\n\r\n');
          if (end === -1) return;
          const hdr = buf.subarray(0, end).toString('utf8');
          assert.ok(hdr.includes('101 Switching Protocols') && hdr.includes(expectedAccept));
          upgraded = true;
          buf = buf.subarray(end + 4);
          sock.write(buildMaskedWsTextFrame('ws-e2e-ok'));
        }
        if (upgraded && buf.length) {
          const parsed = decodeWsFrames(buf);
          buf = parsed.rest;
          for (const f of parsed.frames) {
            if (f.opcode === 0x01) msgs.push(f.payload.toString('utf8'));
          }
          if (msgs.length >= 2) {
            sock.end();
            resolveWs(msgs);
          }
        }
      });
      sock.on('error', rejectWs);
    });
    assert.deepEqual(wsEcho, ['{"type":"hello"}', 'ws-e2e-ok']);
  } finally {
    srvProc.kill('SIGTERM');
    await new Promise((r) => srvProc.once('close', r));
  }

  // 3d. Verify offline stdio MCP bridge fallback persists directly to state.json after server stops
  const serverInfoPath = join(appDataDir, 'sidecar_data', 'my-sidecar', 'server_info.json');
  if (existsSync(serverInfoPath)) rmSync(serverInfoPath, { force: true });
  const mcpOffline = await runMcpSession(appDir, isolatedEnv, [
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'add_task', arguments: { title: 'Offline task' } } },
  ]);
  assert.equal(JSON.parse(mcpOffline[0].result.content[0].text).total, 2);
  console.log('[e2e] Live starter server + <head> Onyx sync + SSE + stdio MCP (live & offline) + WebSocket OK');

  // 4. Scaffold plugin, run documented validator.mjs (corrupted -> 1, valid -> 0) & route-skills.mjs inside built dist/plugin
  runNpm(
    [
      'exec',
      '--no',
      '--',
      'agy-kit',
      'init',
      'code-guard',
      '--archetype',
      'plugin',
      '--components',
      'skills,mcp,hooks,rules,agents',
      '--github',
      'octocat',
      '--dir',
      'code-guard',
      '-y',
    ],
    { cwd: appDir, env: isolatedEnv }
  );
  const plugDir = join(appDir, 'code-guard');
  writeFileSync(
    join(plugDir, 'plugin', 'skills', 'code-guard', 'SKILL.md'),
    `---\nname: code-guard\ndescription: "LCP & checkout guard"\npathPatterns:\n  - "src/pages/**"\npromptSignals:\n  phrases:\n    - "largest contentful paint"\n---\n\nAlways audit LCP hero images.\n`,
    'utf8'
  );
  mkdirSync(join(plugDir, 'plugin', 'hooks'), { recursive: true });
  writeFileSync(
    join(plugDir, 'plugin', 'hooks', 'route-skills.mjs'),
    findCodeBlock('/sdk/skill-router/', 'hooks/route-skills.mjs'),
    'utf8'
  );
  const validHooksJson = JSON.stringify(
    {
      'agy-code-guard': {
        UserPromptSubmit: [{ type: 'command', command: 'node hooks/route-skills.mjs', timeout: 10 }],
      },
    },
    null,
    2
  );
  const validateSrc = findCodeBlock('/sdk/validator/', 'validate.mjs').replace('./my-plugin/plugin', './code-guard/plugin');
  writeFileSync(join(appDir, 'validate.mjs'), validateSrc, 'utf8');

  writeFileSync(join(plugDir, 'plugin', 'hooks.json'), JSON.stringify({ broken: { BadEvent: [{}] } }), 'utf8');
  const badLint = spawnSync(process.execPath, ['validate.mjs'], { cwd: appDir, env: isolatedEnv, encoding: 'utf8', windowsHide: true });
  assert.equal(badLint.status, 1, 'validate.mjs must exit 1 on broken plugin/hooks.json (P0-3)');

  writeFileSync(join(plugDir, 'plugin', 'hooks.json'), `${validHooksJson}\n`, 'utf8');
  const okLint = spawnSync(process.execPath, ['validate.mjs'], { cwd: appDir, env: isolatedEnv, encoding: 'utf8', windowsHide: true });
  assert.equal(okLint.status, 0, `validate.mjs must exit 0 on valid plugin: ${okLint.stderr}`);

  const builtPlugin = JSON.parse(
    runNpm(
      ['exec', '--no', '--', 'agy-kit', 'build-plugin', '--dir', 'code-guard', '--no-agy-validate', '--json'],
      { cwd: appDir, env: isolatedEnv }
    )
  );
  assert.equal(builtPlugin.bundledKit, true);

  const runBuiltHook = (payload) => {
    const res = spawnSync(process.execPath, ['hooks/route-skills.mjs'], {
      cwd: builtPlugin.dir,
      env: { ...isolatedEnv, ANTIGRAVITY_PLUGIN_ROOT: builtPlugin.dir },
      input: JSON.stringify(payload),
      encoding: 'utf8',
      windowsHide: true,
    });
    assert.equal(res.status, 0, `route-skills.mjs failed: ${res.stderr}`);
    return JSON.parse(res.stdout);
  };

  const agyTurn1 = runBuiltHook({
    event: 'UserPromptSubmit',
    trajectoryId: 'traj-e2e',
    sessionId: 'sess-agy-1',
    prompt: 'Optimize Largest Contentful Paint on the checkout page',
  });
  assert.equal(Array.isArray(agyTurn1.injectSteps), true);
  assert.match(agyTurn1.injectSteps[0]?.systemMessage?.systemMessage || '', /<skill_content name="code-guard">/);

  const agyTurn2Dedup = runBuiltHook({
    event: 'UserPromptSubmit',
    trajectoryId: 'traj-e2e',
    sessionId: 'sess-agy-1',
    prompt: 'Optimize Largest Contentful Paint on the checkout page',
  });
  assert.deepEqual(agyTurn2Dedup, {}, 'second turn in same session must deduplicate injected skill');

  const claudePreTool = runBuiltHook({
    hook_event_name: 'PreToolUse',
    session_id: 'sess-claude-1',
    tool_input: { file_path: 'src/pages/checkout.tsx' },
  });
  assert.match(claudePreTool.hookSpecificOutput?.additionalContext || '', /<skill_content name="code-guard">/);
  console.log('[e2e] Built plugin validator + skill-router hook execution (Antigravity & Claude + session dedup) OK');
} finally {
  removeLinkOrDir(work);
}
