export default {
  id: 'cli-reference',
  route: '/getting-started/cli/',
  section: 'Getting Started',
  title: 'CLI Reference',
  description:
    'Look up the commands and flags of the `antigravity-sidecar-kit` CLI, also installed as `agy-kit`, `agy-sidecar-kit`, `create-agy` and `create-antigravity-sidecar`.',
  subpaths: ['./cli'],
  sections: [
    {
      id: 'binaries-and-shims',
      heading: 'Binaries & Invocation',
      blocks: [
        {
          type: 'callout',
          variant: 'info',
          title: 'Standalone npx vs Local package.json Scripts',
          text: 'Outside an installed project, invoke `npx antigravity-sidecar-kit <subcommand>` or `npm create agy`. Inside a project with `antigravity-sidecar-kit` installed, `agy-kit` and `agy-sidecar-kit` are in `node_modules/.bin`.',
        },
        {
          type: 'callout',
          variant: 'warn',
          title: 'No Programmatic Exports on ./cli',
          text: '`antigravity-sidecar-kit/cli` executes the CLI on import. For programmatic APIs, import `scaffoldProject`, `buildPluginProject`, `runPackSmoke`, and `buildRegistryEntry` from `antigravity-sidecar-kit/scaffolder`.',
        },
        {
          type: 'code-tabs',
          label: 'CLI invocation style',
          syncKey: 'cli-runner',
          tabs: [
            {
              label: 'npx (any directory)',
              syncId: 'npx',
              lang: 'bash',
              code: `npx antigravity-sidecar-kit [init] [<name>] \\
  [-a, --archetype <sidecar-ui|sidecar-mcp|plugin|plugin-sidecar>] \\
  [-d, --dir <path>] [--pkg-name <name>] [--title <title>] \\
  [--description <text>] [--entrypoint <aux_pane|sidebar|full_pane>] \\
  [--hide-title-bar] [--components <skills,mcp,rules,hooks,agents>] \\
  [--author <name>] [--github <owner>] [--no-ci] [-y, --yes] [-f, --force]

npx antigravity-sidecar-kit lint [--fix] [--json] [--strict] [--dir <dir>] [dir]
npx antigravity-sidecar-kit build-plugin [--dir <dir>] [--out <dir>] \\
  [--no-tar] [--no-agy-validate] [--json] [dir]
npx antigravity-sidecar-kit pack-smoke [--dir <dir>] [--no-agy-validate] [--json] [dir]
npx antigravity-sidecar-kit registry-entry [--dir <dir>] [--sha256 <64-hex>] \\
  [--write <registry.json>] [--pr] [--hangar-repo <owner/repo>] [--json] [dir]`,
            },
            {
              label: 'Local agy-kit (installed)',
              syncId: 'local',
              lang: 'bash',
              code: `npx agy-kit lint --strict
npx agy-kit build-plugin
npx agy-kit pack-smoke
npx agy-kit registry-entry --json`,
            },
          ],
        },
        {
          type: 'p',
          text: 'Aliases: `--name <name>` (positional `<name>`), `--out-dir` (`--out`), `--ci` (undoes `--no-ci`), `-h` / `--help`, and `-v` / `--version`. A leading `--` separator is unwrapped automatically so `npm create agy my-panel -- -a plugin -y` works out of the box.',
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'subcommands-table',
      heading: 'Subcommands & Exit Codes',
      columns: ['Subcommand', 'Key Flags', 'Exit Code', 'Behavior'],
      rows: [
        [
          'init',
          '-a, -d, --entrypoint, --components, --github, -y, -f',
          '0 / 1 / 130',
          'Scaffolds a project into `./<folder>` (or `--dir`). Prompts interactively on TTYs unless `-y` is passed; refuses non-empty target files unless `-f`; runs `lint --strict` on the staged output before writing. Exit `130` when a prompt is cancelled.',
        ],
        [
          'lint',
          '--fix, --json, --strict, --dir <dir>',
          '0 / 1',
          'Validates `sidecar.json`, `hub-manifest.json`, `plugin.json`, `mcp_config.json`, `hooks.json`, `themes/*.json` (JSONC), `skills/*/SKILL.md`, `rules/`, and `~/.gemini` path containment. `--fix` rewrites fixable manifest/frontmatter issues in place.',
        ],
        [
          'build-plugin',
          '--dir, --out, --no-tar, --no-agy-validate, --json',
          '0 / 1',
          'Copies `agyPlugin.pluginDir` (`plugin/`) to `dist/plugin/<plugin-name>/`, syncs `plugin.json#version`, bundles `antigravity-sidecar-kit` when needed, runs `lint --strict` plus `agy plugin validate --strict` (automatically skipped when `agy` is older than the manifest schema floor: `1.5.13` baseline, `1.5.27` for 2.39/2.41.3 sidecar fields, `1.5.28` for 2.42.0 `tab_key_params`), and emits `.tgz` + `.tgz.sha256`.',
        ],
        [
          'pack-smoke',
          '--dir, --no-agy-validate, --json, [dir]',
          '0 / 1',
          'Packs npm and/or plugin `.tgz` archives into an isolated temp directory with a sandboxed `HOME`, verifying bin shims, excluded dev folders (`test/`, `dist/`), `setup.mjs`, SHA-256 digests, and strict lint without touching `~/.gemini`.',
        ],
        [
          'registry-entry',
          '--dir, --sha256, --write <file>, --pr, --json',
          '0 / 1',
          'Generates a Hangar `registry.json` entry with inferred `capabilityTier` (`TIER_1_TELEMETRY`..`TIER_3_AGENT_CONTROL`). `--write` upserts into a local registry file; `--pr` forks and opens an idempotent pull request via `gh`.',
        ],
      ],
    },
    {
      id: 'init-flags-table',
      heading: '`init` / `create-agy` Options',
      columns: ['Flag', 'Values / Default', 'Purpose'],
      rows: [
        ['-a, --archetype', 'sidecar-ui (default) | sidecar-mcp | plugin | plugin-sidecar', 'Selects project archetype'],
        ['--entrypoint', 'aux_pane (default) | sidebar | full_pane', 'Sets `sidecar.json` webview mount location'],
        ['--hide-title-bar', 'boolean (false)', 'Sets `SIDECAR_UI_TITLE_BAR_STYLE_HIDDEN` on view'],
        ['--components', 'skills,mcp (default); skills,mcp,rules,hooks,agents', 'Selects native plugin surfaces'],
        ['-d, --dir / --pkg-name', 'path / npm package name', 'Overrides output folder or `package.json#name`'],
        ['--title / --description', 'string', 'Sets human-readable display title and summary'],
        ['--author / --github', 'git user.name / GitHub owner', 'Populates `author` and `repository` metadata'],
        ['--no-ci / -y / -f', 'booleans', 'Skips GitHub workflows (`--no-ci`), prompts (`-y`), or overwrite guard (`-f`)'],
      ],
    },
  ],
};
