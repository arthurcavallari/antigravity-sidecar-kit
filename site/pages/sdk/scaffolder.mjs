export default {
  id: 'sdk-scaffolder',
  route: '/sdk/scaffolder/',
  section: 'Backend & Plugin SDK',
  title: 'Archetype Scaffolder & Packaging (`./scaffolder`)',
  description:
    'Programmatic 4-archetype generator (`scaffoldProject`), `.tgz` plugin bundler (`buildPluginProject`), offline tarball verifier (`runPackSmoke`), and Hangar `registry.json` helpers.',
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
      'buildIndexHtml',
      'buildStylesCss',
      'buildPluginProject',
      'runPackSmoke',
      'inferPluginTier',
      'buildRegistryEntry',
      'validateRegistryEntry',
      'upsertRegistryFile',
      'openRegistryPr',
    ],
  },
  sections: [
    {
      id: 'programmatic-scaffold-and-build',
      heading: 'Scaffolding, Building Plugin Tarballs & Hangar Registry Entries',
      blocks: [
        {
          type: 'code',
          lang: 'js',
          label: 'release-pipeline.mjs',
          code: `import { scaffoldProject, buildPluginProject, runPackSmoke, buildRegistryEntry } from 'antigravity-sidecar-kit/scaffolder';

scaffoldProject({
  name: 'code-guard',
  archetype: 'plugin',
  components: ['skills', 'mcp', 'hooks'],
  githubOwner: 'octocat',
});

const built = buildPluginProject({ dir: './agy-code-guard' });
runPackSmoke({ dir: './agy-code-guard' });
const entry = buildRegistryEntry({ dir: './agy-code-guard', sha256: built.sha256 });`,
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
        ['scaffoldProject', 'scaffoldProject(opts) -> ScaffoldResult', 'Generates any of the 4 archetypes (`sidecar-ui`, `sidecar-mcp`, `plugin`, `plugin-sidecar`) with tests and CI workflows.'],
        ['scaffoldSidecarProject', 'scaffoldSidecarProject(opts) -> ScaffoldResult', 'Backwards-compatible wrapper around `scaffoldProject` defaulting to `archetype: "sidecar-ui"`.'],
        ['resolveProjectNames', 'resolveProjectNames(rawName, opts?) -> { id, pkgName, displayTitle }', 'Derives canonical sidecar/plugin IDs, `antigravity-*` / `agy-*` package names, and display titles.'],
        ['sanitizeSidecarName', 'sanitizeSidecarName(raw) -> string', 'Strips prefixes and normalizes user input to a valid lowercase kebab-case identifier.'],
        ['normalizeEntrypoint', 'normalizeEntrypoint(raw) -> string', 'Maps `"aux_pane"` / `"sidebar"` / `"full_pane"` shorthand flags to `SIDECAR_UI_ENTRYPOINT_*` enum strings.'],
        ['generateHubManifest', 'generateHubManifest(opts) -> object', 'Builds a schema-valid Hangar `hub-manifest.json` object.'],
        ['buildServerMjs', 'buildServerMjs(opts) -> string', 'Generates modular `server.mjs` source for scaffolded sidecar archetypes.'],
        ['buildIndexHtml', 'buildIndexHtml(opts) -> string', 'Generates `ui/index.html` wired with `/preload.js`, `/shell.css`, `/ui.css`, `/shell.js`, and `/ui.js`.'],
        ['buildStylesCss', 'buildStylesCss(opts) -> string', 'Generates starter `ui/styles.css` using `--agy-canvas` and `--agy-ink` tokens (`1` declaration per line).'],
        ['buildPluginProject', 'buildPluginProject(opts) -> BuildPluginResult', 'Stages `dist/plugin/<name>`, bundles `antigravity-sidecar-kit` for companion sidecars, runs strict validation, and writes `.tgz` + `.sha256`.'],
        ['runPackSmoke', 'runPackSmoke(opts) -> SmokeResult', 'Executes isolated offline `npm pack` / `setup.mjs` or plugin `.tgz` smoke checks in a temp `HOME` directory.'],
        ['inferPluginTier', 'inferPluginTier(projectDir) -> CapabilityTier', 'Scans manifests and source files to classify `TIER_1_TELEMETRY`, `TIER_2_MUTATING`, or `TIER_3_AGENT_CONTROL`.'],
        ['buildRegistryEntry', 'buildRegistryEntry(opts) -> object', 'Constructs a validated Hangar `registry.json` package descriptor with SHA-256 integrity metadata.'],
        ['validateRegistryEntry', 'validateRegistryEntry(entry) -> { valid, errors }', 'Validates a Hangar registry entry against required fields, URLs, tiers, and 64-hex SHA-256 format.'],
        ['upsertRegistryFile', 'upsertRegistryFile(registryPath, entry) -> object', 'Inserts or updates `entry` in a Hangar `registry.json` file while preserving deterministic sort order.'],
        ['openRegistryPr', 'openRegistryPr(opts) -> object', 'Forks/branches a Hangar registry repository and opens an automated pull request via `gh`.'],
      ],
    },
  ],
};
