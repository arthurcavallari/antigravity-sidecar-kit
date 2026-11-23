export default {
  id: 'sdk-validator',
  route: '/sdk/validator/',
  section: 'Backend & Plugin SDK',
  title: 'Manifest & Plugin Validator (`./validator`)',
  description:
    'Schema and security linter (`lintPluginOrSidecar`, `validateSidecarJson`, `validateHubManifest`) exported at both `./validator` and `./manifest-validator`.',
  subpaths: ['./validator', './manifest-validator'],
  coveredExports: {
    './validator': ['lintPluginOrSidecar', 'validateSidecarJson', 'validateHubManifest'],
    './manifest-validator': ['lintPluginOrSidecar', 'validateSidecarJson', 'validateHubManifest'],
  },
  sections: [
    {
      id: 'validating-sidecars-and-plugins',
      heading: 'Strict Validation & Auto-Fix (`lintPluginOrSidecar`)',
      blocks: [
        {
          type: 'p',
          text: 'Validates `sidecar.json` (including `SidecarSandboxConfig`, ancestor `.gemini` overlap checks, TypeScript entrypoint compatibility, and unknown keys), `hub-manifest.json`, `plugin.json` (blocking wildcard `access_grants`), `mcp_config.json`, `hooks.json`, `SKILL.md` frontmatter, and nested `plugin/sidecars/*` manifests:',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'validate.mjs',
          code: `import { lintPluginOrSidecar, validateSidecarJson, validateHubManifest } from 'antigravity-sidecar-kit/validator';

const report = lintPluginOrSidecar('./my-plugin', { strict: true, fix: false });
if (!report.valid) {
  console.error(report.errors);
}`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'validator-exports-table',
      heading: 'Exports (`./validator` & `./manifest-validator`)',
      columns: ['Symbol', 'Signature', 'Description'],
      rows: [
        ['lintPluginOrSidecar', 'lintPluginOrSidecar(targetDir, { fix?, strict? }) -> { valid, errors, warnings, fixedCount }', 'Audits a standalone sidecar or native plugin directory tree and optionally applies safe schema auto-fixes (`fix: true`).'],
        ['validateSidecarJson', 'validateSidecarJson(manifestObj, opts?) -> { valid, errors, warnings }', 'Validates `sidecar.json` fields (`command` vs `builtin`, `restart_policy`, `ui_config.views`, `sandbox`, `agent_permissions`).'],
        ['validateHubManifest', 'validateHubManifest(hubObj, opts?) -> { valid, errors, warnings }', 'Validates Hangar `hub-manifest.json` metadata (`id`, `capabilityTier`, `categories`, `workspaceTriggers`).'],
      ],
    },
  ],
};
