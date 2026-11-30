export default {
  id: 'sdk-skill-router',
  route: '/sdk/skill-router/',
  section: 'Backend & Plugin SDK',
  title: 'Skill Manifest Router (`./skill-router`)',
  description:
    'Parses `SKILL.md` frontmatter (`parseSimpleYaml`), indexes a `skills/` directory (`compileSkillManifestIndex`), and picks which skills to inject for a hook turn (`routeSkillsForTurn`).',
  subpaths: ['./skill-router'],
  coveredExports: {
    './skill-router': [
      'parseSimpleYaml',
      'compileSkillManifestIndex',
      'routeSkillsForTurn',
      'routeSkills',
      'scorePromptSignals',
      'splitBashCommands',
      'globToRegExp',
      'globToRegex',
      'isSafeRegexPattern',
    ],
  },
  sections: [
    {
      id: 'routing-skills-by-turn-signals',
      heading: 'Scoring Prompt, File & Bash Signals Against `skills/`',
      blocks: [
        {
          type: 'code',
          lang: 'js',
          label: 'hooks/route-skills.mjs',
          code: `import { join } from 'node:path';
import { compileSkillManifestIndex, routeSkillsForTurn } from 'antigravity-sidecar-kit/skill-router';
import { readHookEnvelope, writeHookResult, createHookSessionStore } from 'antigravity-sidecar-kit/hooks';

const env = await readHookEnvelope();
const index = compileSkillManifestIndex(join(env.pluginRoot, 'skills'));
const result = routeSkillsForTurn({
  index,
  prompt: env.prompt,
  toolInput: env.toolInput,
  hookEvent: env.hookEvent,
  sessionStore: createHookSessionStore('my-plugin', env.sessionId),
});

await writeHookResult(
  { additionalContext: result.additionalContext },
  { hookEvent: env.hookEvent, platform: env.platform }
);`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'skill-router-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/skill-router`)',
      columns: ['Symbol', 'Signature', 'Description'],
      rows: [
        ['parseSimpleYaml', 'parseSimpleYaml(frontmatterText) -> object', 'Parses YAML frontmatter text (without the `---` fences): mappings, `- ` sequences, inline `[a, b]` arrays, `|` and `>` block scalars, `#` comments, quoted strings and numbers. `true` / `false` / `null` are returned as strings, and `__proto__` / `constructor` / `prototype` keys are dropped.'],
        ['compileSkillManifestIndex', 'compileSkillManifestIndex(skillsDir: string) -> SkillEntry[]', 'Reads `<skillsDir>/<name>/SKILL.md` (one level deep, no symlinks, at most 256 KiB each), parses frontmatter (top-level or under `metadata:`) into `{ name, description, summary, priority, chainTo, pathPatterns, bashPatterns, importPatterns, promptSignals, body, byteLength, filePath }` (`priority` default 5), and returns entries sorted by priority descending. Returns `[]` if the directory is missing.'],
        ['routeSkillsForTurn', 'routeSkillsForTurn({ index, prompt?, filePath?, fileContent?, bashCommand?, toolInput?, sessionStore?, maxSkills? = 3, maxBytes? = 18000, includeWrapperBytes?, anchorSkills?, hookEvent? }) -> { injectedSkills, matchedSkills, droppedByCap, droppedByBudget, totalBytes, additionalContext }', 'Scores each entry (`promptSignals`, +5 path glob, +5 import, +5 bash regex), adds `chainTo` companions, orders by anchor, priority and score, skips names already claimed in `sessionStore`, and injects up to `maxSkills` within `maxBytes`. `additionalContext` is the injected `SKILL.md` bodies wrapped in `<skill_content>`, ready for `writeHookResult`.'],
        ['routeSkills', 'routeSkills(opts) -> RouteResult', 'Alias for `routeSkillsForTurn`.'],
        ['scorePromptSignals', 'scorePromptSignals(promptText, { phrases?, allOf?, anyOf?, noneOf?, minScore? = 6 }?) -> { score, matched }', 'Case-insensitive scoring: +6 per matched phrase, +4 per `allOf` group whose terms all appear, +1 per `anyOf` term (max +2). Any `noneOf` hit returns score `-Infinity` (single-word `noneOf` terms match whole words via `\\b...\\b`; multi-word `noneOf` terms and other signals match substrings). `matched` is `score >= minScore`.'],
        ['splitBashCommands', 'splitBashCommands(commandLine) -> string[]', 'Splits on `&&`, `||`, `;` and `|` outside quotes, and strips leading `VAR=value` assignments from each command. A single `&` is not a separator.'],
        ['globToRegExp', 'globToRegExp(glob) -> RegExp', 'Anchored `RegExp` for forward-slash paths: `*` (within a segment), `**` (across segments), `?`, and `{a,b}` alternation. Backslashes are normalized to `/`.'],
        ['globToRegex', 'globToRegex(glob) -> RegExp', 'Alias for `globToRegExp`.'],
        ['isSafeRegexPattern', 'isSafeRegexPattern(pattern) -> boolean', 'Returns false for empty patterns, patterns longer than 256 characters, and quantified groups that contain a quantifier or an alternation (e.g. `(a+)+`, `(a|b)*`). Backreferences are not checked. Patterns that fail are skipped by `routeSkillsForTurn`.'],
      ],
    },
  ],
};
