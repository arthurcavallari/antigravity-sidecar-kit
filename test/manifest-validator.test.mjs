import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  validateSidecarJson,
  validateHubManifest,
  lintPluginOrSidecar,
  parseJsoncSafe,
  validateThemeJson,
} from '../lib/manifest-validator.mjs';
import { buildPluginProject } from '../lib/cli/build-plugin.mjs';

describe('manifest-validator', () => {
  describe('validateSidecarJson', () => {
    it('accepts a valid sidecar.json configuration', () => {
      const res = validateSidecarJson({
        command: 'node',
        args: ['launch.mjs'],
        has_web_ui: true,
        ui_config: {
          display_name: 'Demo',
          views: [
            {
              entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
              path: '/',
              title: 'Demo',
            },
          ],
        },
        agent_permissions: {
          workspace_uris: ['file:///c:/repo'],
          allows_user_interactions: true,
        },
      });
      assert.equal(res.valid, true);
      assert.equal(res.errors.length, 0);
    });

    it('emits SIDECAR-DRIFT-04 for invalid command, args, has_web_ui, views entrypoint, or workspace_uris', () => {
      const res = validateSidecarJson({
        command: '',
        args: [123],
        has_web_ui: 'yes',
        ui_config: {
          views: [{ entrypoint: 'INVALID_ENTRYPOINT', path: '/' }],
        },
        agent_permissions: {
          workspace_uris: [42],
        },
      });
      assert.equal(res.valid, false);
      assert.ok(res.errors.length >= 5);
      assert.ok(res.errors.every((e) => e.ruleId === 'SIDECAR-DRIFT-04'));
    });

    it('accepts builtin sidecar mode (e.g. schedule) and rejects simultaneous command + builtin or invalid restart_policy', () => {
      const builtinOk = validateSidecarJson({
        builtin: 'schedule',
        has_web_ui: true,
        restart_policy: 'on-failure',
        ui_config: {
          display_name: 'Automation',
          views: [
            {
              entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
              path: '/ui',
              title: 'Schedule',
              icon: 'calendar',
            },
          ],
        },
        agent_permissions: {
          access_grants: ['command:*', 'mcp:*'],
          allows_user_interactions: true,
        },
      });
      assert.equal(builtinOk.valid, true);
      assert.equal(builtinOk.errors.length, 0);

      const conflict = validateSidecarJson({
        command: 'node',
        builtin: 'schedule',
        restart_policy: 'invalid-policy',
        env: { BAD: 123 },
        agent_permissions: { access_grants: [123], allows_user_interactions: 'yes' },
      });
      assert.equal(conflict.valid, false);
      assert.equal(conflict.errors.length, 5);
      assert.ok(conflict.errors.every((e) => e.ruleId === 'SIDECAR-DRIFT-04'));

      const badScheduleArgs = validateSidecarJson({
        builtin: 'schedule',
        args: ['0 9 * * *'],
      });
      assert.equal(badScheduleArgs.valid, false);
      assert.equal(badScheduleArgs.errors.length, 1);
    });

    it('validates SidecarUIView title_bar_style / titleBarStyle, path, title, file_extensions, and url_schemes', () => {
      const okSidebar = validateSidecarJson({
        command: 'node',
        args: ['launch.mjs'],
        has_web_ui: true,
        ui_config: {
          display_name: 'Sidebar App',
          views: [
            {
              entrypoint: 'SIDECAR_UI_ENTRYPOINT_SIDEBAR',
              path: '/app',
              title: 'Sidebar App',
              title_bar_style: 'SIDECAR_UI_TITLE_BAR_STYLE_HIDDEN',
              file_extensions: ['.pdb', '.cif'],
              url_schemes: ['https'],
            },
            {
              entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
              path: '/',
              title: 'Aux App',
              titleBarStyle: 'SIDECAR_UI_TITLE_BAR_STYLE_UNSPECIFIED',
              fileExtensions: ['.json'],
              urlSchemes: ['https'],
            },
          ],
        },
      });
      assert.equal(okSidebar.valid, true);
      assert.equal(okSidebar.errors.length, 0);

      const badTitleBar = validateSidecarJson({
        command: 'node',
        args: ['launch.mjs'],
        ui_config: {
          views: [
            {
              entrypoint: 'SIDECAR_UI_ENTRYPOINT_SIDEBAR',
              path: 'relative-without-slash',
              title: 123,
              title_bar_style: 'hidden',
              file_extensions: [42],
              url_schemes: [null],
            },
          ],
        },
      });
      assert.equal(badTitleBar.valid, false);
      assert.ok(badTitleBar.errors.length >= 5);
      assert.ok(badTitleBar.errors.every((e) => e.ruleId === 'SIDECAR-DRIFT-04'));

      const badCamelUiConfig = validateSidecarJson({
        command: 'node',
        uiConfig: { views: [{ entrypoint: 'invalid' }] },
      });
      assert.equal(badCamelUiConfig.valid, false);
      assert.equal(badCamelUiConfig.errors[0].ruleId, 'SIDECAR-DRIFT-04');
    });

    it('accepts 2.34.0 sandbox.allowed_http_hosts and warns on deprecated allowed_hosts', () => {
      const validBase = { command: 'node', args: ['launch.mjs'] };
      const validRes = validateSidecarJson({
        ...validBase,
        sandbox: { allowed_http_hosts: ['api.example.com'] },
      });
      assert.equal(validRes.valid, true);
      assert.equal(validRes.warnings.length, 0);

      const validCamelRes = validateSidecarJson({
        ...validBase,
        sandbox: { allowedHttpHosts: ['cdn.example.com'] },
      });
      assert.equal(validCamelRes.valid, true);
      assert.equal(validCamelRes.warnings.length, 0);

      const dupHosts = validateSidecarJson({
        ...validBase,
        sandbox: { allowed_http_hosts: ['api.example.com'], allowedHttpHosts: ['cdn.example.com'] },
      });
      assert.equal(dupHosts.valid, false);
      assert.match(dupHosts.errors[0].message, /cannot specify both "allowed_http_hosts" and "allowedHttpHosts"/);

      const badType = validateSidecarJson({ ...validBase, sandbox: { allowed_http_hosts: [''] } });
      assert.equal(badType.valid, false);
      assert.equal(badType.errors[0].ruleId, 'SIDECAR-DRIFT-04');
      assert.match(badType.errors[0].message, /allowed_http_hosts/);

      const badCamelType = validateSidecarJson({ ...validBase, sandbox: { allowedHttpHosts: [123] } });
      assert.equal(badCamelType.valid, false);
      assert.equal(badCamelType.errors[0].ruleId, 'SIDECAR-DRIFT-04');
      assert.match(badCamelType.errors[0].message, /allowedHttpHosts/);

      const deprecated = validateSidecarJson({ ...validBase, sandbox: { allowed_hosts: ['example.com'] } });
      assert.equal(deprecated.valid, true);
      assert.equal(deprecated.warnings.length, 1);
      assert.equal(deprecated.warnings[0].ruleId, 'SIDECAR-DRIFT-04');
      assert.equal(deprecated.warnings[0].severity, 'warn');
      assert.match(deprecated.warnings[0].message, /deprecated.*allowed_http_hosts/i);

      const deprecatedCamel = validateSidecarJson({ ...validBase, sandbox: { allowedHosts: ['example.com'] } });
      assert.equal(deprecatedCamel.valid, true);
      assert.equal(deprecatedCamel.warnings.length, 1);
      assert.equal(deprecatedCamel.warnings[0].ruleId, 'SIDECAR-DRIFT-04');
      assert.match(deprecatedCamel.warnings[0].message, /deprecated.*allowed_http_hosts/i);
    });

    it('accepts 2.35.2 sandbox.allowed_rpcs / allowedRpcs and rejects duplicate snake+camel keys, untrimmed whitespace, or invalid entries', () => {
      const validBase = { command: 'node', args: ['launch.mjs'] };
      const okSnake = validateSidecarJson({
        ...validBase,
        sandbox: {
          allowed_rpcs: [
            'GetUserStatus',
            '/exa.language_server_pb.LanguageServerService/JetboxSubscribeToSummaries',
            'exa.language_server_pb.LanguageServerService/GetUserStatus',
            '/exa.language_server_pb.LanguageServerService/*',
            '*',
          ],
        },
      });
      assert.equal(okSnake.valid, true);
      assert.equal(okSnake.errors.length, 0);
      assert.equal(okSnake.warnings.length, 0);

      const okCamel = validateSidecarJson({
        ...validBase,
        hasWebUi: true,
        restartPolicy: 'always',
        agentPermissions: {
          workspaceUris: ['file:///c:/repo'],
          accessGrants: ['command(git status)'],
          allowsUserInteractions: false,
        },
        sandbox: { allowedRpcs: [] },
      });
      assert.equal(okCamel.valid, true);
      assert.equal(okCamel.errors.length, 0);

      const badCamelPerms = validateSidecarJson({
        ...validBase,
        agentPermissions: {
          accessGrants: ['command(*)', 'read_file(/)'],
        },
      });
      assert.equal(badCamelPerms.valid, false);
      assert.equal(badCamelPerms.errors.length, 2);

      const dupUiAndSandbox = validateSidecarJson({
        ...validBase,
        has_web_ui: true,
        hasWebUi: true,
        restart_policy: 'always',
        restartPolicy: 'always',
        agent_permissions: { workspace_uris: [], workspaceUris: [] },
        agentPermissions: {},
        ui_config: { views: [{ entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE', title_bar_style: 'SIDECAR_UI_TITLE_BAR_STYLE_HIDDEN', titleBarStyle: 'SIDECAR_UI_TITLE_BAR_STYLE_HIDDEN' }] },
        uiConfig: { views: [] },
        sandbox: { allowed_rpcs: ['GetUserStatus'], allowedRpcs: [], disable_sandbox: false, disableSandbox: false },
      });
      assert.equal(dupUiAndSandbox.valid, false);
      assert.equal(dupUiAndSandbox.errors.length, 8);

      for (const bad of [
        { allowed_rpcs: 'GetUserStatus' },
        { allowed_rpcs: [''] },
        { allowedRpcs: ['  '] },
        { allowed_rpcs: ['  GetUserStatus  '] },
        { allowed_rpcs: ['GetUserStatus\nRunCommand'] },
        { allowed_rpcs: [42] },
      ]) {
        const res = validateSidecarJson({ ...validBase, sandbox: bad });
        assert.equal(res.valid, false);
        assert.equal(res.errors.length, 1);
        assert.equal(res.errors[0].ruleId, 'SIDECAR-DRIFT-04');
      }
    });

    it('enforces cortex.proto unknown-key warnings across root, ui_config, views[i], and agent_permissions, plus oneof command/builtin parity', () => {
      // All valid cortex.proto fields produce 0 errors and 0 warnings
      const allKnown = validateSidecarJson({
        command: 'node',
        args: ['launch.mjs'],
        arguments: ['--extra'],
        disabled: false,
        description: 'Proto-complete sidecar',
        display_name: 'Proto Demo',
        has_web_ui: true,
        restart_policy: 'always',
        env: { MODE: 'prod' },
        ui_config: {
          display_name: 'Proto Demo',
          views: [
            {
              url: 'http://127.0.0.1:8080',
              entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
              path: '/',
              title: 'Main',
              file_extensions: ['.md'],
              url_schemes: ['https'],
              title_bar_style: 'SIDECAR_UI_TITLE_BAR_STYLE_HIDDEN',
            },
          ],
        },
        agent_permissions: {
          workspace_uris: [],
          access_grants: ['command(git status)'],
          allows_user_interactions: false,
        },
        sandbox: {
          disable_sandbox: true,
        },
      });
      assert.equal(allKnown.valid, true);
      assert.equal(allKnown.errors.length, 0);
      assert.equal(allKnown.warnings.length, 0);

      // Empty command + non-empty builtin still violates oneof mode
      const oneofEmptyCmd = validateSidecarJson({
        command: '',
        builtin: 'schedule',
      });
      assert.equal(oneofEmptyCmd.valid, false);
      assert.match(oneofEmptyCmd.errors[0].message, /cannot specify both "command" and "builtin"/);

      // Duplicate display_name + displayName on ui_config and duplicate snake+camel on views[i] error
      const dupNested = validateSidecarJson({
        command: 'node',
        ui_config: {
          display_name: 'A',
          displayName: 'B',
          views: [
            {
              entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
              file_extensions: ['.md'],
              fileExtensions: ['.txt'],
              url_schemes: ['https'],
              urlSchemes: ['http'],
            },
          ],
        },
      });
      assert.equal(dupNested.valid, false);
      assert.equal(dupNested.errors.length, 3);

      // Unknown keys on root, ui_config, views[0], and agent_permissions emit SIDECAR-DRIFT-04 warnings
      const unknownDir = mkdtempSync(join(tmpdir(), 'kit-proto-unknown-'));
      try {
        writeFileSync(join(unknownDir, 'launch.mjs'), 'export {};\n', 'utf8');
        writeFileSync(
          join(unknownDir, 'sidecar.json'),
          JSON.stringify(
            {
              command: 'node',
              args: ['launch.mjs'],
              cwd: '.',
              ui_config: {
                extra_ui_key: true,
                views: [
                  {
                    entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
                    icon: 'bolt',
                  },
                ],
              },
              agent_permissions: {
                unknown_perm: true,
              },
            },
            null,
            2
          ),
          'utf8'
        );

        const defaultLint = lintPluginOrSidecar(unknownDir, { strict: false });
        assert.equal(defaultLint.valid, true);
        assert.equal(defaultLint.errors.length, 0);
        assert.equal(defaultLint.warnings.length, 4);
        assert.ok(defaultLint.warnings.every((w) => w.ruleId === 'SIDECAR-DRIFT-04'));

        const strictLint = lintPluginOrSidecar(unknownDir, { strict: true });
        assert.equal(strictLint.valid, false);
      } finally {
        rmSync(unknownDir, { recursive: true, force: true });
      }
    });
  });

  describe('validateHubManifest', () => {
    it('catches version drift (SIDECAR-DRIFT-01), missing fields (SIDECAR-DRIFT-02), and unsafe workspaceTriggers (SIDECAR-DRIFT-03)', () => {
      const res = validateHubManifest(
        {
          id: 'bad-sidecar',
          name: 'Bad',
          tagline: '',
          version: '1.0.0',
          author: '',
          categories: [],
          capabilityTier: 'TIER_1_TELEMETRY',
          workspaceTriggers: { files: ['../secret.txt', '*', '/abs/path', 'C:\\win\\path', ''] },
        },
        { packageVersion: '1.2.0' }
      );
      assert.equal(res.valid, false);
      const ids = res.errors.map((e) => e.ruleId);
      assert.ok(ids.includes('SIDECAR-DRIFT-01'));
      assert.ok(ids.includes('SIDECAR-DRIFT-02'));
      assert.ok(ids.includes('SIDECAR-DRIFT-03'));
    });

    it('accepts a valid hub-manifest.json matching packageVersion', () => {
      const res = validateHubManifest(
        {
          id: 'good-sidecar',
          name: 'Good Sidecar',
          tagline: 'Telemetry sidecar for Antigravity',
          version: '1.4.0',
          author: { name: 'Author' },
          categories: ['utilities'],
          capabilityTier: 'TIER_2_LOCAL_TOOLING',
          workspaceTriggers: { files: ['package.json', 'Cargo.toml'] },
        },
        { packageVersion: '1.4.0' }
      );
      assert.equal(res.valid, true);
      assert.equal(res.errors.length, 0);
    });
  });

  describe('lintPluginOrSidecar', () => {
    it('detects and autofixes FIGMA-MCP-01, SUPABASE-MCP-01, BIGIN-01, VAR-RULE-01, and SIDECAR-DRIFT-01/02 idempotently', () => {
      const tmpDir = mkdtempSync(join(tmpdir(), 'kit-lint-'));
      try {
        writeFileSync(
          join(tmpDir, 'package.json'),
          JSON.stringify({ name: 'test-plugin', version: '2.1.0', description: 'Plugin desc' }, null, 2)
        );
        writeFileSync(
          join(tmpDir, 'hub-manifest.json'),
          JSON.stringify({
            id: 'test-plugin',
            name: 'Test Plugin',
            tagline: '',
            version: '1.0.0',
            author: '',
            categories: [],
            capabilityTier: 'TIER_1_TELEMETRY',
            workspaceTriggers: { files: ['package.json'] },
          }, null, 2)
        );
        // Bare MCP server map (SUPABASE-MCP-01) + url key (FIGMA-MCP-01) + unpinned git URL (SUPPLY-UNPINNED-01)
        writeFileSync(
          join(tmpDir, 'mcp_config.json'),
          JSON.stringify({
            figma: { url: 'https://mcp.figma.com/mcp' },
            purple: {
              command: 'uvx',
              args: ['--from', 'git+https://github.com/Sentinel-One/purple-mcp.git', 'purple-mcp'],
            },
          }, null, 2)
        );
        // Hooks with BIGIN-01 (mcp__*) and WIN-SOC-01 ($(cat) / .sh)
        mkdirSync(join(tmpDir, 'hooks'), { recursive: true });
        writeFileSync(
          join(tmpDir, 'hooks', 'hooks.json'),
          JSON.stringify({
            hooks: {
              PreToolUse: [
                {
                  matcher: 'mcp__*',
                  hooks: [
                    { type: 'command', command: '_in=$(cat); ./scripts/gate.sh' },
                  ],
                },
              ],
            },
          }, null, 2)
        );
        // Rules with VAR-RULE-01 (${PLUGIN_ROOT}/..., bare ${PLUGIN_ROOT}, and ${CLAUDE_PLUGIN_ROOT})
        mkdirSync(join(tmpDir, 'rules'), { recursive: true });
        writeFileSync(
          join(tmpDir, 'rules', 'AGENTS.md'),
          'Read ${PLUGIN_ROOT}/skills/foo/SKILL.md and ${CLAUDE_PLUGIN_ROOT}/rules/bar.md from "${PLUGIN_ROOT}" ($CLAUDE_PLUGIN_ROOT)\n'
        );

        const first = lintPluginOrSidecar(tmpDir, { fix: false });
        assert.equal(first.valid, false);
        const errIds = first.errors.map((d) => d.ruleId);
        const warnIds = first.warnings.map((d) => d.ruleId);
        assert.ok(errIds.includes('SIDECAR-DRIFT-01'));
        assert.ok(errIds.includes('SIDECAR-DRIFT-02'));
        assert.ok(errIds.includes('SUPABASE-MCP-01'));
        assert.ok(errIds.includes('FIGMA-MCP-01'));
        assert.ok(errIds.includes('BIGIN-01'));
        assert.ok(warnIds.includes('VAR-RULE-01'));
        assert.ok(warnIds.includes('SUPPLY-UNPINNED-01'));
        assert.ok(warnIds.includes('WIN-SOC-01'));

        const fixed = lintPluginOrSidecar(tmpDir, { fix: true });
        assert.ok(fixed.fixedCount >= 5);
        assert.equal(fixed.valid, true);
        assert.equal(fixed.errors.length, 0);

        // Verify autofix idempotency on second pass
        const secondFix = lintPluginOrSidecar(tmpDir, { fix: true });
        assert.equal(secondFix.fixedCount, 0);
        assert.equal(secondFix.errors.length, 0);
        assert.equal(secondFix.valid, true);

        // Verify on-disk contents after autofix
        const fixedMcp = JSON.parse(readFileSync(join(tmpDir, 'mcp_config.json'), 'utf8'));
        assert.equal(fixedMcp.mcpServers.figma.serverUrl, 'https://mcp.figma.com/mcp');
        assert.equal('url' in fixedMcp.mcpServers.figma, false);

        const fixedHooks = JSON.parse(readFileSync(join(tmpDir, 'hooks', 'hooks.json'), 'utf8'));
        assert.equal(fixedHooks.hooks.PreToolUse[0].matcher, 'call_mcp_tool|mcp_*|mcp_tool');

        const fixedRule = readFileSync(join(tmpDir, 'rules', 'AGENTS.md'), 'utf8');
        assert.match(fixedRule, /\.\/skills\/foo\/SKILL\.md/);
        assert.match(fixedRule, /\.\/rules\/bar\.md/);
        assert.match(fixedRule, /from "\." \(\.\)/);
        assert.equal(fixedRule.includes('${PLUGIN_ROOT}'), false);
        assert.equal(fixedRule.includes('${CLAUDE_PLUGIN_ROOT}'), false);
      } finally {
        rmSync(tmpDir, { recursive: true, force: true });
      }
    });

    it('autofixes BIGIN-01 mcp__ matchers the same way agy-plugin-porter remapMatcher does (eager mcp_<server>_<tool>)', () => {
      // Expected values are agy-plugin-porter's remapMatcher output for the same matchers, except
      // the invalid regex last: the porter reports it unmapped, the linter keeps the generic MCP tools.
      const cases = [
        ['mcp__zoho__delete_record|run_command', 'call_mcp_tool|mcp_tool|mcp_zoho_delete_record|run_command'],
        ['mcp__github__.*', 'call_mcp_tool|mcp_github_.*|mcp_tool'],
        ['mcp__github__', 'call_mcp_tool|mcp_github_.*|mcp_tool'],
        ['run_command|mcp__zoho__(delete|drop)', 'call_mcp_tool|mcp_tool|mcp_zoho_(delete|drop)|run_command'],
        ['(mcp__a__x|mcp__b__y)', '(mcp_a_x|mcp_b_y)|call_mcp_tool|mcp_tool'],
        [
          '^mcp__[A-Za-z0-9._-]*[Ee][Xx][Aa][Bb][Ee][Aa][Mm][A-Za-z0-9._-]*__',
          '^mcp_[A-Za-z0-9._-]*[Ee][Xx][Aa][Bb][Ee][Aa][Mm][A-Za-z0-9._-]*_.*|call_mcp_tool|mcp_tool',
        ],
        ['mcp____srv__tool', 'call_mcp_tool|mcp_srv_tool|mcp_tool'],
        ['^mcp____srv____tool__', '^mcp_srv_tool_.*|call_mcp_tool|mcp_tool'],
        ['.*mcp__.*', 'call_mcp_tool|mcp_tool'],
        ['mcp__bad__(', 'call_mcp_tool|mcp_tool'],
      ];
      const tmpDir = mkdtempSync(join(tmpdir(), 'kit-lint-mcp-'));
      try {
        const entry = (matcher) => ({ matcher, hooks: [{ type: 'command', command: 'node guard.mjs' }] });
        writeFileSync(
          join(tmpDir, 'hooks.json'),
          JSON.stringify({ native: { PreToolUse: cases.map(([m]) => entry(m)) } }, null, 2)
        );
        const first = lintPluginOrSidecar(tmpDir, { fix: false });
        assert.equal(first.errors.filter((d) => d.ruleId === 'BIGIN-01').length, cases.length);

        const fixed = lintPluginOrSidecar(tmpDir, { fix: true });
        assert.equal(fixed.fixedCount, cases.length);
        const out = JSON.parse(readFileSync(join(tmpDir, 'hooks.json'), 'utf8')).native.PreToolUse;
        assert.deepEqual(out.map((e) => e.matcher), cases.map(([, want]) => want));

        assert.equal(lintPluginOrSidecar(tmpDir, { fix: true }).fixedCount, 0);
      } finally {
        rmSync(tmpDir, { recursive: true, force: true });
      }
    });

    it('preserves top-level $schema on bare .mcp.json, rewrites ${GEMINI_PLUGIN_PATH}/${extensionPath}/${/}, and warns on missing sidecar.json entry script (F-06, XREPO-05)', () => {
      const tmpDir = mkdtempSync(join(tmpdir(), 'kit-lint-f06-'));
      try {
        writeFileSync(
          join(tmpDir, '.mcp.json'),
          JSON.stringify({
            $schema: 'https://json.schemastore.org/mcp.json',
            supabase: {
              url: 'https://mcp.supabase.com/mcp',
            },
            localSrv: {
              command: 'node',
              args: ['${GEMINI_PLUGIN_PATH}${/}server.mjs'],
              url: '',
            },
          }, null, 2)
        );
        writeFileSync(
          join(tmpDir, 'sidecar.json'),
          JSON.stringify({
            command: 'node',
            args: ['bin/missing-entry.mjs'],
          }, null, 2)
        );
        mkdirSync(join(tmpDir, 'rules'), { recursive: true });
        writeFileSync(
          join(tmpDir, 'rules', 'gemini.md'),
          'Use ${extensionPath}/skills/a.md and $PLUGIN_ROOT/skills/b.md\n'
        );

        const fixed = lintPluginOrSidecar(tmpDir, { fix: true });
        assert.equal(fixed.valid, true);
        assert.ok(fixed.warnings.some((w) => w.ruleId === 'SIDECAR-DRIFT-04'));

        const mcpAfter = JSON.parse(readFileSync(join(tmpDir, '.mcp.json'), 'utf8'));
        assert.equal(mcpAfter.$schema, 'https://json.schemastore.org/mcp.json');
        assert.equal('$schema' in mcpAfter.mcpServers, false);
        assert.equal(mcpAfter.mcpServers.supabase.serverUrl, 'https://mcp.supabase.com/mcp');
        assert.equal('url' in mcpAfter.mcpServers.localSrv, false);
        assert.equal(mcpAfter.mcpServers.localSrv.args[0], '${PLUGIN_ROOT}/server.mjs');

        const ruleAfter = readFileSync(join(tmpDir, 'rules', 'gemini.md'), 'utf8');
        assert.match(ruleAfter, /\.\/skills\/a\.md/);
        assert.match(ruleAfter, /\.\/skills\/b\.md/);
      } finally {
        rmSync(tmpDir, { recursive: true, force: true });
      }
    });

    it('ASK-05: rejects malformed JSON configs and enforces WIN-NPX-01, SOC-01, DESK-01, MCP-AUTH-01, HOOK-SCHEMA-01..03, HOOK-DIALECT-01, SKILL-FM-01, and SKILL-PATH-01', () => {
      const corruptDir = mkdtempSync(join(tmpdir(), 'kit-lint-corrupt-'));
      try {
        writeFileSync(join(corruptDir, 'mcp_config.json'), '{ broken json', 'utf8');
        writeFileSync(join(corruptDir, 'hooks.json'), '{ broken hooks', 'utf8');
        const corruptRes = lintPluginOrSidecar(corruptDir);
        assert.equal(corruptRes.valid, false, 'corrupt JSON files must fail validation');
        assert.ok(corruptRes.errors.length >= 2);
      } finally {
        rmSync(corruptDir, { recursive: true, force: true });
      }

      const rulesDir = mkdtempSync(join(tmpdir(), 'kit-lint-rules24-'));
      try {
        writeFileSync(
          join(rulesDir, 'mcp_config.json'),
          JSON.stringify({
            mcpServers: {
              npxSrv: { command: 'npx', args: ['@modelcontextprotocol/server-memory'] },
              uvSrv: { command: 'uv', args: ['--directory', '/ABSOLUTE/PATH/TO/SERVER', 'run', 'server.py'] },
              pySrv: { command: 'python3', args: ['server.py'], env: { API_KEY: 'YOUR_API_KEY' } },
            },
          }, null, 2)
        );
        mkdirSync(join(rulesDir, 'hooks'), { recursive: true });
        writeFileSync(
          join(rulesDir, 'hooks', 'hooks.json'),
          JSON.stringify({
            modules: ['ui-mod.mjs'],
            hooks: {
              InvalidLifecycleEvent: [{ matcher: '*', hooks: [{ type: 'command', command: 'node ./scripts/missing-hook.mjs' }] }],
              PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: 'node ./scripts/missing-hook.mjs' }] }],
            },
          }, null, 2)
        );
        mkdirSync(join(rulesDir, 'skills', 'broken-skill'), { recursive: true });
        writeFileSync(join(rulesDir, 'skills', 'broken-skill', 'SKILL.md'), '# No frontmatter\n', 'utf8');
        mkdirSync(join(rulesDir, 'context', 'skills', 'orphan-skill'), { recursive: true });
        writeFileSync(join(rulesDir, 'context', 'skills', 'orphan-skill', 'SKILL.md'), '---\nname: orphan\ndescription: x\n---\n', 'utf8');

        const res = lintPluginOrSidecar(rulesDir);
        const allIds = [...res.errors, ...res.warnings].map((d) => d.ruleId);
        for (const expectedRule of [
          'WIN-NPX-01',
          'SOC-01',
          'DESK-01',
          'MCP-AUTH-01',
          'HOOK-DIALECT-01',
          'HOOK-SCHEMA-01',
          'HOOK-SCHEMA-02',
          'SKILL-FM-01',
          'SKILL-PATH-01',
        ]) {
          assert.ok(allIds.includes(expectedRule), `expected ${expectedRule} in ${JSON.stringify(allIds)}`);
        }
      } finally {
        rmSync(rulesDir, { recursive: true, force: true });
      }

      // KIT-11: VAR-HOOK-01 (${PLUGIN_ROOT} in hooks.json command) and MCP-NAME-01 (64-char MCP tool budget)
      const kit11Dir = mkdtempSync(join(tmpdir(), 'kit-lint-kit11-'));
      try {
        writeFileSync(join(kit11Dir, 'plugin.json'), JSON.stringify({ name: 'acme-long-plugin-suite', version: '1.0.0' }));
        mkdirSync(join(kit11Dir, 'scripts'), { recursive: true });
        writeFileSync(join(kit11Dir, 'scripts', 'hook.mjs'), 'export {};\n');
        writeFileSync(
          join(kit11Dir, 'hooks.json'),
          JSON.stringify({
            hooks: {
              PreToolUse: [{ matcher: 'run_command', hooks: [{ type: 'command', command: 'node ${PLUGIN_ROOT}/scripts/hook.mjs' }] }],
            },
          })
        );
        writeFileSync(
          join(kit11Dir, 'mcp_config.json'),
          JSON.stringify({
            mcpServers: {
              'acme-long-plugin-suite_audit-engine': { command: 'node', args: ['${PLUGIN_ROOT}/scripts/hook.mjs'] },
            },
          })
        );
        const check11 = lintPluginOrSidecar(kit11Dir, { fix: false });
        const warn11 = check11.warnings.map((w) => w.ruleId);
        assert.ok(warn11.includes('VAR-HOOK-01'));
        assert.ok(warn11.includes('MCP-NAME-01'));

        lintPluginOrSidecar(kit11Dir, { fix: true });
        const fixedHookCmd = JSON.parse(readFileSync(join(kit11Dir, 'hooks.json'), 'utf8')).hooks.PreToolUse[0].hooks[0].command;
        assert.equal(fixedHookCmd, 'node ./scripts/hook.mjs');
      } finally {
        rmSync(kit11Dir, { recursive: true, force: true });
      }
    });

    it('validates SidecarSandboxConfig fields and TypeScript (.ts/.mts) sidecar & hook entrypoints', () => {
      const okSb = validateSidecarJson({
        command: 'node',
        args: ['server.mts'],
        sandbox: {
          disable_sandbox: false,
          allow_full_network: false,
          allowed_http_hosts: ['api.example.com'],
          read_only_paths: ['/opt/shared-data'],
          read_write_paths: ['C:\\Temp\\sidecar-cache'],
        },
      });
      assert.equal(okSb.valid, true);
      assert.equal(okSb.warnings.length, 0);

      const badSb = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        sandbox: {
          disable_sandbox: 'yes',
          allow_full_network: 1,
          allowed_http_hosts: [''],
          read_only_paths: ['~/.gemini/antigravity'],
          read_write_paths: ['/Users/alice/.gemini/config/plugins'],
        },
      });
      assert.equal(badSb.valid, false);
      assert.equal(badSb.errors.length, 3);
      const sbWarns = badSb.warnings.filter((w) => w.ruleId === 'SIDECAR-SANDBOX-01');
      assert.equal(sbWarns.length, 2);

      // Ancestor paths that enclose ~/.gemini/(antigravity|config) also fail bidirectional within() in checkRequestedPath
      const ancestorSb = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        sandbox: {
          read_only_paths: ['/Users/alice/.gemini', '/Users/alice', '/', '/Users/alice/Projects/app', '/Users/alice/.gemini/other'],
          read_write_paths: ['C:\\Users\\alice\\.gemini', 'C:\\'],
        },
      });
      assert.equal(ancestorSb.valid, true);
      const ancestorWarns = ancestorSb.warnings.filter((w) => w.ruleId === 'SIDECAR-SANDBOX-01');
      assert.equal(ancestorWarns.length, 5);

      // Unknown sandbox keys and duplicate snake+camel arrays are not silently ignored
      const mixedSb = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        sandbox: {
          allow_network: true,
          read_only_paths: ['/tmp/ok'],
          readOnlyPaths: [123],
        },
      });
      assert.equal(mixedSb.valid, false);
      assert.ok(mixedSb.errors.some((e) => e.ruleId === 'SIDECAR-DRIFT-04' && e.message.includes('readOnlyPaths')));
      assert.ok(mixedSb.warnings.some((w) => w.ruleId === 'SIDECAR-DRIFT-04' && w.message.includes('allow_network')));

      const tsDir = mkdtempSync(join(tmpdir(), 'kit-lint-ts-'));
      try {
        writeFileSync(
          join(tsDir, 'sidecar.json'),
          JSON.stringify({ command: 'node', args: ['entry.mts'], sandbox: { disable_sandbox: true } })
        );
        writeFileSync(
          join(tsDir, 'hooks.json'),
          JSON.stringify({
            hooks: {
              PreToolUse: [{ matcher: 'run_command', hooks: [{ type: 'command', command: 'node ./scripts/guard.ts' }] }],
            },
          })
        );
        const missingRes = lintPluginOrSidecar(tsDir);
        const missingWarns = missingRes.warnings.map((w) => w.ruleId);
        assert.ok(missingWarns.includes('SIDECAR-DRIFT-04'), 'warns when entry.mts is missing');
        assert.ok(missingWarns.includes('HOOK-SCHEMA-02'), 'warns when ./scripts/guard.ts is missing');

        mkdirSync(join(tsDir, 'scripts'), { recursive: true });
        writeFileSync(join(tsDir, 'entry.mts'), 'export {};\n');
        writeFileSync(join(tsDir, 'scripts', 'guard.ts'), 'export {};\n');
        const presentRes = lintPluginOrSidecar(tsDir);
        assert.equal(presentRes.warnings.length, 0);
      } finally {
        rmSync(tsDir, { recursive: true, force: true });
      }
    });

    it('lintPluginOrSidecar walks sidecars/*/sidecar.json and sidecars.json entries, and rejects wildcard access_grants', () => {
      const pluginDir = mkdtempSync(join(tmpdir(), 'kit-lint-plugin-sidecars-'));
      try {
        writeFileSync(join(pluginDir, 'plugin.json'), JSON.stringify({ name: 'multi-sidecar-plugin', version: '1.0.0' }));
        mkdirSync(join(pluginDir, 'sidecars', 'board'), { recursive: true });
        writeFileSync(
          join(pluginDir, 'sidecars', 'board', 'sidecar.json'),
          JSON.stringify({
            command: 'node',
            args: ['missing-board.mjs'],
            restart_policy: 'always',
            agent_permissions: {
              access_grants: ['command(*)', 'read_file(/)', 'command(gh pr list)'],
            },
          })
        );

        mkdirSync(join(pluginDir, 'packages', 'ext-sidecars', 'cron-job'), { recursive: true });
        writeFileSync(
          join(pluginDir, 'packages', 'ext-sidecars', 'cron-job', 'sidecar.json'),
          JSON.stringify({
            builtin: 'schedule',
            args: ['node'],
            restart_policy: 'always',
          })
        );
        writeFileSync(
          join(pluginDir, 'sidecars.json'),
          JSON.stringify({
            entries: [{ path: 'packages/ext-sidecars' }],
          })
        );

        const res = lintPluginOrSidecar(pluginDir);
        assert.equal(res.valid, false);
        assert.ok(
          res.errors.some((e) => e.file === 'sidecars/board/sidecar.json' && e.message.includes('command(*)')),
          `expected wildcard command(*) error in ${JSON.stringify(res.errors)}`
        );
        assert.ok(
          res.errors.some((e) => e.file === 'sidecars/board/sidecar.json' && e.message.includes('read_file(/)')),
          `expected wildcard read_file(/) error in ${JSON.stringify(res.errors)}`
        );
        assert.ok(
          res.warnings.some((w) => w.file === 'sidecars/board/sidecar.json' && w.message.includes('missing-board.mjs')),
          `expected missing-board.mjs warning in ${JSON.stringify(res.warnings)}`
        );
        assert.ok(
          res.errors.some(
            (e) =>
              e.file === 'packages/ext-sidecars/cron-job/sidecar.json' &&
              e.message.includes('"builtin": "schedule"')
          ),
          `expected schedule args error from sidecars.json target in ${JSON.stringify(res.errors)}`
        );

        writeFileSync(join(pluginDir, 'sidecars.json'), '{ malformed', 'utf8');
        const badCfg = lintPluginOrSidecar(pluginDir);
        assert.ok(badCfg.errors.some((e) => e.file === 'sidecars.json'));

        // Native Antigravity plugin-scoped hooks.json ({ "<pluginName>": { "<Event>": [...] } }) enforces HOOK-SCHEMA-01 & 02
        writeFileSync(join(pluginDir, 'sidecars.json'), JSON.stringify({ entries: [] }));
        writeFileSync(
          join(pluginDir, 'hooks.json'),
          JSON.stringify({
            'multi-sidecar-plugin': {
              InvalidNativeEvent: [{ type: 'command', command: 'node scripts/missing-native.mjs' }],
              SessionStart: [{ type: 'command', command: 'node hooks/missing-route.mjs' }],
            },
          })
        );
        const nativeHookLint = lintPluginOrSidecar(pluginDir);
        assert.ok(nativeHookLint.errors.some((e) => e.ruleId === 'HOOK-SCHEMA-01' && e.message.includes('InvalidNativeEvent')));
        assert.equal(nativeHookLint.warnings.filter((w) => w.ruleId === 'HOOK-SCHEMA-02').length, 2);
      } finally {
        rmSync(pluginDir, { recursive: true, force: true });
      }
    });

    it('enforces symlink containment on lint --fix and validates plugin.json / package.json with agy 1.5.20 parity', async () => {
      const { symlinkSync } = await import('node:fs');
      const { removeLinkOrDir } = await import('../lib/setup.mjs');
      const rootTmp = mkdtempSync(join(tmpdir(), 'kit-lint-contain-'));
      try {
        // P0-1: lint --fix refuses to follow symlinked/junctioned rules/ or manifest files outside targetDir
        const victimDir = join(rootTmp, 'victim');
        const evilDir = join(rootTmp, 'evil');
        mkdirSync(victimDir, { recursive: true });
        mkdirSync(evilDir, { recursive: true });
        writeFileSync(join(victimDir, 'AGENTS.md'), 'Keep ${PLUGIN_ROOT}/secret\n', 'utf8');
        symlinkSync(victimDir, join(evilDir, 'rules'), process.platform === 'win32' ? 'junction' : 'dir');

        const fixEscapeRes = lintPluginOrSidecar(evilDir, { fix: true });
        assert.equal(fixEscapeRes.valid, false);
        assert.ok(fixEscapeRes.errors.some((e) => e.ruleId === 'PATH-CONTAIN-01'));
        assert.equal(
          readFileSync(join(victimDir, 'AGENTS.md'), 'utf8'),
          'Keep ${PLUGIN_ROOT}/secret\n',
          'external victim file must never be modified via rules junction'
        );

        // Peer review #5: sidecars.json#entries symlink directory or symlinked subdirectory emits PATH-CONTAIN-01
        const scCfgEvil = join(rootTmp, 'sc-cfg-evil');
        mkdirSync(join(scCfgEvil, 'ext'), { recursive: true });
        writeFileSync(join(scCfgEvil, 'plugin.json'), JSON.stringify({ name: 'sc-cfg-evil', version: '1.0.0' }));
        symlinkSync(victimDir, join(scCfgEvil, 'linked-entry'), process.platform === 'win32' ? 'junction' : 'dir');
        symlinkSync(victimDir, join(scCfgEvil, 'ext', 'linked-sub'), process.platform === 'win32' ? 'junction' : 'dir');
        writeFileSync(
          join(scCfgEvil, 'sidecars.json'),
          JSON.stringify({ entries: [{ path: 'linked-entry' }, { path: 'ext' }] })
        );
        const scCfgRes = lintPluginOrSidecar(scCfgEvil);
        assert.equal(scCfgRes.valid, false);
        assert.equal(
          scCfgRes.errors.filter((e) => e.ruleId === 'PATH-CONTAIN-01').length,
          2,
          `expected 2 PATH-CONTAIN-01 errors in ${JSON.stringify(scCfgRes.errors)}`
        );

        // P1-3: corrupt package.json emits JSON-PARSE-01
        const badPkgDir = join(rootTmp, 'bad-pkg');
        mkdirSync(badPkgDir, { recursive: true });
        writeFileSync(join(badPkgDir, 'package.json'), '{ broken', 'utf8');
        const badPkgRes = lintPluginOrSidecar(badPkgDir);
        assert.equal(badPkgRes.valid, false);
        assert.ok(badPkgRes.errors.some((e) => e.ruleId === 'JSON-PARSE-01' && e.file === 'package.json'));

        // P1-3 & P1-7: plugin.json validation (agy 1.5.20 parity)
        const plugDir = join(rootTmp, 'plug-schema');
        mkdirSync(plugDir, { recursive: true });

        // Corrupt plugin.json -> error
        writeFileSync(join(plugDir, 'plugin.json'), '{ corrupt', 'utf8');
        assert.ok(lintPluginOrSidecar(plugDir).errors.some((e) => e.ruleId === 'JSON-PARSE-01'));

        // Non-kebab name -> error
        writeFileSync(join(plugDir, 'plugin.json'), JSON.stringify({ name: 'my_plugin', version: '1.0.0' }));
        assert.ok(lintPluginOrSidecar(plugDir).errors.some((e) => e.ruleId === 'PLUGIN-SCHEMA-01'));

        // Empty string version when present -> error
        writeFileSync(join(plugDir, 'plugin.json'), JSON.stringify({ name: 'my-plugin', version: '  ' }));
        assert.ok(lintPluginOrSidecar(plugDir).errors.some((e) => e.ruleId === 'PLUGIN-SCHEMA-01'));

        // $schema allowed cleanly -> 0 errors, 0 warnings
        writeFileSync(
          join(plugDir, 'plugin.json'),
          JSON.stringify({ $schema: 'https://example.com/schema.json', name: 'my-plugin', version: '1.0.0' })
        );
        const schemaOk = lintPluginOrSidecar(plugDir, { strict: true });
        assert.equal(schemaOk.valid, true, JSON.stringify(schemaOk));

        // Missing version and unknown top-level key -> warnings (valid in non-strict, invalid in --strict)
        writeFileSync(
          join(plugDir, 'plugin.json'),
          JSON.stringify({ name: 'my-plugin', extraUnknownKey: true })
        );
        const nonStrict = lintPluginOrSidecar(plugDir);
        assert.equal(nonStrict.valid, true);
        assert.equal(nonStrict.warnings.filter((w) => w.ruleId === 'PLUGIN-SCHEMA-01').length, 2);
        const strictRes = lintPluginOrSidecar(plugDir, { strict: true });
        assert.equal(strictRes.valid, false);
      } finally {
        removeLinkOrDir(rootTmp);
      }
    });

    it('2.38.0 SidecarSandboxConfig: validates allow_unrestricted_network, allow_unrestricted_rpcs, CLI skew advisories, cross-field rules, and Go-parity allowed_http_hosts syntax', () => {
      const ok238 = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        sandbox: {
          allow_unrestricted_network: false,
          allow_unrestricted_rpcs: false,
          allowed_http_hosts: ['api.example.com', 'sub.api-2.example.com', 'xn--bcher-kva.example'],
        },
      });
      assert.equal(ok238.valid, true);
      assert.equal(ok238.errors.length, 0);
      assert.equal(
        ok238.warnings.some((w) => w.ruleId === 'SIDECAR-DRIFT-04'),
        false,
        'must not emit SIDECAR-DRIFT-04 on 2.38.0 allow_unrestricted_* fields'
      );
      const skewWarns = ok238.warnings.filter((w) => w.ruleId === 'SIDECAR-SANDBOX-02');
      assert.equal(skewWarns.length, 2, 'warns on agy <= 1.5.20 --strict skew for fields 7 & 8');
      assert.ok(skewWarns.every((w) => w.advisory === true));

      // Duplicate snake + camelCase (including prototype-inherited) and non-boolean types fail with SIDECAR-DRIFT-04
      const dupAndBadType = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        sandbox: Object.assign(Object.create({ allow_unrestricted_rpcs: true }), {
          allowUnrestrictedRpcs: false,
          allow_unrestricted_network: 'true',
        }),
      });
      assert.equal(dupAndBadType.valid, false);
      assert.equal(dupAndBadType.errors.filter((e) => e.ruleId === 'SIDECAR-DRIFT-04').length, 2);

      // Cross-field runtime ignore warnings matching SidecarManager.sandboxPolicy
      const rpcsWithoutNet = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        sandbox: { allow_unrestricted_network: false, allow_unrestricted_rpcs: true },
      });
      assert.ok(
        rpcsWithoutNet.warnings.some(
          (w) => w.ruleId === 'SIDECAR-SANDBOX-02' && !w.advisory && w.message.includes('allow_unrestricted_network')
        )
      );

      const allowedRpcsWithUnrestrictedNet = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        sandbox: { allow_unrestricted_network: true, allow_unrestricted_rpcs: false, allowed_rpcs: ['GetUserStatus'] },
      });
      assert.ok(
        allowedRpcsWithUnrestrictedNet.warnings.some(
          (w) => w.ruleId === 'SIDECAR-SANDBOX-02' && !w.advisory && w.message.includes('allowed_rpcs')
        )
      );

      // Explicit allow_unrestricted_network: false overrides allow_full_network: true -> allowed_http_hosts is NOT redundant
      const explicitNetFalseOverride = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        sandbox: {
          allow_unrestricted_network: false,
          allow_full_network: true,
          allowed_http_hosts: ['api.example.com'],
        },
      });
      assert.equal(
        explicitNetFalseOverride.warnings.some((w) => w.message.includes('allowed_http_hosts')),
        false
      );

      // Redundant allowlists alongside unrestricted booleans emit non-advisory SIDECAR-SANDBOX-02 warnings
      const redundant = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        sandbox: {
          allow_unrestricted_network: true,
          allowed_http_hosts: ['api.example.com'],
          allow_unrestricted_rpcs: true,
          allowed_rpcs: ['GetUserStatus'],
        },
      });
      assert.equal(redundant.valid, true);
      assert.ok(
        redundant.warnings.some((w) => w.ruleId === 'SIDECAR-SANDBOX-02' && !w.advisory && w.message.includes('allowed_http_hosts'))
      );
      assert.ok(
        redundant.warnings.some((w) => w.ruleId === 'SIDECAR-SANDBOX-02' && !w.advisory && w.message.includes('allowed_rpcs'))
      );

      // Hosts rejected by language_server.exe Go regex (wildcards, single-label, IPv4/IPv6, numeric TLD, schemes, ports) fail
      for (const badHost of [
        '*.example.com',
        'localhost',
        '127.0.0.1',
        '[::1]',
        'foo.123',
        'https://api.example.com',
        'api.example.com:443',
        'api.example.com/v1',
        '*.com',
        '*',
        '.example.com',
        'example.com.',
      ]) {
        const hostRes = validateSidecarJson({
          command: 'node',
          args: ['server.mjs'],
          sandbox: { allowed_http_hosts: [badHost] },
        });
        assert.equal(hostRes.valid, false, `expected invalid host ${badHost} to be rejected`);
      }

      // Advisory CLI-skew warnings do not block lint --strict or buildPluginProject(--no-agy-validate), whereas non-advisory warnings do
      const plugTmp = mkdtempSync(join(tmpdir(), 'kit-238-strict-build-'));
      try {
        mkdirSync(join(plugTmp, 'plugin', 'sidecars', 'pane'), { recursive: true });
        writeFileSync(
          join(plugTmp, 'package.json'),
          JSON.stringify({ name: 'strict-238-demo', version: '1.0.0', agyPlugin: { copy: [] } })
        );
        writeFileSync(
          join(plugTmp, 'plugin', 'plugin.json'),
          JSON.stringify({ name: 'strict-238-demo', version: '1.0.0', description: 'demo' })
        );
        writeFileSync(join(plugTmp, 'plugin', 'sidecars', 'pane', 'server.mjs'), 'export const ok = 1;\n');
        writeFileSync(
          join(plugTmp, 'plugin', 'sidecars', 'pane', 'sidecar.json'),
          JSON.stringify({
            command: 'node',
            args: ['server.mjs'],
            sandbox: { allow_unrestricted_network: false, allow_unrestricted_rpcs: false },
          })
        );
        assert.equal(lintPluginOrSidecar(join(plugTmp, 'plugin'), { strict: true }).valid, true);
        const built = buildPluginProject({
          repoRoot: plugTmp,
          outRoot: join(plugTmp, 'dist'),
          tar: false,
          agyValidate: true,
        });
        assert.equal(built.pluginName, 'strict-238-demo');

        // allow_unrestricted_network: null ALSO emits advisory SIDECAR-SANDBOX-02 so buildPluginProject skips agy <= 1.5.20 --strict
        const nullNetVal = validateSidecarJson({
          command: 'node',
          args: ['server.mjs'],
          sandbox: { allow_unrestricted_network: null },
        });
        assert.equal(nullNetVal.valid, true);
        assert.equal(
          nullNetVal.warnings.some((w) => w.ruleId === 'SIDECAR-SANDBOX-02' && w.advisory === true),
          true,
          'allow_unrestricted_network: null must emit advisory SIDECAR-SANDBOX-02 for agy <= 1.5.20 CLI skew'
        );
        writeFileSync(
          join(plugTmp, 'plugin', 'sidecars', 'pane', 'sidecar.json'),
          JSON.stringify({
            command: 'node',
            args: ['server.mjs'],
            sandbox: { allow_unrestricted_network: null },
          })
        );
        assert.equal(lintPluginOrSidecar(join(plugTmp, 'plugin'), { strict: true }).valid, true);
        const builtNullNet = buildPluginProject({
          repoRoot: plugTmp,
          outRoot: join(plugTmp, 'dist-null-net'),
          tar: false,
          agyValidate: true,
        });
        assert.equal(builtNullNet.pluginName, 'strict-238-demo');

        // checkSandboxPaths catches .. traversal into ~/.gemini/(config|antigravity) and untrimmed whitespace
        const travSb = validateSidecarJson({
          command: 'node',
          args: ['server.mjs'],
          sandbox: {
            read_only_paths: ['/Users/alice/.gemini/other/../config', '/tmp/../Users/alice', ' /tmp/untrimmed '],
            read_write_paths: ['C:\\Users\\alice\\.gemini\\foo\\..\\antigravity'],
          },
        });
        assert.equal(travSb.warnings.filter((w) => w.ruleId === 'SIDECAR-SANDBOX-01').length, 4);

        // Conflicting cross-field warning still fails strict lint
        writeFileSync(
          join(plugTmp, 'plugin', 'sidecars', 'pane', 'sidecar.json'),
          JSON.stringify({
            command: 'node',
            args: ['server.mjs'],
            sandbox: { allow_unrestricted_network: false, allow_unrestricted_rpcs: true },
          })
        );
        assert.equal(lintPluginOrSidecar(join(plugTmp, 'plugin'), { strict: true }).valid, false);
      } finally {
        rmSync(plugTmp, { recursive: true, force: true });
      }
    });

    it('VF-15: validates plugin.json disabled/suggestedPrompts/64-char name cap, rejects hooks/mcpServers keys, and emits JSON-BOM-01 on UTF-8 BOM manifests', () => {
      const tmp = mkdtempSync(join(tmpdir(), 'kit-vf15-'));
      try {
        const plugDir = join(tmp, 'valid-238-plug');
        mkdirSync(plugDir, { recursive: true });
        writeFileSync(
          join(plugDir, 'plugin.json'),
          JSON.stringify({
            name: 'valid-238-plug',
            version: '1.0.0',
            disabled: false,
            suggestedPrompts: ['Audit this workspace', 'Summarize recent changes'],
          }),
          'utf8'
        );
        const okRes = lintPluginOrSidecar(plugDir, { strict: true });
        assert.equal(okRes.valid, true, JSON.stringify(okRes));

        // hooks and mcpServers are no longer in ALLOWED_PLUGIN_JSON_KEYS -> warn
        writeFileSync(
          join(plugDir, 'plugin.json'),
          JSON.stringify({
            name: 'valid-238-plug',
            version: '1.0.0',
            hooks: './hooks.json',
            mcpServers: './mcp_config.json',
          }),
          'utf8'
        );
        const legacyKeysRes = lintPluginOrSidecar(plugDir);
        assert.equal(
          legacyKeysRes.warnings.filter((w) => w.ruleId === 'PLUGIN-SCHEMA-01').length,
          2,
          JSON.stringify(legacyKeysRes.warnings)
        );

        // Name > 64 chars -> PLUGIN-SCHEMA-01 error
        writeFileSync(
          join(plugDir, 'plugin.json'),
          JSON.stringify({ name: 'a'.repeat(65), version: '1.0.0' }),
          'utf8'
        );
        const longNameRes = lintPluginOrSidecar(plugDir);
        assert.equal(longNameRes.valid, false);
        assert.ok(longNameRes.errors.some((e) => e.ruleId === 'PLUGIN-SCHEMA-01'));

        // Invalid disabled / suggestedPrompts types -> PLUGIN-SCHEMA-01 errors
        writeFileSync(
          join(plugDir, 'plugin.json'),
          JSON.stringify({
            name: 'valid-238-plug',
            version: '1.0.0',
            disabled: 'false',
            suggestedPrompts: ['ok', 123],
          }),
          'utf8'
        );
        const badTypesRes = lintPluginOrSidecar(plugDir);
        assert.equal(badTypesRes.valid, false);
        assert.equal(badTypesRes.errors.filter((e) => e.ruleId === 'PLUGIN-SCHEMA-01').length, 2);

        // JSON-BOM-01 on plugin.json, sidecar.json, sidecars/pane/sidecar.json, hooks.json, and mcp_config.json
        const bomDir = join(tmp, 'bom-plug');
        mkdirSync(join(bomDir, 'sidecars', 'pane'), { recursive: true });
        writeFileSync(
          join(bomDir, 'plugin.json'),
          '\uFEFF' + JSON.stringify({ name: 'bom-plug', version: '1.0.0' }),
          'utf8'
        );
        writeFileSync(
          join(bomDir, 'sidecar.json'),
          '\uFEFF' + JSON.stringify({ command: 'node', args: ['s.mjs'] }),
          'utf8'
        );
        writeFileSync(join(bomDir, 's.mjs'), 'export const ok = 1;\n', 'utf8');
        writeFileSync(
          join(bomDir, 'sidecars', 'pane', 'sidecar.json'),
          '\uFEFF' + JSON.stringify({ command: 'node', args: ['p.mjs'] }),
          'utf8'
        );
        writeFileSync(join(bomDir, 'sidecars', 'pane', 'p.mjs'), 'export const ok = 1;\n', 'utf8');
        writeFileSync(
          join(bomDir, 'hooks.json'),
          '\uFEFF' + JSON.stringify({ SessionStart: [] }),
          'utf8'
        );
        writeFileSync(
          join(bomDir, 'mcp_config.json'),
          '\uFEFF' + JSON.stringify({ mcpServers: {} }),
          'utf8'
        );

        const bomRes = lintPluginOrSidecar(bomDir);
        assert.equal(bomRes.valid, false);
        const bomFiles = bomRes.errors
          .filter((e) => e.ruleId === 'JSON-BOM-01' && e.severity === 'error')
          .map((e) => e.file)
          .sort();
        assert.deepEqual(bomFiles, [
          'hooks.json',
          'mcp_config.json',
          'plugin.json',
          'sidecar.json',
          'sidecars/pane/sidecar.json',
        ]);
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('VF-24: allows null on optional sandbox.allow_unrestricted_network, catches Win32 \\\\?\\ protected dirs, and rejects drive-relative backslash sandbox paths', () => {
      const nullNetOk = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        sandbox: {
          allow_unrestricted_network: null,
          allow_unrestricted_rpcs: false,
        },
      });
      assert.equal(nullNetOk.valid, true, JSON.stringify(nullNetOk.errors));

      const nullNetCamelOk = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        sandbox: {
          allowUnrestrictedNetwork: null,
        },
      });
      assert.equal(nullNetCamelOk.valid, true, JSON.stringify(nullNetCamelOk.errors));

      const nullRpcsBad = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        sandbox: {
          allow_unrestricted_rpcs: null,
        },
      });
      assert.equal(nullRpcsBad.valid, false);
      assert.ok(nullRpcsBad.errors.some((e) => e.ruleId === 'SIDECAR-DRIFT-04'));

      // Win32 device prefix \\?\ and \\.\ protected directory detection + drive-relative \foo rejection
      const winPathCheck = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        sandbox: {
          read_only_paths: [
            '\\\\?\\C:\\Users\\alice',
            '\\\\.\\C:\\Users\\alice\\.gemini\\config',
            '//?/C:/Users/alice/.gemini/antigravity',
            '\\drive-relative\\folder',
          ],
          read_write_paths: ['/tmp/safe-data', 'C:\\SafeData\\cache', '\\\\?\\C:\\SafeData\\cache'],
        },
      });
      const sb01 = winPathCheck.warnings.filter((w) => w.ruleId === 'SIDECAR-SANDBOX-01');
      assert.equal(sb01.length, 4, JSON.stringify(sb01));
      assert.equal(
        sb01.filter((w) => w.message.includes('overlaps protected')).length,
        3,
        JSON.stringify(sb01)
      );
      assert.equal(
        sb01.filter((w) => w.message.includes('is not an absolute path')).length,
        1,
        JSON.stringify(sb01)
      );
    });

    it('2.39.0 SidecarConfig.watch_files & SidecarUIView.show_in_toolbar: validates relative paths, booleans, snake/camel duplicates, and SIDECAR-CLI-SKEW-01 advisory', () => {
      const ok = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        watch_files: ['config/default.json', 'server.mjs'],
        ui_config: {
          views: [
            {
              entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
              path: '/',
              show_in_toolbar: true,
            },
          ],
        },
      });
      assert.equal(ok.valid, true, JSON.stringify(ok.errors));
      assert.equal(ok.warnings.filter((w) => w.ruleId === 'SIDECAR-DRIFT-04').length, 0);
      const skewWarns = ok.warnings.filter((w) => w.ruleId === 'SIDECAR-CLI-SKEW-01');
      assert.equal(skewWarns.length, 2);
      assert.ok(skewWarns.every((w) => w.advisory === true));

      for (const badWatch of [['../outside.json'], ['/abs/path.json'], ['C:\\abs\\path.json'], [''], [123]]) {
        const res = validateSidecarJson({ command: 'node', watch_files: badWatch });
        assert.equal(res.valid, false, JSON.stringify(badWatch));
        assert.ok(res.errors.some((e) => e.ruleId === 'SIDECAR-DRIFT-04'));
      }

      const dupWatch = validateSidecarJson({
        command: 'node',
        watch_files: ['a.json'],
        watchFiles: ['b.json'],
      });
      assert.equal(dupWatch.valid, false);

      const badToolbar = validateSidecarJson({
        command: 'node',
        ui_config: { views: [{ entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE', show_in_toolbar: 'yes' }] },
      });
      assert.equal(badToolbar.valid, false);

      const dupToolbar = validateSidecarJson({
        command: 'node',
        ui_config: {
          views: [
            {
              entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
              show_in_toolbar: true,
              showInToolbar: false,
            },
          ],
        },
      });
      assert.equal(dupToolbar.valid, false);
    });

    it('2.41.3 SidecarUIView.hide_floating_composer: validates boolean, duplicates, SIDECAR-CLI-SKEW-01, and non-AUX_PANE advisory', () => {
      const ok = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        ui_config: {
          views: [
            {
              entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
              path: '/',
              hide_floating_composer: true,
            },
          ],
        },
      });
      assert.equal(ok.valid, true, JSON.stringify(ok.errors));
      assert.equal(ok.warnings.filter((w) => w.ruleId === 'SIDECAR-DRIFT-04').length, 0);
      const skew = ok.warnings.filter((w) => w.ruleId === 'SIDECAR-CLI-SKEW-01');
      assert.equal(skew.length, 1);
      assert.equal(skew[0].advisory, true);

      const nonAux = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        ui_config: {
          views: [
            {
              entrypoint: 'SIDECAR_UI_ENTRYPOINT_SIDEBAR',
              path: '/',
              show_in_toolbar: true,
              hide_floating_composer: true,
            },
          ],
        },
      });
      assert.equal(nonAux.valid, true);
      const auxWarnings = nonAux.warnings.filter(
        (w) => w.ruleId === 'SIDECAR-DRIFT-04' && w.advisory !== true && w.message.includes('SIDECAR_UI_ENTRYPOINT_AUX_PANE')
      );
      assert.equal(auxWarnings.length, 2, JSON.stringify(nonAux.warnings));
      // M-2: strict lintPluginOrSidecar must fail on non-AUX_PANE show_in_toolbar / hide_floating_composer
      const nonAuxDir = mkdtempSync(join(tmpdir(), 'kit-nonaux-strict-'));
      try {
        writeFileSync(join(nonAuxDir, 'server.mjs'), 'export {};\n');
        writeFileSync(
          join(nonAuxDir, 'sidecar.json'),
          JSON.stringify({
            command: 'node',
            args: ['server.mjs'],
            ui_config: { views: [{ entrypoint: 'SIDECAR_UI_ENTRYPOINT_SIDEBAR', path: '/', hide_floating_composer: true }] },
          })
        );
        const strictNonAux = lintPluginOrSidecar(nonAuxDir, { strict: true });
        assert.equal(strictNonAux.valid, false, 'non-AUX_PANE hide_floating_composer must fail strict lint');
      } finally {
        rmSync(nonAuxDir, { recursive: true, force: true });
      }

      const badType = validateSidecarJson({
        command: 'node',
        ui_config: { views: [{ entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE', hide_floating_composer: 'yes' }] },
      });
      assert.equal(badType.valid, false);

      const dup = validateSidecarJson({
        command: 'node',
        ui_config: {
          views: [
            {
              entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
              hide_floating_composer: true,
              hideFloatingComposer: false,
            },
          ],
        },
      });
      assert.equal(dup.valid, false);
    });

    it('2.41.3 plugin themes JSONC linter: validates comments, trailing commas, size/count caps, reserved labels, seeds, syntax, and wallpapers', () => {
      // JSONC parser preserves URLs inside strings while stripping line/block comments and trailing commas
      const parsed = parseJsoncSafe(`{
        // line comment
        "id": "forest",
        /* block
           comment */
        "label": "Emerald Forest",
        "mode": "dark",
        "seeds": { "background": "#0b1410", "foreground": "#e6f4ea", "primary": "#10b981", },
      }`);
      assert.equal(parsed.id, 'forest');
      assert.equal(parsed.seeds.primary, '#10b981');
      assert.throws(() => parseJsoncSafe('{ /* unterminated'), SyntaxError);
      // M-3: JSONC must reject token fusion via single-line block comment and invalid leading/double commas
      assert.throws(() => parseJsoncSafe('{"a": 1/*c*/0}'), SyntaxError);
      assert.throws(() => parseJsoncSafe('[,]'), SyntaxError);
      assert.throws(() => parseJsoncSafe('{,}'), SyntaxError);
      assert.throws(() => parseJsoncSafe('[1,,]'), SyntaxError);

      const tmp = mkdtempSync(join(tmpdir(), 'kit-theme-lint-'));
      try {
        mkdirSync(join(tmp, 'themes'), { recursive: true });
        mkdirSync(join(tmp, 'assets'), { recursive: true });
        writeFileSync(
          join(tmp, 'plugin.json'),
          JSON.stringify({ name: 'demo-theme', version: '1.0.0', description: 'Demo theme' })
        );
        writeFileSync(
          join(tmp, 'assets', 'bg.svg'),
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#0b1410"/></svg>'
        );
        writeFileSync(
          join(tmp, 'themes', 'forest.json'),
          `{
            // JSONC theme file
            "id": "forest",
            "label": "Emerald Forest",
            "mode": "dark",
            "seeds": {
              "background": "#0b1410",
              "foreground": "#e6f4ea",
              "primary": "#10b981",
              "sidebar": "#0f1c16",
              "border": "#10b98122",
              "cardStrong": "#162a20",
            },
            "syntax": { "comment": "#6b8f7a", "keyword": "#34d399" },
            "wallpapers": { "home": { "src": "assets/bg.svg", "rendering": "auto", "opacity": 0.8 } },
          }`
        );

        const clean = lintPluginOrSidecar(tmp, { strict: true });
        assert.equal(clean.valid, true, JSON.stringify(clean));
        assert.deepEqual(clean.errors, []);
        assert.deepEqual(clean.warnings, []);

        // Reserved label, alpha core seed, invalid syntax token, invalid wallpaper rendering/opacity/gif/DTD/missing
        writeFileSync(
          join(tmp, 'assets', 'bad-dtd.svg'),
          '<!DOCTYPE svg [ <!ENTITY xxe "bad"> ]><svg xmlns="http://www.w3.org/2000/svg"></svg>'
        );
        writeFileSync(join(tmp, 'assets', 'no-ns.svg'), '<svg viewBox="0 0 10 10"></svg>');
        const badRes = validateThemeJson(
          {
            id: 'bad',
            label: 'Tokyo Night',
            mode: 'dark',
            seeds: {
              background: '#0b141080',
              card: 'not-a-hex',
              unknownSeed: '#fff',
            },
            syntax: {
              comment: '#123456',
              unknownTok: '#abcdef',
            },
            wallpapers: {
              home: { src: 'assets/bad-dtd.svg', rendering: 'nearest', opacity: 1.5 },
              chat: { src: 'assets/no-ns.svg' },
              chatColumn: { src: 'assets/anim.gif' },
            },
          },
          { targetDir: tmp, file: 'themes/bad.json' }
        );
        assert.equal(badRes.valid, false);
        assert.ok(badRes.warnings.some((w) => w.ruleId === 'THEME-LABEL-01'));
        assert.ok(badRes.warnings.filter((w) => w.ruleId === 'THEME-COLOR-01').length === 2);
        assert.ok(badRes.warnings.some((w) => w.message.includes('unknownSeed')));
        assert.ok(badRes.warnings.some((w) => w.message.includes('unknownTok')));
        assert.ok(badRes.errors.some((e) => e.message.includes('DTD internal subset')));
        assert.ok(badRes.errors.some((e) => e.message.includes('root element must be <svg')));
        assert.ok(badRes.errors.some((e) => e.message.includes('.webp image')));

        // Duplicate id + oversized > 64 KiB + > 32 files warnings/errors
        writeFileSync(join(tmp, 'themes', 'forest-copy.json'), JSON.stringify({ id: 'forest', label: 'Forest 2' }));
        writeFileSync(join(tmp, 'themes', 'huge.json'), '{"id":"huge","pad":"' + 'a'.repeat(70000) + '"}');
        const dirRes = lintPluginOrSidecar(tmp);
        assert.ok(dirRes.warnings.some((w) => w.ruleId === 'THEME-DUP-01'));
        assert.ok(dirRes.errors.some((e) => e.ruleId === 'THEME-SIZE-01' && e.file === 'themes/huge.json'));

        // M-3: SVG parser edge cases (quoted '>' in DOCTYPE DTD, comment false positive, uppercase <SVG>, spoofed attr, root '..bg.svg') + prototype label
        writeFileSync(
          join(tmp, 'assets', 'comment-ok.svg'),
          '<!-- <!DOCTYPE svg [ -->\n<svg data-gt="a>b" xmlns="http://www.w3.org/2000/svg"></svg>'
        );
        writeFileSync(
          join(tmp, 'assets', 'quoted-dtd.svg'),
          '<!DOCTYPE svg SYSTEM "a>b" [ <!ENTITY x "y"> ]><svg xmlns="http://www.w3.org/2000/svg"></svg>'
        );
        writeFileSync(join(tmp, 'assets', 'upper.svg'), '<SVG xmlns="http://www.w3.org/2000/svg"></SVG>');
        writeFileSync(
          join(tmp, 'assets', 'spoof-xmlns.svg'),
          `<svg data-x='xmlns="http://www.w3.org/2000/svg"'></svg>`
        );
        writeFileSync(join(tmp, '..bg.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>');

        const okSvgRes = validateThemeJson(
          {
            id: 'ok-svg',
            label: 'Valid Edge SVG',
            wallpapers: { home: { src: 'assets/comment-ok.svg' }, chat: { src: '..bg.svg' } },
          },
          { targetDir: tmp, file: 'themes/ok-svg.json' }
        );
        assert.equal(okSvgRes.valid, true, JSON.stringify(okSvgRes));

        const badSvgRes = validateThemeJson(
          {
            id: 'bad-svg',
            label: '__proto__',
            wallpapers: {
              home: { src: 'assets/quoted-dtd.svg' },
              chat: { src: 'assets/upper.svg' },
              chatColumn: { src: 'assets/spoof-xmlns.svg' },
            },
          },
          { targetDir: tmp, file: 'themes/bad-svg.json' }
        );
        assert.equal(badSvgRes.valid, false);
        assert.ok(badSvgRes.warnings.some((w) => w.ruleId === 'THEME-LABEL-01'));
        assert.ok(badSvgRes.errors.some((e) => e.message.includes('quoted-dtd.svg') && e.message.includes('DTD')));
        assert.ok(badSvgRes.errors.some((e) => e.message.includes('upper.svg') && e.message.includes('root element')));
        assert.ok(badSvgRes.errors.some((e) => e.message.includes('spoof-xmlns.svg') && e.message.includes('root element')));
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });

    it('2.42.0 SidecarUIView.tab_key_params & plugin.json extensions: validates charset, 64-char/8-key limits, 5 reserved host query keys, non-AUX_PANE advisory, and extensions object', () => {
      const okView = validateSidecarJson({
        command: 'node',
        args: ['server.mjs'],
        ui_config: {
          views: [
            {
              entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
              path: '/',
              tab_key_params: ['doc_id', 'view.mode', 'tab-1'],
            },
          ],
        },
      });
      assert.equal(okView.valid, true, JSON.stringify(okView));
      assert.equal(okView.errors.length, 0);
      assert.equal(okView.warnings.length, 1);
      assert.equal(okView.warnings[0].ruleId, 'SIDECAR-CLI-SKEW-01');
      assert.equal(okView.warnings[0].advisory, true);

      // Duplicate snake_case + camelCase protojson keys
      const dupProtoRes = validateSidecarJson({
        command: 'node',
        ui_config: {
          views: [
            {
              entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
              tab_key_params: ['a'],
              tabKeyParams: ['b'],
            },
          ],
        },
      });
      assert.equal(dupProtoRes.valid, false);
      assert.ok(dupProtoRes.errors.some((e) => e.message.includes('tab_key_params') && e.message.includes('tabKeyParams')));

      // Non-array or non-string entries
      const badTypeRes = validateSidecarJson({
        command: 'node',
        ui_config: { views: [{ entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE', tab_key_params: 'doc' }] },
      });
      assert.equal(badTypeRes.valid, false);

      // Reserved host keys (case-insensitive), bad charset, empty, > 64 chars
      for (const badParam of [
        'token',
        'ConversationId',
        'AUTO_OPEN',
        'urlSync',
        'initSubpath',
        '',
        '   ',
        'bad/slash',
        'bad?query',
        'a'.repeat(65),
      ]) {
        const res = validateSidecarJson({
          command: 'node',
          ui_config: {
            views: [{ entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE', tab_key_params: [badParam] }],
          },
        });
        assert.equal(res.valid, false, `expected "${badParam}" to fail validation`);
      }

      // > 8 keys, duplicates, and non-AUX_PANE entrypoint emit non-advisory SIDECAR-DRIFT-04 warnings
      const warnRes = validateSidecarJson({
        command: 'node',
        ui_config: {
          views: [
            {
              entrypoint: 'SIDECAR_UI_ENTRYPOINT_FULL_PANE',
              tabKeyParams: ['k1', 'k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8', 'k9'],
            },
          ],
        },
      });
      assert.equal(warnRes.valid, true);
      assert.ok(warnRes.warnings.some((w) => w.message.includes('duplicate parameter names')));
      assert.ok(warnRes.warnings.some((w) => w.message.includes('more than 8 parameters')));
      assert.ok(warnRes.warnings.some((w) => w.message.includes('SIDECAR_UI_ENTRYPOINT_AUX_PANE')));

      // <= 8 unique keys with duplicates only emits duplicate warning, NOT false truncation warning
      const dupNotTrunc = validateSidecarJson({
        command: 'node',
        ui_config: {
          views: [
            {
              entrypoint: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
              tab_key_params: ['a', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'],
            },
          ],
        },
      });
      assert.equal(dupNotTrunc.valid, true);
      assert.ok(dupNotTrunc.warnings.some((w) => w.message.includes('duplicate parameter names')));
      assert.equal(
        dupNotTrunc.warnings.some((w) => w.message.includes('more than 8 parameters')),
        false
      );

      // plugin.json extensions plain object vs invalid array/primitive or malformed com.google.antigravity
      const tmp = mkdtempSync(join(tmpdir(), 'kit-2420-ext-'));
      try {
        writeFileSync(
          join(tmp, 'plugin.json'),
          JSON.stringify({
            name: 'gdrive-style-plugin',
            version: '1.0.0',
            extensions: {
              'com.google.antigravity': {
                contextProviders: {
                  drive: { trigger: 'drive', command: ['${PLUGIN_ROOT}/bin/drive', 'serve'] },
                },
              },
            },
          }),
          'utf8'
        );
        const extOk = lintPluginOrSidecar(tmp, { strict: true });
        assert.equal(extOk.valid, true, JSON.stringify(extOk));

        writeFileSync(
          join(tmp, 'plugin.json'),
          JSON.stringify({ name: 'gdrive-style-plugin', version: '1.0.0', extensions: ['bad'] }),
          'utf8'
        );
        const extBad = lintPluginOrSidecar(tmp);
        assert.equal(extBad.valid, false);
        assert.ok(extBad.errors.some((e) => e.ruleId === 'PLUGIN-SCHEMA-01' && e.message.includes('"extensions"')));

        writeFileSync(
          join(tmp, 'plugin.json'),
          JSON.stringify({
            name: 'gdrive-style-plugin',
            version: '1.0.0',
            extensions: {
              'com.google.antigravity': {
                contextProviders: { drive: { command: ['${PLUGIN_ROOT}/bin/drive'] } },
                context_providers: { drive2: { command: ['${PLUGIN_ROOT}/bin/drive2'] } },
              },
            },
          }),
          'utf8'
        );
        const dualCpBad = lintPluginOrSidecar(tmp);
        assert.equal(dualCpBad.valid, false);
        assert.ok(
          dualCpBad.errors.some(
            (e) => e.ruleId === 'PLUGIN-SCHEMA-01' && e.message.includes('context_providers')
          )
        );
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
    });
  });
});
