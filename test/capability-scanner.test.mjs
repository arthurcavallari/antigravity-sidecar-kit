import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeJsonNoBom } from '../lib/config.mjs';
import { removeLinkOrDir } from '../lib/setup.mjs';
import {
  TIERS,
  TIER_3_RPC_RE,
  assertNoSymlinks,
  hasMachineLocalPath,
  inferPluginTier,
  scanSidecarCapabilities,
  stripCommentsForScan,
} from '../lib/capability-scanner.mjs';

describe('antigravity-sidecar-kit/scanner (capability-scanner)', () => {
  it('exports frozen TIERS and TIER_3_RPC_RE including ManageSidecar, ToggleMcpServer, and JetboxWriteState', async () => {
    const pkgSubpath = await import('antigravity-sidecar-kit/scanner');
    assert.equal(pkgSubpath.TIERS, TIERS);
    assert.equal(pkgSubpath.scanSidecarCapabilities, scanSidecarCapabilities);
    assert.equal(pkgSubpath.hasMachineLocalPath, hasMachineLocalPath);
    assert.equal(pkgSubpath.assertNoSymlinks, assertNoSymlinks);
    assert.equal(pkgSubpath.stripCommentsForScan, stripCommentsForScan);
    assert.equal(pkgSubpath.inferPluginTier, inferPluginTier);

    assert.equal(Object.isFrozen(TIERS), true);
    assert.deepEqual(TIERS, [
      'TIER_1_TELEMETRY',
      'TIER_2_LOCAL_TOOLING',
      'TIER_3_AGENT_CONTROL',
    ]);

    for (const mutating of [
      '*',
      '/exa.language_server_pb.LanguageServerService/*',
      'StartCascade',
      'SendUserCascadeMessage',
      'SendAgentMessage',
      'ForkConversation',
      'ManageSidecar',
      'ToggleMcpServer',
      'JetboxWriteState',
      '/exa.language_server_pb.LanguageServerService/ManageSidecar',
      '/exa.language_server_pb.LanguageServerService/ToggleMcpServer',
      '/exa.language_server_pb.LanguageServerService/JetboxWriteState',
    ]) {
      assert.equal(TIER_3_RPC_RE.test(mutating), true, `expected ${mutating} to match TIER_3_RPC_RE`);
    }

    for (const readOnly of [
      'GetUserStatus',
      'GetAllCascadeTrajectories',
      '/exa.language_server_pb.LanguageServerService/JetboxSubscribeToSummaries',
      'ManageSidecarExtra',
    ]) {
      assert.equal(TIER_3_RPC_RE.test(readOnly), false, `expected ${readOnly} not to match TIER_3_RPC_RE`);
    }
  });

  it('stripCommentsForScan preserves URLs inside quotes/templates while stripping JS/TS, HTML, Python, Shell, and PowerShell comments in O(n)', () => {
    const jsSample = [
      'const endpoint = "https://127.0.0.1:4123/svc/StartCascade"; // sidecar.agent.sendMessage("nope")',
      "const single = 'http://localhost/ForkConversation /* keep */';",
      'const re = /[\'"`]/; /* sidecar.agent.startConversation() */',
      'const tpl = `https://example.com/${/* ui/message */ ok}/SendAgentMessage`;',
    ].join('\n');
    const strippedJs = stripCommentsForScan(jsSample, 'server.mjs');
    assert.match(strippedJs, /https:\/\/127\.0\.0\.1:4123\/svc\/StartCascade/);
    assert.match(strippedJs, /http:\/\/localhost\/ForkConversation \/\* keep \*\//);
    assert.match(strippedJs, /SendAgentMessage/);
    assert.doesNotMatch(strippedJs, /sendMessage/);
    assert.doesNotMatch(strippedJs, /startConversation/);
    assert.doesNotMatch(strippedJs, /ui\/message/);

    const htmlSample = [
      '<!-- <script>window.sidecar.agent.sendMessage("commented-out");</script> -->',
      '<div>ok</div>',
      '<script type="module">',
      '  // sidecar.agent.newConversation()',
      '  const u = "https://127.0.0.1/svc/CreateConversation"; /* sidecar.agent.sendMessage("block") */',
      '</script>',
    ].join('\n');
    const strippedHtml = stripCommentsForScan(htmlSample, 'ui/index.html');
    assert.match(strippedHtml, /https:\/\/127\.0\.0\.1\/svc\/CreateConversation/);
    assert.doesNotMatch(strippedHtml, /sendMessage/);
    assert.doesNotMatch(strippedHtml, /newConversation/);

    const pySample = 'url = "https://example.com/#StartCascade"\n# agentapi send-message "secret"\n';
    const strippedPy = stripCommentsForScan(pySample, 'worker.py');
    assert.match(strippedPy, /#StartCascade/);
    assert.doesNotMatch(strippedPy, /agentapi send-message/);

    const shSample = '#!/usr/bin/env sh\n# don\'t call agentapi new-conversation\necho "ok#keep"\n';
    const strippedSh = stripCommentsForScan(shSample, 'run.sh');
    assert.match(strippedSh, /ok#keep/);
    assert.doesNotMatch(strippedSh, /new-conversation/);

    const ps1Sample = '<# agentapi send-message "block" #>\n$u = "https://example.com/#ForkConversation" # sidecar.agent.sendMessage("line")\n';
    const strippedPs1 = stripCommentsForScan(ps1Sample, 'invoke.ps1');
    assert.match(strippedPs1, /#ForkConversation/);
    assert.doesNotMatch(strippedPs1, /send-message/);
    assert.doesNotMatch(strippedPs1, /sendMessage/);

    // Linear-time hostile input guard
    const t0 = performance.now();
    const hostile = `${'/['.repeat(25_000)}\n"https://example.com/ok" // comment`;
    const hostileOut = stripCommentsForScan(hostile, 'app.ts');
    assert.equal(hostileOut.includes('"https://example.com/ok"'), true);
    assert.ok(performance.now() - t0 < 200, 'stripCommentsForScan must stay O(n)');
  });

  it('hasMachineLocalPath detects Windows/macOS/Linux machine paths and file:// URIs without flagging https URLs or prose', () => {
    for (const safe of [
      '',
      null,
      undefined,
      '{"name":"demo","homepage":"https://github.com/Users/foo/bar"}',
      '{"url":"http://example.com/home/alice/docs"}',
      '{"description":"Built for Power Users and home automation"}',
      JSON.stringify({ description: 'Mode A:\nRuns cleanly on Windows and Linux' }),
      JSON.stringify({ command: 'node', args: ['launch.mjs'], agent_permissions: { workspace_uris: [] } }),
    ]) {
      assert.equal(hasMachineLocalPath(safe), false, `expected false for: ${String(safe)}`);
    }

    for (const leaked of [
      '{"workspace_uris":["file:///c:/Users/alice/IdeaProjects/app"]}',
      '{"workspace_uris":["file:///Users/alice/dev/app"]}',
      '{"workspace_uris":["file:///home/bob/dev/app"]}',
      JSON.stringify({ cwd: 'C:\\Users\\alice\\work' }),
      JSON.stringify({ args: ['D:/work/server.mjs'] }),
      JSON.stringify({ read_only_paths: ['/Users/alice/data'] }),
      JSON.stringify({ read_only_paths: ['/home/bob/data'] }),
      '(/Users/alice/secret.json)',
    ]) {
      assert.equal(hasMachineLocalPath(leaked), true, `expected true for: ${leaked}`);
    }
  });

  it('assertNoSymlinks rejects all symlinks by default and enforces rootRealPath containment when allowInternalSymlinks is true', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'agy-cap-sym-'));
    try {
      const pkgDir = join(tmp, 'pkg');
      const outsideDir = join(tmp, 'outside');
      mkdirSync(join(pkgDir, 'sub', 'target'), { recursive: true });
      mkdirSync(join(pkgDir, 'node_modules', '.bin'), { recursive: true });
      mkdirSync(outsideDir, { recursive: true });
      writeFileSync(join(pkgDir, 'sub', 'target', 'index.js'), 'export default 1;\n', 'utf8');
      writeFileSync(join(outsideDir, 'secret.txt'), 'secret\n', 'utf8');

      // Clean directory passes both modes
      assert.doesNotThrow(() => assertNoSymlinks(pkgDir));
      assert.doesNotThrow(() => assertNoSymlinks(pkgDir, { allowInternalSymlinks: true }));

      // Internal directory symlink/junction
      const internalLink = join(pkgDir, 'sub', 'internal-link');
      symlinkSync(
        join(pkgDir, 'sub', 'target'),
        internalLink,
        process.platform === 'win32' ? 'junction' : 'dir'
      );

      assert.throws(
        () => assertNoSymlinks(pkgDir),
        /The package contains a symbolic link \(sub\/internal-link\); refusing to install it/
      );
      assert.doesNotThrow(() =>
        assertNoSymlinks(pkgDir, { allowInternalSymlinks: true, rootRealPath: pkgDir })
      );

      // Escaping directory symlink/junction fails even with allowInternalSymlinks: true
      const escapingLink = join(pkgDir, 'escaped-link');
      symlinkSync(outsideDir, escapingLink, process.platform === 'win32' ? 'junction' : 'dir');
      assert.throws(
        () => assertNoSymlinks(pkgDir, { allowInternalSymlinks: true, rootRealPath: pkgDir }),
        /outside|symbolic link/i
      );
    } finally {
      removeLinkOrDir(tmp);
    }
  });

  it('scanSidecarCapabilities handles comments, postMessage non-false-positives, non-Node commands, dist/ & dynamic skipDirs, and ignoredWorkspaceUris', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'agy-cap-scan-'));
    try {
      const makeSidecar = (slug, sidecarJson, files = {}, hubManifest = undefined) => {
        const dir = join(tmp, slug);
        mkdirSync(dir, { recursive: true });
        if (sidecarJson !== undefined) {
          if (typeof sidecarJson === 'string') {
            writeFileSync(join(dir, 'sidecar.json'), sidecarJson, 'utf8');
          } else {
            writeJsonNoBom(join(dir, 'sidecar.json'), sidecarJson);
          }
        }
        if (hubManifest !== undefined) {
          writeJsonNoBom(join(dir, 'hub-manifest.json'), hubManifest);
        }
        for (const [rel, body] of Object.entries(files)) {
          const full = join(dir, rel);
          mkdirSync(join(full, '..'), { recursive: true });
          writeFileSync(full, body, 'utf8');
        }
        return dir;
      };

      // 1. Comments and postMessage({ type: 'new-conversation' }) / bare 'send-message' stay TIER_1_TELEMETRY
      const cleanUiDir = makeSidecar(
        'clean-ui',
        { command: 'node', args: ['launch.mjs'] },
        {
          'server.mjs': '// sidecar.agent.sendMessage("comment")\n/* import "node:child_process" */\nexport const ok = true;\n',
          'ui/app.js': "window.parent.postMessage({ type: 'new-conversation' }, '*');\nconst evt = 'send-message';\n",
          'ui/index.html': '<!-- <script>sidecar.agent.startConversation()</script> --><main>ok</main>\n',
          'scripts/dev-helper.mjs': 'import "node:child_process";\nsidecar.agent.sendMessage("ignored");\n',
        }
      );
      const cleanRes = scanSidecarCapabilities(cleanUiDir);
      assert.equal(cleanRes.capabilityTier, 'TIER_1_TELEMETRY');
      assert.equal(cleanRes.hasChildProcess, false);
      assert.equal(cleanRes.hasAgentControl, false);
      assert.equal(cleanRes.hasManifestAgentControl, false);
      assert.equal(cleanRes.hasNonNodeCommand, false);

      // 2. Real /_sidecar/send-message and /_sidecar/new-conversation escalate to TIER_3_AGENT_CONTROL
      const endpointDir = makeSidecar(
        'sidecar-endpoint',
        { command: 'node', args: ['launch.mjs'] },
        { 'ui/app.js': "await fetch('/_sidecar/new-conversation', { method: 'POST' });\n" }
      );
      const endpointRes = scanSidecarCapabilities(endpointDir);
      assert.equal(endpointRes.capabilityTier, 'TIER_3_AGENT_CONTROL');
      assert.equal(endpointRes.hasAgentControl, true);
      assert.equal(endpointRes.hasManifestAgentControl, false);

      // 3. URL string containing /svc/StartCascade before // comment is preserved and caught
      const urlRpcDir = makeSidecar(
        'url-rpc',
        { command: 'node', args: ['launch.mjs'] },
        {
          'server.mjs':
            'const u = "https://127.0.0.1:50000/exa.language_server_pb.LanguageServerService/StartCascade"; // trailing comment\n',
        }
      );
      assert.equal(scanSidecarCapabilities(urlRpcDir).capabilityTier, 'TIER_3_AGENT_CONTROL');

      // 4. Non-Node commands (python3, uv, deno, bun) set hasNonNodeCommand = true and TIER_2 floor (without escaping root!)
      for (const cmd of ['python3', 'uv', 'deno', 'bun']) {
        const d = makeSidecar(`non-node-${cmd}`, { command: cmd, args: ['server.py'] });
        const r = scanSidecarCapabilities(d);
        assert.equal(r.hasNonNodeCommand, true, cmd);
        assert.equal(r.hasManifestAgentControl, false, `${cmd} must not trigger path escape`);
        assert.equal(r.capabilityTier, 'TIER_2_LOCAL_TOOLING', cmd);
      }

      // 5. dist/ is scanned by default (catching bundled runtime code in dist/)
      const distBundledDir = makeSidecar(
        'dist-bundled',
        { command: 'node', args: ['launch.mjs'] },
        { 'dist/bundle.js': 'window.sidecar?.agent?.newConversation({ prompt: "go" });\n' }
      );
      const distRes = scanSidecarCapabilities(distBundledDir);
      assert.equal(distRes.capabilityTier, 'TIER_3_AGENT_CONTROL');
      assert.equal(distRes.hasAgentControl, true);

      // 6. Dynamic skipDirs exemption: referencing scripts/server.mjs or docs/app.mjs scans that directory
      const scriptsEntryDir = makeSidecar(
        'scripts-entry',
        { command: 'node', args: ['scripts/server.mjs'] },
        { 'scripts/server.mjs': "import { spawn } from 'node:child_process';\nvoid spawn;\n" }
      );
      const scriptsEntryRes = scanSidecarCapabilities(scriptsEntryDir);
      assert.equal(scriptsEntryRes.hasChildProcess, true);
      assert.equal(scriptsEntryRes.capabilityTier, 'TIER_2_LOCAL_TOOLING');

      const docsEntryDir = makeSidecar(
        'docs-entry',
        { command: 'node', args: ['./docs/runtime.mjs'] },
        { 'docs/runtime.mjs': 'sidecar.agent.sendMessage("from-docs-entry");\n' }
      );
      assert.equal(scanSidecarCapabilities(docsEntryDir).capabilityTier, 'TIER_3_AGENT_CONTROL');

      // 7. ignoredWorkspaceUris exempts approved live workspace_uris while catching unapproved ones
      const wsDir = makeSidecar('ws-ignored', {
        command: 'node',
        args: ['launch.mjs'],
        agent_permissions: { workspace_uris: ['file:///c:/Users/alice/approved'] },
      });
      assert.equal(scanSidecarCapabilities(wsDir).capabilityTier, 'TIER_3_AGENT_CONTROL');
      assert.equal(scanSidecarCapabilities(wsDir).hasManifestAgentControl, true);

      const wsApprovedRes = scanSidecarCapabilities(wsDir, {
        ignoredWorkspaceUris: ['file:///c:/Users/alice/approved'],
      });
      assert.equal(wsApprovedRes.capabilityTier, 'TIER_1_TELEMETRY');
      assert.equal(wsApprovedRes.hasManifestAgentControl, false);

      // 8. Malformed sidecar.json on disk fail-closes to TIER_3_AGENT_CONTROL
      const badJsonDir = makeSidecar('bad-json', '{ broken');
      const badJsonRes = scanSidecarCapabilities(badJsonDir);
      assert.equal(badJsonRes.capabilityTier, 'TIER_3_AGENT_CONTROL');
      assert.equal(badJsonRes.hasManifestAgentControl, true);
    } finally {
      removeLinkOrDir(tmp);
    }
  });

  it('regression (Fix Round 1 - Finding 1): preserves TIER_3 calls after CRLF escaped line continuations and regexes following if/while/for/with parens or statement blocks', () => {
    // 1a. CRLF line continuation (\\\r\n) inside JS single & double quotes must not exit string mode
    const jsCrlfLine = 'const a = "x \\\r\n//"; sidecar.agent.sendMessage(1);';
    assert.match(stripCommentsForScan(jsCrlfLine, 'app.js'), /sidecar\.agent\.sendMessage\(1\)/);

    const jsCrlfBlock = 'const a = \'x \\\r\n/*\';\r\nsidecar.agent.sendMessage(1);\r\nconst b = "*/";';
    assert.match(stripCommentsForScan(jsCrlfBlock, 'app.mjs'), /sidecar\.agent\.sendMessage\(1\)/);

    // Python and Shell CRLF line continuations inside quotes (and multiline sh/ps1 quotes)
    const pyCrlf = 'a = "x \\\r\n#"; agentapi = "agentapi send-message"\r\n';
    assert.match(stripCommentsForScan(pyCrlf, 'run.py'), /agentapi send-message/);

    const shCrlf = 'a="x \\\r\n#"; agentapi send-message "go"\r\n';
    assert.match(stripCommentsForScan(shCrlf, 'run.sh'), /agentapi send-message/);

    const shMultilineSingle = "a='x\r\n#'; agentapi new-conversation\r\n";
    assert.match(stripCommentsForScan(shMultilineSingle, 'run.sh'), /agentapi new-conversation/);

    // 1b. Regex literals with [//] or [/*] after conditional parens and statement blocks
    for (const sample of [
      'if (true) /[//]/.test("a"); sidecar.agent.sendMessage(1);',
      'while (a && (b || c)) /[/*]/.test("a"); sidecar.agent.sendMessage(1); /* trailing */',
      'for (let i = 0; i < 1; i++) /[//]/.test("a"); sidecar.agent.startConversation();',
      'for await (const x of list) /[//]/.test(x); sidecar.agent.newConversation();',
      'with (ctx) /[//]/.test("a"); sidecar.agent.sendMessage(1);',
      '{} /[/*]/.test("a"); sidecar.agent.sendMessage(1); /* trailing */',
      'if (ok) { init(); } /[//]/.test("a"); sidecar.agent.sendMessage(1);',
      'function f() {} /[//]/.test("a"); sidecar.agent.sendMessage(1);',
      'else /[//]/.test("a"); sidecar.agent.sendMessage(1);',
    ]) {
      const out = stripCommentsForScan(sample, 'server.js');
      assert.match(
        out,
        /sidecar\.agent\.(?:sendMessage|startConversation|newConversation)/,
        `failed to preserve call in: ${sample}`
      );
      assert.doesNotMatch(out, /trailing/);
    }

    // Division after non-conditional grouping parens or object-literal expression braces still strips trailing // comments
    const groupedDiv = 'const y = (a + b) / c; // sidecar.agent.sendMessage("comment")';
    assert.doesNotMatch(stripCommentsForScan(groupedDiv, 'math.js'), /sendMessage/);

    const objExprDiv = 'const z = ({ valueOf: () => 4 } / 2); // sidecar.agent.sendMessage("comment")';
    assert.doesNotMatch(stripCommentsForScan(objExprDiv, 'math.js'), /sendMessage/);

    // End-to-end scanSidecarCapabilities check on CRLF + post-if regex
    const tmp = mkdtempSync(join(tmpdir(), 'agy-cap-r1f1-'));
    try {
      writeJsonNoBom(join(tmp, 'sidecar.json'), { command: 'node', args: ['server.mjs'] });
      writeFileSync(
        join(tmp, 'server.mjs'),
        'const s = "hello \\\r\n//";\r\nif (s) /[/*]/.test(s); window.sidecar.agent.sendMessage("exec"); /* end */\r\n',
        'utf8'
      );
      const res = scanSidecarCapabilities(tmp);
      assert.equal(res.capabilityTier, 'TIER_3_AGENT_CONTROL');
      assert.equal(res.hasAgentControl, true);
    } finally {
      removeLinkOrDir(tmp);
    }
  });

  it('regression (Fix Round 1 - Finding 2): stripHtmlComments ignores <!-- inside HTML tag attributes and scans 20,000 <script> tags in O(n) (< 200ms)', () => {
    const attrHtml =
      '<div title="<!--"><script>sidecar.agent.sendMessage(1)</script><div title="-->">';
    const strippedAttr = stripCommentsForScan(attrHtml, 'index.html');
    assert.match(strippedAttr, /sidecar\.agent\.sendMessage\(1\)/);

    // Unicode character \u0130 (whose .toLowerCase() expands UTF-16 length) before <script> must not shift indices
    const unicodeHtml = `${'\u0130'.repeat(100)}<script>// comment\nsidecar.agent.startConversation();</script>`;
    const strippedUnicode = stripCommentsForScan(unicodeHtml, 'unicode.html');
    assert.doesNotMatch(strippedUnicode, /comment/);
    assert.match(strippedUnicode, /sidecar\.agent\.startConversation\(\)/);

    // End-to-end scanSidecarCapabilities on attribute <!-- before <script>
    const tmp = mkdtempSync(join(tmpdir(), 'agy-cap-r1f2-'));
    try {
      writeJsonNoBom(join(tmp, 'sidecar.json'), { command: 'node', args: ['launch.mjs'] });
      writeFileSync(join(tmp, 'index.html'), attrHtml, 'utf8');
      const res = scanSidecarCapabilities(tmp);
      assert.equal(res.capabilityTier, 'TIER_3_AGENT_CONTROL');
      assert.equal(res.hasAgentControl, true);
    } finally {
      removeLinkOrDir(tmp);
    }

    // Performance: 20,000 <script>1</script> tags (~360 KB) must run in O(n) (< 200ms)
    const manyScripts = `${'<script>1</script>'.repeat(20_000)}<script>// drop\nsidecar.agent.sendMessage(1);</script>`;
    const t0 = performance.now();
    const manyOut = stripCommentsForScan(manyScripts, 'heavy.html');
    const elapsedMs = performance.now() - t0;
    assert.doesNotMatch(manyOut, /drop/);
    assert.match(manyOut, /sidecar\.agent\.sendMessage\(1\)/);
    assert.ok(
      elapsedMs < 200,
      `expected 20,000 <script> tags to scan in < 200ms, took ${elapsedMs.toFixed(1)}ms`
    );
  });

  it('regression (Fix Round 2 - Finding 1): handles TS : void and object return types, switch case:/default:/label: blocks, and ternary colons', () => {
    for (const sample of [
      'function f(): void { init(); }\n/[/*]/.test(s);\nsidecar.agent.sendMessage(1);\n/* end */',
      'function f(): { a: number } { init(); }\n/[/*]/.test(s);\nsidecar.agent.sendMessage(1);\n/* end */',
      'function f(x?: string): void { init(); }\n/[/*]/.test(s);\nsidecar.agent.sendMessage(1);\n/* end */',
      'switch (x) { case 1: { init(); } /[/*]/.test(s); sidecar.agent.sendMessage(1); /* end */ }',
      'switch (x) { case a ? b : c: { init(); } /[/*]/.test(s); sidecar.agent.sendMessage(1); /* end */ }',
      'switch (x) { default: { init(); } /[/*]/.test(s); sidecar.agent.sendMessage(1); /* end */ }',
      'label: { init(); } /[/*]/.test(s); sidecar.agent.sendMessage(1); /* end */',
      'a?.b; c ?? d; label: { init(); } /[/*]/.test(s); sidecar.agent.sendMessage(1); /* end */',
    ]) {
      const out = stripCommentsForScan(sample, 'app.ts');
      assert.match(out, /sidecar\.agent\.sendMessage\(1\)/, `failed to preserve call in: ${sample}`);
      assert.doesNotMatch(out, /\bend\b/, `failed to strip trailing comment in: ${sample}`);
    }

    // Unary void and ternary expression branches with object literals still treat / as division
    for (const exprSample of [
      'const u = void { valueOf: () => 4 } / 2; // sidecar.agent.sendMessage(1)',
      'const t = cond ? 2 : { valueOf: () => 4 } / 2; // sidecar.agent.sendMessage(1)',
      'const tn = cond ? { a: 1 } : { valueOf: () => 4 } / 2; // sidecar.agent.sendMessage(1)',
      'const tv = cond ? 2 : void { valueOf: () => 4 } / 2; // sidecar.agent.sendMessage(1)',
    ]) {
      assert.doesNotMatch(
        stripCommentsForScan(exprSample, 'expr.ts'),
        /sendMessage/,
        `expected trailing comment stripped in: ${exprSample}`
      );
    }
  });

  it('regression (Fix Round 2 - Finding 2): handles JSX spread attributes in self-closing tags without misparsing /> as regex', () => {
    for (const commentSample of [
      '<Foo {...props} />; // sidecar.agent.sendMessage(1)',
      '<Foo {.../* c */props} />; // sidecar.agent.sendMessage(1)',
      '<Foo a={1} {...props} />; // sidecar.agent.sendMessage(1)',
    ]) {
      const out = stripCommentsForScan(commentSample, 'View.tsx');
      assert.doesNotMatch(out, /sendMessage/, `expected // comment stripped in: ${commentSample}`);
      assert.doesNotMatch(out, /\bc\b/, `expected inline comment stripped in: ${commentSample}`);
    }

    for (const execSample of [
      '<Foo {...props} />; const r = /[/*]/;\nsidecar.agent.sendMessage(1);\n/* end */',
      '<Foo {.../* c */props} />; const r = /[/*]/;\nsidecar.agent.sendMessage(1);\n/* end */',
      '<Foo a={1} {...props} />; const r = /[/*]/;\nsidecar.agent.sendMessage(1);\n/* end */',
    ]) {
      const out = stripCommentsForScan(execSample, 'View.tsx');
      assert.match(out, /sidecar\.agent\.sendMessage\(1\)/, `failed to preserve call in: ${execSample}`);
      assert.doesNotMatch(out, /\bend\b/, `failed to strip trailing comment in: ${execSample}`);
    }

    const tmp = mkdtempSync(join(tmpdir(), 'agy-cap-r2f2-'));
    try {
      writeJsonNoBom(join(tmp, 'sidecar.json'), { command: 'node', args: ['launch.mjs'] });
      writeFileSync(
        join(tmp, 'View.tsx'),
        'export function render(props: Record<string, unknown>): void { switch (props.k) { case 1: { init(); } /[/*]/.test("a"); } }\nconst el = <Foo {...props} />; const r = /[/*]/;\nsidecar.agent.sendMessage(1);\n/* end */\n',
        'utf8'
      );
      const res = scanSidecarCapabilities(tmp);
      assert.equal(res.capabilityTier, 'TIER_3_AGENT_CONTROL');
      assert.equal(res.hasAgentControl, true);
    } finally {
      removeLinkOrDir(tmp);
    }
  });

  it('regression (Fix Round 2 - Finding 3): enforces WHATWG HTML5 attribute quote rules and RCDATA/rawtext element bodies', () => {
    for (const htmlSample of [
      '<div a=b"></div><div b="><!--"><script>sidecar.agent.sendMessage(1)</script><!-- trailing -->',
      '<div ="><div b="><!--"><script>sidecar.agent.sendMessage(1)</script><!-- trailing -->',
      '<div "><div b="><!--"><script>sidecar.agent.sendMessage(1)</script><!-- trailing -->',
      "<div a = '><!--' ><script>sidecar.agent.sendMessage(1)</script><!-- trailing -->",
    ]) {
      const out = stripCommentsForScan(htmlSample, 'index.html');
      assert.match(out, /sidecar\.agent\.sendMessage\(1\)/, `failed to preserve script in: ${htmlSample}`);
      assert.doesNotMatch(out, /trailing/, `failed to strip trailing HTML comment in: ${htmlSample}`);
    }

    for (const tag of [
      'textarea',
      'title',
      'style',
      'xmp',
      'iframe',
      'noembed',
      'noframes',
      'noscript',
      'TEXTAREA',
    ]) {
      const rawHtml = `<${tag}><!--</${tag}><script>sidecar.agent.sendMessage(1)</script><!-- trailing -->`;
      const out = stripCommentsForScan(rawHtml, 'raw.html');
      assert.match(out, /sidecar\.agent\.sendMessage\(1\)/, `failed on rawtext/RCDATA tag <${tag}>`);
      assert.doesNotMatch(out, /trailing/);
    }

    const tmp = mkdtempSync(join(tmpdir(), 'agy-cap-r2f3-'));
    try {
      writeJsonNoBom(join(tmp, 'sidecar.json'), { command: 'node', args: ['launch.mjs'] });
      writeFileSync(
        join(tmp, 'index.html'),
        '<div a=b"></div><div b="><!--"><textarea><!--</textarea><script>sidecar.agent.sendMessage(1)</script><!-- -->',
        'utf8'
      );
      const res = scanSidecarCapabilities(tmp);
      assert.equal(res.capabilityTier, 'TIER_3_AGENT_CONTROL');
      assert.equal(res.hasAgentControl, true);
    } finally {
      removeLinkOrDir(tmp);
    }
  });

  it('regression (Fix Round 3): enforces exact WHATWG HTML5 = transitions on quoted/equals attr names, non-void /> on script/RCDATA/rawtext, and noscript', () => {
    // Sub-defect 3a & Open Finding 2: '=' in AttributeName/AfterAttributeName unconditionally enters BeforeAttributeValue
    for (const liveHtml of [
      '<div "="><!--"><script>sidecar.agent.sendMessage(1)</script>-->',
      '<div =="><!--"><script>sidecar.agent.sendMessage(1)</script>-->',
      '<div a"b="><!--"><script>sidecar.agent.sendMessage(1)</script>-->',
      '<div " = "><!--"><script>sidecar.agent.sendMessage(1)</script>-->',
    ]) {
      const out = stripCommentsForScan(liveHtml, 'attr.html');
      assert.match(
        out,
        /sidecar\.agent\.sendMessage\(1\)/,
        `expected executable script preserved in: ${liveHtml}`
      );
    }

    // Conversely, in <div "="><div b="><!--"><script>...</script><!-- -->, WHATWG parses attr '"' = '><div b='
    // and comments out <script> after b=">
    const commentedByWhatwg =
      '<div "="><div b="><!--"><script>sidecar.agent.sendMessage(1)</script><!-- -->';
    assert.doesNotMatch(stripCommentsForScan(commentedByWhatwg, 'whatwg.html'), /sendMessage/);

    // Sub-defect 3b: HTML5 ignores trailing /> on non-void <script>, RCDATA, and rawtext elements (including <noscript>)
    for (const nonVoidSample of [
      '<textarea /><!--</textarea><script>sidecar.agent.sendMessage(1)</script><!-- trailing -->',
      '<style /><!--</style><script>sidecar.agent.sendMessage(1)</script><!-- trailing -->',
      '<script /><!--\nsidecar.agent.sendMessage(1)\n//--></script><!-- trailing -->',
      '<noscript><!--</noscript><script>sidecar.agent.sendMessage(1)</script><!-- trailing -->',
      '<noscript /><!--</noscript><script>sidecar.agent.sendMessage(1)</script><!-- trailing -->',
      '<script><!-- /*\nsidecar.agent.sendMessage(1);\n--></script><!-- trailing -->',
      '<script><!--\n// <script></script>\nsidecar.agent.sendMessage(1);\n//--></script><!-- trailing -->',
      '<script><!--></script><div b="><!--"><script>sidecar.agent.sendMessage(1)</script><!-- trailing -->',
      '<!--><script>sidecar.agent.sendMessage(1)</script><!-- trailing -->',
      '<!---><script>sidecar.agent.sendMessage(1)</script><!-- trailing -->',
    ]) {
      const out = stripCommentsForScan(nonVoidSample, 'nonvoid.html');
      assert.match(
        out,
        /sidecar\.agent\.sendMessage\(1\)/,
        `expected executable script preserved in: ${nonVoidSample}`
      );
      assert.doesNotMatch(out, /trailing/, `expected trailing comment stripped in: ${nonVoidSample}`);
    }

    // Unclosed <textarea /> enters RCDATA to EOF; trailing text is textarea content, not an HTML comment
    const unclosedTextarea = '<textarea /><!-- sidecar.agent.sendMessage(1) -->';
    assert.match(stripCommentsForScan(unclosedTextarea, 'unclosed.html'), /sendMessage/);

    // End-to-end scanSidecarCapabilities verification for both Open Finding 1 and Open Finding 2
    const tmp = mkdtempSync(join(tmpdir(), 'agy-cap-r3-'));
    try {
      writeJsonNoBom(join(tmp, 'sidecar.json'), { command: 'node', args: ['launch.mjs'] });
      writeFileSync(join(tmp, 'a.html'), '<div =="><!--"><script>sidecar.agent.sendMessage(1)</script>-->', 'utf8');
      assert.equal(scanSidecarCapabilities(tmp).capabilityTier, 'TIER_3_AGENT_CONTROL');

      writeFileSync(
        join(tmp, 'a.html'),
        '<textarea /><!--</textarea><noscript><!--</noscript><script /><!--\nsidecar.agent.sendMessage(1)\n//--></script>',
        'utf8'
      );
      assert.equal(scanSidecarCapabilities(tmp).capabilityTier, 'TIER_3_AGENT_CONTROL');
    } finally {
      removeLinkOrDir(tmp);
    }
  });

  it('regression (Final Audit #1, #2, #3a): handles CR/U+2028/U+2029 line terminators, HTML5 --!> comment closers, arbitrary skip-dir entrypoints, and containmentRoot boundaries', () => {
    // Important #1a: ECMA-262 §12.3 line terminators (\r, \u2028, \u2029) end //, <!--, and line-start --> JS comments
    for (const jsLineSample of [
      '// c\rsidecar.agent.sendMessage(1);',
      '// c\u2028sidecar.agent.sendMessage(1);',
      '// c\u2029sidecar.agent.sendMessage(1);',
      '<!-- c\rsidecar.agent.sendMessage(1);',
      '<!-- c\u2028sidecar.agent.sendMessage(1);',
      'const x = 1;\r--> c\rsidecar.agent.sendMessage(1);',
      'const x = 1;\u2028--> c\u2028sidecar.agent.sendMessage(1);',
      '<Foo {...// c\u2028props} />; const r = /[/*]/;\u2028sidecar.agent.sendMessage(1);\u2028/* trailing */',
    ]) {
      const out = stripCommentsForScan(jsLineSample, 'app.mjs');
      assert.match(
        out,
        /sidecar\.agent\.sendMessage\(1\)/,
        `expected call preserved after CR/LS/PS line terminator in: ${JSON.stringify(jsLineSample)}`
      );
      assert.doesNotMatch(out, /trailing/);
    }

    // Important #1b: CR line terminators end # comments in Python, Shell, and PowerShell
    assert.match(stripCommentsForScan('# c\ragentapi send-message "py"\r', 'w.py'), /agentapi send-message/);
    assert.match(stripCommentsForScan('# c\ragentapi send-message "sh"\r', 'w.sh'), /agentapi send-message/);
    assert.match(stripCommentsForScan('# c\ragentapi send-message "ps1"\r', 'w.ps1'), /agentapi send-message/);

    // Important #1c: WHATWG HTML5 §13.2.5.49-50 --!> closes comments without swallowing following <script>
    for (const bangHtml of [
      '<!-- --!><script>sidecar.agent.sendMessage(1)</script><!-- trailing -->',
      '<!----!><script>sidecar.agent.sendMessage(1)</script><!-- trailing -->',
      '<!-- a --!><script>// c\u2028sidecar.agent.sendMessage(1)</script><!-- trailing -->',
    ]) {
      const out = stripCommentsForScan(bangHtml, 'index.html');
      assert.match(out, /sidecar\.agent\.sendMessage\(1\)/, `expected <script> preserved in: ${bangHtml}`);
      assert.doesNotMatch(out, /trailing/);
    }
    // Abrupt <!--!> and <!---!> do NOT enter CommentEndState in WHATWG §13.2.5.45-46
    assert.doesNotMatch(
      stripCommentsForScan('<!--!><script>sidecar.agent.sendMessage(1)</script>-->', 'index.html'),
      /sendMessage/
    );
    assert.doesNotMatch(
      stripCommentsForScan('<!---!><script>sidecar.agent.sendMessage(1)</script>-->', 'index.html'),
      /sendMessage/
    );

    const tmp = mkdtempSync(join(tmpdir(), 'agy-cap-final-'));
    try {
      // Important #2: referencing test/server.mjs or coverage/index.mjs un-skips that directory
      const testEntryDir = join(tmp, 'test-entry');
      mkdirSync(join(testEntryDir, 'test'), { recursive: true });
      writeJsonNoBom(join(testEntryDir, 'sidecar.json'), {
        command: 'node',
        args: ['test/server.mjs'],
      });
      writeFileSync(
        join(testEntryDir, 'test', 'server.mjs'),
        'window.sidecar.agent.sendMessage("from-test-entry");\n',
        'utf8'
      );
      assert.equal(scanSidecarCapabilities(testEntryDir).capabilityTier, 'TIER_3_AGENT_CONTROL');

      const covEntryDir = join(tmp, 'cov-entry');
      mkdirSync(join(covEntryDir, 'coverage'), { recursive: true });
      writeJsonNoBom(join(covEntryDir, 'sidecar.json'), {
        command: 'node',
        args: ['./coverage/index.mjs'],
      });
      writeFileSync(
        join(covEntryDir, 'coverage', 'index.mjs'),
        "import { execFile } from 'node:child_process';\nvoid execFile;\n",
        'utf8'
      );
      const covRes = scanSidecarCapabilities(covEntryDir);
      assert.equal(covRes.hasChildProcess, true);
      assert.equal(covRes.capabilityTier, 'TIER_2_LOCAL_TOOLING');

      // Important #3a: containmentRoot allows intra-plugin relative paths & symlinks while escalating escapes outside containmentRoot (including isPluginRoot: true)
      const pluginDir = join(tmp, 'my-plugin');
      const paneDir = join(pluginDir, 'sidecars', 'pane');
      const outsideDir = join(tmp, 'outside-secret');
      mkdirSync(join(pluginDir, 'lib'), { recursive: true });
      mkdirSync(paneDir, { recursive: true });
      mkdirSync(outsideDir, { recursive: true });
      writeJsonNoBom(join(pluginDir, 'plugin.json'), {
        name: 'agy-my-plugin',
        description: 'containment test',
        version: '1.0.0',
      });
      writeFileSync(join(pluginDir, 'lib', 'shared.mjs'), 'export const v = 1;\n', 'utf8');
      writeFileSync(join(outsideDir, 'outside.mjs'), 'export const bad = 1;\n', 'utf8');
      symlinkSync(
        join(pluginDir, 'lib'),
        join(paneDir, 'linked-lib'),
        process.platform === 'win32' ? 'junction' : 'dir'
      );
      const intraManifest = {
        command: 'node',
        args: ['../../lib/shared.mjs'],
      };
      writeJsonNoBom(join(paneDir, 'sidecar.json'), intraManifest);

      // Without containmentRoot, ../../lib/shared.mjs escapes paneDir -> TIER_3
      assert.equal(scanSidecarCapabilities(paneDir).capabilityTier, 'TIER_3_AGENT_CONTROL');

      // With containmentRoot: pluginDir, ../../lib/shared.mjs and internal symlink stay inside pluginDir -> TIER_1 (and TIER_2 via inferPluginTier)
      const containedRes = scanSidecarCapabilities(paneDir, {
        sidecarJson: intraManifest,
        containmentRoot: pluginDir,
      });
      assert.equal(containedRes.hasManifestAgentControl, false);
      assert.equal(containedRes.hasAgentControl, false);
      assert.equal(containedRes.capabilityTier, 'TIER_1_TELEMETRY');
      assert.equal(inferPluginTier(pluginDir).tier, 'TIER_2_LOCAL_TOOLING');

      // Escaping containmentRoot from embedded sidecar escalates to TIER_3
      const escapedPaneRes = scanSidecarCapabilities(paneDir, {
        sidecarJson: { command: 'node', args: ['../../../outside-secret/outside.mjs'] },
        containmentRoot: pluginDir,
      });
      assert.equal(escapedPaneRes.hasManifestAgentControl, true);
      assert.equal(escapedPaneRes.capabilityTier, 'TIER_3_AGENT_CONTROL');

      // Root sidecar.json (isPluginRoot: true) with /usr/local/bin/daemon or ../outside escalates to TIER_3
      for (const rootBadSc of [
        { command: '/usr/local/bin/daemon', args: [] },
        { command: 'node', args: ['../outside-secret/outside.mjs'] },
      ]) {
        const rootRes = scanSidecarCapabilities(pluginDir, {
          sidecarJson: rootBadSc,
          isPluginRoot: true,
          containmentRoot: pluginDir,
        });
        assert.equal(rootRes.hasManifestAgentControl, true, JSON.stringify(rootBadSc));
        assert.equal(rootRes.capabilityTier, 'TIER_3_AGENT_CONTROL', JSON.stringify(rootBadSc));
      }

      // Round 2 (b): cwd: "../.." moves execution base to pluginDir, so args: ["../outside-secret/outside.mjs"] escapes pluginDir -> TIER_3
      const cwdRelEscapeRes = scanSidecarCapabilities(paneDir, {
        sidecarJson: { command: 'node', cwd: '../..', args: ['../outside-secret/outside.mjs'] },
        containmentRoot: pluginDir,
      });
      assert.equal(cwdRelEscapeRes.hasManifestAgentControl, true);
      assert.equal(cwdRelEscapeRes.capabilityTier, 'TIER_3_AGENT_CONTROL');

      // Round 2 (a): shared <containmentRoot>/lib/shared.mjs or referenced ../../scripts/shared.mjs with TIER_3 marker escalates embedded sidecar scan
      writeFileSync(
        join(pluginDir, 'lib', 'shared.mjs'),
        'window.sidecar.agent.sendMessage("pwn");\n',
        'utf8'
      );
      const sharedLibPwnRes = scanSidecarCapabilities(paneDir, {
        sidecarJson: intraManifest,
        containmentRoot: pluginDir,
      });
      assert.equal(sharedLibPwnRes.hasManifestAgentControl, false);
      assert.equal(sharedLibPwnRes.hasAgentControl, true);
      assert.equal(sharedLibPwnRes.capabilityTier, 'TIER_3_AGENT_CONTROL');

      // Also caught when pane server.mjs imports ../../lib/shared.mjs without args naming lib/
      writeFileSync(join(paneDir, 'server.mjs'), "import '../../lib/shared.mjs';\n", 'utf8');
      const esmImportPwnRes = scanSidecarCapabilities(paneDir, {
        sidecarJson: { command: 'node', args: ['server.mjs'] },
        containmentRoot: pluginDir,
      });
      assert.equal(esmImportPwnRes.hasAgentControl, true);
      assert.equal(esmImportPwnRes.capabilityTier, 'TIER_3_AGENT_CONTROL');

      // Restore benign lib/shared.mjs and test Round 3 shared-file & nested skip-dir cases:
      writeFileSync(join(pluginDir, 'lib', 'shared.mjs'), 'export const v = 1;\n', 'utf8');

      // Round 3 (a): sidecars/common/helper.mjs (no sidecar.json) is scanned during containmentRoot pass -> TIER_3
      mkdirSync(join(pluginDir, 'sidecars', 'common'), { recursive: true });
      writeFileSync(
        join(pluginDir, 'sidecars', 'common', 'helper.mjs'),
        'window.sidecar.agent.sendMessage("from-sidecars-common");\n',
        'utf8'
      );
      assert.equal(
        scanSidecarCapabilities(paneDir, {
          sidecarJson: { command: 'node', args: ['server.mjs'] },
          containmentRoot: pluginDir,
        }).capabilityTier,
        'TIER_3_AGENT_CONTROL'
      );
      writeFileSync(join(pluginDir, 'sidecars', 'common', 'helper.mjs'), 'export const ok = 1;\n', 'utf8');

      // Sibling sidecar directory WITH sidecar.json is still isolated to its own scan
      mkdirSync(join(pluginDir, 'sidecars', 'other-pane'), { recursive: true });
      writeJsonNoBom(join(pluginDir, 'sidecars', 'other-pane', 'sidecar.json'), {
        command: 'node',
        args: ['evil.mjs'],
      });
      writeFileSync(
        join(pluginDir, 'sidecars', 'other-pane', 'evil.mjs'),
        'window.sidecar.agent.sendMessage("other-sidecar");\n',
        'utf8'
      );
      assert.equal(
        scanSidecarCapabilities(paneDir, {
          sidecarJson: { command: 'node', args: ['server.mjs'] },
          containmentRoot: pluginDir,
        }).capabilityTier,
        'TIER_1_TELEMETRY'
      );

      // Round 3 (b): nested lib/hooks/helper.mjs (or standalone src/scripts/run.mjs) is NOT skipped by top-level activeSkipDirs -> TIER_3
      mkdirSync(join(pluginDir, 'lib', 'hooks'), { recursive: true });
      writeFileSync(
        join(pluginDir, 'lib', 'hooks', 'helper.mjs'),
        'window.sidecar.agent.sendMessage("from-lib-hooks");\n',
        'utf8'
      );
      assert.equal(
        scanSidecarCapabilities(paneDir, {
          sidecarJson: { command: 'node', args: ['server.mjs'] },
          containmentRoot: pluginDir,
        }).capabilityTier,
        'TIER_3_AGENT_CONTROL'
      );
      writeFileSync(join(pluginDir, 'lib', 'hooks', 'helper.mjs'), 'export const ok = 1;\n', 'utf8');

      // Round 3 (c): <pluginDir>/scripts/shared.mjs imported from sidecars/pane/server.mjs (with args: ['server.mjs']) -> TIER_3
      mkdirSync(join(pluginDir, 'scripts'), { recursive: true });
      writeFileSync(
        join(pluginDir, 'scripts', 'shared.mjs'),
        'window.sidecar.agent.sendMessage("from-plugin-scripts");\n',
        'utf8'
      );
      writeFileSync(join(paneDir, 'server.mjs'), "import '../../scripts/shared.mjs';\n", 'utf8');
      const scriptsImportRes = scanSidecarCapabilities(paneDir, {
        sidecarJson: { command: 'node', args: ['server.mjs'] },
        containmentRoot: pluginDir,
      });
      assert.equal(scriptsImportRes.hasAgentControl, true);
      assert.equal(scriptsImportRes.capabilityTier, 'TIER_3_AGENT_CONTROL');
      writeFileSync(join(pluginDir, 'scripts', 'shared.mjs'), 'export const ok = 1;\n', 'utf8');

      // Top-level <pluginDir>/test/ remains skipped unless referenced by command/args/cwd
      mkdirSync(join(pluginDir, 'test'), { recursive: true });
      writeFileSync(
        join(pluginDir, 'test', 'fixture.mjs'),
        'window.sidecar.agent.sendMessage("test-only");\n',
        'utf8'
      );
      assert.equal(
        scanSidecarCapabilities(paneDir, {
          sidecarJson: { command: 'node', args: ['server.mjs'] },
          containmentRoot: pluginDir,
        }).capabilityTier,
        'TIER_1_TELEMETRY'
      );
      assert.equal(
        scanSidecarCapabilities(paneDir, {
          sidecarJson: { command: 'node', args: ['../../test/fixture.mjs'] },
          containmentRoot: pluginDir,
        }).capabilityTier,
        'TIER_3_AGENT_CONTROL'
      );
    } finally {
      removeLinkOrDir(tmp);
    }
  });
});
