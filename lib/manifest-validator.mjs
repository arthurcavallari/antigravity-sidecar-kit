/**
 * @fileoverview Schema validator and corpus defect linter for Antigravity sidecars and plugins.
 */

import {
  closeSync,
  constants as fsConstants,
  existsSync,
  fstatSync,
  lstatSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { extname, isAbsolute, join, posix, relative, resolve, sep, win32 } from 'node:path';
import { readJsonSafe, writeJsonNoBom } from './config.mjs';
import { STRICT_KEBAB_RE } from './scaffolder/naming.mjs';

const ALLOWED_PLUGIN_JSON_KEYS = new Set([
  '$schema',
  'name',
  'displayName',
  'description',
  'version',
  'author',
  'license',
  'homepage',
  'repository',
  'keywords',
  'logo',
  'disabled',
  'suggestedPrompts',
  'extensions',
]);

const VALID_CAPABILITY_TIERS = new Set([
  'TIER_1_TELEMETRY',
  'TIER_2_LOCAL_TOOLING',
  'TIER_3_AGENT_CONTROL',
]);

const VALID_SIDECAR_ENTRYPOINTS = new Set([
  'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
  'SIDECAR_UI_ENTRYPOINT_FULL_PANE',
  'SIDECAR_UI_ENTRYPOINT_SIDEBAR',
]);

const VALID_SIDECAR_TITLE_BAR_STYLES = new Set([
  'SIDECAR_UI_TITLE_BAR_STYLE_UNSPECIFIED',
  'SIDECAR_UI_TITLE_BAR_STYLE_HIDDEN',
]);

const VALID_RESTART_POLICIES = new Set(['always', 'on-failure', 'never']);
const VALID_ALLOWED_RPC_RE = /^\S+$/;
const VALID_ALLOWED_HTTP_HOST_RE =
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

const KNOWN_SIDECAR_ROOT_KEYS = new Set([
  'command',
  'builtin',
  'restart_policy',
  'restartPolicy',
  'args',
  'disabled',
  'description',
  'has_web_ui',
  'hasWebUi',
  'env',
  'display_name',
  'displayName',
  'ui_config',
  'uiConfig',
  'agent_permissions',
  'agentPermissions',
  'arguments',
  'sandbox',
  'watch_files',
  'watchFiles',
]);

const KNOWN_SIDECAR_UI_CONFIG_KEYS = new Set(['display_name', 'displayName', 'views']);

const KNOWN_SIDECAR_UI_VIEW_KEYS = new Set([
  'url',
  'entrypoint',
  'path',
  'title',
  'file_extensions',
  'fileExtensions',
  'url_schemes',
  'urlSchemes',
  'title_bar_style',
  'titleBarStyle',
  'show_in_toolbar',
  'showInToolbar',
  'hide_floating_composer',
  'hideFloatingComposer',
  'tab_key_params',
  'tabKeyParams',
]);

const TAB_KEY_PARAM_RE = /^[A-Za-z0-9._-]+$/;
const MAX_TAB_KEY_PARAMS = 8;
const MAX_TAB_KEY_PARAM_LEN = 64;
const RESERVED_TAB_KEY_PARAMS_LOWER = new Set([
  'token',
  'conversationid',
  'auto_open',
  'urlsync',
  'initsubpath',
]);

const MAX_THEME_FILE_BYTES = 65536;
const MAX_THEME_FILES_PER_PLUGIN = 32;
const MAX_THEME_SVG_BYTES = 524288;
const MAX_THEME_RASTER_BYTES = 4194304;
const THEME_OPAQUE_HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const THEME_ALPHA_HEX_RE = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const THEME_RESERVED_LABELS_BOTH = new Set([
  'Default',
  'Catppuccin',
  'Everforest',
  'Gruvbox Material',
]);
const THEME_RESERVED_LABELS_LIGHT = new Set([
  'Default Light',
  'Legacy Light',
  'One Light',
  'Solarized Light',
]);
const THEME_RESERVED_LABELS_DARK = new Set([
  'Default Dark',
  'Legacy Dark',
  'Dracula',
  'Monokai',
  'Nord',
  'One Dark Pro',
  'Solarized Dark',
  'Tokyo Night',
  'Vesper',
]);
const THEME_CORE_SEED_KEYS = new Set([
  'background',
  'foreground',
  'primary',
  'primaryForeground',
  'codeForeground',
]);
const THEME_EXTRA_SEED_KEYS = new Set([
  'sidebar',
  'card',
  'homeGlow',
  'border',
  'cardBorder',
  'link',
  'success',
  'warning',
  'error',
  'sidebarStrong',
  'cardStrong',
  'borderStrong',
  'cardBorderStrong',
]);
const THEME_SYNTAX_KEYS = new Set([
  'comment',
  'punctuation',
  'property',
  'deleted',
  'inserted',
  'tag',
  'constant',
  'number',
  'string',
  'attrName',
  'builtin',
  'operator',
  'variable',
  'attrValue',
  'keyword',
  'function',
  'className',
  'regex',
]);
const THEME_WALLPAPER_SURFACES = new Set(['home', 'chat', 'chatColumn']);
const THEME_RASTER_EXTS = new Set(['.webp', '.png', '.jpg', '.jpeg']);
const THEME_TOP_LEVEL_KEYS = new Set(['id', 'label', 'mode', 'seeds', 'syntax', 'wallpapers']);

const KNOWN_SIDECAR_AGENT_PERMISSIONS_KEYS = new Set([
  'workspace_uris',
  'workspaceUris',
  'access_grants',
  'accessGrants',
  'allows_user_interactions',
  'allowsUserInteractions',
]);

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Validates a `sidecar.json` manifest object.
 * @param {object} sidecarJson
 * @param {{ targetDir?: string, file?: string }} [options]
 * @returns {{ valid: boolean, errors: Array<object>, warnings: Array<object> }}
 */
export function validateSidecarJson(sidecarJson, { targetDir, file = 'sidecar.json' } = {}) {
  const errors = [];
  const warnings = [];

  if (!isPlainObject(sidecarJson)) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-04',
      severity: 'error',
      file,
      message: `${file} must be a JSON object.`,
    });
    return { valid: false, errors, warnings };
  }

  for (const k of Object.keys(sidecarJson)) {
    if (!KNOWN_SIDECAR_ROOT_KEYS.has(k)) {
      warnings.push({
        ruleId: 'SIDECAR-DRIFT-04',
        severity: 'warn',
        file,
        message: `${file} "${k}" is not a recognized SidecarConfig field.`,
      });
    }
  }

  const hasCommand = typeof sidecarJson.command === 'string' && Boolean(sidecarJson.command.trim());
  const hasBuiltin = typeof sidecarJson.builtin === 'string' && Boolean(sidecarJson.builtin.trim());

  if (sidecarJson.command !== undefined && sidecarJson.builtin !== undefined) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-04',
      severity: 'error',
      file,
      message: `${file} cannot specify both "command" and "builtin" simultaneously.`,
    });
  } else if (!hasCommand && !hasBuiltin) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-04',
      severity: 'error',
      file,
      message: `${file} must specify a non-empty "command" or "builtin" string.`,
    });
  } else if (sidecarJson.command !== undefined && !hasCommand) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-04',
      severity: 'error',
      file,
      message: `${file} must specify a non-empty "command" string.`,
    });
  } else if (sidecarJson.builtin !== undefined && !hasBuiltin) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-04',
      severity: 'error',
      file,
      message: `${file} must specify a non-empty "builtin" string.`,
    });
  }

  if (
    sidecarJson.args !== undefined &&
    (!Array.isArray(sidecarJson.args) || !sidecarJson.args.every((a) => typeof a === 'string'))
  ) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-04',
      severity: 'error',
      file,
      message: `${file} "args" must be an array of strings when present.`,
    });
  } else if (
    hasBuiltin &&
    sidecarJson.builtin.trim() === 'schedule' &&
    Array.isArray(sidecarJson.args) &&
    (sidecarJson.args.length < 2 || !sidecarJson.args[0].trim())
  ) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-04',
      severity: 'error',
      file,
      message: `${file} with "builtin": "schedule" must specify "args" as ["<cron>", "<command>", ...args].`,
    });
  } else if (
    targetDir &&
    Array.isArray(sidecarJson.args) &&
    typeof sidecarJson.args[0] === 'string'
  ) {
    if (Array.isArray(sidecarJson.args)) {
      for (const a of sidecarJson.args) {
        if (typeof a === 'string' && /\$\{flag:\s*\}/.test(a)) {
          warnings.push({
            ruleId: 'SIDECAR-DRIFT-04',
            severity: 'warn',
            file,
            message: `${file} "args" contains an empty Mendel feature flag interpolation "\${flag:}".`,
          });
        }
      }
    }
    const arg0 = sidecarJson.args[0].trim();
    if (
      arg0 &&
      !arg0.startsWith('-') &&
      !arg0.startsWith('$') &&
      !/\$\{flag:[a-z0-9_.-]+\}/i.test(arg0) &&
      !arg0.includes('://') &&
      /\.(?:m?[jt]s|c[jt]s|py|sh)$/i.test(arg0) &&
      !existsSync(join(targetDir, arg0))
    ) {
      warnings.push({
        ruleId: 'SIDECAR-DRIFT-04',
        severity: 'warn',
        file,
        message: `${file} entrypoint script "${arg0}" does not exist in ${targetDir}.`,
      });
    }
  }

  if (
    sidecarJson.env !== undefined &&
    (!isPlainObject(sidecarJson.env) || !Object.values(sidecarJson.env).every((v) => typeof v === 'string'))
  ) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-04',
      severity: 'error',
      file,
      message: `${file} "env" must be an object mapping string keys to string values when present.`,
    });
  }

  for (const [snakeKey, camelKey] of [
    ['restart_policy', 'restartPolicy'],
    ['has_web_ui', 'hasWebUi'],
    ['display_name', 'displayName'],
    ['ui_config', 'uiConfig'],
    ['agent_permissions', 'agentPermissions'],
    ['watch_files', 'watchFiles'],
  ]) {
    if (Object.hasOwn(sidecarJson, snakeKey) && Object.hasOwn(sidecarJson, camelKey)) {
      errors.push({
        ruleId: 'SIDECAR-DRIFT-04',
        severity: 'error',
        file,
        message: `${file} cannot specify both "${snakeKey}" and "${camelKey}" (protojson rejects duplicate fields).`,
      });
    }
  }

  for (const [val, fieldName] of [
    [sidecarJson.has_web_ui, 'has_web_ui'],
    [sidecarJson.hasWebUi, 'hasWebUi'],
  ]) {
    if (val !== undefined && typeof val !== 'boolean') {
      errors.push({
        ruleId: 'SIDECAR-DRIFT-04',
        severity: 'error',
        file,
        message: `${file} "${fieldName}" must be a boolean when present.`,
      });
    }
  }

  for (const [rp, fieldName] of [
    [sidecarJson.restart_policy, 'restart_policy'],
    [sidecarJson.restartPolicy, 'restartPolicy'],
  ]) {
    if (rp !== undefined && (typeof rp !== 'string' || !VALID_RESTART_POLICIES.has(rp))) {
      errors.push({
        ruleId: 'SIDECAR-DRIFT-04',
        severity: 'error',
        file,
        message: `${file} "${fieldName}" must be one of "always", "on-failure", or "never" when present.`,
      });
    }
  }

  for (const [wf, fieldName] of [
    [sidecarJson.watch_files, 'watch_files'],
    [sidecarJson.watchFiles, 'watchFiles'],
  ]) {
    if (wf !== undefined) {
      const isValidWatchPath = (p) =>
        typeof p === 'string' &&
        p.trim().length > 0 &&
        !p.includes('\0') &&
        !/^(?:[A-Za-z]:[\\/]|[\\/])/.test(p) &&
        !p.split(/[\\/]+/).includes('..');
      if (!Array.isArray(wf) || !wf.every(isValidWatchPath)) {
        errors.push({
          ruleId: 'SIDECAR-DRIFT-04',
          severity: 'error',
          file,
          message: `${file} "${fieldName}" must be an array of non-empty relative file paths inside the sidecar directory when present.`,
        });
      } else {
        warnings.push({
          ruleId: 'SIDECAR-CLI-SKEW-01',
          severity: 'warn',
          advisory: true,
          file,
          message: `${file} "${fieldName}" (Antigravity 2.39.0+) is rejected by agy < 1.5.27 "plugin validate --strict" until the CLI binary updates.`,
        });
      }
    }
  }

  const uiConfig = sidecarJson.ui_config !== undefined ? sidecarJson.ui_config : sidecarJson.uiConfig;
  const uiConfigKey = sidecarJson.ui_config !== undefined ? 'ui_config' : 'uiConfig';
  if (uiConfig !== undefined) {
    if (!isPlainObject(uiConfig)) {
      errors.push({
        ruleId: 'SIDECAR-DRIFT-04',
        severity: 'error',
        file,
        message: `${file} "${uiConfigKey}" must be an object when present.`,
      });
    } else {
      for (const k of Object.keys(uiConfig)) {
        if (!KNOWN_SIDECAR_UI_CONFIG_KEYS.has(k)) {
          warnings.push({
            ruleId: 'SIDECAR-DRIFT-04',
            severity: 'warn',
            file,
            message: `${file} "${uiConfigKey}.${k}" is not a recognized SidecarUIConfig field.`,
          });
        }
      }
      if (Object.hasOwn(uiConfig, 'display_name') && Object.hasOwn(uiConfig, 'displayName')) {
        errors.push({
          ruleId: 'SIDECAR-DRIFT-04',
          severity: 'error',
          file,
          message: `${file} "${uiConfigKey}" cannot specify both "display_name" and "displayName" (protojson rejects duplicate fields).`,
        });
      }
      if (uiConfig.views !== undefined) {
        if (Array.isArray(uiConfig.views)) {
          uiConfig.views.forEach((v, idx) => {
            if (!isPlainObject(v)) return;
            for (const k of Object.keys(v)) {
              if (!KNOWN_SIDECAR_UI_VIEW_KEYS.has(k)) {
                warnings.push({
                  ruleId: 'SIDECAR-DRIFT-04',
                  severity: 'warn',
                  file,
                  message: `${file} "${uiConfigKey}.views[${idx}].${k}" is not a recognized SidecarUIView field.`,
                });
              }
            }
          });
        }
        if (
          !Array.isArray(uiConfig.views) ||
          !uiConfig.views.every(
            (v) => isPlainObject(v) && VALID_SIDECAR_ENTRYPOINTS.has(v.entrypoint)
          )
        ) {
          errors.push({
            ruleId: 'SIDECAR-DRIFT-04',
            severity: 'error',
            file,
            message: `${file} "${uiConfigKey}.views" entries must have entrypoint one of ${[...VALID_SIDECAR_ENTRYPOINTS]
              .map((v) => `"${v}"`)
              .join(', ')}.`,
          });
        } else {
          for (const v of uiConfig.views) {
            for (const [snakeKey, camelKey] of [
              ['title_bar_style', 'titleBarStyle'],
              ['file_extensions', 'fileExtensions'],
              ['url_schemes', 'urlSchemes'],
              ['show_in_toolbar', 'showInToolbar'],
              ['hide_floating_composer', 'hideFloatingComposer'],
              ['tab_key_params', 'tabKeyParams'],
            ]) {
              if (Object.hasOwn(v, snakeKey) && Object.hasOwn(v, camelKey)) {
                errors.push({
                  ruleId: 'SIDECAR-DRIFT-04',
                  severity: 'error',
                  file,
                  message: `${file} "${uiConfigKey}.views" cannot specify both "${snakeKey}" and "${camelKey}" (protojson rejects duplicate fields).`,
                });
              }
            }
            if (v.path !== undefined && (typeof v.path !== 'string' || !v.path.startsWith('/'))) {
              errors.push({
                ruleId: 'SIDECAR-DRIFT-04',
                severity: 'error',
                file,
                message: `${file} "ui_config.views" "path" must be a string starting with "/" when present.`,
              });
            }
            if (v.title !== undefined && typeof v.title !== 'string') {
              errors.push({
                ruleId: 'SIDECAR-DRIFT-04',
                severity: 'error',
                file,
                message: `${file} "ui_config.views" "title" must be a string when present.`,
              });
            }
            const tbs = v.title_bar_style !== undefined ? v.title_bar_style : v.titleBarStyle;
            if (tbs !== undefined && (typeof tbs !== 'string' || !VALID_SIDECAR_TITLE_BAR_STYLES.has(tbs))) {
              errors.push({
                ruleId: 'SIDECAR-DRIFT-04',
                severity: 'error',
                file,
                message: `${file} "ui_config.views" "title_bar_style" must be one of ${[...VALID_SIDECAR_TITLE_BAR_STYLES]
                  .map((s) => `"${s}"`)
                  .join(', ')} when present.`,
              });
            }
            const exts = v.file_extensions !== undefined ? v.file_extensions : v.fileExtensions;
            if (exts !== undefined && (!Array.isArray(exts) || !exts.every((x) => typeof x === 'string' && x.length > 0))) {
              errors.push({
                ruleId: 'SIDECAR-DRIFT-04',
                severity: 'error',
                file,
                message: `${file} "ui_config.views" "file_extensions" must be an array of non-empty strings when present.`,
              });
            }
            const schemes = v.url_schemes !== undefined ? v.url_schemes : v.urlSchemes;
            if (
              schemes !== undefined &&
              (!Array.isArray(schemes) || !schemes.every((x) => typeof x === 'string' && x.length > 0))
            ) {
              errors.push({
                ruleId: 'SIDECAR-DRIFT-04',
                severity: 'error',
                file,
                message: `${file} "ui_config.views" "url_schemes" must be an array of non-empty strings when present.`,
              });
            }
            for (const [flagVal, fieldName, sinceVer] of [
              [v.show_in_toolbar, 'show_in_toolbar', '2.39.0'],
              [v.showInToolbar, 'showInToolbar', '2.39.0'],
              [v.hide_floating_composer, 'hide_floating_composer', '2.41.3'],
              [v.hideFloatingComposer, 'hideFloatingComposer', '2.41.3'],
            ]) {
              if (flagVal === undefined) continue;
              if (typeof flagVal !== 'boolean') {
                errors.push({
                  ruleId: 'SIDECAR-DRIFT-04',
                  severity: 'error',
                  file,
                  message: `${file} "${uiConfigKey}.views" "${fieldName}" must be a boolean when present.`,
                });
                continue;
              }
              warnings.push({
                ruleId: 'SIDECAR-CLI-SKEW-01',
                severity: 'warn',
                advisory: true,
                file,
                message: `${file} "${uiConfigKey}.views.${fieldName}" (Antigravity ${sinceVer}+) is rejected by agy < 1.5.27 "plugin validate --strict" until the CLI binary updates.`,
              });
              if (flagVal === true && v.entrypoint !== 'SIDECAR_UI_ENTRYPOINT_AUX_PANE') {
                warnings.push({
                  ruleId: 'SIDECAR-DRIFT-04',
                  severity: 'warn',
                  file,
                  message: `${file} "${uiConfigKey}.views.${fieldName}" is only supported on "SIDECAR_UI_ENTRYPOINT_AUX_PANE" views (got "${v.entrypoint}").`,
                });
              }
            }
            for (const [tkp, fieldName] of [
              [v.tab_key_params, 'tab_key_params'],
              [v.tabKeyParams, 'tabKeyParams'],
            ]) {
              if (tkp === undefined) continue;
              if (!Array.isArray(tkp) || !tkp.every((item) => typeof item === 'string')) {
                errors.push({
                  ruleId: 'SIDECAR-DRIFT-04',
                  severity: 'error',
                  file,
                  message: `${file} "${uiConfigKey}.views.${fieldName}" must be an array of strings when present.`,
                });
                continue;
              }
              let hasParamError = false;
              const seenExact = new Set();
              const duplicates = [];
              for (const rawParam of tkp) {
                const param = rawParam.trim();
                if (
                  param.length === 0 ||
                  param.length > MAX_TAB_KEY_PARAM_LEN ||
                  !TAB_KEY_PARAM_RE.test(param)
                ) {
                  hasParamError = true;
                  errors.push({
                    ruleId: 'SIDECAR-DRIFT-04',
                    severity: 'error',
                    file,
                    message: `${file} "${uiConfigKey}.views.${fieldName}" entry "${rawParam}" must be 1..${MAX_TAB_KEY_PARAM_LEN} characters matching /^[A-Za-z0-9._-]+$/.`,
                  });
                  continue;
                }
                if (RESERVED_TAB_KEY_PARAMS_LOWER.has(param.toLowerCase())) {
                  hasParamError = true;
                  errors.push({
                    ruleId: 'SIDECAR-DRIFT-04',
                    severity: 'error',
                    file,
                    message: `${file} "${uiConfigKey}.views.${fieldName}" entry "${param}" collides with a reserved host iframe query parameter.`,
                  });
                  continue;
                }
                if (seenExact.has(param)) {
                  if (!duplicates.includes(param)) duplicates.push(param);
                } else {
                  seenExact.add(param);
                }
              }
              if (duplicates.length > 0) {
                warnings.push({
                  ruleId: 'SIDECAR-DRIFT-04',
                  severity: 'warn',
                  file,
                  message: `${file} "${uiConfigKey}.views.${fieldName}" contains duplicate parameter names (${duplicates.map((d) => `"${d}"`).join(', ')}); Antigravity deduplicates them.`,
                });
              }
              if (seenExact.size > MAX_TAB_KEY_PARAMS) {
                warnings.push({
                  ruleId: 'SIDECAR-DRIFT-04',
                  severity: 'warn',
                  file,
                  message: `${file} "${uiConfigKey}.views.${fieldName}" specifies more than ${MAX_TAB_KEY_PARAMS} parameters (${seenExact.size}); Antigravity truncates entries beyond ${MAX_TAB_KEY_PARAMS}.`,
                });
              }
              if (!hasParamError) {
                warnings.push({
                  ruleId: 'SIDECAR-CLI-SKEW-01',
                  severity: 'warn',
                  advisory: true,
                  file,
                  message: `${file} "${uiConfigKey}.views.${fieldName}" (Antigravity 2.42.0+) is rejected by agy <= 1.5.27 "plugin validate --strict" until the CLI binary updates.`,
                });
              }
              if (seenExact.size > 0 && v.entrypoint !== 'SIDECAR_UI_ENTRYPOINT_AUX_PANE') {
                warnings.push({
                  ruleId: 'SIDECAR-DRIFT-04',
                  severity: 'warn',
                  file,
                  message: `${file} "${uiConfigKey}.views.${fieldName}" is only supported on "SIDECAR_UI_ENTRYPOINT_AUX_PANE" views (got "${v.entrypoint}").`,
                });
              }
            }
          }
        }
      }
    }
  }

  for (const [ap, apKey] of [
    [sidecarJson.agent_permissions, 'agent_permissions'],
    [sidecarJson.agentPermissions, 'agentPermissions'],
  ]) {
    if (ap === undefined) continue;
    if (!isPlainObject(ap)) {
      errors.push({
        ruleId: 'SIDECAR-DRIFT-04',
        severity: 'error',
        file,
        message: `${file} "${apKey}" must be an object when present.`,
      });
      continue;
    }
    for (const k of Object.keys(ap)) {
      if (!KNOWN_SIDECAR_AGENT_PERMISSIONS_KEYS.has(k)) {
        warnings.push({
          ruleId: 'SIDECAR-DRIFT-04',
          severity: 'warn',
          file,
          message: `${file} "${apKey}.${k}" is not a recognized SidecarAgentPermissions field.`,
        });
      }
    }
    for (const [snakeKey, camelKey] of [
      ['workspace_uris', 'workspaceUris'],
      ['access_grants', 'accessGrants'],
      ['allows_user_interactions', 'allowsUserInteractions'],
    ]) {
      if (Object.hasOwn(ap, snakeKey) && Object.hasOwn(ap, camelKey)) {
        errors.push({
          ruleId: 'SIDECAR-DRIFT-04',
          severity: 'error',
          file,
          message: `${file} "${apKey}" cannot specify both "${snakeKey}" and "${camelKey}" (protojson rejects duplicate fields).`,
        });
      }
    }
    for (const [uris, fieldName] of [
      [ap.workspace_uris, 'workspace_uris'],
      [ap.workspaceUris, 'workspaceUris'],
    ]) {
      if (uris !== undefined && (!Array.isArray(uris) || !uris.every((u) => typeof u === 'string'))) {
        errors.push({
          ruleId: 'SIDECAR-DRIFT-04',
          severity: 'error',
          file,
          message: `${file} "${apKey}.${fieldName}" must be an array of strings when present.`,
        });
      }
    }
    for (const [grants, fieldName] of [
      [ap.access_grants, 'access_grants'],
      [ap.accessGrants, 'accessGrants'],
    ]) {
      if (grants !== undefined && (!Array.isArray(grants) || !grants.every((g) => typeof g === 'string'))) {
        errors.push({
          ruleId: 'SIDECAR-DRIFT-04',
          severity: 'error',
          file,
          message: `${file} "${apKey}.${fieldName}" must be an array of strings when present.`,
        });
      } else if (Array.isArray(grants)) {
        for (const grant of grants) {
          const trimmedGrant = grant.trim();
          if (/^(?:command|read_file|write_file)\(\s*(?:\*|\/|[A-Za-z]:[\\/]?)\s*\)$/i.test(trimmedGrant)) {
            errors.push({
              ruleId: 'SIDECAR-DRIFT-04',
              severity: 'error',
              file,
              message: `${file} "${apKey}.${fieldName}" entry "${trimmedGrant}" uses a forbidden wildcard or root grant.`,
            });
          }
        }
      }
    }
    for (const [aui, fieldName] of [
      [ap.allows_user_interactions, 'allows_user_interactions'],
      [ap.allowsUserInteractions, 'allowsUserInteractions'],
    ]) {
      if (aui !== undefined && typeof aui !== 'boolean') {
        errors.push({
          ruleId: 'SIDECAR-DRIFT-04',
          severity: 'error',
          file,
          message: `${file} "${apKey}.${fieldName}" must be a boolean when present.`,
        });
      }
    }
  }

  if (sidecarJson.sandbox !== undefined) {
    if (!isPlainObject(sidecarJson.sandbox)) {
      errors.push({
        ruleId: 'SIDECAR-DRIFT-04',
        severity: 'error',
        file,
        message: `${file} "sandbox" must be an object when present.`,
      });
    } else {
      const sb = sidecarJson.sandbox;
      const knownSandboxKeys = new Set([
        'disable_sandbox',
        'disableSandbox',
        'allow_full_network',
        'allowFullNetwork',
        'allow_unrestricted_network',
        'allowUnrestrictedNetwork',
        'allow_unrestricted_rpcs',
        'allowUnrestrictedRpcs',
        'allowed_http_hosts',
        'allowedHttpHosts',
        'allowed_rpcs',
        'allowedRpcs',
        'read_only_paths',
        'readOnlyPaths',
        'read_write_paths',
        'readWritePaths',
      ]);
      for (const k of Object.keys(sb)) {
        if (k === 'allowed_hosts' || k === 'allowedHosts') {
          warnings.push({
            ruleId: 'SIDECAR-DRIFT-04',
            severity: 'warn',
            file,
            message: `${file} "sandbox.${k}" is deprecated and was renamed to "allowed_http_hosts" in Antigravity 2.34.0 (agy >= 1.5.13 rejects "${k}").`,
          });
        } else if (!knownSandboxKeys.has(k)) {
          warnings.push({
            ruleId: 'SIDECAR-DRIFT-04',
            severity: 'warn',
            file,
            message: `${file} "sandbox.${k}" is not a recognized SidecarSandboxConfig field.`,
          });
        }
      }
      for (const [snakeKey, camelKey] of [
        ['disable_sandbox', 'disableSandbox'],
        ['allow_full_network', 'allowFullNetwork'],
        ['allow_unrestricted_network', 'allowUnrestrictedNetwork'],
        ['allow_unrestricted_rpcs', 'allowUnrestrictedRpcs'],
        ['allowed_http_hosts', 'allowedHttpHosts'],
        ['allowed_rpcs', 'allowedRpcs'],
        ['read_only_paths', 'readOnlyPaths'],
        ['read_write_paths', 'readWritePaths'],
      ]) {
        if (snakeKey in sb && camelKey in sb) {
          errors.push({
            ruleId: 'SIDECAR-DRIFT-04',
            severity: 'error',
            file,
            message: `${file} "sandbox" cannot specify both "${snakeKey}" and "${camelKey}" (protojson rejects duplicate fields).`,
          });
        }
      }
      for (const [val, fieldName, allowNull] of [
        [sb.disable_sandbox, 'disable_sandbox', false],
        [sb.disableSandbox, 'disableSandbox', false],
        [sb.allow_full_network, 'allow_full_network', false],
        [sb.allowFullNetwork, 'allowFullNetwork', false],
        [sb.allow_unrestricted_network, 'allow_unrestricted_network', true],
        [sb.allowUnrestrictedNetwork, 'allowUnrestrictedNetwork', true],
        [sb.allow_unrestricted_rpcs, 'allow_unrestricted_rpcs', false],
        [sb.allowUnrestrictedRpcs, 'allowUnrestrictedRpcs', false],
      ]) {
        if (val !== undefined && (!allowNull || val !== null) && typeof val !== 'boolean') {
          errors.push({
            ruleId: 'SIDECAR-DRIFT-04',
            severity: 'error',
            file,
            message: `${file} "sandbox.${fieldName}" must be a boolean when present.`,
          });
        }
      }
      for (const [val, fieldName, allowNull] of [
        [sb.allow_unrestricted_network, 'allow_unrestricted_network', true],
        [sb.allowUnrestrictedNetwork, 'allowUnrestrictedNetwork', true],
        [sb.allow_unrestricted_rpcs, 'allow_unrestricted_rpcs', false],
        [sb.allowUnrestrictedRpcs, 'allowUnrestrictedRpcs', false],
      ]) {
        if (typeof val === 'boolean' || (allowNull && val === null)) {
          warnings.push({
            ruleId: 'SIDECAR-SANDBOX-02',
            severity: 'warn',
            advisory: true,
            file,
            message: `${file} "sandbox.${fieldName}" (Antigravity 2.38.0+) is rejected by agy < 1.5.27 "plugin validate --strict" until the CLI proto schema catches up.`,
          });
        }
      }
      for (const [hosts, fieldName] of [
        [sb.allowed_http_hosts, 'allowed_http_hosts'],
        [sb.allowedHttpHosts, 'allowedHttpHosts'],
      ]) {
        if (
          hosts !== undefined &&
          (!Array.isArray(hosts) ||
            !hosts.every((h) => typeof h === 'string' && VALID_ALLOWED_HTTP_HOST_RE.test(h)))
        ) {
          errors.push({
            ruleId: 'SIDECAR-DRIFT-04',
            severity: 'error',
            file,
            message: `${file} "sandbox.${fieldName}" must be an array of multi-label ASCII hostnames (e.g. "api.github.com"; wildcards, IPs, and single-label hosts are rejected by Antigravity).`,
          });
        }
      }
      for (const [rpcs, fieldName] of [
        [sb.allowed_rpcs, 'allowed_rpcs'],
        [sb.allowedRpcs, 'allowedRpcs'],
      ]) {
        if (
          rpcs !== undefined &&
          (!Array.isArray(rpcs) ||
            !rpcs.every((r) => typeof r === 'string' && VALID_ALLOWED_RPC_RE.test(r)))
        ) {
          errors.push({
            ruleId: 'SIDECAR-DRIFT-04',
            severity: 'error',
            file,
            message: `${file} "sandbox.${fieldName}" must be an array of trimmed RPC method names or "/pkg.Service/Method" paths when present.`,
          });
        }
      }
      const explicitUnrestrictedNet =
        sb.allow_unrestricted_network !== undefined
          ? sb.allow_unrestricted_network
          : sb.allowUnrestrictedNetwork;
      const hasUnrestrictedNet =
        typeof explicitUnrestrictedNet === 'boolean'
          ? explicitUnrestrictedNet
          : sb.allow_full_network === true || sb.allowFullNetwork === true;
      const hasHttpHosts =
        (Array.isArray(sb.allowed_http_hosts) && sb.allowed_http_hosts.length > 0) ||
        (Array.isArray(sb.allowedHttpHosts) && sb.allowedHttpHosts.length > 0);
      if (hasUnrestrictedNet && hasHttpHosts) {
        warnings.push({
          ruleId: 'SIDECAR-SANDBOX-02',
          severity: 'warn',
          file,
          message: `${file} "sandbox.allowed_http_hosts" is redundant when unrestricted network access is enabled.`,
        });
      }
      const hasUnrestrictedRpcs =
        sb.allow_unrestricted_rpcs === true || sb.allowUnrestrictedRpcs === true;
      const hasAllowedRpcs =
        (Array.isArray(sb.allowed_rpcs) && sb.allowed_rpcs.length > 0) ||
        (Array.isArray(sb.allowedRpcs) && sb.allowedRpcs.length > 0);
      if (hasUnrestrictedRpcs && !hasUnrestrictedNet) {
        warnings.push({
          ruleId: 'SIDECAR-SANDBOX-02',
          severity: 'warn',
          file,
          message: `${file} "sandbox.allow_unrestricted_rpcs" is ignored by Antigravity unless "sandbox.allow_unrestricted_network" is also true.`,
        });
      }
      if (hasUnrestrictedRpcs && hasAllowedRpcs) {
        warnings.push({
          ruleId: 'SIDECAR-SANDBOX-02',
          severity: 'warn',
          file,
          message: `${file} "sandbox.allowed_rpcs" is redundant when "sandbox.allow_unrestricted_rpcs" is true.`,
        });
      } else if (hasUnrestrictedNet && hasAllowedRpcs) {
        warnings.push({
          ruleId: 'SIDECAR-SANDBOX-02',
          severity: 'warn',
          file,
          message: `${file} "sandbox.allowed_rpcs" is ignored when unrestricted network access is enabled (RPC allowlists require network isolation).`,
        });
      }
      const overlapsProtectedGeminiDirs = (rawPath) => {
        const stripped = rawPath
          .replace(/^(?:\\\\[?.]\\|\/\/[?.]\/)UNC[\\/]/i, '\\\\')
          .replace(/^(?:\\\\[?.]\\|\/\/[?.]\/)/, '');
        const slashed = stripped.replace(/\\/g, '/');
        const norm = (
          /^[A-Za-z]:\//.test(slashed)
            ? win32.normalize(slashed).replace(/\\/g, '/')
            : posix.normalize(slashed)
        ).replace(/(?<=.)\/+$/, '');
        return (
          /(?:^|\/)\.gemini\/(?:antigravity|config)(?:\/|$)/i.test(norm) ||
          /(?:^|\/)\.gemini$/i.test(norm) ||
          /^\/(?:(?:Users|home)(?:\/[^/]+)?|root)?$/i.test(norm) ||
          /^[A-Za-z]:\/?(?:Users(?:\/[^/]+)?)?$/i.test(norm)
        );
      };
      const checkSandboxPaths = (arr, fieldName) => {
        if (arr === undefined) return;
        if (!Array.isArray(arr) || !arr.every((p) => typeof p === 'string' && p.trim().length > 0)) {
          errors.push({
            ruleId: 'SIDECAR-DRIFT-04',
            severity: 'error',
            file,
            message: `${file} "sandbox.${fieldName}" must be an array of non-empty strings when present.`,
          });
          return;
        }
        for (const p of arr) {
          const hasSurroundingWs = p.trim() !== p;
          const isPosixAbs = p.startsWith('/');
          const isWinAbs =
            /^(?:\\\\[?.]\\(?:UNC[\\/][^\\/?]+[\\/][^\\/?]+|[A-Za-z]:[\\/])|[A-Za-z]:[\\/]|\\\\[^\\/?]+[\\/][^\\/?]+)/i.test(
              p
            );
          const isAbs = !hasSurroundingWs && (isPosixAbs || isWinAbs);
          if (!isAbs) {
            warnings.push({
              ruleId: 'SIDECAR-SANDBOX-01',
              severity: 'warn',
              file,
              message: `${file} "sandbox.${fieldName}" entry "${p}" is not an absolute path; SidecarManager.checkRequestedPath rejects untrimmed, relative, and "~/" paths.`,
            });
          } else if (overlapsProtectedGeminiDirs(p)) {
            warnings.push({
              ruleId: 'SIDECAR-SANDBOX-01',
              severity: 'warn',
              file,
              message: `${file} "sandbox.${fieldName}" entry "${p}" overlaps protected ~/.gemini/(antigravity|config) directories; set "sandbox": { "disable_sandbox": true } instead.`,
            });
          }
        }
      };
      checkSandboxPaths(sb.read_only_paths, 'read_only_paths');
      checkSandboxPaths(sb.readOnlyPaths, 'readOnlyPaths');
      checkSandboxPaths(sb.read_write_paths, 'read_write_paths');
      checkSandboxPaths(sb.readWritePaths, 'readWritePaths');
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Validates a `hub-manifest.json` object.
 * @param {object} hubManifest
 * @param {{ packageVersion?: string, file?: string }} [options]
 * @returns {{ valid: boolean, errors: Array<object>, warnings: Array<object> }}
 */
export function validateHubManifest(hubManifest, { packageVersion, file = 'hub-manifest.json' } = {}) {
  const errors = [];
  const warnings = [];

  if (!isPlainObject(hubManifest)) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-02',
      severity: 'error',
      file,
      message: `${file} must be a JSON object.`,
    });
    return { valid: false, errors, warnings };
  }

  if (typeof hubManifest.version !== 'string' || !hubManifest.version.trim()) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-01',
      severity: 'error',
      file,
      message: `${file} is missing a non-empty "version" string.`,
    });
  } else if (packageVersion && hubManifest.version !== packageVersion) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-01',
      severity: 'error',
      file,
      message: `${file} version "${hubManifest.version}" does not match package.json version "${packageVersion}".`,
    });
  }

  if (typeof hubManifest.id !== 'string' || !hubManifest.id.trim()) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-02',
      severity: 'error',
      file,
      message: `${file} requires a non-empty "id" string.`,
    });
  }

  if (typeof hubManifest.name !== 'string' || !hubManifest.name.trim()) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-02',
      severity: 'error',
      file,
      message: `${file} requires a non-empty "name" string.`,
    });
  }

  if (typeof hubManifest.tagline !== 'string' || !hubManifest.tagline.trim()) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-02',
      severity: 'error',
      file,
      message: `${file} requires a non-empty "tagline" string.`,
    });
  }

  if (
    !isPlainObject(hubManifest.author) ||
    typeof hubManifest.author.name !== 'string' ||
    !hubManifest.author.name.trim()
  ) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-02',
      severity: 'error',
      file,
      message: `${file} requires an "author" object with a non-empty "author.name" string.`,
    });
  }

  if (
    !Array.isArray(hubManifest.categories) ||
    hubManifest.categories.length === 0 ||
    !hubManifest.categories.every((c) => typeof c === 'string' && c.trim().length > 0)
  ) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-02',
      severity: 'error',
      file,
      message: `${file} requires a non-empty "categories" array of strings.`,
    });
  }

  if (!VALID_CAPABILITY_TIERS.has(hubManifest.capabilityTier)) {
    errors.push({
      ruleId: 'SIDECAR-DRIFT-02',
      severity: 'error',
      file,
      message: `${file} "capabilityTier" must be one of TIER_1_TELEMETRY, TIER_2_LOCAL_TOOLING, or TIER_3_AGENT_CONTROL.`,
    });
  }

  if (hubManifest.workspaceTriggers !== undefined) {
    if (!isPlainObject(hubManifest.workspaceTriggers)) {
      errors.push({
        ruleId: 'SIDECAR-DRIFT-03',
        severity: 'error',
        file,
        message: `${file} "workspaceTriggers" must be an object when present.`,
      });
    } else if (hubManifest.workspaceTriggers.files !== undefined) {
      if (!Array.isArray(hubManifest.workspaceTriggers.files)) {
        errors.push({
          ruleId: 'SIDECAR-DRIFT-03',
          severity: 'error',
          file,
          message: `${file} "workspaceTriggers.files" must be an array of relative file patterns.`,
        });
      } else {
        for (const entry of hubManifest.workspaceTriggers.files) {
          const invalid =
            typeof entry !== 'string' ||
            entry.trim() === '' ||
            entry.trim() === '*' ||
            entry.startsWith('/') ||
            entry.startsWith('\\') ||
            /^[a-zA-Z]:/.test(entry) ||
            entry.includes('..');
          if (invalid) {
            errors.push({
              ruleId: 'SIDECAR-DRIFT-03',
              severity: 'error',
              file,
              message: `${file} "workspaceTriggers.files" contains unsafe or overly broad pattern "${String(entry)}".`,
            });
          }
        }
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

const VALID_HOOK_EVENTS = new Set([
  'SessionStart',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'PostToolUseFailure',
  'Stop',
  'SubagentStop',
  'Notification',
  'PreCompact',
  'SessionEnd',
  'BeforeAgent',
  'AfterAgent',
  'BeforeTool',
  'AfterTool',
  'PreInvocation',
  'PostInvocation',
  'beforeSubmitPrompt',
  'preToolUse',
  'postToolUse',
  'sessionStart',
  'stop',
]);

const MCP_PREFIX_RE = /^(?:\^|\(\?:|\()*mcp__/;

// Splits a matcher on top-level `|` only (outside `(...)` and `[...]`).
function splitTopLevelAlternatives(raw) {
  const out = [];
  let paren = 0;
  let bracket = false;
  let start = 0;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\') {
      i++;
      continue;
    }
    if (ch === '[' && !bracket) bracket = true;
    else if (ch === ']' && bracket) bracket = false;
    else if (!bracket && ch === '(') paren++;
    else if (!bracket && ch === ')') paren = Math.max(0, paren - 1);
    else if (!bracket && paren === 0 && ch === '|') {
      out.push(raw.slice(start, i).trim());
      start = i + 1;
    }
  }
  out.push(raw.slice(start).trim());
  return out.filter(Boolean);
}

// Rewrites the `mcp__<server>__<tool>` alternatives of a hook matcher the way
// agy-plugin-porter's remapMatcher does (lib/hook-compiler.mjs), so a native
// plugin linted by Hangar and a ported one get the same matcher: agy's generic
// `call_mcp_tool|mcp_tool`, plus the eager `mcp_<server>_<tool>` name agy gives
// MCP tools it loads up front. Other alternatives are kept as they are.
function remapMcpMatcher(matcher) {
  const next = new Set();
  for (const alt of splitTopLevelAlternatives(matcher)) {
    if (!alt.includes('mcp__')) {
      next.add(alt);
      continue;
    }
    next.add('call_mcp_tool');
    next.add('mcp_tool');
    if (!MCP_PREFIX_RE.test(alt)) continue;
    try {
      new RegExp(`^(?:${alt})$`);
    } catch {
      continue;
    }
    const eager = alt.replace(/^(\^?)mcp_+/, '$1mcp_').replace(/_{2,}/g, '_');
    next.add(eager.endsWith('_') ? `${eager}.*` : eager);
  }
  return [...next].sort().join('|');
}

function inspectHooksTree(node, { relFile, targetDir, fix, errors, warnings, onFix }, parentIsArray = false) {
  if (Array.isArray(node)) {
    for (const item of node) {
      inspectHooksTree(item, { relFile, targetDir, fix, errors, warnings, onFix }, true);
    }
    return;
  }
  if (!isPlainObject(node)) return;

  if (Array.isArray(node.modules)) {
    warnings.push({
      ruleId: 'HOOK-DIALECT-01',
      severity: 'warn',
      file: relFile,
      message: `${relFile} contains non-standard Claude Mods "modules" array.`,
    });
  }

  if (!parentIsArray) {
    for (const [eventKey, eventVal] of Object.entries(node)) {
      if (eventKey === 'modules' || !Array.isArray(eventVal)) continue;
      if (!VALID_HOOK_EVENTS.has(eventKey)) {
        errors.push({
          ruleId: 'HOOK-SCHEMA-01',
          severity: 'error',
          file: relFile,
          message: `Unknown hook event "${eventKey}" in ${relFile}.`,
        });
      }
    }
  }

  if (typeof node.matcher === 'string' && node.matcher.includes('mcp__')) {
    if (fix) {
      node.matcher = remapMcpMatcher(node.matcher);
      onFix();
    } else {
      errors.push({
        ruleId: 'BIGIN-01',
        severity: 'error',
        file: relFile,
        message: `Hook matcher "${node.matcher}" in ${relFile} uses "mcp__*" instead of "call_mcp_tool|mcp_tool" plus eager "mcp_<server>_<tool>" names.`,
      });
    }
  }

  if (typeof node.command === 'string') {
    const hookVarRe = /(?:\$\{(?:PLUGIN_ROOT|CLAUDE_PLUGIN_ROOT|GEMINI_PLUGIN_PATH|extensionPath)\}|\$(?:PLUGIN_ROOT|CLAUDE_PLUGIN_ROOT|GEMINI_PLUGIN_PATH)\b)/;
    const hookVarSlashRe = /(?:\$\{(?:PLUGIN_ROOT|CLAUDE_PLUGIN_ROOT|GEMINI_PLUGIN_PATH|extensionPath)\}|\$(?:PLUGIN_ROOT|CLAUDE_PLUGIN_ROOT|GEMINI_PLUGIN_PATH)\b)\//g;
    const hookVarBareRe = /(?:\$\{(?:PLUGIN_ROOT|CLAUDE_PLUGIN_ROOT|GEMINI_PLUGIN_PATH|extensionPath)\}|\$(?:PLUGIN_ROOT|CLAUDE_PLUGIN_ROOT|GEMINI_PLUGIN_PATH)\b)/g;
    if (hookVarRe.test(node.command)) {
      if (fix) {
        node.command = node.command.replace(hookVarSlashRe, './').replace(hookVarBareRe, '.');
        onFix?.();
      } else {
        warnings.push({
          ruleId: 'VAR-HOOK-01',
          severity: 'warn',
          file: relFile,
          message: `Hook command in ${relFile} contains unexpanded \${PLUGIN_ROOT}/\${CLAUDE_PLUGIN_ROOT}; Antigravity sets cwd to plugin root without expanding command templates: ${node.command}`,
        });
      }
    }
    const cmd = node.command;
    const hasPosixSubshell = cmd.includes('$(cat)');
    const hasShWithoutNode =
      !/^\s*node\b/.test(cmd) && /(?:^|\s|["'./\\])[\w./\\-]+\.sh(?:\s|["']|$)/.test(cmd);
    if (hasPosixSubshell || hasShWithoutNode) {
      warnings.push({
        ruleId: 'WIN-SOC-01',
        severity: 'warn',
        file: relFile,
        message: `Hook command in ${relFile} uses POSIX subshell $(cat) or .sh script without a node wrapper: ${cmd}`,
      });
    }
    if (targetDir) {
      const relScriptMatch = cmd.match(
        /(?:^|\s)(?:(?:\.\/|\$\{(?:PLUGIN_ROOT|CLAUDE_PLUGIN_ROOT)\}\/)([\w./-]+\.(?:m?[jt]s|c[jt]s|sh|py))|((?:scripts|hooks)\/[\w./-]+\.(?:m?[jt]s|c[jt]s|sh|py)))(?:\s|$)/
      );
      const scriptRel = relScriptMatch?.[1] || relScriptMatch?.[2];
      if (scriptRel) {
        if (!existsSync(join(targetDir, scriptRel))) {
          warnings.push({
            ruleId: 'HOOK-SCHEMA-02',
            severity: 'warn',
            file: relFile,
            message: `Hook command in ${relFile} references missing script "${scriptRel}".`,
          });
        }
      }
    }
  }

  for (const val of Object.values(node)) {
    if (val && typeof val === 'object') {
      inspectHooksTree(val, { relFile, targetDir, fix, errors, warnings, onFix }, false);
    }
  }
}

/**
 * Lints (and optionally autofixes) a sidecar or plugin directory.
 * @param {string} targetDir
 * @param {{ fix?: boolean, strict?: boolean }} [options]
 * @returns {{ valid: boolean, errors: Array<object>, warnings: Array<object>, fixedCount: number }}
 */
function verifyContainedTarget(realRoot, rootDir, relPath, errors) {
  const normalizedRel = relPath.replace(/\\/g, '/');
  const parts = normalizedRel.split('/').filter(Boolean);
  let cur = rootDir;
  for (const part of parts) {
    cur = join(cur, part);
    let st;
    try {
      st = lstatSync(cur);
    } catch (err) {
      if (err?.code === 'ENOENT') {
        return { exists: false, safe: true, fullPath: join(rootDir, relPath) };
      }
      errors.push({
        ruleId: 'PATH-CONTAIN-01',
        severity: 'error',
        file: normalizedRel,
        message: `Unable to stat "${normalizedRel}": ${err?.message || String(err)}`,
      });
      return { exists: false, safe: false, fullPath: join(rootDir, relPath) };
    }
    if (st.isSymbolicLink()) {
      errors.push({
        ruleId: 'PATH-CONTAIN-01',
        severity: 'error',
        file: normalizedRel,
        message: `Refusing to follow symbolic link "${normalizedRel}" outside or inside target directory.`,
      });
      return { exists: true, safe: false, fullPath: join(rootDir, relPath) };
    }
  }
  const fullPath = join(rootDir, relPath);
  if (realRoot) {
    try {
      const realFull = realpathSync.native(fullPath);
      const relReal = relative(realRoot, realFull);
      if (relReal === '..' || relReal.startsWith(`..${sep}`) || isAbsolute(relReal)) {
        errors.push({
          ruleId: 'PATH-CONTAIN-01',
          severity: 'error',
          file: normalizedRel,
          message: `Resolved path for "${normalizedRel}" escapes target directory.`,
        });
        return { exists: true, safe: false, fullPath };
      }
    } catch {
      return { exists: false, safe: false, fullPath };
    }
  }
  return { exists: true, safe: true, fullPath };
}

function stripJsoncComments(source) {
  let out = '';
  let inString = false;
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (inString) {
      out += ch;
      if (ch === '\\' && i + 1 < source.length) {
        out += source[i + 1];
        i += 2;
        continue;
      }
      if (ch === '"') inString = false;
      i++;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      i++;
      continue;
    }
    if (ch === '/' && source[i + 1] === '/') {
      i += 2;
      while (i < source.length && source[i] !== '\n' && source[i] !== '\r') i++;
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      if (end === -1) {
        throw new SyntaxError('Unterminated block comment in JSONC');
      }
      let hadNewline = false;
      for (let k = i; k < end + 2; k++) {
        if (source[k] === '\n') {
          out += '\n';
          hadNewline = true;
        }
      }
      if (!hadNewline) out += ' ';
      i = end + 2;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function stripJsoncTrailingCommas(source) {
  let out = '';
  let inString = false;
  let lastSig = '';
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      out += ch;
      if (ch === '\\' && i + 1 < source.length) {
        out += source[i + 1];
        i++;
        continue;
      }
      if (ch === '"') {
        inString = false;
        lastSig = '"';
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === ',') {
      let j = i + 1;
      while (j < source.length && /\s/.test(source[j])) j++;
      if (
        (source[j] === '}' || source[j] === ']') &&
        lastSig !== '' &&
        lastSig !== '[' &&
        lastSig !== '{' &&
        lastSig !== ','
      ) {
        continue;
      }
    }
    out += ch;
    if (!/\s/.test(ch)) lastSig = ch;
  }
  return out;
}

function inspectSvgWallpaperText(svgText) {
  let idx = 0;
  const len = svgText.length;
  let hasDtdSubset = false;
  while (idx < len) {
    while (idx < len && /\s/.test(svgText[idx])) idx++;
    if (svgText.startsWith('<!--', idx)) {
      const end = svgText.indexOf('-->', idx + 4);
      if (end === -1) return { hasDtdSubset, hasSvgNs: false };
      idx = end + 3;
      continue;
    }
    if (svgText.startsWith('<?', idx)) {
      const end = svgText.indexOf('?>', idx + 2);
      if (end === -1) return { hasDtdSubset, hasSvgNs: false };
      idx = end + 2;
      continue;
    }
    if (
      svgText.slice(idx, idx + 9).toUpperCase() === '<!DOCTYPE' &&
      idx + 9 < len &&
      /\s/.test(svgText[idx + 9])
    ) {
      idx += 9;
      let quote = '';
      let bracketDepth = 0;
      let closed = false;
      while (idx < len) {
        const ch = svgText[idx++];
        if (quote) {
          if (ch === quote) quote = '';
          continue;
        }
        if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === '[') {
          hasDtdSubset = true;
          bracketDepth++;
        } else if (ch === ']' && bracketDepth > 0) {
          bracketDepth--;
        } else if (ch === '>' && bracketDepth === 0) {
          closed = true;
          break;
        }
      }
      if (!closed) return { hasDtdSubset, hasSvgNs: false };
      continue;
    }
    break;
  }
  if (!svgText.startsWith('<svg', idx)) return { hasDtdSubset, hasSvgNs: false };
  const afterTag = svgText[idx + 4];
  if (afterTag !== ' ' && afterTag !== '\t' && afterTag !== '\n' && afterTag !== '\r' && afterTag !== '>' && afterTag !== '/') {
    return { hasDtdSubset, hasSvgNs: false };
  }
  let scan = idx + 4;
  let quote = '';
  let tagEnd = -1;
  while (scan < len) {
    const ch = svgText[scan];
    if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '>') {
      tagEnd = scan;
      break;
    }
    scan++;
  }
  if (tagEnd === -1) return { hasDtdSubset, hasSvgNs: false };
  const attrs = svgText.slice(idx + 4, tagEnd);
  let aIdx = 0;
  let hasSvgNs = false;
  while (aIdx < attrs.length) {
    while (aIdx < attrs.length && /\s/.test(attrs[aIdx])) aIdx++;
    if (aIdx >= attrs.length || attrs[aIdx] === '/') break;
    const nameStart = aIdx;
    while (aIdx < attrs.length && !/[\s=/>"']/.test(attrs[aIdx])) aIdx++;
    const attrName = attrs.slice(nameStart, aIdx);
    if (!attrName) break;
    while (aIdx < attrs.length && /\s/.test(attrs[aIdx])) aIdx++;
    if (attrs[aIdx] !== '=') continue;
    aIdx++;
    while (aIdx < attrs.length && /\s/.test(attrs[aIdx])) aIdx++;
    const q = attrs[aIdx];
    if (q !== '"' && q !== "'") {
      while (aIdx < attrs.length && !/\s/.test(attrs[aIdx])) aIdx++;
      continue;
    }
    aIdx++;
    const valStart = aIdx;
    while (aIdx < attrs.length && attrs[aIdx] !== q) aIdx++;
    const attrVal = attrs.slice(valStart, aIdx);
    if (aIdx < attrs.length && attrs[aIdx] === q) aIdx++;
    if (attrName === 'xmlns' && attrVal === 'http://www.w3.org/2000/svg') {
      hasSvgNs = true;
    }
  }
  return { hasDtdSubset, hasSvgNs };
}

/**
 * Parses a JSONC string (supporting `//` and `/* *\/` comments and trailing commas).
 * @param {string} raw
 * @returns {any}
 */
export function parseJsoncSafe(raw) {
  if (typeof raw !== 'string') {
    throw new SyntaxError('JSONC input must be a string');
  }
  const clean = raw.replace(/^\uFEFF/, '');
  const noComments = stripJsoncComments(clean);
  const noTrailing = stripJsoncTrailingCommas(noComments);
  return JSON.parse(noTrailing);
}

/**
 * Validates a plugin UI theme definition (`themes/<id>.json`, Antigravity 2.41.3+).
 * @param {object} themeObj
 * @param {{ targetDir?: string, realTargetDir?: string, file?: string, defaultId?: string }} [options]
 * @returns {{ valid: boolean, errors: Array<object>, warnings: Array<object>, resolvedId: string, resolvedLabel: string, resolvedMode: string }}
 */
export function validateThemeJson(
  themeObj,
  { targetDir, realTargetDir, file = 'themes/theme.json', defaultId = '' } = {}
) {
  const errors = [];
  const warnings = [];

  if (!isPlainObject(themeObj)) {
    errors.push({
      ruleId: 'THEME-SCHEMA-01',
      severity: 'error',
      file,
      message: `${file} must be a JSON object.`,
    });
    return { valid: false, errors, warnings, resolvedId: defaultId, resolvedLabel: defaultId, resolvedMode: 'dark' };
  }

  for (const key of Object.keys(themeObj)) {
    if (!THEME_TOP_LEVEL_KEYS.has(key)) {
      warnings.push({
        ruleId: 'THEME-SCHEMA-01',
        severity: 'warn',
        file,
        message: `${file} contains unrecognized top-level field "${key}" (discarded by Antigravity).`,
      });
    }
  }

  let resolvedId = String(defaultId || '').trim();
  if (themeObj.id !== undefined) {
    if (typeof themeObj.id !== 'string' || !themeObj.id.trim()) {
      errors.push({
        ruleId: 'THEME-SCHEMA-01',
        severity: 'error',
        file,
        message: `${file} "id" must be a non-empty string when present.`,
      });
    } else {
      resolvedId = themeObj.id.trim();
    }
  }

  let resolvedLabel = resolvedId;
  if (themeObj.label !== undefined) {
    if (typeof themeObj.label !== 'string' || !themeObj.label.trim()) {
      errors.push({
        ruleId: 'THEME-SCHEMA-01',
        severity: 'error',
        file,
        message: `${file} "label" must be a non-empty string when present.`,
      });
    } else {
      resolvedLabel = themeObj.label.trim();
    }
  }

  let resolvedMode = 'dark';
  if (themeObj.mode !== undefined) {
    if (typeof themeObj.mode !== 'string') {
      errors.push({
        ruleId: 'THEME-SCHEMA-01',
        severity: 'error',
        file,
        message: `${file} "mode" must be "dark" or "light" when present.`,
      });
    } else {
      const m = themeObj.mode.trim().toLowerCase();
      if (m !== 'light' && m !== 'dark') {
        warnings.push({
          ruleId: 'THEME-SCHEMA-01',
          severity: 'warn',
          file,
          message: `${file} "mode" ("${themeObj.mode}") is not "light" or "dark"; Antigravity defaults to "dark".`,
        });
      }
      resolvedMode = m === 'light' ? 'light' : 'dark';
    }
  }

  const isReservedLabel =
    resolvedLabel in Object.prototype ||
    THEME_RESERVED_LABELS_BOTH.has(resolvedLabel) ||
    (resolvedMode === 'light' && THEME_RESERVED_LABELS_LIGHT.has(resolvedLabel)) ||
    (resolvedMode === 'dark' && THEME_RESERVED_LABELS_DARK.has(resolvedLabel));
  if (isReservedLabel) {
    warnings.push({
      ruleId: 'THEME-LABEL-01',
      severity: 'warn',
      file,
      message: `${file} uses reserved built-in theme label "${resolvedLabel}" for mode "${resolvedMode}", which Antigravity ignores.`,
    });
  }

  if (themeObj.seeds !== undefined) {
    if (!isPlainObject(themeObj.seeds)) {
      errors.push({
        ruleId: 'THEME-SCHEMA-01',
        severity: 'error',
        file,
        message: `${file} "seeds" must be an object when present.`,
      });
    } else {
      for (const [k, v] of Object.entries(themeObj.seeds)) {
        if (THEME_CORE_SEED_KEYS.has(k)) {
          if (typeof v !== 'string' || !THEME_OPAQUE_HEX_RE.test(v.trim())) {
            warnings.push({
              ruleId: 'THEME-COLOR-01',
              severity: 'warn',
              file,
              message: `${file} core seed "seeds.${k}" must be an opaque #rgb or #rrggbb hex color (got ${JSON.stringify(v)}); Antigravity drops alpha or invalid values.`,
            });
          }
        } else if (THEME_EXTRA_SEED_KEYS.has(k)) {
          if (typeof v !== 'string' || !THEME_ALPHA_HEX_RE.test(v.trim())) {
            warnings.push({
              ruleId: 'THEME-COLOR-01',
              severity: 'warn',
              file,
              message: `${file} extra seed "seeds.${k}" must be a #rgb, #rgba, #rrggbb, or #rrggbbaa hex color (got ${JSON.stringify(v)}).`,
            });
          }
        } else {
          warnings.push({
            ruleId: 'THEME-SCHEMA-01',
            severity: 'warn',
            file,
            message: `${file} contains unrecognized seed key "seeds.${k}" (discarded by Antigravity).`,
          });
        }
      }
    }
  }

  if (themeObj.syntax !== undefined) {
    if (!isPlainObject(themeObj.syntax)) {
      errors.push({
        ruleId: 'THEME-SCHEMA-01',
        severity: 'error',
        file,
        message: `${file} "syntax" must be an object when present.`,
      });
    } else {
      for (const [k, v] of Object.entries(themeObj.syntax)) {
        if (!THEME_SYNTAX_KEYS.has(k)) {
          warnings.push({
            ruleId: 'THEME-SCHEMA-01',
            severity: 'warn',
            file,
            message: `${file} contains unrecognized Prism syntax token "syntax.${k}" (discarded by Antigravity).`,
          });
        } else if (typeof v !== 'string' || !THEME_ALPHA_HEX_RE.test(v.trim())) {
          warnings.push({
            ruleId: 'THEME-COLOR-01',
            severity: 'warn',
            file,
            message: `${file} syntax color "syntax.${k}" must be a valid hex color (got ${JSON.stringify(v)}).`,
          });
        }
      }
    }
  }

  if (themeObj.wallpapers !== undefined) {
    if (!isPlainObject(themeObj.wallpapers)) {
      errors.push({
        ruleId: 'THEME-SCHEMA-01',
        severity: 'error',
        file,
        message: `${file} "wallpapers" must be an object when present.`,
      });
    } else {
      const resolvedRoot = targetDir ? resolve(targetDir) : '';
      let effectiveRealRoot = realTargetDir || '';
      if (resolvedRoot && !effectiveRealRoot && existsSync(resolvedRoot)) {
        try {
          effectiveRealRoot = realpathSync.native(resolvedRoot);
        } catch {
          effectiveRealRoot = resolvedRoot;
        }
      }

      for (const [surface, cfg] of Object.entries(themeObj.wallpapers)) {
        if (!THEME_WALLPAPER_SURFACES.has(surface)) {
          warnings.push({
            ruleId: 'THEME-SCHEMA-01',
            severity: 'warn',
            file,
            message: `${file} contains unrecognized wallpaper surface "wallpapers.${surface}" (allowed: home, chat, chatColumn).`,
          });
          continue;
        }
        if (!isPlainObject(cfg)) {
          errors.push({
            ruleId: 'THEME-WALLPAPER-01',
            severity: 'error',
            file,
            message: `${file} "wallpapers.${surface}" must be an object.`,
          });
          continue;
        }
        if (cfg.rendering !== undefined && cfg.rendering !== 'auto' && cfg.rendering !== 'pixelated') {
          warnings.push({
            ruleId: 'THEME-WALLPAPER-01',
            severity: 'warn',
            file,
            message: `${file} "wallpapers.${surface}.rendering" must be "auto" or "pixelated" (got ${JSON.stringify(cfg.rendering)}).`,
          });
        }
        if (
          cfg.opacity !== undefined &&
          (typeof cfg.opacity !== 'number' || !Number.isFinite(cfg.opacity) || cfg.opacity <= 0 || cfg.opacity > 1)
        ) {
          warnings.push({
            ruleId: 'THEME-WALLPAPER-01',
            severity: 'warn',
            file,
            message: `${file} "wallpapers.${surface}.opacity" must be a finite number in (0, 1] (got ${JSON.stringify(cfg.opacity)}).`,
          });
        }
        if (typeof cfg.src !== 'string' || !cfg.src.trim()) {
          errors.push({
            ruleId: 'THEME-WALLPAPER-01',
            severity: 'error',
            file,
            message: `${file} "wallpapers.${surface}.src" must be a non-empty relative path.`,
          });
          continue;
        }
        const rawSrc = cfg.src.trim();
        if (
          /^[a-z][a-z0-9+.-]*:/i.test(rawSrc) ||
          isAbsolute(rawSrc) ||
          win32.isAbsolute(rawSrc) ||
          rawSrc.startsWith('/') ||
          rawSrc.startsWith('\\')
        ) {
          errors.push({
            ruleId: 'THEME-WALLPAPER-01',
            severity: 'error',
            file,
            message: `${file} "wallpapers.${surface}.src" ("${rawSrc}") must be a relative path inside the plugin directory (URLs and absolute paths are rejected).`,
          });
          continue;
        }
        const normalizedRelSrc = posix.normalize(rawSrc.replace(/\\/g, '/'));
        if (normalizedRelSrc === '..' || normalizedRelSrc.startsWith('../')) {
          errors.push({
            ruleId: 'PATH-CONTAIN-01',
            severity: 'error',
            file,
            message: `${file} "wallpapers.${surface}.src" ("${rawSrc}") escapes the plugin directory.`,
          });
          continue;
        }
        const ext = extname(normalizedRelSrc).toLowerCase();
        if (ext !== '.svg' && !THEME_RASTER_EXTS.has(ext)) {
          errors.push({
            ruleId: 'THEME-WALLPAPER-01',
            severity: 'error',
            file,
            message: `${file} "wallpapers.${surface}.src" ("${rawSrc}") must be a .svg, .png, .jpg, .jpeg or .webp image.`,
          });
          continue;
        }
        if (resolvedRoot) {
          const assetCheck = verifyContainedTarget(effectiveRealRoot, resolvedRoot, normalizedRelSrc, errors);
          if (!assetCheck.exists) {
            errors.push({
              ruleId: 'THEME-WALLPAPER-01',
              severity: 'error',
              file,
              message: `${file} "wallpapers.${surface}.src" references missing file "${rawSrc}".`,
            });
            continue;
          }
          if (!assetCheck.safe) continue;
          const isSvg = ext === '.svg';
          const fileRes = openAndStatRegularFile(assetCheck.fullPath, {
            maxBytes: isSvg ? MAX_THEME_SVG_BYTES : MAX_THEME_RASTER_BYTES,
            readUtf8: isSvg,
          });
          if (!fileRes.ok) {
            if (fileRes.reason === 'symlink') {
              errors.push({
                ruleId: 'PATH-CONTAIN-01',
                severity: 'error',
                file,
                message: `${file} "wallpapers.${surface}.src" ("${rawSrc}") refuses symbolic links.`,
              });
            } else if (fileRes.reason === 'not-file') {
              errors.push({
                ruleId: 'THEME-WALLPAPER-01',
                severity: 'error',
                file,
                message: `${file} "wallpapers.${surface}.src" ("${rawSrc}") must be a regular file.`,
              });
            } else if (fileRes.reason === 'hardlink') {
              errors.push({
                ruleId: 'PATH-CONTAIN-01',
                severity: 'error',
                file,
                message: `${file} "wallpapers.${surface}.src" ("${rawSrc}") refuses hard-linked files (nlink=${fileRes.st.nlink}).`,
              });
            } else if (fileRes.reason === 'too-large') {
              errors.push({
                ruleId: 'THEME-SIZE-01',
                severity: 'error',
                file,
                message: isSvg
                  ? `${file} "wallpapers.${surface}.src" ("${rawSrc}") exceeds 512 KiB SVG limit (${fileRes.st.size} bytes).`
                  : `${file} "wallpapers.${surface}.src" ("${rawSrc}") exceeds 4 MiB raster limit (${fileRes.st.size} bytes).`,
              });
            } else if (isSvg && fileRes.err?.code !== 'ENOENT') {
              errors.push({
                ruleId: 'THEME-WALLPAPER-01',
                severity: 'error',
                file,
                message: `${file} cannot read SVG wallpaper "${rawSrc}": ${fileRes.err?.message || String(fileRes.err)}`,
              });
            }
            continue;
          }
          if (isSvg) {
            const svgText = fileRes.text.replace(/^\uFEFF/, '');
            const { hasDtdSubset, hasSvgNs } = inspectSvgWallpaperText(svgText);
            if (hasDtdSubset) {
              errors.push({
                ruleId: 'THEME-WALLPAPER-01',
                severity: 'error',
                file,
                message: `${file} SVG wallpaper "${rawSrc}" must not declare a DTD internal subset.`,
              });
            }
            if (!hasSvgNs) {
              errors.push({
                ruleId: 'THEME-WALLPAPER-01',
                severity: 'error',
                file,
                message: `${file} SVG wallpaper "${rawSrc}" root element must be <svg xmlns="http://www.w3.org/2000/svg">.`,
              });
            }
          }
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    resolvedId,
    resolvedLabel,
    resolvedMode,
  };
}

function openAndStatRegularFile(fullPath, { maxBytes, readUtf8 = false } = {}) {
  const openFlags = fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW || 0);
  let fd = -1;
  let phase = 'open';
  try {
    fd = openSync(fullPath, openFlags);
    const st = fstatSync(fd);
    if (!st.isFile()) return { ok: false, reason: 'not-file', st };
    if (typeof st.nlink === 'number' && st.nlink > 1) return { ok: false, reason: 'hardlink', st };
    if (maxBytes != null && st.size > maxBytes) return { ok: false, reason: 'too-large', st };
    phase = 'read';
    const text = readUtf8 ? readFileSync(fd, 'utf8') : '';
    return { ok: true, st, text };
  } catch (err) {
    if (err?.code === 'ELOOP') return { ok: false, reason: 'symlink', err, phase };
    if (err?.code === 'EISDIR') return { ok: false, reason: 'not-file', err, phase };
    return { ok: false, reason: 'error', err, phase };
  } finally {
    if (fd >= 0) {
      try {
        closeSync(fd);
      } catch {}
    }
  }
}

function lintPluginThemes(realTargetDir, resolvedTargetDir, errors, warnings) {
  const themesDirCheck = verifyContainedTarget(realTargetDir, resolvedTargetDir, 'themes', errors);
  if (!themesDirCheck.exists || !themesDirCheck.safe) return;
  let dirEntries;
  try {
    dirEntries = readdirSync(themesDirCheck.fullPath, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0
    );
  } catch {
    return;
  }

  const jsonEntries = [];
  for (const entry of dirEntries) {
    if (!entry.name.toLowerCase().endsWith('.json')) continue;
    const relTheme = `themes/${entry.name}`;
    if (entry.isSymbolicLink()) {
      errors.push({
        ruleId: 'PATH-CONTAIN-01',
        severity: 'error',
        file: relTheme,
        message: `Refusing to follow symbolic link "${relTheme}".`,
      });
      continue;
    }
    if (!entry.isFile()) continue;
    jsonEntries.push(entry);
  }

  if (jsonEntries.length > MAX_THEME_FILES_PER_PLUGIN) {
    warnings.push({
      ruleId: 'THEME-SCHEMA-01',
      severity: 'warn',
      file: 'themes',
      message: `Plugin declares ${jsonEntries.length} theme files under "themes/", exceeding Antigravity's 32-theme per-plugin limit.`,
    });
  }

  const seenIds = new Map();
  for (const entry of jsonEntries) {
    const relTheme = `themes/${entry.name}`;
    const check = verifyContainedTarget(realTargetDir, resolvedTargetDir, relTheme, errors);
    if (!check.exists || !check.safe) continue;
    const fileRes = openAndStatRegularFile(check.fullPath, {
      maxBytes: MAX_THEME_FILE_BYTES,
      readUtf8: true,
    });
    if (!fileRes.ok) {
      if (fileRes.reason === 'symlink') {
        errors.push({
          ruleId: 'PATH-CONTAIN-01',
          severity: 'error',
          file: relTheme,
          message: `Refusing to follow symbolic link "${relTheme}".`,
        });
      } else if (fileRes.reason === 'hardlink') {
        errors.push({
          ruleId: 'PATH-CONTAIN-01',
          severity: 'error',
          file: relTheme,
          message: `${relTheme} refuses hard-linked files (nlink=${fileRes.st.nlink}).`,
        });
      } else if (fileRes.reason === 'too-large') {
        errors.push({
          ruleId: 'THEME-SIZE-01',
          severity: 'error',
          file: relTheme,
          message: `${relTheme} exceeds the 64 KiB (65536 bytes) theme file size limit (${fileRes.st.size} bytes).`,
        });
      } else if (fileRes.err?.code !== 'ENOENT') {
        errors.push({
          ruleId: 'JSON-PARSE-01',
          severity: 'error',
          file: relTheme,
          message: `Invalid JSONC in ${relTheme}: ${fileRes.err?.message || String(fileRes.err)}`,
        });
      }
      continue;
    }
    if (fileRes.text.startsWith('\uFEFF')) {
      errors.push({
        ruleId: 'JSON-BOM-01',
        severity: 'error',
        file: relTheme,
        message: `${relTheme} starts with a UTF-8 byte order mark (BOM), which the Antigravity loader rejects.`,
      });
    }
    let parsedTheme;
    try {
      parsedTheme = parseJsoncSafe(fileRes.text);
    } catch (err) {
      errors.push({
        ruleId: 'JSON-PARSE-01',
        severity: 'error',
        file: relTheme,
        message: `Invalid JSONC in ${relTheme}: ${err?.message || String(err)}`,
      });
      continue;
    }
    const defaultId = entry.name.replace(/\.json$/i, '');
    const res = validateThemeJson(parsedTheme, {
      targetDir: resolvedTargetDir,
      realTargetDir,
      file: relTheme,
      defaultId,
    });
    errors.push(...res.errors);
    warnings.push(...res.warnings);
    if (res.resolvedId) {
      if (seenIds.has(res.resolvedId)) {
        warnings.push({
          ruleId: 'THEME-DUP-01',
          severity: 'warn',
          file: relTheme,
          message: `${relTheme} declares duplicate theme id "${res.resolvedId}" (already declared in "${seenIds.get(res.resolvedId)}"); Antigravity keeps only the first file loaded.`,
        });
      } else {
        seenIds.set(res.resolvedId, relTheme);
      }
    }
  }
}

function checkUtf8Bom(fullPath, file, errors) {
  try {
    const raw = readFileSync(fullPath, 'utf8');
    if (raw.startsWith('\uFEFF')) {
      errors.push({
        ruleId: 'JSON-BOM-01',
        severity: 'error',
        file,
        message: `${file} starts with a UTF-8 byte order mark (BOM), which the Antigravity loader rejects.`,
      });
    }
  } catch {
    // Unreadable file is handled by subsequent JSON reader
  }
}

export function lintPluginOrSidecar(targetDir, { fix = false, strict = false } = {}) {
  const errors = [];
  const warnings = [];
  let fixedCount = 0;

  const resolvedTargetDir = resolve(targetDir);
  let realTargetDir = '';
  if (existsSync(resolvedTargetDir)) {
    try {
      realTargetDir = realpathSync.native(resolvedTargetDir);
    } catch {
      realTargetDir = resolvedTargetDir;
    }
  }

  let pkg = null;
  const pkgCheck = verifyContainedTarget(realTargetDir, resolvedTargetDir, 'package.json', errors);
  if (pkgCheck.exists && pkgCheck.safe) {
    try {
      const parsedPkg = readJsonSafe(pkgCheck.fullPath, null, { strict: true });
      if (!isPlainObject(parsedPkg)) {
        errors.push({
          ruleId: 'JSON-PARSE-01',
          severity: 'error',
          file: 'package.json',
          message: 'package.json must be a JSON object.',
        });
      } else {
        pkg = parsedPkg;
      }
    } catch (err) {
      errors.push({
        ruleId: 'JSON-PARSE-01',
        severity: 'error',
        file: 'package.json',
        message: `Invalid JSON in package.json: ${err?.message || String(err)}`,
      });
    }
  }
  const packageVersion =
    isPlainObject(pkg) && typeof pkg.version === 'string' && pkg.version.trim()
      ? pkg.version.trim()
      : undefined;

  let validatedPluginJson = null;
  const pluginCheck = verifyContainedTarget(realTargetDir, resolvedTargetDir, 'plugin.json', errors);
  if (pluginCheck.exists && pluginCheck.safe) {
    checkUtf8Bom(pluginCheck.fullPath, 'plugin.json', errors);
    try {
      const parsedPlugin = readJsonSafe(pluginCheck.fullPath, null, { strict: true });
      if (!isPlainObject(parsedPlugin)) {
        errors.push({
          ruleId: 'PLUGIN-SCHEMA-01',
          severity: 'error',
          file: 'plugin.json',
          message: 'plugin.json must be a JSON object.',
        });
      } else {
        validatedPluginJson = parsedPlugin;
        if (typeof parsedPlugin.name !== 'string' || !parsedPlugin.name.trim()) {
          errors.push({
            ruleId: 'PLUGIN-SCHEMA-01',
            severity: 'error',
            file: 'plugin.json',
            message: 'plugin.json requires a non-empty string "name".',
          });
        } else {
          const trimmedName = parsedPlugin.name.trim();
          if (!STRICT_KEBAB_RE.test(trimmedName)) {
            errors.push({
              ruleId: 'PLUGIN-SCHEMA-01',
              severity: 'error',
              file: 'plugin.json',
              message: `plugin.json "name" ("${parsedPlugin.name}") must be strict kebab-case (lowercase letters, digits, and single hyphens).`,
            });
          }
          if (trimmedName.length > 64) {
            errors.push({
              ruleId: 'PLUGIN-SCHEMA-01',
              severity: 'error',
              file: 'plugin.json',
              message: `plugin.json "name" ("${trimmedName}") exceeds maximum length of 64 characters (${trimmedName.length}).`,
            });
          }
        }
        if (parsedPlugin.version === undefined) {
          warnings.push({
            ruleId: 'PLUGIN-SCHEMA-01',
            severity: 'warn',
            file: 'plugin.json',
            message: 'plugin.json is missing "version".',
          });
        } else if (typeof parsedPlugin.version !== 'string' || !parsedPlugin.version.trim()) {
          errors.push({
            ruleId: 'PLUGIN-SCHEMA-01',
            severity: 'error',
            file: 'plugin.json',
            message: 'plugin.json "version" must be a non-empty string.',
          });
        }
        if (parsedPlugin.disabled !== undefined && typeof parsedPlugin.disabled !== 'boolean') {
          errors.push({
            ruleId: 'PLUGIN-SCHEMA-01',
            severity: 'error',
            file: 'plugin.json',
            message: 'plugin.json "disabled" must be a boolean when present.',
          });
        }
        if (
          parsedPlugin.suggestedPrompts !== undefined &&
          (!Array.isArray(parsedPlugin.suggestedPrompts) ||
            !parsedPlugin.suggestedPrompts.every((p) => typeof p === 'string'))
        ) {
          errors.push({
            ruleId: 'PLUGIN-SCHEMA-01',
            severity: 'error',
            file: 'plugin.json',
            message: 'plugin.json "suggestedPrompts" must be an array of strings when present.',
          });
        }
        if (parsedPlugin.extensions !== undefined && !isPlainObject(parsedPlugin.extensions)) {
          errors.push({
            ruleId: 'PLUGIN-SCHEMA-01',
            severity: 'error',
            file: 'plugin.json',
            message: 'plugin.json "extensions" must be a JSON object when present.',
          });
        } else if (
          isPlainObject(parsedPlugin.extensions) &&
          parsedPlugin.extensions['com.google.antigravity'] !== undefined
        ) {
          const agyExt = parsedPlugin.extensions['com.google.antigravity'];
          if (!isPlainObject(agyExt)) {
            errors.push({
              ruleId: 'PLUGIN-SCHEMA-01',
              severity: 'error',
              file: 'plugin.json',
              message:
                'plugin.json "extensions[\\"com.google.antigravity\\"]" must be a JSON object when present.',
            });
          } else {
            const hasCamelCp = Object.hasOwn(agyExt, 'contextProviders');
            const hasSnakeCp = Object.hasOwn(agyExt, 'context_providers');
            if (hasCamelCp && hasSnakeCp) {
              errors.push({
                ruleId: 'PLUGIN-SCHEMA-01',
                severity: 'error',
                file: 'plugin.json',
                message:
                  'plugin.json "extensions[\\"com.google.antigravity\\"]" cannot specify both "contextProviders" and "context_providers" (protojson rejects duplicate fields).',
              });
            }
            for (const cpKey of ['contextProviders', 'context_providers']) {
              if (!Object.hasOwn(agyExt, cpKey) || agyExt[cpKey] === undefined) continue;
              const cpMap = agyExt[cpKey];
              if (!isPlainObject(cpMap)) {
                errors.push({
                  ruleId: 'PLUGIN-SCHEMA-01',
                  severity: 'error',
                  file: 'plugin.json',
                  message: `plugin.json "extensions[\\"com.google.antigravity\\"].${cpKey}" must be a JSON object when present.`,
                });
                continue;
              }
              for (const [cpName, cpCfg] of Object.entries(cpMap)) {
                if (!isPlainObject(cpCfg)) {
                  errors.push({
                    ruleId: 'PLUGIN-SCHEMA-01',
                    severity: 'error',
                    file: 'plugin.json',
                    message: `plugin.json context provider "${cpName}" must be a JSON object.`,
                  });
                  continue;
                }
                const cmd = cpCfg.command;
                const validCmd =
                  cmd === undefined ||
                  (typeof cmd === 'string' && cmd.trim().length > 0) ||
                  (Array.isArray(cmd) &&
                    cmd.length > 0 &&
                    cmd.every((t) => typeof t === 'string') &&
                    cmd[0].trim().length > 0);
                if (!validCmd) {
                  errors.push({
                    ruleId: 'PLUGIN-SCHEMA-01',
                    severity: 'error',
                    file: 'plugin.json',
                    message: `plugin.json context provider "${cpName}" "command" must be a non-empty string or non-empty string array.`,
                  });
                }
              }
            }
          }
        }
        for (const key of Object.keys(parsedPlugin)) {
          if (!ALLOWED_PLUGIN_JSON_KEYS.has(key)) {
            warnings.push({
              ruleId: 'PLUGIN-SCHEMA-01',
              severity: 'warn',
              file: 'plugin.json',
              message: `plugin.json contains unrecognized top-level property "${key}".`,
            });
          }
        }
      }
    } catch (err) {
      errors.push({
        ruleId: 'JSON-PARSE-01',
        severity: 'error',
        file: 'plugin.json',
        message: `Invalid JSON in plugin.json: ${err?.message || String(err)}`,
      });
    }
  }

  const hubCheck = verifyContainedTarget(realTargetDir, resolvedTargetDir, 'hub-manifest.json', errors);
  if (hubCheck.exists && hubCheck.safe) {
    const hubPath = hubCheck.fullPath;
    const hubManifest = readJsonSafe(hubPath, null);
    if (isPlainObject(hubManifest) && fix) {
      let hubDirty = false;
      if (packageVersion && hubManifest.version !== packageVersion) {
        hubManifest.version = packageVersion;
        fixedCount++;
        hubDirty = true;
      }
      if (typeof hubManifest.tagline !== 'string' || !hubManifest.tagline.trim()) {
        hubManifest.tagline =
          (typeof hubManifest.description === 'string' && hubManifest.description.trim()) ||
          (isPlainObject(pkg) && typeof pkg.description === 'string' && pkg.description.trim()) ||
          `${hubManifest.name || hubManifest.id || 'Sidecar'} for Google Antigravity.`;
        fixedCount++;
        hubDirty = true;
      }
      if (
        !isPlainObject(hubManifest.author) ||
        typeof hubManifest.author.name !== 'string' ||
        !hubManifest.author.name.trim()
      ) {
        const authorName =
          (typeof hubManifest.author === 'string' && hubManifest.author.trim()) ||
          (isPlainObject(pkg) && typeof pkg.author === 'string' && pkg.author.trim()) ||
          (isPlainObject(pkg?.author) &&
            typeof pkg.author.name === 'string' &&
            pkg.author.name.trim()) ||
          'Sidecar Author';
        hubManifest.author = {
          ...(isPlainObject(hubManifest.author) ? hubManifest.author : {}),
          name: authorName,
        };
        fixedCount++;
        hubDirty = true;
      }
      if (
        !Array.isArray(hubManifest.categories) ||
        hubManifest.categories.length === 0 ||
        !hubManifest.categories.every((c) => typeof c === 'string' && c.trim().length > 0)
      ) {
        hubManifest.categories = ['utilities'];
        fixedCount++;
        hubDirty = true;
      }
      if (hubDirty) {
        writeJsonNoBom(hubPath, hubManifest);
      }
    }
    const hubRes = validateHubManifest(hubManifest, { packageVersion, file: 'hub-manifest.json' });
    errors.push(...hubRes.errors);
    warnings.push(...hubRes.warnings);
  }

  const seenSidecars = new Set();
  const lintSidecarAt = (scDir, relFile) => {
    const manifestPath = resolve(scDir, 'sidecar.json');
    if (seenSidecars.has(manifestPath)) return;
    const relFromRoot = relative(resolvedTargetDir, manifestPath);
    const scCheck = verifyContainedTarget(realTargetDir, resolvedTargetDir, relFromRoot, errors);
    if (!scCheck.exists || !scCheck.safe) return;
    seenSidecars.add(manifestPath);
    checkUtf8Bom(manifestPath, relFile, errors);
    const sidecarJson = readJsonSafe(manifestPath, null);
    const sidecarRes = validateSidecarJson(sidecarJson, { targetDir: scDir, file: relFile });
    errors.push(...sidecarRes.errors);
    warnings.push(...sidecarRes.warnings);
  };

  lintSidecarAt(resolvedTargetDir, 'sidecar.json');

  const sidecarsDirCheck = verifyContainedTarget(realTargetDir, resolvedTargetDir, 'sidecars', errors);
  if (sidecarsDirCheck.exists && sidecarsDirCheck.safe) {
    try {
      for (const d of readdirSync(sidecarsDirCheck.fullPath, { withFileTypes: true })) {
        if (d.isSymbolicLink()) {
          errors.push({
            ruleId: 'PATH-CONTAIN-01',
            severity: 'error',
            file: `sidecars/${d.name}`,
            message: `Refusing to follow symbolic link "sidecars/${d.name}".`,
          });
          continue;
        }
        if (!d.isDirectory()) continue;
        lintSidecarAt(join(sidecarsDirCheck.fullPath, d.name), `sidecars/${d.name}/sidecar.json`);
      }
    } catch {
      // Ignore unreadable sidecars directory
    }
  }

  const sidecarsCfgCheck = verifyContainedTarget(realTargetDir, resolvedTargetDir, 'sidecars.json', errors);
  if (sidecarsCfgCheck.exists && sidecarsCfgCheck.safe) {
    const sidecarsCfg = readJsonSafe(sidecarsCfgCheck.fullPath, null);
    if (!isPlainObject(sidecarsCfg)) {
      errors.push({
        ruleId: 'SIDECAR-DRIFT-04',
        severity: 'error',
        file: 'sidecars.json',
        message: 'sidecars.json is not a valid JSON object.',
      });
    } else {
      for (const field of ['entries', 'inherits']) {
        if (sidecarsCfg[field] === undefined) continue;
        if (
          !Array.isArray(sidecarsCfg[field]) ||
          !sidecarsCfg[field].every((e) => isPlainObject(e) && typeof e.path === 'string' && e.path.trim())
        ) {
          errors.push({
            ruleId: 'SIDECAR-DRIFT-04',
            severity: 'error',
            file: 'sidecars.json',
            message: `sidecars.json "${field}" must be an array of objects with non-empty string "path".`,
          });
        }
      }
      if (Array.isArray(sidecarsCfg.entries)) {
        const resolvedRoot = resolve(targetDir);
        for (const entry of sidecarsCfg.entries) {
          if (!isPlainObject(entry) || typeof entry.path !== 'string') continue;
          const rawEntryPath = entry.path.trim();
          if (!rawEntryPath || rawEntryPath.startsWith('~/') || isAbsolute(rawEntryPath) || win32.isAbsolute(rawEntryPath)) {
            continue;
          }
          const entryAbs = resolve(resolvedRoot, rawEntryPath);
          const rel = relative(resolvedRoot, entryAbs);
          if (rel.startsWith('..') || isAbsolute(rel)) continue;
          const entryCheck = verifyContainedTarget(realTargetDir, resolvedTargetDir, rel || '.', errors);
          if (!entryCheck.exists || !entryCheck.safe) continue;
          try {
            const relPosix = rel ? rel.replace(/\\/g, '/') : '';
            const relPrefix = relPosix ? `${relPosix}/` : '';
            lintSidecarAt(entryCheck.fullPath, `${relPrefix}sidecar.json`);
            for (const sub of readdirSync(entryCheck.fullPath, { withFileTypes: true })) {
              const subRel = `${relPrefix}${sub.name}`;
              if (sub.isSymbolicLink()) {
                errors.push({
                  ruleId: 'PATH-CONTAIN-01',
                  severity: 'error',
                  file: subRel,
                  message: `Refusing to follow symbolic link "${subRel}".`,
                });
                continue;
              }
              if (!sub.isDirectory()) continue;
              lintSidecarAt(join(entryCheck.fullPath, sub.name), `${subRel}/sidecar.json`);
            }
          } catch {
            // Ignore unreadable entry directory
          }
        }
      }
    }
  }

  for (const relMcp of ['mcp_config.json', '.mcp.json', 'mcp.json']) {
    const mcpCheck = verifyContainedTarget(realTargetDir, resolvedTargetDir, relMcp, errors);
    if (!mcpCheck.exists || !mcpCheck.safe) continue;
    const mcpPath = mcpCheck.fullPath;
    if (relMcp === 'mcp_config.json') {
      checkUtf8Bom(mcpPath, relMcp, errors);
    }
    let mcpData = readJsonSafe(mcpPath, null);
    if (!isPlainObject(mcpData)) {
      errors.push({
        ruleId: 'SUPABASE-MCP-01',
        severity: 'error',
        file: relMcp,
        message: `${relMcp} is not a valid JSON object.`,
      });
      continue;
    }
    let mcpDirty = false;

    const hasWrapper = isPlainObject(mcpData.mcpServers);
    if (!hasWrapper && Object.keys(mcpData).length > 0) {
      const MCP_META_KEYS = new Set(['$schema', 'version', 'description']);
      const metaEntries = {};
      const serverEntries = {};
      for (const [k, v] of Object.entries(mcpData)) {
        if (MCP_META_KEYS.has(k) && !isPlainObject(v)) {
          metaEntries[k] = v;
        } else {
          serverEntries[k] = v;
        }
      }
      if (fix) {
        mcpData = { ...metaEntries, mcpServers: serverEntries };
        fixedCount++;
        mcpDirty = true;
      } else {
        errors.push({
          ruleId: 'SUPABASE-MCP-01',
          severity: 'error',
          file: relMcp,
          message: `${relMcp} is missing top-level "mcpServers" wrapper object.`,
        });
      }
    }

    const rewriteMcpVarStr = (str, onVarFix) => {
      const next = str
        .replace(/\$\{(?:CLAUDE_PLUGIN_ROOT|extensionPath|GEMINI_PLUGIN_PATH)\}/g, '${PLUGIN_ROOT}')
        .replace(/\$(?:CLAUDE_PLUGIN_ROOT|GEMINI_PLUGIN_PATH)\b/g, '${PLUGIN_ROOT}')
        .replace(/\$\{\/\}/g, '/');
      if (next !== str) onVarFix();
      return next;
    };

    const rewriteMcpVarsDeep = (val, onVarFix) => {
      if (typeof val === 'string') return rewriteMcpVarStr(val, onVarFix);
      if (Array.isArray(val)) return val.map((item) => rewriteMcpVarsDeep(item, onVarFix));
      if (isPlainObject(val)) {
        for (const [k, v] of Object.entries(val)) {
          val[k] = rewriteMcpVarsDeep(v, onVarFix);
        }
      }
      return val;
    };

    const readAltPluginJson = (relAlt) => {
      const altCheck = verifyContainedTarget(realTargetDir, resolvedTargetDir, relAlt, errors);
      return altCheck.exists && altCheck.safe ? readJsonSafe(altCheck.fullPath, null) : null;
    };
    const pluginJson =
      validatedPluginJson ||
      readAltPluginJson('.claude-plugin/plugin.json') ||
      readAltPluginJson('.cursor-plugin/plugin.json');
    const rawPluginSlug =
      (isPlainObject(pluginJson) && typeof pluginJson.name === 'string' && pluginJson.name.trim()) ||
      (isPlainObject(pkg) && typeof pkg.name === 'string' && pkg.name.trim()) ||
      '';
    const normPluginSlug = rawPluginSlug.replace(/[^a-zA-Z0-9_-]/g, '_');

    const serversMap = isPlainObject(mcpData.mcpServers) ? mcpData.mcpServers : mcpData;
    for (const [serverName, serverEntry] of Object.entries(serversMap)) {
      if (!isPlainObject(serverEntry)) continue;

      const normSrv = serverName.replace(/[^a-zA-Z0-9_-]/g, '_');
      const fullMcpPrefix = normPluginSlug ? `mcp_${normPluginSlug}_${normSrv}_` : `mcp_${normSrv}_`;
      const remainingChars = 64 - fullMcpPrefix.length;
      const isDoublePrefixed =
        Boolean(normPluginSlug) &&
        (normSrv.toLowerCase().startsWith(`${normPluginSlug.toLowerCase()}_`) ||
          normSrv.toLowerCase().startsWith(`${normPluginSlug.toLowerCase()}-`));
      if (remainingChars < 12 || isDoublePrefixed) {
        warnings.push({
          ruleId: 'MCP-NAME-01',
          severity: 'warn',
          file: relMcp,
          message: `MCP server "${serverName}" in ${relMcp} yields prefix "${fullMcpPrefix}" (${fullMcpPrefix.length}/64 chars, leaving ${remainingChars} chars for tool names${isDoublePrefixed ? '; redundant plugin slug prefix' : ''}).`,
        });
      }

      if (fix) {
        let varFixed = false;
        rewriteMcpVarsDeep(serverEntry, () => {
          varFixed = true;
        });
        if (varFixed) {
          fixedCount++;
          mcpDirty = true;
        }
      }

      if ('url' in serverEntry || 'httpUrl' in serverEntry) {
        const isStdioWithEmptyUrl =
          Boolean(serverEntry.command) &&
          !serverEntry.url &&
          !serverEntry.httpUrl &&
          !serverEntry.serverUrl;
        if (fix) {
          if (!isStdioWithEmptyUrl) {
            const resolvedUrl = serverEntry.serverUrl || serverEntry.url || serverEntry.httpUrl;
            if (typeof resolvedUrl === 'string' && resolvedUrl) {
              serverEntry.serverUrl = resolvedUrl;
            }
          }
          delete serverEntry.url;
          delete serverEntry.httpUrl;
          fixedCount++;
          mcpDirty = true;
        } else {
          errors.push({
            ruleId: 'FIGMA-MCP-01',
            severity: 'error',
            file: relMcp,
            message: `MCP server "${serverName}" in ${relMcp} uses "url"/"httpUrl" instead of "serverUrl".`,
          });
        }
      }

      if (serverEntry.command === 'npx' && (!Array.isArray(serverEntry.args) || !serverEntry.args.includes('-y'))) {
        warnings.push({
          ruleId: 'WIN-NPX-01',
          severity: 'warn',
          file: relMcp,
          message: `MCP server "${serverName}" in ${relMcp} uses "npx" without "-y".`,
        });
      }
      if (
        serverEntry.command === 'python3' ||
        (serverEntry.command === 'uv' &&
          Array.isArray(serverEntry.args) &&
          serverEntry.args.some((a) => /ABSOLUTE\/PATH/i.test(String(a))))
      ) {
        warnings.push({
          ruleId: serverEntry.command === 'python3' ? 'DESK-01' : 'SOC-01',
          severity: 'warn',
          file: relMcp,
          message: `MCP server "${serverName}" in ${relMcp} uses unportable command "${serverEntry.command}".`,
        });
      }
      const envOrHeaders = {
        ...(isPlainObject(serverEntry.env) ? serverEntry.env : {}),
        ...(isPlainObject(serverEntry.headers) ? serverEntry.headers : {}),
      };
      for (const [ek, ev] of Object.entries(envOrHeaders)) {
        if (typeof ev === 'string' && /YOUR_[A-Z0-9_]*KEY|YOUR_[A-Z0-9_]*TOKEN|REPLACE_ME/i.test(ev)) {
          warnings.push({
            ruleId: 'MCP-AUTH-01',
            severity: 'warn',
            file: relMcp,
            message: `MCP server "${serverName}" in ${relMcp} contains placeholder credential in "${ek}".`,
          });
        }
      }

      if (Array.isArray(serverEntry.args)) {
        for (const arg of serverEntry.args) {
          if (typeof arg !== 'string') continue;
          const gitMatch = arg.match(/git\+https?:\/\/[^\s"']+/i);
          if (gitMatch) {
            const gitUrl = gitMatch[0];
            const afterHost = gitUrl.replace(/^git\+https?:\/\/[^/]+\/?/i, '');
            if (!/@[^@/\s]+$/.test(afterHost)) {
              warnings.push({
                ruleId: 'SUPPLY-UNPINNED-01',
                severity: 'warn',
                file: relMcp,
                message: `MCP server "${serverName}" in ${relMcp} uses unpinned git URL "${gitUrl}" without @<tag/sha>.`,
              });
            }
          }
        }
      }
    }

    if (mcpDirty) {
      writeJsonNoBom(mcpPath, mcpData);
    }
  }

  for (const relHooks of ['hooks.json', 'hooks/hooks.json']) {
    const hooksCheck = verifyContainedTarget(realTargetDir, resolvedTargetDir, relHooks, errors);
    if (!hooksCheck.exists || !hooksCheck.safe) continue;
    const hooksPath = hooksCheck.fullPath;
    checkUtf8Bom(hooksPath, relHooks, errors);
    const hooksData = readJsonSafe(hooksPath, null);
    if (!isPlainObject(hooksData)) {
      errors.push({
        ruleId: 'HOOK-SCHEMA-01',
        severity: 'error',
        file: relHooks,
        message: `${relHooks} is not a valid JSON object.`,
      });
      continue;
    }
    let hooksDirty = false;

    inspectHooksTree(hooksData, {
      relFile: relHooks,
      targetDir,
      fix,
      errors,
      warnings,
      onFix: () => {
        fixedCount++;
        hooksDirty = true;
      },
    });

    if (hooksDirty) {
      writeJsonNoBom(hooksPath, hooksData);
    }
  }

  const skillsDirCheck = verifyContainedTarget(realTargetDir, resolvedTargetDir, 'skills', errors);
  if (skillsDirCheck.exists && skillsDirCheck.safe) {
    for (const entry of readdirSync(skillsDirCheck.fullPath, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) {
        errors.push({
          ruleId: 'PATH-CONTAIN-01',
          severity: 'error',
          file: `skills/${entry.name}`,
          message: `Refusing to follow symbolic link "skills/${entry.name}".`,
        });
        continue;
      }
      if (!entry.isDirectory()) continue;
      const relSkillMd = `skills/${entry.name}/SKILL.md`;
      const skillMdCheck = verifyContainedTarget(realTargetDir, resolvedTargetDir, relSkillMd, errors);
      if (!skillMdCheck.exists || !skillMdCheck.safe) continue;
      const rawSkill = readFileSync(skillMdCheck.fullPath, 'utf8').replace(/^\uFEFF/, '');
      const fmMatch = rawSkill.match(/^---\r?\n([\s\S]*?)\r?\n---/);
      if (!fmMatch || !/^name:\s*\S+/m.test(fmMatch[1]) || !/^description:\s*\S+/m.test(fmMatch[1])) {
        warnings.push({
          ruleId: 'SKILL-FM-01',
          severity: 'warn',
          file: relSkillMd,
          message: `${relSkillMd} is missing YAML frontmatter with "name" and "description".`,
        });
      }
    }
  }

  const contextSkillsCheck = verifyContainedTarget(realTargetDir, resolvedTargetDir, 'context/skills', errors);
  if (contextSkillsCheck.exists && contextSkillsCheck.safe) {
    warnings.push({
      ruleId: 'SKILL-PATH-01',
      severity: 'warn',
      file: 'context/skills',
      message: 'Skills under "context/skills/" are not discovered by Antigravity; move them to "skills/<name>/SKILL.md".',
    });
  }

  const rulesDirCheck = verifyContainedTarget(realTargetDir, resolvedTargetDir, 'rules', errors);
  if (rulesDirCheck.exists && rulesDirCheck.safe) {
    const entries = readdirSync(rulesDirCheck.fullPath, { withFileTypes: true });
    const ruleVarRe = /(?:\$\{(?:CLAUDE_PLUGIN_ROOT|PLUGIN_ROOT|extensionPath|GEMINI_PLUGIN_PATH)\}|\$(?:CLAUDE_PLUGIN_ROOT|PLUGIN_ROOT|GEMINI_PLUGIN_PATH)\b)/;
    const ruleVarReplaceRe = /(?:\$\{(?:CLAUDE_PLUGIN_ROOT|PLUGIN_ROOT|extensionPath|GEMINI_PLUGIN_PATH)\}|\$(?:CLAUDE_PLUGIN_ROOT|PLUGIN_ROOT|GEMINI_PLUGIN_PATH)\b)\/?/g;
    for (const entry of entries) {
      if (!entry.name.endsWith('.md') && !entry.name.endsWith('.mdc')) {
        continue;
      }
      const relRule = `rules/${entry.name}`;
      if (entry.isSymbolicLink()) {
        errors.push({
          ruleId: 'PATH-CONTAIN-01',
          severity: 'error',
          file: relRule,
          message: `Refusing to follow symbolic link "${relRule}".`,
        });
        continue;
      }
      if (!entry.isFile()) {
        continue;
      }
      const ruleCheck = verifyContainedTarget(realTargetDir, resolvedTargetDir, relRule, errors);
      if (!ruleCheck.exists || !ruleCheck.safe) continue;
      const rulePath = ruleCheck.fullPath;
      const content = readFileSync(rulePath, 'utf8');
      if (ruleVarRe.test(content)) {
        if (fix) {
          const updated = content.replace(ruleVarReplaceRe, (m) => (m.endsWith('/') ? './' : '.'));
          const tmpRule = `${rulePath}.${process.pid}.tmp`;
          writeFileSync(tmpRule, updated, 'utf8');
          try {
            renameSync(tmpRule, rulePath);
          } catch {
            writeFileSync(rulePath, updated, 'utf8');
            rmSync(tmpRule, { force: true });
          }
          fixedCount++;
        } else {
          warnings.push({
            ruleId: 'VAR-RULE-01',
            severity: 'warn',
            file: relRule,
            message: `Rule file ${relRule} contains unexpanded \${PLUGIN_ROOT} or \${CLAUDE_PLUGIN_ROOT}.`,
          });
        }
      }
    }
  }

  lintPluginThemes(realTargetDir, resolvedTargetDir, errors, warnings);

  const valid = strict
    ? errors.length === 0 && warnings.every((w) => w.advisory === true)
    : errors.length === 0;
  return { valid, errors, warnings, fixedCount };
}
