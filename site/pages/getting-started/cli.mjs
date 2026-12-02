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
          text: 'Outside an installed project, invoke `npx antigravity-sidecar-kit <subcommand>` or `npx create-agy`. Inside a project where `antigravity-sidecar-kit` is installed, `agy-kit` and `agy-sidecar-kit` are available in `node_modules/.bin` and `npm run` scripts. `init` is the default subcommand: `npx antigravity-sidecar-kit my-panel` is the same as `npx antigravity-sidecar-kit init my-panel`. With `npm create agy`, put `--` before flags.',
        },
        {
          type: 'callout',
          variant: 'info',
          title: 'No programmatic API on the cli subpath',
          text: '`antigravity-sidecar-kit/cli` runs the CLI when imported (the `create-*` wrappers use it). For programmatic use, import `scaffoldProject`, `buildPluginProject`, `runPackSmoke` and `buildRegistryEntry` from `antigravity-sidecar-kit/scaffolder`.',
        },
        {
          type: 'code',
          lang: 'bash',
          label: 'All 5 CLI Subcommands',
          code: `npx antigravity-sidecar-kit [init] [<name>] [-a, --archetype <sidecar-ui|sidecar-mcp|plugin|plugin-sidecar>] [-d, --dir <path>] [--pkg-name <name>] [--title <title>] [--description <text>] [--entrypoint <aux_pane|sidebar|full_pane>] [--hide-title-bar] [--components <skills,mcp,rules,hooks,agents>] [--author <name>] [--github <owner>] [--no-ci] [-y, --yes] [-f, --force]
npx antigravity-sidecar-kit lint [--fix] [--json] [--strict] [--dir <dir>] [dir]
npx antigravity-sidecar-kit build-plugin [--dir <dir>] [--out <out-dir>] [--no-tar] [--no-agy-validate] [--json] [dir]
npx antigravity-sidecar-kit pack-smoke [--dir <dir>] [--json] [dir]
npx antigravity-sidecar-kit registry-entry [--dir <dir>] [--sha256 <64-hex>] [--write <registry.json>] [--pr] [--hangar-repo <owner/repo>] [--no-agy-validate] [--json] [dir]
npx antigravity-sidecar-kit --help | --version`,
        },
        {
          type: 'p',
          text: 'Other accepted spellings: `--name <name>` (same as the positional name), `--out-dir` (alias of `--out`), `--ci` (undoes `--no-ci`), `-h` / `--help`, and `-v` / `--version` (only as the sole argument). A single bare `--` passthrough separator is stripped automatically so `npx create-agy my-panel -- -a plugin -y` works identically to `npm create agy my-panel -- -a plugin -y`.',
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'subcommands-table',
      heading: 'Subcommands & Flags',
      columns: ['Subcommand', 'Key Flags', 'Exit Code', 'Behavior'],
      rows: [
        [
          'init',
          '-a/--archetype, --components, --entrypoint, --hide-title-bar, -d/--dir, --pkg-name, --title, --description, --author, --github, --no-ci, -y/--yes, -f/--force',
          '0 / 1 / 130',
          'Scaffolds a project into `./<folder>` (or `--dir`). Prompts for any value not passed as a flag when stdin and stdout are TTYs. Otherwise (or with `-y`) it requires `<name>` and defaults to `sidecar-ui`, `aux_pane`, components `skills,mcp`, and author from `git config user.name`. Refuses any directory that already contains `package.json`, manifests, or target scaffold files unless `-f`. Runs `lint --strict` on the output and fails if it does not pass. Exit 130 when a prompt is cancelled (Ctrl+C, Esc, EOF).',
        ],
        [
          'lint',
          '--fix, --json, --strict, --dir <dir>, [dir]',
          '0 / 1',
          'Validates `sidecar.json`, `hub-manifest.json`, `plugin.json`, `mcp_config.json`, `hooks.json`, `skills/*/SKILL.md` frontmatter, `rules/`, and sandbox paths that overlap `~/.gemini`. Exits 1 on errors, bad arguments, missing/empty directories, or (with `--strict`) warnings. When root `plugin.json` is absent and `package.json` exists, also lints `package.json#agyPlugin.pluginDir` (default `plugin/`, even when root `sidecar.json` is present). `--fix` rewrites fixable manifest, MCP, hooks and rules issues in place and reports `fixedCount`.',
        ],
        [
          'build-plugin',
          '--dir, --out, --no-tar, --no-agy-validate, --json, [dir]',
          '0 / 1',
          'Copies `agyPlugin.pluginDir` (default `plugin/`) plus `agyPlugin.copy` entries to `<agyPlugin.outDir or dist/plugin>/<plugin-name>/`. Sets the built `plugin.json#version` from `package.json#version`. Copies `antigravity-sidecar-kit` into `node_modules/` when `agyPlugin.bundleKit` is `true` (or unset and `plugin/sidecars/` exists). Runs `lint --strict`, then `agy plugin validate --strict` if `agy` ≥ 1.5.13 is found (skipped otherwise; `--no-agy-validate` always skips). Writes `<name>-plugin-<version>.tgz` and `.tgz.sha256` unless `--no-tar`.',
        ],
        [
          'pack-smoke',
          '--dir, --json, [dir]',
          '0 / 1',
          'In a temp directory with a fake `HOME`: if `package.json` is not `private`, runs `npm pack`, installs the tarball, checks for `bin` shims and the absence of `test/`, `.github/`, `docs/` and `dist/`, then runs `setup.mjs --skip-tests` and `--uninstall` (if present). If a plugin is present, runs `build-plugin` and verifies the SHA-256 file, the extracted `plugin.json` version, the bundled kit, and strict lint. Does not touch `~/.gemini`. Needs no registry access when the only runtime dependency is `antigravity-sidecar-kit`.',
        ],
        [
          'registry-entry',
          '--dir, --sha256, --write <file>, --pr, --hangar-repo <owner/repo>, --no-agy-validate, --json, [dir]',
          '0 / 1',
          'Builds a Hangar `registry.json` entry and infers its `capabilityTier` (`TIER_1_TELEMETRY` to `TIER_3_AGENT_CONTROL`). Requires `package.json#repository` (set by `init --github <owner>`). Prints the entry to stdout. With `--write <file>`, upserts it into that file (creating the file if missing). For plugins, reads the SHA-256 from `dist/plugin/<name>-plugin-<version>.tgz.sha256`, or runs `build-plugin` if no archive exists; `--sha256` overrides this and is plugin-only. With `--pr`, opens a pull request against Hangar via `gh`: requires an authenticated `gh`, forks `--hangar-repo` (default `arthurcavallari/antigravity-hangar`), and pushes `registry/<id>-<version>`.',
        ],
      ],
    },
  ],
};
