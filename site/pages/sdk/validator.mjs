export default {
  id: 'sdk-validator',
  route: '/sdk/validator/',
  section: 'Plugin & Tooling SDK',
  title: 'Manifest & Plugin Validator (`./validator`)',
  description:
    'Lints sidecar and plugin directories (`lintPluginOrSidecar`) and validates `sidecar.json` / `hub-manifest.json` objects, exported from both `./validator` and `./manifest-validator`.',
  subpaths: ['./validator', './manifest-validator'],
  coveredExports: {
    './validator': ['lintPluginOrSidecar', 'validateSidecarJson', 'validateHubManifest', 'parseJsoncSafe', 'validateThemeJson'],
    './manifest-validator': ['lintPluginOrSidecar', 'validateSidecarJson', 'validateHubManifest', 'parseJsoncSafe', 'validateThemeJson'],
  },
  sections: [
    {
      id: 'validating-sidecars-and-plugins',
      heading: 'Linting a Sidecar or Plugin Directory (`lintPluginOrSidecar`)',
      blocks: [
        {
          type: 'p',
          text: 'Pass the directory that holds `sidecar.json` or `plugin.json` (for scaffolded plugin repos, `<repo>/plugin` — unlike the CLI `lint` command, programmatic `lintPluginOrSidecar(targetDir)` does not read `package.json#agyPlugin.pluginDir`). Checks UTF-8 BOM absence (`JSON-BOM-01`, fixable via `--fix`), `plugin.json` (JSON syntax, strict `<= 64`-char kebab-case `name`, `version`, recognized top-level properties including `$schema`, `disabled`, `suggestedPrompts`, and `extensions` including `com.google.antigravity` `contextProviders` / `context_providers`, and rejection of inline `hooks` / `mcpServers` objects), `package.json` JSON syntax, `sidecar.json` (command/builtin, args, env, `restart_policy`, `watch_files`, `ui_config.views` including `show_in_toolbar`, `hide_floating_composer`, and Antigravity 2.42.0+ `tab_key_params` (`<= 8` unique keys, `1..64` chars, 5 reserved host query keys rejected) with non-`AUX_PANE` warnings, `agent_permissions` with wildcard `access_grants` rejected, `sandbox` fields including `allowed_http_hosts`, `allowed_rpcs`, `allow_unrestricted_network` (`boolean | null`) / `allow_unrestricted_rpcs` cross-field checks, `SIDECAR-CLI-SKEW-01` / `SIDECAR-SANDBOX-02` advisories for `agy < 1.5.27` and `agy <= 1.5.27` (`tab_key_params`), duplicate `snake_case`/`camelCase` protojson keys, relative paths and `~/.gemini/{antigravity,config}` overlaps, and a missing entrypoint script), `hub-manifest.json`, `sidecars/*/sidecar.json` and `sidecars.json`, `mcp_config.json` / `.mcp.json` / `mcp.json`, `hooks.json` / `hooks/hooks.json`, `themes/*.json` (JSONC, `<= 64 KiB` each, `<= 32` files, reserved labels, seeds, 18 Prism tokens, and wallpaper constraints), `skills/*/SKILL.md` frontmatter and `rules/*.md{,c}`, while enforcing symlink/realpath containment on every inspected and `--fix`-rewritten file.',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'validate.mjs',
          code: `import { lintPluginOrSidecar } from 'antigravity-sidecar-kit/validator';

const report = lintPluginOrSidecar('./my-plugin/plugin', { strict: true, fix: false });
if (!report.valid) {
  for (const d of [...report.errors, ...report.warnings]) {
    console.error(\`[\${d.severity}] \${d.ruleId} \${d.file}: \${d.message}\`);
  }
  process.exitCode = 1;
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
        ['lintPluginOrSidecar', 'lintPluginOrSidecar(targetDir, { fix? = false, strict? = false }?) -> { valid, errors: Diagnostic[], warnings: Diagnostic[], fixedCount }', 'Lints `targetDir` (the sidecar root or `<repo>/plugin` directory containing `plugin.json`). `Diagnostic = { ruleId, severity: "error" | "warn", advisory?, file, message }`. `valid` is `errors.length === 0`, or with `strict` also no non-advisory warnings (`warnings.every(w => w.advisory === true)`). `fix: true` rewrites fixable files in place and counts each change in `fixedCount`.'],
        ['validateSidecarJson', 'validateSidecarJson(obj, { targetDir?, file? }?) -> { valid, errors, warnings }', 'Validates `sidecar.json` fields (`command` vs `builtin`, `restart_policy`, `watch_files`, `ui_config.views` including `show_in_toolbar`, `hide_floating_composer`, and `tab_key_params`, `sandbox`, `agent_permissions`). Pass `targetDir` to also warn when the `args[0]` script is missing.'],
        ['validateHubManifest', 'validateHubManifest(obj, { packageVersion?, file? }?) -> { valid, errors, warnings }', 'Requires `version` (equal to `packageVersion` if passed), `id`, `name`, `tagline`, `author.name`, a non-empty `categories` array and a valid `capabilityTier`. Rejects `workspaceTriggers.files` entries that are `"*"`, absolute, or contain `..`.'],
        ['parseJsoncSafe', 'parseJsoncSafe(raw) -> any', 'Parses JSONC (`//` line comments, `/* ... */` block comments, and trailing commas outside string literals) used by Antigravity 2.41.3+ `themes/<id>.json` files.'],
        ['validateThemeJson', 'validateThemeJson(obj, opts?) -> { valid, errors, warnings, resolvedId, resolvedLabel, resolvedMode }', 'Validates an Antigravity 2.41.3+ plugin UI theme object (reserved built-in labels, core opaque hex vs extra alpha hex seeds, 18 Prism syntax tokens, and wallpaper containment/format/size/SVG-DTD constraints).'],
      ],
    },
  ],
};
