export default {
  id: 'sdk-hooks',
  route: '/sdk/hooks/',
  section: 'Plugin & Tooling SDK',
  title: 'Plugin Lifecycle Hooks (`./hooks`)',
  description:
    'Reads the `hooks.json` stdin payload (`readHookEnvelope`), writes the hook result to stdout (`writeHookResult`), and keeps per-session state (`createHookSessionStore`).',
  subpaths: ['./hooks'],
  coveredExports: {
    './hooks': [
      'readHookEnvelope',
      'normalizeHookEnvelope',
      'formatHookResult',
      'writeHookResult',
      'createHookSessionStore',
      'createAtomicSessionStore',
    ],
  },
  sections: [
    {
      id: 'authoring-plugin-hooks',
      heading: 'Implementing a PreToolUse / UserPromptSubmit Hook',
      blocks: [
        {
          type: 'code',
          lang: 'js',
          label: 'hooks/guard.mjs',
          code: `import {
  readHookEnvelope,
  writeHookResult,
  createHookSessionStore,
} from 'antigravity-sidecar-kit/hooks';

const env = await readHookEnvelope();
const store = createHookSessionStore('agy-code-guard', env.sessionId);
const session = store.readState({ turns: 0 });

store.writeState({ turns: (session.turns || 0) + 1 });
// Pass platform: 'antigravity' (or omit platform) in Antigravity-only hooks
await writeHookResult(
  { additionalContext: 'Verified by guard.' },
  { hookEvent: env.hookEvent, platform: env.platform }
);`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'hook-envelope-table',
      heading: 'HookEnvelope Fields',
      columns: ['Field', 'Type', 'Description'],
      rows: [
        ['raw', 'object', 'The parsed stdin JSON, unmodified.'],
        ['platform', '"antigravity" | "claude" | "cursor" | "gemini"', 'Detected host: `"antigravity"` when `toolCall`, `invocationNum`, `trajectoryId`, `hookEventName`, `conversationId`, `executionNum`, `terminationReason`, or `workspacePaths` is present; `"cursor"` on `cursor_version`, `conversation_id`, `beforeSubmitPrompt`, or `workspace_roots`; `"gemini"` on `BeforeAgent` / `BeforeTool` / `AfterTool`; defaults to `"claude"` otherwise.'],
        ['hookEvent', 'string', 'Canonical event name. Aliases map as `beforeSubmitPrompt` / `BeforeAgent` -> `UserPromptSubmit`, `preToolUse` / `BeforeTool` / `PreTool` -> `PreToolUse`, `postToolUse` / `AfterTool` / `PostTool` -> `PostToolUse`, `sessionStart` -> `SessionStart`, `stop` / `AfterAgent` -> `Stop`. Defaults to `PreToolUse` when the payload has no event.'],
        ['sessionId', 'string | null', 'Host session ID.'],
        ['toolName, mcpServerName, mcpToolName', 'string | null', '`toolName` (`string`, `""` when absent), plus the MCP server and tool names (`string | null`) when the call targets an MCP tool.'],
        ['toolInput, toolResponse', 'object | unknown | null', '`toolInput` (`object`), and `toolResponse` (`unknown | null`, `null` unless `PostToolUse` provides a result).'],
        ['prompt', 'string', 'User prompt text on `UserPromptSubmit`.'],
        ['workspaceRoot, pluginRoot', 'string', 'Workspace directory and plugin directory resolved from the payload or host environment variables.'],
        ['invocationNum, initialNumSteps, continuationActive', 'number | boolean | null', 'Antigravity 2.39+ turn counters and continuation flag (`invocationNum` / `invocation_num`, `initialNumSteps` / `initial_num_steps`, `continuationActive` / `continuation_active`; `null` when absent).'],
      ],
    },
    {
      id: 'hooks-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/hooks`)',
      columns: ['Symbol', 'Signature', 'Description'],
      rows: [
        ['readHookEnvelope', 'readHookEnvelope({ stream?, maxBytes? = 10485760, env?, strict? = false }?) -> Promise<HookEnvelope>', 'Reads stdin to EOF, throws if the payload exceeds `maxBytes`, and normalizes the JSON across Antigravity and ported plugin schemas. Invalid JSON becomes `{}` unless `strict` is true.'],
        ['normalizeHookEnvelope', 'normalizeHookEnvelope(rawObj, env?) -> HookEnvelope', 'Normalizes `platform`, `hookEvent`, `sessionId`, `toolName`, `mcpServerName`, `mcpToolName`, `toolInput`, `toolResponse`, `prompt`, `workspaceRoot`, `pluginRoot`, `invocationNum`, `initialNumSteps`, and `continuationActive`. Payloads without Antigravity/Cursor/Gemini markers default `platform` to `"claude"`, so Antigravity-only hooks tested with synthetic JSON should pass `platform: "antigravity"` (or omit `platform`) in `writeHookResult`.'],
        ['formatHookResult', 'formatHookResult(result, { platform? = "antigravity", hookEvent? = "PreToolUse" }?) -> string', 'Accepts `{ decision?, reason?, additionalContext?, updatedInput?, overwriteResult?, permissionOverrides?, injectSteps?, terminationBehavior?, systemMessage?, envFileVars? }`. Returns `""` for an empty Antigravity `PreToolUse` result (no opinion) and `"{}"` for other empty results. For Antigravity it emits `{ overwriteResult }` on `PostToolUse` (including `""` to blank tool output), maps `updatedInput` to `overwrite` and `permissionOverrides` on `PreToolUse`, maps `additionalContext` / `injectSteps` on `SessionStart`, maps `additionalContext` / `injectSteps` and `terminationBehavior` on `UserPromptSubmit` / `PreInvocation` / `PostInvocation`, and emits `{ decision?, reason? }` on `Stop`. For Cursor it maps `permission` and top-level `additional_context`; for Claude, Cursor and Gemini it also emits `hookSpecificOutput.permissionDecision` (`"force_ask"` becomes `"ask"`) and maps `PostToolUse` `overwriteResult` to `hookSpecificOutput.updatedMCPToolOutput`.'],
        ['writeHookResult', 'writeHookResult(result, { stream?, platform? = "antigravity", hookEvent? = "PreToolUse" }?) -> Promise<void>', 'Writes `formatHookResult(result, { platform, hookEvent })` to `stream` (`process.stdout` by default). Does not read the platform from the envelope, so pass `env.platform` for non-Antigravity hosts.'],
        ['createHookSessionStore', 'createHookSessionStore(namespace, sessionId, { baseDir? }?) -> SessionStore', 'Per-session store (`{ dir, seenDir, statePath, claimKey, hasKey, listKeys, claimSkill, hasSkill, listSkills, clear, readState, writeState }`) under `<baseDir || os.tmpdir()>/agy-hook-state/<namespace>/<sessionId>`. `claimKey(key)` is atomic across processes.'],
        ['createAtomicSessionStore', 'createAtomicSessionStore(namespace, sessionId, opts?) -> Store', 'Alias for `createHookSessionStore`.'],
      ],
    },
  ],
};
