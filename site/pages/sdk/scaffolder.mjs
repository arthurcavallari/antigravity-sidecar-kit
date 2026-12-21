export default {
  id: 'sdk-scaffolder',
  route: '/sdk/scaffolder/',
  section: 'Plugin & Tooling SDK',
  title: 'Archetype Scaffolder & Packaging (`./scaffolder`)',
  description:
    'Generates sidecar and plugin projects (`scaffoldProject`), builds plugin `.tgz` bundles (`buildPluginProject`), smoke-tests packaging (`runPackSmoke`), and creates Hangar `registry.json` entries and PRs.',
  subpaths: ['./scaffolder'],
  coveredExports: {
    './scaffolder': [
      'ARCHETYPES',
      'PLUGIN_COMPONENTS',
      'scaffoldProject',
      'scaffoldSidecarProject',
      'resolveProjectNames',
      'sanitizeSidecarName',
      'normalizeEntrypoint',
      'generateHubManifest',
      'buildServerMjs',
      'buildSidecarGitHooks',
      'buildIndexHtml',
      'buildStylesCss',
      'buildPluginProject',
      'runPackSmoke',
      'inferPluginTier',
      'buildRegistryEntry',
      'validateRegistryEntry',
      'upsertRegistryFile',
      'openRegistryPr',
      'resolveAgyExecutable',
      'compareSemver',
      'spawnAgyIsolated',
    ],
  },
  sections: [
    {
      id: 'programmatic-scaffold-and-build',
      heading: 'Scaffolding, Building Plugin Tarballs & Hangar Registry Entries',
      blocks: [
        {
          type: 'p',
          text: 'Archetypes: `sidecar-ui` (standalone sidecar with an Auxiliary Pane web UI), `sidecar-mcp` (standalone sidecar exposing MCP tools over stdio), `plugin` (native plugin: skills, MCP, rules, hooks, agents), `plugin-sidecar` (native plugin that ships a sidecar under `plugin/sidecars/`). Hangar is the Antigravity package registry. Its `registry.json` lists packages, each with a `capabilityTier`: `TIER_1_TELEMETRY` (read-only), `TIER_2_LOCAL_TOOLING` (local hooks, MCP servers or processes), `TIER_3_AGENT_CONTROL` (can steer the agent).',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'release-pipeline.mjs',
          code: `import {
  scaffoldProject,
  buildPluginProject,
  runPackSmoke,
  buildRegistryEntry,
} from 'antigravity-sidecar-kit/scaffolder';

const { outDir } = scaffoldProject({
  name: 'code-guard',
  archetype: 'plugin',
  components: ['skills', 'mcp', 'hooks'],
  github: 'octocat',
});

const built = buildPluginProject({ repoRoot: outDir });
await runPackSmoke({ repoRoot: outDir });
const entry = buildRegistryEntry({ repoRoot: outDir, sha256: built.sha256 });`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'scaffolder-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/scaffolder`)',
      columns: ['Symbol', 'Signature / Type', 'Description'],
      rows: [
        ['ARCHETYPES', 'readonly string[]', 'Frozen tuple `["sidecar-ui", "sidecar-mcp", "plugin", "plugin-sidecar"]`.'],
        ['PLUGIN_COMPONENTS', 'readonly string[]', 'Frozen tuple `["skills", "mcp", "rules", "hooks", "agents"]`.'],
        ['scaffoldProject', 'scaffoldProject(options) -> { id, archetype, pkgName, pluginName, displayName, outDir }', 'Accepts `{ name, archetype? = "sidecar-ui", targetDir?, pkgName?, title?, description?, entrypoint? = "aux_pane", hideTitleBar?, components? = ["skills", "mcp"], author?, github?, ci? = true, force? }`. Pre-lints in a staging directory before writing `targetDir` and strict-linting the output.'],
        ['scaffoldSidecarProject', 'scaffoldSidecarProject(opts) -> ScaffoldResult', 'Calls `scaffoldProject` with `archetype` defaulting to `"sidecar-ui"`.'],
        ['resolveProjectNames', 'resolveProjectNames({ name, archetype? = "sidecar-ui", pkgName? }) -> ProjectNames', 'Returns `{ id, pkgName, folderName, pluginName, displayName, bins }`. Derives slug ID, npm package name (`antigravity-<id>` or `agy-<id>`), output folder, plugin name, and bin map; throws on invalid or reserved names.'],
        ['sanitizeSidecarName', 'sanitizeSidecarName(raw) -> string', 'Lowercases, strips one `antigravity-sidecar-` / `antigravity-` / `agy-` prefix, replaces runs of characters outside `[a-z0-9_-]` with `-`, and trims leading/trailing `-`. May return `""` or a value starting with `_`; validate before use.'],
        ['normalizeEntrypoint', 'normalizeEntrypoint(raw? = "aux_pane") -> EntrypointEnum', 'Maps `aux_pane`, `sidebar`, or `full_pane` (or the `SIDECAR_UI_ENTRYPOINT_*` enum string) to the canonical `sidecar.json` enum; throws `Error` on unknown values.'],
        ['generateHubManifest', 'generateHubManifest(options?) -> string', 'Accepts `{ id?, title?, description?, tagline?, version?, authorName?, authorGithub?, license?, pricing?, categories?, capabilityTier?, workspaceTriggers?, minAntigravityVersion? }` and returns `hub-manifest.json` JSON text.'],
        ['buildServerMjs', 'buildServerMjs(id, { archetype? = "sidecar-ui" }?) -> string', 'Returns `server.mjs` source for the chosen sidecar archetype.'],
        ['buildSidecarGitHooks', 'buildSidecarGitHooks() -> { preCommit: string, postMerge: string, postCheckout: string }', 'Returns POSIX `#!/usr/bin/env sh` `.githooks` scripts that block staged `sidecar.json` leaks (`workspace_uris` or machine-local paths) and sync `npm` dependencies when `package.json` or `package-lock.json` changes on merge or branch checkout.'],
        ['buildIndexHtml', 'buildIndexHtml(displayName: string) -> string', 'Returns `ui/index.html` source that loads `/preload.js`, `/compiled_tailwind.css`, `/shell.css`, `/ui.css`, `/styles.css`, `/shell.js`, `/ui.js` and `/app.js`, with `displayName` HTML-escaped into `<title>` and `<h1>`.'],
        ['buildStylesCss', 'buildStylesCss() -> string', 'Returns starter `ui/styles.css` that sets body background, color, font and size from `--agy-canvas`, `--agy-ink`, `--agy-font-sans` and `--text-base`.'],
        ['buildPluginProject', 'buildPluginProject(options?) -> { dir, pluginName, version, bundledKit, tarball, sha256, agyValidated }', 'Accepts `{ repoRoot?, outRoot?, tar? = true, agyValidate? = true, kitRoot?, env? }`. Copies `plugin/` + `agyPlugin.copy` to `dist/plugin/<name>`, stamps `version`, bundles kit when needed, runs strict lint, gates `agy plugin validate --strict` on resolved `agy` semver (`>= 1.5.13` baseline, `>= 1.5.27` for 2.39/2.41.3 sidecar fields, `>= 1.5.28` for 2.42.0 `tab_key_params`), and writes `.tgz` + `.tgz.sha256`.'],
        ['runPackSmoke', 'runPackSmoke({ repoRoot?, kitRoot?, env? }?) -> Promise<{ npmTarball: string | null, pluginTarball: string | null }>', 'In a temporary directory with a fake `HOME`: unless `package.json` is private, runs `npm pack`, installs the tarball, checks bin shims and forbidden folders, and runs `setup.mjs --skip-tests` / `--uninstall`. If the repo has a plugin, builds the `.tgz` and checks its checksum, version and strict lint. Rejects on the first failure. The returned paths point into the temporary directory, which is deleted before the promise resolves, so use them only as labels. `npm install` runs without `--offline`.'],
        ['inferPluginTier', 'inferPluginTier(pluginDir) -> { tier, reasons: string[] }', 'Scans `pluginDir` (the folder containing `plugin.json`, e.g. `<repo>/plugin`; throws if missing) for `agents/*.md`, hooks, MCP servers, Antigravity 2.42.0+ `extensions["com.google.antigravity"]` (`contextProviders` / `context_providers`), sidecars, mutating `sandbox.allowed_rpcs` entries and code markers, and returns the lowest Hangar capability tier that covers them with one reason string per finding. Passing `<repo>` instead of `<repo>/plugin` misses manifests under `plugin/` (returning `TIER_1_TELEMETRY` unless scanned source files match `TIER_3` code markers).'],
        ['buildRegistryEntry', 'buildRegistryEntry(repoRoot | { repoRoot?, gitRepo?, sha256?, kitRoot?, agyValidate?, env? }, opts?) -> RegistryEntry', 'Builds a Hangar `registry.json` package entry from `package.json`, `hub-manifest.json` / `plugin.json` (requiring `repository` or `gitRepo`) and the inferred capability tier (including mutating `sandbox.allowed_rpcs` escalation on standalone sidecars). For plugins without `sha256`, reuses an existing `.tgz.sha256` or `.tgz` in `outDir` and runs `buildPluginProject` only when neither exists (`sha256` is rejected on standalone sidecars). Throws if validation fails.'],
        ['validateRegistryEntry', 'validateRegistryEntry(entry) -> string[]', 'Validates a Hangar registry entry and returns an array of validation error strings (`[]` when valid).'],
        ['upsertRegistryFile', 'upsertRegistryFile(registryPath, entry) -> { action: "inserted" | "updated", entry }', 'Validates `entry`, then appends it to `registry.json` `packages[]` or merges it into the existing entry with the same id (existing author fields such as `verified` are kept). The file must already exist with a `hangar` object whose id is `"hangar"`. Throws instead of overwriting a malformed file.'],
        ['openRegistryPr', 'openRegistryPr(options?) -> { branch, prUrl }', 'Accepts `{ repoRoot?, hangarRepo? = "arthurcavallari/antigravity-hangar", sha256?, gitRepo?, kitRoot?, agyValidate?, env?, execFn? }`. Builds the entry, verifies `gh auth status`, forks/clones `hangarRepo`, upserts `registry.json` on `registry/<id>-<version>`, and opens an idempotent PR.'],
        ['resolveAgyExecutable', 'resolveAgyExecutable({ env?, explicitPath?, platform? }?) -> { path: string | null, semver: number[] | null }', 'Probes `~/.gemini/bin/agy` and `PATH` in an isolated temporary `HOME`/`USERPROFILE` and returns the highest-semver `agy` CLI executable.'],
        ['compareSemver', 'compareSemver(a: number[], b: number[]) -> -1 | 0 | 1', 'Compares two 3-element `[major, minor, patch]` tuples numerically.'],
        ['spawnAgyIsolated', 'spawnAgyIsolated(agyPath, args, { env?, timeoutMs? }?) -> SpawnSyncReturns<string>', 'Runs `agy` inside a throwaway `HOME`/`USERPROFILE` so `plugin validate` never mutates user profile state.'],
      ],
    },
  ],
};
