export default {
  id: 'sdk-skill-router',
  route: '/sdk/skill-router/',
  section: 'Backend & Plugin SDK',
  title: 'Skill Manifest Router (`./skill-router`)',
  description:
    'Zero-dependency `SKILL.md` YAML frontmatter parser (`parseSimpleYaml`), index compiler (`compileSkillManifestIndex`), ReDoS-safe pattern guard (`isSafeRegexPattern`), and multi-signal turn scorer (`routeSkillsForTurn`).',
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
          code: `import { compileSkillManifestIndex, routeSkillsForTurn } from 'antigravity-sidecar-kit/skill-router';

const index = compileSkillManifestIndex('./plugin/skills');
const result = routeSkillsForTurn({
  index,
  prompt: 'Optimize Largest Contentful Paint on the checkout page',
  filePath: 'src/pages/checkout.tsx',
  bashCommand: 'npm run build',
});`,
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
        ['parseSimpleYaml', 'parseSimpleYaml(yamlText) -> object', 'Parses `SKILL.md` YAML frontmatter (scalars, folded `>` / `|` blocks, lists, and nested maps) with zero external packages.'],
        ['compileSkillManifestIndex', 'compileSkillManifestIndex(skillsDirOrList) -> SkillIndex', 'Scans `SKILL.md` files and compiles keyword, ReDoS-checked regex, file-glob, and CLI-command trigger tables.'],
        ['routeSkillsForTurn', 'routeSkillsForTurn({ index, prompt?, filePath?, fileContent?, bashCommand?, toolInput?, sessionStore?, maxSkills?, maxBytes? }) -> RouteResult', 'Scores turn signals against `index` and returns `{ injectedSkills, matchedSkills, ... }` within budget limits.'],
        ['routeSkills', 'routeSkills(opts) -> RouteResult', 'Alias for `routeSkillsForTurn`.'],
        ['scorePromptSignals', 'scorePromptSignals(promptText, promptSignals?) -> { score, matched }', 'Computes deterministic weighted keyword/intent/regex signal score against `promptText`.'],
        ['splitBashCommands', 'splitBashCommands(commandLine) -> string[]', 'Splits compound shell pipelines (`&&`, `||`, `;`, `|`) while respecting single/double quotes so per-command triggers match accurately.'],
        ['globToRegExp', 'globToRegExp(globPattern) -> RegExp', 'Compiles `*`, `**`, and `?` path globs into linear-time regular expressions.'],
        ['globToRegex', 'globToRegex(globPattern) -> RegExp', 'Alias for `globToRegExp`.'],
        ['isSafeRegexPattern', 'isSafeRegexPattern(pattern) -> boolean', 'Rejects nested quantifiers, backreferences, and excessive length patterns that could cause catastrophic regex backtracking.'],
      ],
    },
  ],
};
