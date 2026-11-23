export default {
  id: 'sdk-hooks',
  route: '/sdk/hooks/',
  section: 'Backend & Plugin SDK',
  title: 'Plugin Lifecycle Hooks (`./hooks`)',
  description:
    'Antigravity `hooks.json` stdin JSON envelope parser (`readHookEnvelope`), decision formatter (`writeHookResult`), and atomic per-session state store (`createHookSessionStore`).',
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
          code: `import { readHookEnvelope, writeHookResult, createHookSessionStore } from 'antigravity-sidecar-kit/hooks';

const env = await readHookEnvelope();
const store = createHookSessionStore({ pluginId: 'agy-code-guard' });
const session = store.read(env.conversationId);

store.update(env.conversationId, { turns: (session.turns || 0) + 1 });
writeHookResult({ decision: 'allow', additionalContext: 'Verified by guard.' });`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'hooks-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/hooks`)',
      columns: ['Symbol', 'Signature', 'Description'],
      rows: [
        ['readHookEnvelope', 'readHookEnvelope(stream = process.stdin, opts?) -> Promise<HookEnvelope>', 'Reads stdin to EOF (with byte ceiling) and normalizes the JSON hook payload across Antigravity and ported plugin schemas.'],
        ['normalizeHookEnvelope', 'normalizeHookEnvelope(rawObj) -> HookEnvelope', 'Normalizes `event`, `conversationId`, `toolName`, `toolInput`, `prompt`, and `workspace` fields on a parsed hook object.'],
        ['formatHookResult', 'formatHookResult(resultObj) -> string', 'Serializes `{ decision, reason?, additionalContext?, updatedInput? }` into the canonical JSON stdout contract.'],
        ['writeHookResult', 'writeHookResult(resultObj, outStream = process.stdout) -> void', 'Writes `formatHookResult(resultObj)` plus trailing newline to `outStream`.'],
        ['createHookSessionStore', 'createHookSessionStore({ pluginId, rootDir?, ttlMs? }) -> Store', 'Atomic per-conversation JSON state store (`read`, `write`, `update`, `clear`, `prune`) safe under concurrent hook invocations.'],
        ['createAtomicSessionStore', 'createAtomicSessionStore(opts) -> Store', 'Alias for `createHookSessionStore`.'],
      ],
    },
  ],
};
