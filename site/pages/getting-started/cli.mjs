export default {
  id: 'cli-reference',
  route: '/getting-started/cli/',
  section: 'Getting Started',
  title: 'CLI Reference',
  description:
    'Complete command-line reference for `npx antigravity-sidecar-kit`, `create-agy`, `create-antigravity-sidecar`, `agy-sidecar-kit`, and `agy-kit`.',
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
          text: 'Outside an installed project, invoke `npx antigravity-sidecar-kit <subcommand>` or `npx create-agy`. Inside a project where `antigravity-sidecar-kit` is installed, `agy-kit` and `agy-sidecar-kit` are available in `node_modules/.bin` and `npm run` scripts.',
        },
        {
          type: 'code',
          lang: 'bash',
          label: 'All 5 CLI Subcommands',
          code: `npx antigravity-sidecar-kit init <name> [--archetype <sidecar-ui|sidecar-mcp|plugin|plugin-sidecar>]
npx antigravity-sidecar-kit lint [--fix] [--json] [--strict] [--dir <dir>] [dir]
npx antigravity-sidecar-kit build-plugin [--dir <dir>] [--out <out-dir>] [--no-tar] [--no-agy-validate] [--json]
npx antigravity-sidecar-kit pack-smoke [--dir <dir>] [--json] [dir]
npx antigravity-sidecar-kit registry-entry [--dir <dir>] [--sha256 <hex>] [--write <registry.json>] [--pr] [--json]`,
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
          '--archetype, --components, --entrypoint, --hide-title-bar, -d/--dir, --pkg-name, --title, --description, --author, --github, --no-ci, -y/--yes, -f/--force',
          '0 / 1 / 130',
          'Scaffolds a sidecar or plugin project interactively (TTY arrow-key selector) or headlessly (`-y`).',
        ],
        [
          'lint',
          '--fix, --json, --strict, --dir <dir>',
          '0 (valid) / 1 (errors)',
          'Validates `sidecar.json`, `hub-manifest.json`, `plugin.json`, `mcp_config.json`, `hooks.json`, skills, rules, and sandbox overlap rules.',
        ],
        [
          'build-plugin',
          '--dir, --out, --no-tar, --no-agy-validate, --json',
          '0 / 1',
          'Assembles `dist/plugin/<name>`, bundles `antigravity-sidecar-kit` when sidecars exist, runs strict lint + `agy plugin validate --strict` (`>= 1.5.13`), and emits `.tgz` + `.sha256`.',
        ],
        [
          'pack-smoke',
          '--dir, --json',
          '0 / 1',
          'Runs an isolated offline tarball smoke test (`npm pack` + temp `HOME` `setup.mjs` for sidecars; `.tgz` extraction + SHA-256 + strict lint for plugins) without touching `~/.gemini/config`.',
        ],
        [
          'registry-entry',
          '--dir, --sha256, --write <file>, --pr, --hangar-repo <owner/repo>, --no-agy-validate, --json',
          '0 / 1',
          'Infers Hangar `capabilityTier` (`TIER_1_TELEMETRY`..`TIER_3_AGENT_CONTROL`), validates/upserts a `registry.json` entry, and optionally opens an automated GitHub PR via `gh`.',
        ],
      ],
    },
  ],
};
