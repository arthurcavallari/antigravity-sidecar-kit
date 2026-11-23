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
const store = createHookSessionStore('agy-code-guard', env.sessionId);
const session = store.readState({ turns: 0 });

store.writeState({ turns: (session.turns || 0) + 1 });
await writeHookResult({ decision: 'allow', additionalContext: 'Verified by guard.' }, { hookEvent: env.hookEvent });`,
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
        ['readHookEnvelope', 'readHookEnvelope({ stream?, maxBytes?, env?, strict? }?) -> Promise<HookEnvelope>', 'Reads stdin to EOF (with byte ceiling) and normalizes the JSON hook payload across Antigravity and ported plugin schemas.'],
        ['normalizeHookEnvelope', 'normalizeHookEnvelope(rawObj, env?) -> HookEnvelope', 'Normalizes `hookEvent`, `sessionId`, `toolName`, `toolInput`, `prompt`, and `workspaceRoot` fields on a parsed hook object.'],
        ['formatHookResult', 'formatHookResult(resultObj, opts?) -> string', 'Serializes `{ decision, reason?, additionalContext?, updatedInput? }` into the canonical JSON stdout contract.'],
        ['writeHookResult', 'writeHookResult(resultObj, { stream?, platform?, hookEvent? }?) -> Promise<void>', 'Writes `formatHookResult(resultObj, opts)` to `stream` (`process.stdout` by default).'],
        ['createHookSessionStore', 'createHookSessionStore(namespace, sessionId, { baseDir? }?) -> Store', 'Atomic per-session JSON state store (`readState`, `writeState`, `claimKey`, `hasKey`, `listKeys`, `claimSkill`, `hasSkill`, `listSkills`, `clear`).'],
        ['createAtomicSessionStore', 'createAtomicSessionStore(namespace, sessionId, opts?) -> Store', 'Alias for `createHookSessionStore`.'],
      ],
    },
  ],
};
