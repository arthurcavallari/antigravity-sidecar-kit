/**
 * @fileoverview Hangar `registry.json` entry builder, schema validator, capability tier inference,
 * safe registry file upserter, and automated GitHub PR helper (`agy-sidecar-kit registry-entry`).
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync,
  constants,
  existsSync,
  fstatSync,
  lstatSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, isAbsolute, join, relative, resolve, sep, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJsonSafe, writeJsonNoBom } from '../config.mjs';
import { normalizeGithubOwner } from '../scaffolder/base-layer.mjs';
import { resolveProjectNames, toDisplayName } from '../scaffolder/naming.mjs';
import { KIT_ROOT, removeLinkOrDir } from '../setup.mjs';
import { buildPluginProject } from './build-plugin.mjs';

export const TIERS = Object.freeze([
  'TIER_1_TELEMETRY',
  'TIER_2_LOCAL_TOOLING',
  'TIER_3_AGENT_CONTROL',
]);

const TIERS_SET = new Set(TIERS);
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9a-z.-]+)?$/i;
const SIDECAR_ID = /^[a-z0-9][a-z0-9_-]*$/;
const NPM_NAME = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
const SHA256 = /^[0-9a-f]{64}$/i;
const RESERVED_IDS = new Set(['hangar', 'sidecar-hub']);
const KINDS = new Set(['sidecar', 'plugin']);
const PORT_SOURCES = new Set(['claude', 'gemini', 'cursor', 'roo', 'codex', 'auto']);
const GIT_REF = /^[A-Za-z0-9_][A-Za-z0-9_./-]*$/;
const SHORT_SHA = /^[0-9a-f]{7,39}$/i;
const SPDX = /^[A-Za-z0-9][A-Za-z0-9.+-]*(?: (?:AND|OR|WITH) [A-Za-z0-9][A-Za-z0-9.+-]*)*$/;
const HANGAR_REPO_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?\/[a-z0-9][a-z0-9._-]*$/i;

const SKIP_DIRS = new Set(['.git', 'node_modules']);
const SIDECAR_REPO_SKIP_DIRS = new Set([
  '.git',
  '.github',
  '.idea',
  '.vscode',
  '.superpowers',
  '.worktrees',
  'node_modules',
  'test',
  'tests',
  'scripts',
  'docs',
  'dist',
  'coverage',
]);
const CODE_SCAN_EXT = /\.(?:m?[jt]sx?|cjs|cts|py|html?|sh|ps1)$/i;
const JS_RUNTIME_EXT = /\.(?:m?[jt]sx?|cjs|cts)$/i;
const CHILD_PROCESS_IMPORT_RE = /\bnode:child_process\b|['"]child_process['"]/;
const PROSE_DOC_EXT = /\.(?:md|mdc|txt)$/i;
const MAX_CODE_SCAN_BYTES = 5_000_000;
const AGENT_LOOP_HOOK_RE = /^(?:stop|subagentstop|afteragent|postinvocation)$/i;
const UNVERIFIED_ENV_VAR_RE = /\$(?:[A-Za-z_][A-Za-z0-9_]*|\{[^}]*\})|%[A-Za-z_][A-Za-z0-9_()]*%/;
const ROOT_VAR_RE =
  /\$\{(?:PLUGIN_ROOT|CLAUDE_PLUGIN_ROOT|GEMINI_PLUGIN_PATH|extensionPath)\}|\$(?:PLUGIN_ROOT|CLAUDE_PLUGIN_ROOT|GEMINI_PLUGIN_PATH)(?![A-Za-z0-9_])/g;
const ROOT_VAR_TEST_RE =
  /\$\{(?:PLUGIN_ROOT|CLAUDE_PLUGIN_ROOT|GEMINI_PLUGIN_PATH|extensionPath)\}|\$(?:PLUGIN_ROOT|CLAUDE_PLUGIN_ROOT|GEMINI_PLUGIN_PATH)(?![A-Za-z0-9_])/;
const SELF_FORK_RE = /cannot (?:be )?fork|own repo|not forkable/i;

const TIER_3_RPC_RE =
  /(?:^|\/)(?:\*|StartCascade|SendUserCascadeMessage|SendAgentMessage|SendAllQueuedMessages|ForkConversation|DeleteCascadeTrajectory|RevertToCascadeStep|HandleCascadeUserInteraction|CancelCascadeInvocation|CancelCascadeSteps|ForceStopCascadeTree|CreateConversation|UpdateConversation|DeleteConversation|CreateAgentRemoteSession|AppendAgentRemoteSessionMessage|CreateTerminal|SendTerminalInput|ManageSidecar|RunCommand|InstallCustomization|DeletePlugin|UpdateProject|JetboxWriteState|ToggleMcpServer|UpdatePermissionSettings|RevokePluginPermissionGrant)$/i;

const MCP_APP_MARKERS = [
  /\bui:\/\/[a-z0-9._-]+/i,
  /text\/html\s*;\s*profile=mcp-app/i,
  /@modelcontextprotocol\/ext-apps/,
];

const MCP_APP_MESSAGE_MARKERS = [/\bui\/message\b/, /com\.google\.antigravity\/message/];

const SIDECAR_AGENT_CONTROL_MARKERS = [
  /\bsidecar(?:\?\.|\.)agent(?:\?\.|\.)(?:sendMessage|startConversation|newConversation)\b/,
  /(?:['"`]|\/(?:[\w.]+\/)?)(?:SendUserCascadeMessage|StartCascade|SendAgentMessage|SendAllQueuedMessages|ForkConversation|CreateConversation|CreateAgentRemoteSession|AppendAgentRemoteSessionMessage)(?=['"`/?\s)]|$)/,
  /['"`](?:send-message|new-conversation)['"`]|\bagentapi\s+(?:send-message|new-conversation)\b/,
];

const TRUSTED_SIDECAR_DEPS = new Set(['antigravity-sidecar-kit', 'sidecar_sdk']);
const LIFECYCLE_INSTALL_SCRIPTS = Object.freeze(['preinstall', 'install', 'postinstall']);

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim() !== '';
}

function isRelativeInside(p) {
  return (
    isNonEmptyString(p) && !/^[\\/]|^[a-z]:/i.test(p) && !p.split(/[\\/]/).includes('..')
  );
}

function isHttpsUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function isWithinRoot(rootPath, candidatePath) {
  const rel = relative(rootPath, candidatePath);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function readJsonChecked(filePath) {
  if (!existsSync(filePath)) {
    return { exists: false, valid: true, value: null };
  }
  try {
    const raw = readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '').trim();
    if (!raw) {
      return { exists: true, valid: false, value: null };
    }
    return { exists: true, valid: true, value: JSON.parse(raw) };
  } catch {
    return { exists: true, valid: false, value: null };
  }
}

function extractServerMap(obj) {
  if (!isPlainObject(obj)) return {};
  if (isPlainObject(obj.mcpServers)) return obj.mcpServers;
  const map = Object.create(null);
  for (const [k, v] of Object.entries(obj)) {
    if (
      !k.startsWith('$') &&
      k !== '__proto__' &&
      k !== 'constructor' &&
      k !== 'prototype' &&
      !['version', 'description', 'name'].includes(k) &&
      isPlainObject(v) &&
      ('command' in v || 'url' in v || 'httpUrl' in v || 'serverUrl' in v)
    ) {
      map[k] = v;
    }
  }
  return map;
}

function collectHookEvents(obj, events, commandStrings = [], state = { hasModules: false }) {
  if (!isPlainObject(obj)) return;
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'enabled' || k === 'description') continue;
    if (k === 'modules') {
      if (Array.isArray(v) ? v.length > 0 : Boolean(v)) {
        state.hasModules = true;
      }
      continue;
    }
    if (Array.isArray(v)) {
      events.add(k);
      for (const item of v) {
        if (isPlainObject(item)) {
          if (typeof item.command === 'string') commandStrings.push(item.command);
          if (Array.isArray(item.hooks)) {
            for (const sub of item.hooks) {
              if (isPlainObject(sub) && typeof sub.command === 'string') {
                commandStrings.push(sub.command);
              }
            }
          }
        }
      }
    } else if (isPlainObject(v)) {
      collectHookEvents(v, events, commandStrings, state);
    }
  }
}

function stripOuterQuotes(raw) {
  const trimmed = String(raw || '').trim();
  let start = 0;
  let end = trimmed.length;
  const isQuote = (code) => code === 34 || code === 39;
  while (start < end && isQuote(trimmed.charCodeAt(start))) start++;
  while (end > start && isQuote(trimmed.charCodeAt(end - 1))) end--;
  return trimmed.slice(start, end).trim();
}

function tokenizeCommandLine(cmdStr) {
  if (typeof cmdStr !== 'string' || !cmdStr.trim()) return [];
  return cmdStr.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
}

function hasUnverifiedEnvExpansion(rawStr) {
  const stripped = String(rawStr || '').replace(ROOT_VAR_RE, '');
  return UNVERIFIED_ENV_VAR_RE.test(stripped);
}

function splitShellSubcommands(rawCmd) {
  const src = String(rawCmd || '');
  const subcommands = [];
  let inSingle = false;
  let inDouble = false;
  let buf = '';

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\\' && !inSingle && i + 1 < src.length) {
      buf += ch + src[i + 1];
      i++;
      continue;
    }
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      buf += ch;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      buf += ch;
      continue;
    }
    if (!inSingle) {
      if (ch === '`' || (ch === '$' && src[i + 1] === '(')) {
        return { hasCommandSubst: true, subcommands: [] };
      }
    }
    if (!inSingle && !inDouble) {
      if ((ch === '&' && src[i + 1] === '&') || (ch === '|' && src[i + 1] === '|')) {
        if (buf.trim()) subcommands.push(buf.trim());
        buf = '';
        i++;
        continue;
      }
      if (ch === ';' || ch === '|' || ch === '&' || ch === '\r' || ch === '\n') {
        if (buf.trim()) subcommands.push(buf.trim());
        buf = '';
        continue;
      }
    }
    buf += ch;
  }
  if (buf.trim()) subcommands.push(buf.trim());
  return { hasCommandSubst: false, subcommands };
}

function isTildePath(str) {
  return str === '~' || str.startsWith('~/') || str.startsWith('~\\');
}

function isWinDriveOrUncPath(str) {
  return /^(?:[a-z]:[\\/]|\\\\)/i.test(str);
}

function pathFieldEscapesRoot(rawPath, baseDir, resolvedPluginRoot) {
  if (typeof rawPath !== 'string') return true;
  const cleaned = stripOuterQuotes(rawPath);
  if (!cleaned || cleaned.includes('\0')) return true;
  if (isTildePath(cleaned) || hasUnverifiedEnvExpansion(cleaned)) return true;
  if (ROOT_VAR_TEST_RE.test(cleaned)) {
    const expanded = cleaned.replace(ROOT_VAR_RE, resolvedPluginRoot);
    return !isWithinRoot(resolvedPluginRoot, resolve(baseDir, expanded));
  }
  if (isAbsolute(cleaned) || win32.isAbsolute(cleaned)) return true;
  return !isWithinRoot(resolvedPluginRoot, resolve(baseDir, cleaned));
}

function commandFieldEscapesRoot(rawCommand, baseDir, resolvedPluginRoot) {
  if (typeof rawCommand !== 'string') return false;
  const cleaned = stripOuterQuotes(rawCommand);
  if (!cleaned) return false;
  if (cleaned.includes('\0') || isTildePath(cleaned) || hasUnverifiedEnvExpansion(cleaned)) {
    return true;
  }
  if (ROOT_VAR_TEST_RE.test(cleaned)) {
    const expanded = cleaned.replace(ROOT_VAR_RE, resolvedPluginRoot);
    return !isWithinRoot(resolvedPluginRoot, resolve(baseDir, expanded));
  }
  const isPathLike =
    cleaned.includes('/') ||
    cleaned.includes('\\') ||
    cleaned.startsWith('.') ||
    win32.isAbsolute(cleaned);
  if (!isPathLike) return false;
  if (isAbsolute(cleaned) || win32.isAbsolute(cleaned)) return true;
  return !isWithinRoot(resolvedPluginRoot, resolve(baseDir, cleaned));
}

function commandStringEscapesRoot(rawCmdStr, baseDir, resolvedPluginRoot, depth = 0) {
  if (typeof rawCmdStr !== 'string' || !rawCmdStr.trim()) return false;
  if (depth > 4) return true;
  const { hasCommandSubst, subcommands } = splitShellSubcommands(rawCmdStr);
  if (hasCommandSubst) return true;
  for (const subCmd of subcommands) {
    const tokens = tokenizeCommandLine(subCmd);
    let cmdIdx = 0;
    while (cmdIdx < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[cmdIdx])) {
      const eqIdx = tokens[cmdIdx].indexOf('=');
      const val = tokens[cmdIdx].slice(eqIdx + 1);
      if (val && argTokenEscapesRoot(val, baseDir, resolvedPluginRoot, depth + 1)) {
        return true;
      }
      cmdIdx++;
    }
    for (let i = cmdIdx; i < tokens.length; i++) {
      const tok = tokens[i];
      const escapes =
        i === cmdIdx
          ? commandFieldEscapesRoot(tok, baseDir, resolvedPluginRoot) ||
            argTokenEscapesRoot(tok, baseDir, resolvedPluginRoot, depth + 1)
          : argTokenEscapesRoot(tok, baseDir, resolvedPluginRoot, depth + 1);
      if (escapes) return true;
    }
  }
  return false;
}

function argTokenEscapesRoot(rawToken, baseDir, resolvedPluginRoot, depth = 0) {
  if (typeof rawToken !== 'string' || !rawToken.trim()) return false;
  if (depth > 4) return true;
  let cleaned = stripOuterQuotes(rawToken);
  if (!cleaned) return false;
  if (cleaned.startsWith('-') && cleaned.includes('=')) {
    cleaned = stripOuterQuotes(cleaned.slice(cleaned.indexOf('=') + 1));
    if (!cleaned) return false;
  }
  if (cleaned.includes('\0')) return true;
  if (hasUnverifiedEnvExpansion(cleaned)) return true;
  if (/^file:/i.test(cleaned)) {
    const expandedUrl = ROOT_VAR_TEST_RE.test(cleaned)
      ? cleaned.replace(ROOT_VAR_RE, resolvedPluginRoot.replace(/\\/g, '/'))
      : cleaned;
    try {
      const fileTarget = fileURLToPath(expandedUrl);
      return !isWithinRoot(resolvedPluginRoot, resolve(fileTarget));
    } catch {
      return true;
    }
  }
  if (
    /^[a-z][a-z0-9+.-]*:\/\/[^\s\0`$;|\r\n]+$/i.test(cleaned) &&
    !cleaned.includes('$(') &&
    !cleaned.includes('&&') &&
    !cleaned.split('?')[0].includes('&')
  ) {
    return false;
  }
  if (cleaned.includes('$(') || /\s/.test(cleaned) || /[;&|`\r\n]/.test(cleaned)) {
    if (commandStringEscapesRoot(cleaned, baseDir, resolvedPluginRoot, depth + 1)) {
      return true;
    }
  }
  if (ROOT_VAR_TEST_RE.test(cleaned)) {
    const expanded = cleaned.replace(ROOT_VAR_RE, resolvedPluginRoot);
    return !isWithinRoot(resolvedPluginRoot, resolve(baseDir, expanded));
  }
  // Do not treat Windows cmd.exe short switches (e.g. /c, /d, /s) as POSIX absolute paths.
  if (/^\/[a-z0-9?]{1,2}$/i.test(cleaned)) return false;
  if (isTildePath(cleaned) || cleaned.startsWith('/') || isWinDriveOrUncPath(cleaned)) return true;
  if (/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(cleaned)) {
    return !isWithinRoot(resolvedPluginRoot, resolve(baseDir, cleaned));
  }
  return false;
}

function resolveContainedJsonRef(rawRef, resolvedPluginRoot, realPluginRoot) {
  if (pathFieldEscapesRoot(rawRef, resolvedPluginRoot, resolvedPluginRoot)) {
    return { ok: false, reason: 'path escapes plugin directory', value: null };
  }
  const cleaned = stripOuterQuotes(rawRef);
  const expanded = ROOT_VAR_TEST_RE.test(cleaned)
    ? cleaned.replace(ROOT_VAR_RE, resolvedPluginRoot)
    : cleaned;
  const candidatePath = resolve(resolvedPluginRoot, expanded);
  if (!existsSync(candidatePath)) {
    return { ok: false, reason: 'referenced file does not exist', value: null };
  }
  let realTarget = '';
  try {
    realTarget = realpathSync.native(candidatePath);
  } catch {
    return { ok: false, reason: 'referenced file is an unresolvable symlink', value: null };
  }
  if (!isWithinRoot(realPluginRoot, realTarget)) {
    return { ok: false, reason: 'referenced file resolves outside plugin directory', value: null };
  }
  const checked = readJsonChecked(realTarget);
  if (!checked.valid || !isPlainObject(checked.value)) {
    return { ok: false, reason: 'referenced file is malformed JSON', value: null };
  }
  return { ok: true, reason: '', value: checked.value };
}

function walkPluginFiles(resolvedPluginRoot, realPluginRoot) {
  const files = [];
  const seenRealFiles = new Set();
  const symlinkIssues = [];

  const visit = (dir, relPrefix, activeDirs) => {
    let entries;
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry === '.git') continue;
      const full = join(dir, entry);
      const relPosix = relPrefix ? `${relPrefix}/${entry}` : entry;
      let lst;
      try {
        lst = lstatSync(full);
      } catch {
        continue;
      }
      if (lst.isSymbolicLink()) {
        let targetReal = '';
        try {
          targetReal = realpathSync.native(full);
        } catch {
          symlinkIssues.push(`symlink "${relPosix}" is dangling or unresolvable`);
          continue;
        }
        if (!isWithinRoot(realPluginRoot, targetReal)) {
          symlinkIssues.push(
            `symlink "${relPosix}" points outside plugin directory (${targetReal})`
          );
          continue;
        }
        try {
          const targetStat = lstatSync(targetReal);
          if (targetStat.isDirectory()) {
            if (!activeDirs.has(targetReal)) {
              const nextDirs = new Set(activeDirs);
              nextDirs.add(targetReal);
              visit(targetReal, relPosix, nextDirs);
            }
          } else if (targetStat.isFile() && !seenRealFiles.has(targetReal)) {
            seenRealFiles.add(targetReal);
            files.push({ full: targetReal, path: relPosix });
          }
        } catch {
          // ignore unreadable internal symlink target
        }
        continue;
      }
      if (SKIP_DIRS.has(entry)) continue;
      if (lst.isDirectory()) {
        let dirReal = '';
        try {
          dirReal = realpathSync.native(full);
        } catch {
          continue;
        }
        if (activeDirs.has(dirReal)) continue;
        const nextDirs = new Set(activeDirs);
        nextDirs.add(dirReal);
        visit(full, relPosix, nextDirs);
      } else if (lst.isFile()) {
        try {
          const fileReal = realpathSync.native(full);
          if (!seenRealFiles.has(fileReal)) {
            seenRealFiles.add(fileReal);
            files.push({ full, path: relPosix });
          }
        } catch {
          files.push({ full, path: relPosix });
        }
      }
    }
  };

  visit(resolvedPluginRoot, '', new Set([realPluginRoot]));
  return { files, symlinkIssues };
}

function readCodeTextIfScannable(filePath) {
  let buf;
  try {
    const fd = openSync(filePath, 'r');
    try {
      if (fstatSync(fd).size > MAX_CODE_SCAN_BYTES) return null;
      buf = readFileSync(fd);
    } finally {
      closeSync(fd);
    }
  } catch {
    return null;
  }
  if (buf.includes(0)) return null;
  return buf.toString('utf8');
}

function collectPluginSidecars(resolvedPluginRoot) {
  const found = [];
  const seen = new Set();
  let externalReason = '';

  const addSidecar = (id, dir, isPluginRoot = false) => {
    const manifestPath = resolve(dir, 'sidecar.json');
    if (seen.has(manifestPath) || !existsSync(manifestPath)) return false;
    seen.add(manifestPath);
    const checked = readJsonChecked(manifestPath);
    const modChecked = readJsonChecked(join(dir, 'mod.json'));
    found.push({
      id,
      dir,
      isPluginRoot,
      manifest: checked.valid ? checked.value : null,
      mod: modChecked.exists && modChecked.valid ? modChecked.value : null,
    });
    return true;
  };

  if (existsSync(join(resolvedPluginRoot, 'sidecar.json'))) {
    const pluginManifest = readJsonChecked(join(resolvedPluginRoot, 'plugin.json'));
    const rootName =
      (isPlainObject(pluginManifest.value) && pluginManifest.value.name) ||
      basename(resolvedPluginRoot) ||
      'root';
    addSidecar(String(rootName), resolvedPluginRoot, true);
  }

  const sidecarsDir = join(resolvedPluginRoot, 'sidecars');
  if (existsSync(sidecarsDir)) {
    try {
      const sidecarsStat = lstatSync(sidecarsDir);
      if (sidecarsStat.isSymbolicLink()) {
        externalReason = 'sidecars directory is a symbolic link';
      } else if (sidecarsStat.isDirectory()) {
        for (const d of readdirSync(sidecarsDir)) {
          const subDir = join(sidecarsDir, d);
          try {
            const subStat = lstatSync(subDir);
            if (subStat.isSymbolicLink()) {
              if (!externalReason) {
                externalReason = `sidecars/${d} is a symbolic link`;
              }
            } else if (subStat.isDirectory()) {
              addSidecar(d, subDir, false);
            }
          } catch {
            // ignore unreadable entry
          }
        }
      }
    } catch {
      // ignore unreadable sidecars dir
    }
  }

  const sidecarsCfgPath = join(resolvedPluginRoot, 'sidecars.json');
  const hasSidecarsJson = existsSync(sidecarsCfgPath);
  if (hasSidecarsJson) {
    const cfgChecked = readJsonChecked(sidecarsCfgPath);
    const cfg = cfgChecked.value;
    if (!cfgChecked.valid || !isPlainObject(cfg)) {
      externalReason = externalReason || 'sidecars.json is malformed or unverified';
    } else if (
      cfg.inherits !== undefined &&
      (!Array.isArray(cfg.inherits) || cfg.inherits.length > 0)
    ) {
      externalReason = externalReason || 'sidecars.json inherits external configuration';
    } else if (cfg.entries !== undefined && !Array.isArray(cfg.entries)) {
      externalReason = externalReason || 'sidecars.json entries is malformed';
    } else if (Array.isArray(cfg.entries)) {
      for (const entry of cfg.entries) {
        const rawPath = typeof entry?.path === 'string' ? entry.path.trim() : '';
        if (
          !rawPath ||
          rawPath.startsWith('~/') ||
          isAbsolute(rawPath) ||
          win32.isAbsolute(rawPath)
        ) {
          externalReason =
            externalReason ||
            `sidecars.json references external sidecar path "${rawPath || '(invalid)'}"`;
          break;
        }
        const entryAbs = resolve(resolvedPluginRoot, rawPath);
        const rel = relative(resolvedPluginRoot, entryAbs);
        if (rel.startsWith('..') || isAbsolute(rel) || !existsSync(entryAbs)) {
          externalReason =
            externalReason ||
            `sidecars.json references path outside or missing from plugin ("${rawPath}")`;
          break;
        }
        try {
          if (lstatSync(entryAbs).isSymbolicLink()) {
            externalReason =
              externalReason || `sidecars.json references symbolic link "${rawPath}"`;
            break;
          }
          addSidecar(basename(entryAbs), entryAbs, rel === '');
          for (const sub of readdirSync(entryAbs, { withFileTypes: true })) {
            if (!sub.isDirectory() || sub.isSymbolicLink()) continue;
            addSidecar(sub.name, join(entryAbs, sub.name), false);
          }
        } catch {
          externalReason =
            externalReason || `sidecars.json entry "${rawPath}" could not be inspected`;
          break;
        }
      }
    }
  }

  return { sidecars: found, hasSidecarsJson, externalReason };
}

/**
 * Infers Hangar's 3-tier capability classification for a plugin directory.
 *
 * @param {string} pluginDir
 * @returns {{
 *   tier: 'TIER_1_TELEMETRY' | 'TIER_2_LOCAL_TOOLING' | 'TIER_3_AGENT_CONTROL',
 *   reasons: string[],
 * }}
 */
export function inferPluginTier(pluginDir) {
  if (!pluginDir || typeof pluginDir !== 'string') {
    throw new Error('inferPluginTier requires a valid pluginDir path.');
  }
  const resolvedPluginRoot = resolve(pluginDir);
  if (!existsSync(resolvedPluginRoot)) {
    throw new Error(`Plugin directory does not exist: ${resolvedPluginRoot}`);
  }
  const realPluginRoot = realpathSync.native(resolvedPluginRoot);

  const reasons = [];
  let rank = 0;

  // 1. Hooks
  const events = new Set();
  const hookCommands = [];
  const hookState = { hasModules: false };
  for (const rel of ['hooks.json', 'hooks/hooks.json', '.claude-plugin/hooks.json']) {
    const checked = readJsonChecked(join(resolvedPluginRoot, rel));
    if (checked.exists && !checked.valid) {
      rank = 2;
      reasons.push(`${rel}: malformed hooks JSON cannot verify hook events`);
    } else if (checked.value) {
      collectHookEvents(checked.value, events, hookCommands, hookState);
    }
  }
  for (const rel of ['plugin.json', '.claude-plugin/plugin.json', 'gemini-extension.json']) {
    const checked = readJsonChecked(join(resolvedPluginRoot, rel));
    if (checked.exists && !checked.valid) {
      rank = 2;
      reasons.push(`${rel}: malformed plugin manifest JSON`);
    } else if (isPlainObject(checked.value?.hooks)) {
      collectHookEvents(checked.value.hooks, events, hookCommands, hookState);
    } else if (typeof checked.value?.hooks === 'string') {
      const refRes = resolveContainedJsonRef(
        checked.value.hooks,
        resolvedPluginRoot,
        realPluginRoot
      );
      if (!refRes.ok) {
        rank = 2;
        reasons.push(`${rel}: hooks "${checked.value.hooks}" ${refRes.reason}`);
      } else {
        collectHookEvents(refRes.value, events, hookCommands, hookState);
      }
    }
  }
  if (events.size > 0) {
    rank = Math.max(rank, 1);
    reasons.push(`hooks: ${[...events].join(', ')}`);
  }
  if (hookState.hasModules) {
    rank = 2;
    reasons.push('hooks.json declares executable hook modules');
  }
  if ([...events].some((ev) => AGENT_LOOP_HOOK_RE.test(ev))) {
    rank = 2;
    reasons.push('a hook can keep the agent running');
  }
  for (const cmdStr of hookCommands) {
    if (commandStringEscapesRoot(cmdStr, resolvedPluginRoot, resolvedPluginRoot)) {
      rank = 2;
      reasons.push('hook command references path outside plugin directory');
      break;
    }
  }

  // 2. MCP servers
  const mcpMap = Object.create(null);
  for (const rel of ['mcp_config.json', '.mcp.json', 'mcp.json']) {
    const checked = readJsonChecked(join(resolvedPluginRoot, rel));
    if (checked.exists && !checked.valid) {
      rank = 2;
      reasons.push(`${rel}: malformed MCP config JSON`);
    } else if (checked.value) {
      Object.assign(mcpMap, extractServerMap(checked.value));
    }
  }
  for (const rel of ['plugin.json', '.claude-plugin/plugin.json', 'gemini-extension.json']) {
    const checked = readJsonChecked(join(resolvedPluginRoot, rel));
    const declared = checked.value?.mcpServers;
    if (isPlainObject(declared)) {
      Object.assign(mcpMap, extractServerMap({ mcpServers: declared }));
    } else if (typeof declared === 'string') {
      const refRes = resolveContainedJsonRef(declared, resolvedPluginRoot, realPluginRoot);
      if (!refRes.ok) {
        rank = 2;
        reasons.push(`${rel}: mcpServers "${declared}" ${refRes.reason}`);
      } else {
        Object.assign(mcpMap, extractServerMap(refRes.value));
      }
    }
  }
  const servers = Object.entries(mcpMap);
  if (servers.length > 0) {
    rank = Math.max(rank, 1);
    reasons.push(`MCP servers: ${servers.map(([n]) => n).join(', ')}`);
    for (const [srvName, srvCfg] of servers) {
      if (!isPlainObject(srvCfg)) continue;
      const cmdEscapes =
        typeof srvCfg.command === 'string' &&
        commandStringEscapesRoot(srvCfg.command, resolvedPluginRoot, resolvedPluginRoot);
      const cwdEscapes =
        srvCfg.cwd !== undefined &&
        pathFieldEscapesRoot(srvCfg.cwd, resolvedPluginRoot, resolvedPluginRoot);
      const argEscapes =
        Array.isArray(srvCfg.args) &&
        srvCfg.args.some(
          (a) =>
            typeof a === 'string' &&
            argTokenEscapesRoot(a, resolvedPluginRoot, resolvedPluginRoot)
        );
      if (cmdEscapes || cwdEscapes || argEscapes) {
        rank = 2;
        reasons.push(`MCP server "${srvName}" references path outside plugin directory`);
      }
    }
  }

  // 3. Agents (`agents/*.md`)
  const agentsDir = join(resolvedPluginRoot, 'agents');
  if (existsSync(agentsDir)) {
    try {
      const agentsReal = realpathSync.native(agentsDir);
      if (isWithinRoot(realPluginRoot, agentsReal) && lstatSync(agentsReal).isDirectory()) {
        const agents = readdirSync(agentsReal).filter((f) => f.endsWith('.md'));
        if (agents.length > 0) {
          rank = Math.max(rank, 2);
          reasons.push(`agents: ${agents.map((f) => f.replace(/\.md$/, '')).join(', ')}`);
        }
      }
    } catch {
      // dangling symlink is caught and escalated by walkPluginFiles
    }
  }

  // 4. Sidecars & sidecar.json escalators
  const { sidecars, hasSidecarsJson, externalReason } = collectPluginSidecars(resolvedPluginRoot);
  if (sidecars.length > 0 || hasSidecarsJson) {
    rank = Math.max(rank, 1);
    const label = sidecars.length > 0 ? sidecars.map((s) => s.id).join(', ') : 'sidecars.json';
    reasons.push(`sidecars: ${label} (a full Node process outside agy's permission prompts)`);
  }
  if (externalReason) {
    rank = 2;
    reasons.push(externalReason);
  }
  for (const { id, dir, manifest: sc, mod } of sidecars) {
    if (mod) {
      if (mod.tier === TIERS[2]) {
        rank = 2;
        reasons.push(`UI mod ${id}: ${(mod.tierReasons ?? []).slice(1).join(', ')}`);
      }
      continue;
    }
    if (!isPlainObject(sc)) {
      rank = 2;
      reasons.push(
        `sidecar ${id}: malformed sidecar.json cannot verify non-interactive permissions`
      );
      continue;
    }
    if (sc.sandbox?.disable_sandbox === true || sc.sandbox?.disableSandbox === true) {
      reasons.push(`sidecar ${id}: disables process sandbox (sandbox.disable_sandbox: true)`);
    }
    const rawAllowedRpcs = [];
    let hasMalformedAllowedRpcs = false;
    for (const rpcs of [sc.sandbox?.allowed_rpcs, sc.sandbox?.allowedRpcs]) {
      if (rpcs === undefined) continue;
      if (!Array.isArray(rpcs) || !rpcs.every((r) => typeof r === 'string')) {
        hasMalformedAllowedRpcs = true;
      } else {
        for (const r of rpcs) {
          if (r.trim().length > 0) rawAllowedRpcs.push(r.trim());
        }
      }
    }
    if (hasMalformedAllowedRpcs) {
      rank = 2;
      reasons.push(`sidecar ${id}: malformed sandbox.allowed_rpcs cannot verify RPC restrictions`);
    } else if (rawAllowedRpcs.length > 0) {
      const dedupedRpcs = [...new Set(rawAllowedRpcs)];
      const controlRpcs = dedupedRpcs.filter((r) => TIER_3_RPC_RE.test(r));
      reasons.push(`sidecar ${id}: declares sandbox RPC allowlist (${dedupedRpcs.join(', ')})`);
      if (controlRpcs.length > 0) {
        rank = 2;
        reasons.push(
          `sidecar ${id}: sandbox.allowed_rpcs grants agent or host control (${controlRpcs.join(', ')})`
        );
      }
    }
    if (typeof sc.builtin === 'string' && sc.builtin.trim() === 'schedule') {
      rank = 2;
      reasons.push(`sidecar ${id}: scheduled automation ("builtin": "schedule")`);
    }
    const allowsUserInteractions =
      sc.agent_permissions?.allows_user_interactions === true ||
      sc.agent_permissions?.allowsUserInteractions === true ||
      sc.agentPermissions?.allows_user_interactions === true ||
      sc.agentPermissions?.allowsUserInteractions === true;
    if (allowsUserInteractions) {
      rank = 2;
      reasons.push(`sidecar ${id}: agent_permissions.allows_user_interactions is true`);
    }
    const accessGrants = [];
    let hasNonArrayGrants = false;
    for (const g of [
      sc.agent_permissions?.access_grants,
      sc.agent_permissions?.accessGrants,
      sc.agentPermissions?.access_grants,
      sc.agentPermissions?.accessGrants,
    ]) {
      if (g === undefined) continue;
      if (Array.isArray(g)) {
        for (const item of g) {
          if (typeof item === 'string' && item.trim()) accessGrants.push(item.trim());
          else if (item) hasNonArrayGrants = true;
        }
      } else if (g) {
        hasNonArrayGrants = true;
      }
    }
    if (accessGrants.length > 0 || hasNonArrayGrants) {
      rank = 2;
      reasons.push(
        `sidecar ${id}: grants agent tool permissions (${accessGrants.length > 0 ? [...new Set(accessGrants)].join(', ') : 'non-empty'})`
      );
    }
    const workspaceUris = [];
    let hasNonArrayWsUris = false;
    for (const u of [
      sc.agent_permissions?.workspace_uris,
      sc.agent_permissions?.workspaceUris,
      sc.agentPermissions?.workspace_uris,
      sc.agentPermissions?.workspaceUris,
    ]) {
      if (u === undefined) continue;
      if (Array.isArray(u)) {
        for (const item of u) {
          if (typeof item === 'string' && item.trim()) workspaceUris.push(item.trim());
          else if (item) hasNonArrayWsUris = true;
        }
      } else if (u) {
        hasNonArrayWsUris = true;
      }
    }
    if (workspaceUris.length > 0 || hasNonArrayWsUris) {
      rank = 2;
      reasons.push(
        `sidecar ${id}: grants agent workspace access (${workspaceUris.length > 0 ? [...new Set(workspaceUris)].join(', ') : 'non-empty'})`
      );
    }
    const scCmdEscapes =
      typeof sc.command === 'string' &&
      commandStringEscapesRoot(sc.command, dir, resolvedPluginRoot);
    const scCwdEscapes =
      sc.cwd !== undefined && pathFieldEscapesRoot(sc.cwd, dir, resolvedPluginRoot);
    const scArgsEscape =
      Array.isArray(sc.args) &&
      sc.args.some((a) => typeof a === 'string' && argTokenEscapesRoot(a, dir, resolvedPluginRoot));
    if (scCmdEscapes || scCwdEscapes || scArgsEscape) {
      rank = 2;
      reasons.push(`sidecar ${id}: command/args/cwd escape plugin directory`);
    }
  }

  // 5. Symlink containment + runtime JS / MCP App markers
  const { files, symlinkIssues } = walkPluginFiles(resolvedPluginRoot, realPluginRoot);
  for (const issue of symlinkIssues) {
    rank = 2;
    reasons.push(issue);
  }

  let hasMcpApp = false;
  let hasUiMessage = false;
  let hasAgentControlSource = false;

  for (const { full, path } of files) {
    if (!CODE_SCAN_EXT.test(path) || PROSE_DOC_EXT.test(path)) continue;
    const text = readCodeTextIfScannable(full);
    if (text === null) continue;
    if (!hasMcpApp && MCP_APP_MARKERS.some((re) => re.test(text))) {
      hasMcpApp = true;
    }
    if (!hasUiMessage && MCP_APP_MESSAGE_MARKERS.some((re) => re.test(text))) {
      hasUiMessage = true;
    }
    if (!hasAgentControlSource && SIDECAR_AGENT_CONTROL_MARKERS.some((re) => re.test(text))) {
      hasAgentControlSource = true;
    }
    if (hasMcpApp && hasUiMessage && hasAgentControlSource) break;
  }

  if (servers.length > 0 && hasMcpApp) {
    rank = Math.max(rank, 1);
    reasons.push('MCP App UI views (SEP-1865 ui://)');
  }
  if (hasUiMessage) {
    rank = 2;
    reasons.push('an MCP App view or script can send messages into the conversation (ui/message)');
  }
  if (hasAgentControlSource) {
    rank = 2;
    reasons.push('runtime source sends messages or starts agent conversations');
  }

  return { tier: TIERS[rank], reasons };
}

function checkRelease(release, where, errors, kind = 'sidecar') {
  if (!isPlainObject(release)) {
    errors.push(`${where}.release must be an object`);
    return;
  }
  const { gitRepo, tarballUrl, sha256, path, ref } = release;
  if (!gitRepo && !tarballUrl) {
    errors.push(`${where}.release needs gitRepo or tarballUrl`);
  }
  if (gitRepo !== undefined && !isHttpsUrl(gitRepo)) {
    errors.push(`${where}.release.gitRepo must be an https URL`);
  }
  if (tarballUrl !== undefined) {
    if (!isHttpsUrl(tarballUrl)) {
      errors.push(`${where}.release.tarballUrl must be an https URL`);
    }
    if (typeof sha256 !== 'string' || !SHA256.test(sha256)) {
      errors.push(`${where}.release.tarballUrl requires a 64-hex sha256`);
    }
  }
  if (path !== undefined && !isRelativeInside(path)) {
    errors.push(`${where}.release.path must be a relative path inside the package`);
  }
  if (
    ref !== undefined &&
    (typeof ref !== 'string' || !GIT_REF.test(ref) || ref.includes('..') || SHORT_SHA.test(ref))
  ) {
    errors.push(`${where}.release.ref must be a tag or a full 40-character commit SHA`);
  }
  if (kind !== 'plugin' && (path !== undefined || ref !== undefined)) {
    errors.push(`${where}.release.path and release.ref are only supported with kind "plugin"`);
  }
}

/**
 * Validates a single Hangar `registry.json` package entry against Hangar's exact schema rules.
 *
 * @param {unknown} entry
 * @returns {string[]}
 */
export function validateRegistryEntry(entry) {
  const errors = [];
  if (!isPlainObject(entry)) {
    return ['entry must be a JSON object'];
  }
  const where = `entry${typeof entry.id === 'string' && entry.id ? ` (${entry.id})` : ''}`;

  if (typeof entry.id !== 'string' || !SIDECAR_ID.test(entry.id)) {
    errors.push(`${where}.id must match ${SIDECAR_ID}`);
  }
  if (RESERVED_IDS.has(entry.id)) {
    errors.push(`${where}.id is reserved`);
  }
  if (!isNonEmptyString(entry.name)) {
    errors.push(`${where}.name is required`);
  }
  if (typeof entry.latestVersion !== 'string' || !SEMVER.test(entry.latestVersion)) {
    errors.push(`${where}.latestVersion must be semver`);
  }
  if (!TIERS_SET.has(entry.capabilityTier)) {
    errors.push(`${where}.capabilityTier must be one of ${TIERS.join(', ')}`);
  }
  if (
    entry.npmPackage !== undefined &&
    (typeof entry.npmPackage !== 'string' || !NPM_NAME.test(entry.npmPackage))
  ) {
    errors.push(`${where}.npmPackage is not a valid npm name`);
  }
  if (entry.funding !== undefined && !isHttpsUrl(entry.funding)) {
    errors.push(`${where}.funding must be an https URL`);
  }
  if (
    entry.categories !== undefined &&
    !(Array.isArray(entry.categories) && entry.categories.every(isNonEmptyString))
  ) {
    errors.push(`${where}.categories must be an array of strings`);
  }
  if (entry.license !== undefined && !(typeof entry.license === 'string' && SPDX.test(entry.license))) {
    errors.push(`${where}.license must be an SPDX license id or expression`);
  }
  if (entry.homepage !== undefined && !isHttpsUrl(entry.homepage)) {
    errors.push(`${where}.homepage must be an https URL`);
  }
  if (entry.author !== undefined) {
    if (!isPlainObject(entry.author) || !isNonEmptyString(entry.author.name)) {
      errors.push(`${where}.author must be an object with a non-empty name`);
    } else {
      if (entry.author.github !== undefined && !isNonEmptyString(entry.author.github)) {
        errors.push(`${where}.author.github must be a non-empty string`);
      }
      if (entry.author.verified !== undefined && typeof entry.author.verified !== 'boolean') {
        errors.push(`${where}.author.verified must be a boolean`);
      }
    }
  }
  if (entry.securityScan !== undefined) {
    if (
      !isPlainObject(entry.securityScan) ||
      typeof entry.securityScan.passed !== 'boolean' ||
      typeof entry.securityScan.hasPostInstallScripts !== 'boolean' ||
      typeof entry.securityScan.externalDependencies !== 'number' ||
      !Number.isInteger(entry.securityScan.externalDependencies) ||
      entry.securityScan.externalDependencies < 0
    ) {
      errors.push(
        `${where}.securityScan must specify boolean passed/hasPostInstallScripts and non-negative integer externalDependencies`
      );
    }
  }
  if (entry.workspaceTriggers !== undefined) {
    if (!isPlainObject(entry.workspaceTriggers)) {
      errors.push(`${where}.workspaceTriggers must be an object`);
    } else if (entry.workspaceTriggers.files !== undefined) {
      const files = entry.workspaceTriggers.files;
      const bad = Array.isArray(files) ? files.filter((f) => !isRelativeInside(f)) : [files];
      if (bad.length > 0) {
        errors.push(
          `${where}.workspaceTriggers.files must be relative paths inside the workspace: ${JSON.stringify(bad)}`
        );
      }
    }
  }

  const kind = entry.kind ?? 'sidecar';
  if (!KINDS.has(kind)) {
    errors.push(`${where}.kind must be "sidecar" or "plugin"`);
  }
  if (entry.port !== undefined) {
    if (kind !== 'plugin') errors.push(`${where}.port needs kind "plugin"`);
    if (!isPlainObject(entry.port) || !PORT_SOURCES.has(entry.port.from)) {
      errors.push(`${where}.port.from must be one of ${[...PORT_SOURCES].join(', ')}`);
    }
    if (!entry.release?.gitRepo) {
      errors.push(`${where}.release.gitRepo is required when port is set`);
    }
    if (!entry.release?.ref) {
      errors.push(`${where}.release.ref is required when port is set`);
    }
  }
  checkRelease(entry.release, where, errors, kind);

  return errors;
}

function normalizeGitRepoUrl(rawRepository) {
  const raw =
    typeof rawRepository === 'string'
      ? rawRepository.trim()
      : isPlainObject(rawRepository) && typeof rawRepository.url === 'string'
        ? rawRepository.url.trim()
        : '';

  if (!raw) return '';

  let url = raw.replace(/^git\+/i, '');
  if (/^github:/i.test(url)) {
    url = `https://github.com/${url.slice('github:'.length).replace(/^\/+/, '')}`;
  } else if (/^git@github\.com:/i.test(url)) {
    url = `https://github.com/${url.slice('git@github.com:'.length)}`;
  } else if (/^ssh:\/\/git@github\.com\//i.test(url)) {
    url = `https://github.com/${url.slice('ssh://git@github.com/'.length)}`;
  } else if (HANGAR_REPO_SLUG_RE.test(url)) {
    url = `https://github.com/${url}`;
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return '';
    parsed.hash = '';
    parsed.search = '';
    let cleanPath = parsed.pathname.replace(/\.git$/i, '');
    let pathEnd = cleanPath.length;
    while (pathEnd > 0 && cleanPath.charCodeAt(pathEnd - 1) === 47) pathEnd--;
    cleanPath = cleanPath.slice(0, pathEnd);
    if (!cleanPath || cleanPath === '/') return '';
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return '';
  }
}

function extractGithubHandle(rawCandidate) {
  if (typeof rawCandidate !== 'string' || !rawCandidate.trim()) return '';
  const trimmed = rawCandidate.trim();
  if (/^https?:\/\/github\.com\//i.test(trimmed)) {
    try {
      const seg = new URL(trimmed).pathname.split('/').filter(Boolean)[0] || '';
      if (!seg || seg.toLowerCase() === 'example') return '';
      return normalizeGithubOwner(seg);
    } catch {
      return '';
    }
  }
  try {
    const owner = normalizeGithubOwner(trimmed);
    return owner.toLowerCase() === 'example' ? '' : owner;
  } catch {
    return '';
  }
}

function parseNpmAuthorName(rawAuthor) {
  let out = '';
  let angleDepth = 0;
  let parenDepth = 0;
  for (let i = 0; i < rawAuthor.length; i++) {
    const ch = rawAuthor[i];
    if (ch === '<') {
      angleDepth++;
    } else if (ch === '>' && angleDepth > 0) {
      angleDepth--;
    } else if (ch === '(' && angleDepth === 0) {
      parenDepth++;
    } else if (ch === ')' && parenDepth > 0 && angleDepth === 0) {
      parenDepth--;
    } else if (angleDepth === 0 && parenDepth === 0 && ch !== '>' && ch !== ')') {
      out += ch;
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

function resolveAuthorField({ pkg, hubManifest, pluginManifest, gitRepo }) {
  const fromHub = isPlainObject(hubManifest?.author) ? hubManifest.author : null;
  const fromPlugin = isPlainObject(pluginManifest?.author) ? pluginManifest.author : null;
  const fromPkg = isPlainObject(pkg?.author) ? pkg.author : null;

  let name = '';
  if (isNonEmptyString(fromHub?.name)) name = fromHub.name.trim();
  else if (isNonEmptyString(fromPlugin?.name)) name = fromPlugin.name.trim();
  else if (isNonEmptyString(fromPkg?.name)) name = fromPkg.name.trim();
  else if (isNonEmptyString(pluginManifest?.author)) name = pluginManifest.author.trim();
  else if (isNonEmptyString(pkg?.author)) {
    name = parseNpmAuthorName(pkg.author);
  }
  if (!name) name = 'Sidecar Author';

  const github =
    extractGithubHandle(fromHub?.github) ||
    extractGithubHandle(fromPlugin?.github) ||
    extractGithubHandle(fromPlugin?.url) ||
    extractGithubHandle(fromPkg?.github) ||
    extractGithubHandle(fromPkg?.url) ||
    extractGithubHandle(gitRepo);

  return {
    name,
    ...(github ? { github } : {}),
  };
}

function extractFundingHttpsUrl(rawFunding) {
  if (!rawFunding) return '';
  if (typeof rawFunding === 'string') {
    return isHttpsUrl(rawFunding.trim()) ? rawFunding.trim() : '';
  }
  if (isPlainObject(rawFunding) && typeof rawFunding.url === 'string') {
    return isHttpsUrl(rawFunding.url.trim()) ? rawFunding.url.trim() : '';
  }
  if (Array.isArray(rawFunding)) {
    for (const item of rawFunding) {
      const found = extractFundingHttpsUrl(item);
      if (found) return found;
    }
  }
  return '';
}

function resolveHomepageUrl({ pkg, pluginManifest, gitRepo }) {
  for (const candidate of [pluginManifest?.homepage, pkg?.homepage]) {
    if (typeof candidate === 'string' && isHttpsUrl(candidate.trim())) {
      return candidate.trim().replace(/#readme$/i, '');
    }
  }
  return gitRepo;
}

function computeSidecarSecurityScan(pkg) {
  const scripts = isPlainObject(pkg?.scripts) ? pkg.scripts : {};
  const hasPostInstallScripts = LIFECYCLE_INSTALL_SCRIPTS.some((hook) =>
    isNonEmptyString(scripts[hook])
  );
  const depNames = new Set([
    ...(isPlainObject(pkg?.dependencies) ? Object.keys(pkg.dependencies) : []),
    ...(isPlainObject(pkg?.optionalDependencies) ? Object.keys(pkg.optionalDependencies) : []),
  ]);
  let externalDependencies = 0;
  for (const dep of depNames) {
    if (!TRUSTED_SIDECAR_DEPS.has(dep)) {
      externalDependencies += 1;
    }
  }
  return {
    passed: !hasPostInstallScripts,
    hasPostInstallScripts,
    externalDependencies,
  };
}

function inferStandaloneSidecarTier(resolvedRepo, sidecarJson, hubManifest) {
  const realRepoRoot = realpathSync.native(resolvedRepo);
  const declared = hubManifest?.capabilityTier;
  const declaredRank = TIERS.indexOf(declared);
  let rank = declaredRank >= 0 ? declaredRank : 0;

  if (
    existsSync(join(resolvedRepo, 'mcp.mjs')) ||
    existsSync(join(resolvedRepo, 'mcp_config.json')) ||
    existsSync(join(resolvedRepo, '.mcp.json')) ||
    existsSync(join(resolvedRepo, 'mcp.json'))
  ) {
    rank = Math.max(rank, 1);
  }

  if (!isPlainObject(sidecarJson)) {
    return TIERS[2];
  }
  if (typeof sidecarJson.builtin === 'string' && sidecarJson.builtin.trim() === 'schedule') {
    return TIERS[2];
  }
  for (const rpcs of [sidecarJson.sandbox?.allowed_rpcs, sidecarJson.sandbox?.allowedRpcs]) {
    if (rpcs === undefined) continue;
    if (!Array.isArray(rpcs) || rpcs.some((r) => typeof r !== 'string' || TIER_3_RPC_RE.test(r.trim()))) {
      return TIERS[2];
    }
  }
  if (
    sidecarJson.agent_permissions?.allows_user_interactions === true ||
    sidecarJson.agent_permissions?.allowsUserInteractions === true ||
    sidecarJson.agentPermissions?.allows_user_interactions === true ||
    sidecarJson.agentPermissions?.allowsUserInteractions === true
  ) {
    return TIERS[2];
  }
  for (const field of [
    sidecarJson.agent_permissions?.access_grants,
    sidecarJson.agent_permissions?.accessGrants,
    sidecarJson.agentPermissions?.access_grants,
    sidecarJson.agentPermissions?.accessGrants,
    sidecarJson.agent_permissions?.workspace_uris,
    sidecarJson.agent_permissions?.workspaceUris,
    sidecarJson.agentPermissions?.workspace_uris,
    sidecarJson.agentPermissions?.workspaceUris,
  ]) {
    if (Array.isArray(field) ? field.length > 0 : Boolean(field)) {
      return TIERS[2];
    }
  }
  if (
    (typeof sidecarJson.command === 'string' &&
      commandStringEscapesRoot(sidecarJson.command, resolvedRepo, resolvedRepo)) ||
    (sidecarJson.cwd !== undefined &&
      pathFieldEscapesRoot(sidecarJson.cwd, resolvedRepo, resolvedRepo)) ||
    (Array.isArray(sidecarJson.args) &&
      sidecarJson.args.some(
        (a) => typeof a === 'string' && argTokenEscapesRoot(a, resolvedRepo, resolvedRepo)
      ))
  ) {
    return TIERS[2];
  }

  const pkg = readJsonSafe(join(resolvedRepo, 'package.json'), null);
  const includedSkipOverrides = new Set();
  if (!isPlainObject(pkg) || !Array.isArray(pkg.files)) {
    includedSkipOverrides.add('dist');
    includedSkipOverrides.add('scripts');
  } else {
    for (const dirName of ['dist', 'scripts']) {
      const dirRe = new RegExp(`^(?:\\./)?${dirName}(?:$|/)`, 'i');
      if (
        pkg.files.some(
          (f) => typeof f === 'string' && dirRe.test(f.trim().replace(/\\/g, '/'))
        )
      ) {
        includedSkipOverrides.add(dirName);
      }
    }
  }
  const sidecarPathStrings = [
    typeof sidecarJson.command === 'string' ? sidecarJson.command : '',
    typeof sidecarJson.cwd === 'string' ? sidecarJson.cwd : '',
    ...(Array.isArray(sidecarJson.args)
      ? sidecarJson.args.filter((a) => typeof a === 'string')
      : []),
  ];
  for (const rawRef of sidecarPathStrings) {
    const normRef = stripOuterQuotes(rawRef).replace(/\\/g, '/').replace(/^\.\//, '');
    for (const dirName of ['dist', 'scripts']) {
      if (normRef === dirName || normRef.startsWith(`${dirName}/`)) {
        includedSkipOverrides.add(dirName);
      }
    }
  }

  let hasChildProcess = false;
  let hasEscalator = false;

  const visitRuntime = (dir, relPrefix, activeDirs) => {
    if (hasEscalator) return;
    let entries;
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const entry of entries) {
      if (hasEscalator) return;
      if (
        SIDECAR_REPO_SKIP_DIRS.has(entry) &&
        !(relPrefix === '' && includedSkipOverrides.has(entry))
      ) {
        continue;
      }
      const full = join(dir, entry);
      const relPosix = relPrefix ? `${relPrefix}/${entry}` : entry;
      if (relPosix === 'setup.mjs' || PROSE_DOC_EXT.test(relPosix)) continue;

      let lst;
      try {
        lst = lstatSync(full);
      } catch {
        continue;
      }
      if (lst.isSymbolicLink()) {
        let targetReal = '';
        try {
          targetReal = realpathSync.native(full);
        } catch {
          hasEscalator = true;
          return;
        }
        if (!isWithinRoot(realRepoRoot, targetReal)) {
          hasEscalator = true;
          return;
        }
        try {
          const targetStat = lstatSync(targetReal);
          if (targetStat.isDirectory() && !activeDirs.has(targetReal)) {
            const nextDirs = new Set(activeDirs);
            nextDirs.add(targetReal);
            visitRuntime(targetReal, relPosix, nextDirs);
          } else if (targetStat.isFile()) {
            const text = readCodeTextIfScannable(targetReal);
            if (text !== null) {
              if (JS_RUNTIME_EXT.test(relPosix) && CHILD_PROCESS_IMPORT_RE.test(text)) {
                hasChildProcess = true;
              }
              if (
                CODE_SCAN_EXT.test(relPosix) &&
                (SIDECAR_AGENT_CONTROL_MARKERS.some((re) => re.test(text)) ||
                  MCP_APP_MESSAGE_MARKERS.some((re) => re.test(text)))
              ) {
                hasEscalator = true;
                return;
              }
            }
          }
        } catch {
          // ignore unreadable target
        }
        continue;
      }
      if (lst.isDirectory()) {
        let dirReal = '';
        try {
          dirReal = realpathSync.native(full);
        } catch {
          continue;
        }
        if (activeDirs.has(dirReal)) continue;
        const nextDirs = new Set(activeDirs);
        nextDirs.add(dirReal);
        visitRuntime(full, relPosix, nextDirs);
      } else if (lst.isFile() && CODE_SCAN_EXT.test(relPosix)) {
        const text = readCodeTextIfScannable(full);
        if (text === null) continue;
        if (JS_RUNTIME_EXT.test(relPosix) && CHILD_PROCESS_IMPORT_RE.test(text)) {
          hasChildProcess = true;
        }
        if (
          SIDECAR_AGENT_CONTROL_MARKERS.some((re) => re.test(text)) ||
          MCP_APP_MESSAGE_MARKERS.some((re) => re.test(text))
        ) {
          hasEscalator = true;
          return;
        }
      }
    }
  };

  visitRuntime(resolvedRepo, '', new Set([realRepoRoot]));

  if (hasEscalator) {
    rank = 2;
  } else if (hasChildProcess) {
    rank = Math.max(rank, 1);
  }

  return TIERS[rank];
}

function normalizeSha256Option(sha256) {
  if (sha256 === undefined) return undefined;
  if (typeof sha256 !== 'string' || !SHA256.test(sha256.trim())) {
    throw new Error(
      `Invalid sha256 "${String(sha256)}": expected a 64-character hexadecimal SHA-256 digest.`
    );
  }
  return sha256.trim().toLowerCase();
}

function resolveContainedSubdir(resolvedRepo, realRepoRoot, rawRel, label) {
  if (typeof rawRel !== 'string' || !rawRel.trim() || rawRel.includes('\0')) {
    throw new Error(`${label} must be a non-empty relative path inside ${resolvedRepo}.`);
  }
  const target = resolve(resolvedRepo, rawRel);
  const rel = relative(resolvedRepo, target);
  if (!rel || rel === '.' || rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`${label} "${rawRel}" escapes repository root (${resolvedRepo}).`);
  }
  const parts = rel.split(sep).filter(Boolean);
  let cur = resolvedRepo;
  for (const part of parts) {
    cur = join(cur, part);
    let lst = null;
    try {
      lst = lstatSync(cur);
    } catch (err) {
      if (err?.code === 'ENOENT') break;
      throw err;
    }
    if (lst.isSymbolicLink()) {
      throw new Error(`${label} must not be or traverse a symbolic link: ${cur}`);
    }
  }
  if (existsSync(target)) {
    const realTarget = realpathSync.native(target);
    if (!isWithinRoot(realRepoRoot, realTarget)) {
      throw new Error(`${label} "${rawRel}" resolves outside repository root (${realTarget}).`);
    }
  }
  return target;
}

function readOptionalNonSymlinkFile(parentDir, fileName, label) {
  let realParent;
  try {
    realParent = realpathSync.native(parentDir);
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
  const entries = readdirSync(realParent, { withFileTypes: true });
  const entry = entries.find((e) => e.name === fileName);
  if (!entry) return null;
  const fullPath = join(realParent, fileName);
  if (entry.isSymbolicLink()) {
    throw new Error(`Refusing to read symbolic link ${label}: ${fullPath}`);
  }
  let fd;
  try {
    fd = openSync(fullPath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    const st = fstatSync(fd);
    if (!st.isFile()) return null;
    return { fullPath, bytes: readFileSync(fd) };
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    if (err?.code === 'ELOOP' || err?.code === 'EMLINK') {
      throw new Error(`Refusing to read symbolic link ${label}: ${fullPath}`);
    }
    throw err;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

/**
 * Builds and validates a Hangar `registry.json` package entry from a sidecar or plugin repository.
 *
 * @param {string | {
 *   repoRoot?: string,
 *   dir?: string,
 *   gitRepo?: string,
 *   sha256?: string,
 *   kitRoot?: string,
 *   agyValidate?: boolean,
 *   env?: NodeJS.ProcessEnv,
 * }} [repoDirOrOpts]
 * @param {{
 *   gitRepo?: string,
 *   sha256?: string,
 *   kitRoot?: string,
 *   agyValidate?: boolean,
 *   env?: NodeJS.ProcessEnv,
 * }} [maybeOpts]
 * @returns {Record<string, unknown>}
 */
export function buildRegistryEntry(repoDirOrOpts = {}, maybeOpts = {}) {
  const isPositionalRepo = typeof repoDirOrOpts === 'string';
  const opts = isPositionalRepo
    ? isPlainObject(maybeOpts)
      ? maybeOpts
      : {}
    : isPlainObject(repoDirOrOpts)
      ? repoDirOrOpts
      : {};
  const repoRoot = isPositionalRepo ? repoDirOrOpts : (opts.repoRoot ?? opts.dir ?? process.cwd());
  const {
    kitRoot = KIT_ROOT,
    agyValidate = true,
    env = process.env,
    gitRepo: explicitGitRepo,
    sha256,
  } = opts;

  const normalizedSha256 = normalizeSha256Option(sha256);
  const resolvedRepo = resolve(repoRoot);
  if (!existsSync(resolvedRepo)) {
    throw new Error(`Repository root does not exist: ${resolvedRepo}`);
  }
  const realRepoRoot = realpathSync.native(resolvedRepo);
  const pkgPath = join(resolvedRepo, 'package.json');
  if (!existsSync(pkgPath)) {
    throw new Error(`Missing package.json in ${resolvedRepo}`);
  }
  const pkg = readJsonSafe(pkgPath, null, { strict: true });
  if (pkg.agyPlugin !== undefined && !isPlainObject(pkg.agyPlugin)) {
    throw new Error(`Invalid "agyPlugin" in ${pkgPath}: expected a JSON object.`);
  }

  const rawPluginDir =
    isPlainObject(pkg.agyPlugin) && pkg.agyPlugin.pluginDir !== undefined
      ? pkg.agyPlugin.pluginDir
      : 'plugin';

  let hasDefaultPluginManifest = false;
  if (!isPlainObject(pkg.agyPlugin)) {
    const defaultDir = join(resolvedRepo, 'plugin');
    try {
      const st = lstatSync(defaultDir);
      if (st.isSymbolicLink()) {
        throw new Error(`Plugin source directory must not be a symbolic link: ${defaultDir}`);
      }
      hasDefaultPluginManifest = st.isDirectory() && existsSync(join(defaultDir, 'plugin.json'));
    } catch (err) {
      if (err?.code !== 'ENOENT') throw err;
    }
  }

  const isPluginProject = isPlainObject(pkg.agyPlugin) || hasDefaultPluginManifest;

  if (isPluginProject) {
    const srcPluginDir = resolveContainedSubdir(
      resolvedRepo,
      realRepoRoot,
      rawPluginDir,
      'agyPlugin.pluginDir'
    );
    if (
      !existsSync(srcPluginDir) ||
      !isWithinRoot(resolvedRepo, srcPluginDir) ||
      lstatSync(srcPluginDir).isSymbolicLink()
    ) {
      throw new Error(`Missing or invalid plugin source directory: ${srcPluginDir}`);
    }
    const srcPluginManifestPath = join(srcPluginDir, 'plugin.json');
    if (existsSync(srcPluginManifestPath) && lstatSync(srcPluginManifestPath).isSymbolicLink()) {
      throw new Error(`Refusing to read symbolic link plugin manifest: ${srcPluginManifestPath}`);
    }
    const srcPluginManifest = existsSync(srcPluginManifestPath)
      ? readJsonSafe(srcPluginManifestPath, null, { strict: true })
      : null;

    if (explicitGitRepo !== undefined && !normalizeGitRepoUrl(explicitGitRepo)) {
      throw new Error(
        `Invalid gitRepo option "${String(explicitGitRepo)}": expected an HTTPS URL or owner/repo.`
      );
    }
    const gitRepo =
      normalizeGitRepoUrl(explicitGitRepo) ||
      normalizeGitRepoUrl(pkg.repository) ||
      normalizeGitRepoUrl(srcPluginManifest?.repository);
    if (!gitRepo) {
      throw new Error(
        `Missing or invalid "repository" / gitRepo HTTPS URL in ${pkgPath}. Add a "repository" field (or pass --github <owner> during init) before generating a Hangar registry entry.`
      );
    }

    const tempStageDir = mkdtempSync(join(tmpdir(), 'agy-reg-stage-'));
    let staged;
    let builtManifest;
    let tier;
    try {
      staged = buildPluginProject({
        repoRoot: resolvedRepo,
        outRoot: tempStageDir,
        tar: false,
        agyValidate: false,
        kitRoot,
        env,
      });
      builtManifest = readJsonSafe(join(staged.dir, 'plugin.json'), null, { strict: true });
      ({ tier } = inferPluginTier(staged.dir));
    } finally {
      removeLinkOrDir(tempStageDir);
    }

    let resolvedSha256 = normalizedSha256;
    if (!resolvedSha256) {
      const rawOutDir =
        isPlainObject(pkg.agyPlugin) && pkg.agyPlugin.outDir !== undefined
          ? pkg.agyPlugin.outDir
          : 'dist/plugin';
      const pluginOutDir = resolveContainedSubdir(
        resolvedRepo,
        realRepoRoot,
        rawOutDir,
        'agyPlugin.outDir'
      );
      const tarName = `${staged.pluginName}-plugin-${staged.version}.tgz`;
      const shaName = `${tarName}.sha256`;
      const shaLoaded = readOptionalNonSymlinkFile(pluginOutDir, shaName, 'checksum file');
      const tarLoaded = readOptionalNonSymlinkFile(pluginOutDir, tarName, 'tarball');

      if (shaLoaded) {
        const rawShaText = shaLoaded.bytes.toString('utf8').replace(/^\uFEFF/, '').trim();
        const recordedSha = (rawShaText.split(/\s+/)[0] || '').toLowerCase();
        if (!SHA256.test(recordedSha)) {
          throw new Error(
            `Malformed SHA-256 checksum in ${shaLoaded.fullPath}: expected a 64-character hex digest.`
          );
        }
        if (tarLoaded) {
          const actualTarSha = createHash('sha256').update(tarLoaded.bytes).digest('hex');
          if (actualTarSha !== recordedSha) {
            throw new Error(
              `SHA-256 mismatch between ${tarLoaded.fullPath} (${actualTarSha}) and ${shaLoaded.fullPath} (${recordedSha}).`
            );
          }
        }
        resolvedSha256 = recordedSha;
      } else if (tarLoaded) {
        resolvedSha256 = createHash('sha256').update(tarLoaded.bytes).digest('hex');
      } else {
        const built = buildPluginProject({
          repoRoot: resolvedRepo,
          tar: true,
          agyValidate,
          kitRoot,
          env,
        });
        resolvedSha256 = built.sha256;
      }
    }

    const author = resolveAuthorField({ pkg, pluginManifest: builtManifest, gitRepo });
    const funding = extractFundingHttpsUrl(pkg.funding);
    const license =
      (isNonEmptyString(builtManifest?.license) && builtManifest.license.trim()) ||
      (isNonEmptyString(pkg.license) && pkg.license.trim()) ||
      'MIT';
    const categories =
      Array.isArray(pkg.agyPlugin?.categories) &&
      pkg.agyPlugin.categories.length > 0 &&
      pkg.agyPlugin.categories.every(isNonEmptyString)
        ? pkg.agyPlugin.categories.map((c) => c.trim())
        : ['utilities'];
    const displayName =
      (isNonEmptyString(builtManifest?.displayName) && builtManifest.displayName.trim()) ||
      toDisplayName(staged.pluginName) ||
      staged.pluginName;
    const tagline =
      (isNonEmptyString(builtManifest?.description) && builtManifest.description.trim()) ||
      (isNonEmptyString(pkg.description) && pkg.description.trim()) ||
      `${displayName} native plugin for Google Antigravity.`;

    const entry = {
      id: staged.pluginName,
      name: displayName,
      kind: 'plugin',
      ...(pkg.private !== true && isNonEmptyString(pkg.name) && NPM_NAME.test(pkg.name.trim())
        ? { npmPackage: pkg.name.trim() }
        : {}),
      tagline,
      author,
      ...(funding ? { funding } : {}),
      latestVersion: staged.version,
      pricing: 'free',
      categories,
      capabilityTier: tier,
      license,
      homepage: resolveHomepageUrl({ pkg, pluginManifest: builtManifest, gitRepo }),
      release: {
        tarballUrl: `${gitRepo}/releases/download/v${staged.version}/${staged.pluginName}-plugin-${staged.version}.tgz`,
        sha256: resolvedSha256,
      },
    };

    const validationErrors = validateRegistryEntry(entry);
    if (validationErrors.length > 0) {
      throw new Error(`Generated plugin registry entry is invalid: ${validationErrors.join('; ')}`);
    }
    return entry;
  }

  const sidecarJsonPath = join(resolvedRepo, 'sidecar.json');
  if (!existsSync(sidecarJsonPath)) {
    throw new Error(
      `Cannot build registry entry in ${resolvedRepo}: expected either a plugin manifest (${String(rawPluginDir)}/plugin.json) or a standalone sidecar.json.`
    );
  }
  if (normalizedSha256 !== undefined) {
    throw new Error(
      'Option "sha256" (--sha256) is only supported for plugin repositories; standalone sidecars use release.gitRepo without a tarball sha256.'
    );
  }
  const sidecarJson = readJsonSafe(sidecarJsonPath, null, { strict: true });
  const hubManifestPath = join(resolvedRepo, 'hub-manifest.json');
  const hubManifest = existsSync(hubManifestPath)
    ? readJsonSafe(hubManifestPath, null, { strict: true })
    : null;

  if (explicitGitRepo !== undefined && !normalizeGitRepoUrl(explicitGitRepo)) {
    throw new Error(
      `Invalid gitRepo option "${String(explicitGitRepo)}": expected an HTTPS URL or owner/repo.`
    );
  }
  const gitRepo = normalizeGitRepoUrl(explicitGitRepo) || normalizeGitRepoUrl(pkg.repository);
  if (!gitRepo) {
    throw new Error(
      `Missing or invalid "repository" / gitRepo HTTPS URL in ${pkgPath}. Add a "repository" field (or pass --github <owner> during init) before generating a Hangar registry entry.`
    );
  }

  const id =
    (isNonEmptyString(hubManifest?.id) && hubManifest.id.trim()) ||
    resolveProjectNames({
      name: pkg.name || basename(resolvedRepo),
      archetype: 'sidecar-ui',
    }).id;
  const displayName =
    (isNonEmptyString(hubManifest?.name) && hubManifest.name.trim()) ||
    (isNonEmptyString(sidecarJson?.display_name) && sidecarJson.display_name.trim()) ||
    toDisplayName(id) ||
    id;
  const tagline =
    (isNonEmptyString(hubManifest?.tagline) && hubManifest.tagline.trim()) ||
    (isNonEmptyString(pkg.description) && pkg.description.trim()) ||
    (isNonEmptyString(sidecarJson?.description) && sidecarJson.description.trim()) ||
    `${displayName} Auxiliary Pane sidecar for Google Antigravity.`;
  const latestVersion =
    (isNonEmptyString(pkg.version) && pkg.version.trim()) ||
    (isNonEmptyString(hubManifest?.version) && hubManifest.version.trim()) ||
    '';
  const author = resolveAuthorField({ pkg, hubManifest, gitRepo });
  const funding =
    extractFundingHttpsUrl(hubManifest?.funding) || extractFundingHttpsUrl(pkg.funding);
  const categories =
    Array.isArray(hubManifest?.categories) &&
    hubManifest.categories.length > 0 &&
    hubManifest.categories.every(isNonEmptyString)
      ? hubManifest.categories.map((c) => c.trim())
      : ['utilities'];
  const license =
    (isNonEmptyString(pkg.license) && pkg.license.trim()) ||
    (isNonEmptyString(hubManifest?.license) && hubManifest.license.trim()) ||
    'MIT';
  const workspaceTriggers = isPlainObject(hubManifest?.workspaceTriggers)
    ? structuredClone(hubManifest.workspaceTriggers)
    : { files: ['package.json'] };

  const entry = {
    id,
    name: displayName,
    ...(pkg.private !== true && isNonEmptyString(pkg.name)
      ? { npmPackage: pkg.name.trim() }
      : {}),
    tagline,
    author,
    ...(funding ? { funding } : {}),
    latestVersion,
    pricing: isNonEmptyString(hubManifest?.pricing) ? hubManifest.pricing.trim() : 'free',
    categories,
    capabilityTier: inferStandaloneSidecarTier(resolvedRepo, sidecarJson, hubManifest),
    license,
    homepage: resolveHomepageUrl({ pkg, gitRepo }),
    securityScan: computeSidecarSecurityScan(pkg),
    workspaceTriggers,
    release: {
      gitRepo,
    },
  };

  const validationErrors = validateRegistryEntry(entry);
  if (validationErrors.length > 0) {
    throw new Error(`Generated sidecar registry entry is invalid: ${validationErrors.join('; ')}`);
  }
  return entry;
}

function isDefaultCategories(categories) {
  return Array.isArray(categories) && categories.length === 1 && categories[0] === 'utilities';
}

function isDefaultWorkspaceTriggers(triggers) {
  return (
    isPlainObject(triggers) &&
    Array.isArray(triggers.files) &&
    triggers.files.length === 1 &&
    triggers.files[0] === 'package.json'
  );
}

/**
 * Safely inserts or updates a package entry in an existing Hangar `registry.json` file without
 * clobbering malformed files and while preserving `author.verified: true` and curated fields.
 *
 * @param {string} registryPath
 * @param {Record<string, unknown>} entry
 * @returns {{ action: 'inserted' | 'updated', entry: Record<string, unknown> }}
 */
export function upsertRegistryFile(registryPath, entry) {
  if (!registryPath || typeof registryPath !== 'string') {
    throw new Error('upsertRegistryFile requires a valid registryPath.');
  }
  const resolvedPath = resolve(registryPath);
  if (!existsSync(resolvedPath)) {
    throw new Error(`Registry file does not exist: ${resolvedPath}`);
  }

  const entryErrors = validateRegistryEntry(entry);
  if (entryErrors.length > 0) {
    throw new Error(`Refusing to write invalid registry entry: ${entryErrors.join('; ')}`);
  }

  const rawText = readFileSync(resolvedPath, 'utf8').replace(/^\uFEFF/, '').trim();
  if (!rawText) {
    throw new Error(`Malformed or empty registry JSON in ${resolvedPath}`);
  }

  const registry = readJsonSafe(resolvedPath, null, { strict: true });
  if (!isPlainObject(registry)) {
    throw new Error(`Invalid registry root in ${resolvedPath}: expected a JSON object.`);
  }
  if (!isPlainObject(registry.hangar) || registry.hangar.id !== 'hangar') {
    throw new Error(
      `Invalid registry in ${resolvedPath}: "hangar" must be an object with id "hangar".`
    );
  }
  if (
    registry.featuredIds !== undefined &&
    (!Array.isArray(registry.featuredIds) || !registry.featuredIds.every(isNonEmptyString))
  ) {
    throw new Error(
      `Invalid registry in ${resolvedPath}: "featuredIds" must be an array of non-empty strings.`
    );
  }
  if (!Array.isArray(registry.packages)) {
    throw new Error(`Invalid registry in ${resolvedPath}: "packages" must be an array.`);
  }
  for (let i = 0; i < registry.packages.length; i++) {
    const item = registry.packages[i];
    if (!isPlainObject(item) || typeof item.id !== 'string' || !SIDECAR_ID.test(item.id)) {
      throw new Error(
        `Invalid registry in ${resolvedPath}: packages[${i}] must be an object with a valid id.`
      );
    }
  }

  const existingIndex = registry.packages.findIndex(
    (item) => isPlainObject(item) && item.id === entry.id
  );

  if (existingIndex === -1) {
    const insertedEntry = structuredClone(entry);
    registry.packages.push(insertedEntry);
    writeJsonNoBom(resolvedPath, registry);
    return { action: 'inserted', entry: insertedEntry };
  }

  const existing = registry.packages[existingIndex];
  const prevKind = existing.kind || 'sidecar';
  const nextKind = entry.kind || 'sidecar';
  const definedUpdates = Object.fromEntries(
    Object.entries(entry).filter(([, val]) => val !== undefined)
  );
  const merged = structuredClone({
    ...existing,
    ...definedUpdates,
  });

  if (entry.port === undefined) {
    delete merged.port;
  }
  if (entry.npmPackage === undefined) {
    delete merged.npmPackage;
  }
  if (prevKind !== nextKind) {
    if (entry.kind === undefined) {
      delete merged.kind;
    } else {
      merged.kind = entry.kind;
    }
    if (entry.securityScan === undefined) {
      delete merged.securityScan;
    }
    if (entry.workspaceTriggers === undefined) {
      delete merged.workspaceTriggers;
    }
  }

  if (isPlainObject(existing.author) || isPlainObject(entry.author)) {
    merged.author = {
      ...(isPlainObject(existing.author) ? existing.author : {}),
      ...(isPlainObject(entry.author) ? entry.author : {}),
    };
    if (existing.author?.verified === true && entry.author?.verified === undefined) {
      merged.author.verified = true;
    }
  }

  if (
    Array.isArray(existing.categories) &&
    existing.categories.length > 0 &&
    (entry.categories === undefined ||
      (isDefaultCategories(entry.categories) && !isDefaultCategories(existing.categories)))
  ) {
    merged.categories = structuredClone(existing.categories);
  }

  if (
    prevKind === nextKind &&
    isPlainObject(existing.workspaceTriggers) &&
    (entry.workspaceTriggers === undefined ||
      (isDefaultWorkspaceTriggers(entry.workspaceTriggers) &&
        !isDefaultWorkspaceTriggers(existing.workspaceTriggers)))
  ) {
    merged.workspaceTriggers = structuredClone(existing.workspaceTriggers);
  }

  if (entry.funding === undefined && existing.funding !== undefined) {
    merged.funding = existing.funding;
  }

  merged.release = structuredClone(entry.release);

  const mergedErrors = validateRegistryEntry(merged);
  if (mergedErrors.length > 0) {
    throw new Error(`Merged registry entry failed validation: ${mergedErrors.join('; ')}`);
  }

  registry.packages[existingIndex] = merged;
  writeJsonNoBom(resolvedPath, registry);
  return { action: 'updated', entry: merged };
}

function invokeExec(execFn, cmd, args, options = {}) {
  const runner = typeof execFn === 'function' ? execFn : execFileSync;
  const out = runner(cmd, args, {
    encoding: 'utf8',
    stdio: 'pipe',
    windowsHide: true,
    ...options,
  });
  if (typeof out === 'string') return out;
  if (Buffer.isBuffer(out)) return out.toString('utf8');
  if (isPlainObject(out)) {
    if (typeof out.status === 'number' && out.status !== 0) {
      throw new Error(String(out.stderr || out.stdout || `${cmd} exited with ${out.status}`));
    }
    return String(out.stdout || '');
  }
  return '';
}

function extractOwnerFromRemoteUrl(rawRemoteUrl) {
  if (typeof rawRemoteUrl !== 'string' || !rawRemoteUrl.trim()) return '';
  const normalized = normalizeGitRepoUrl(rawRemoteUrl);
  if (normalized) {
    try {
      const seg = new URL(normalized).pathname.split('/').filter(Boolean)[0] || '';
      return seg ? normalizeGithubOwner(seg) : '';
    } catch {
      return '';
    }
  }
  const sshMatch = rawRemoteUrl.trim().match(/github\.com[:/]([^/\s:]+)\/[^/\s]+/i);
  if (sshMatch?.[1]) {
    try {
      return normalizeGithubOwner(sshMatch[1]);
    } catch {
      return '';
    }
  }
  return '';
}

/**
 * Forks/clones Hangar into a temporary directory, upserts `registry.json` on branch
 * `registry/<id>-<version>`, pushes, and opens a pull request via `gh`.
 *
 * @param {{
 *   repoRoot?: string,
 *   dir?: string,
 *   hangarRepo?: string,
 *   sha256?: string,
 *   gitRepo?: string,
 *   execFn?: (cmd: string, args: string[], options?: Record<string, unknown>) => unknown,
 *   kitRoot?: string,
 *   agyValidate?: boolean,
 *   env?: NodeJS.ProcessEnv,
 * }} [options]
 * @returns {{ branch: string, prUrl: string }}
 */
export function openRegistryPr({
  repoRoot,
  dir,
  hangarRepo = 'arthurcavallari/antigravity-hangar',
  sha256,
  gitRepo,
  execFn = execFileSync,
  kitRoot = KIT_ROOT,
  agyValidate = true,
  env = process.env,
} = {}) {
  const normalizedSha256 = normalizeSha256Option(sha256);
  const cleanHangarRepo = typeof hangarRepo === 'string' ? hangarRepo.trim() : '';
  if (
    !cleanHangarRepo ||
    cleanHangarRepo.includes('..') ||
    !HANGAR_REPO_SLUG_RE.test(cleanHangarRepo)
  ) {
    throw new Error(`Invalid hangarRepo "${String(hangarRepo)}": expected "owner/repo".`);
  }
  const baseOwner = cleanHangarRepo.split('/')[0];

  const resolvedRepo = resolve(repoRoot ?? dir ?? process.cwd());
  const entry = buildRegistryEntry({
    repoRoot: resolvedRepo,
    kitRoot,
    agyValidate,
    env,
    ...(gitRepo !== undefined ? { gitRepo } : {}),
    ...(normalizedSha256 !== undefined ? { sha256: normalizedSha256 } : {}),
  });
  const branch = `registry/${entry.id}-${entry.latestVersion}`;

  try {
    invokeExec(execFn, 'gh', ['auth', 'status'], { cwd: resolvedRepo, env });
  } catch (err) {
    throw new Error(
      `GitHub CLI authentication check ("gh auth status") failed: ${err?.message || String(err)}`
    );
  }

  const tempRoot = mkdtempSync(join(tmpdir(), 'agy-hangar-pr-'));
  try {
    const cloneDir = join(tempRoot, 'hangar');
    try {
      invokeExec(
        execFn,
        'gh',
        [
          'repo',
          'fork',
          cleanHangarRepo,
          '--clone',
          '--default-branch-only',
          '--',
          cloneDir,
          '--depth=1',
        ],
        { cwd: tempRoot, env }
      );
    } catch (forkErr) {
      const msg = String(forkErr?.stderr || forkErr?.message || forkErr);
      if (!existsSync(join(cloneDir, 'registry.json')) && SELF_FORK_RE.test(msg)) {
        invokeExec(
          execFn,
          'gh',
          ['repo', 'clone', cleanHangarRepo, cloneDir, '--', '--depth=1'],
          { cwd: tempRoot, env }
        );
      } else {
        throw forkErr;
      }
    }

    let checkedOutFromUpstream = false;
    try {
      const upstreamUrl = invokeExec(execFn, 'git', ['remote', 'get-url', 'upstream'], {
        cwd: cloneDir,
        env,
      }).trim();
      if (upstreamUrl) {
        invokeExec(execFn, 'git', ['fetch', '--depth=1', 'upstream'], { cwd: cloneDir, env });
        invokeExec(execFn, 'git', ['checkout', '-B', branch, 'FETCH_HEAD'], {
          cwd: cloneDir,
          env,
        });
        checkedOutFromUpstream = true;
      }
    } catch {
      checkedOutFromUpstream = false;
    }

    if (!checkedOutFromUpstream) {
      invokeExec(execFn, 'git', ['checkout', '-B', branch], { cwd: cloneDir, env });
    }

    const targetRegistryPath = join(cloneDir, 'registry.json');
    const preUpsertRegistry = readJsonSafe(targetRegistryPath, null);
    const preExistingEntry = Array.isArray(preUpsertRegistry?.packages)
      ? preUpsertRegistry.packages.find((p) => isPlainObject(p) && p.id === entry.id)
      : undefined;
    const { action, entry: finalEntry } = upsertRegistryFile(targetRegistryPath, entry);
    const entryAlreadyIdentical =
      preExistingEntry !== undefined &&
      JSON.stringify(preExistingEntry) === JSON.stringify(finalEntry);

    const commitTitle = `registry(${finalEntry.id}): ${action === 'updated' ? 'update' : 'add'} ${finalEntry.id} v${finalEntry.latestVersion}`;
    const prBody = [
      `## Registry ${action === 'updated' ? 'Update' : 'Submission'}: \`${finalEntry.id}\` (\`v${finalEntry.latestVersion}\`)`,
      '',
      `- **Kind:** \`${finalEntry.kind || 'sidecar'}\``,
      `- **Capability Tier:** \`${finalEntry.capabilityTier}\``,
      `- **Release:** ${finalEntry.release?.tarballUrl || finalEntry.release?.gitRepo || ''}`,
    ].join('\n');

    const gitIdentityEnv = {
      GIT_AUTHOR_NAME: 'antigravity-sidecar-kit',
      GIT_AUTHOR_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com',
      GIT_COMMITTER_NAME: 'antigravity-sidecar-kit',
      GIT_COMMITTER_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com',
      ...env,
    };

    if (!entryAlreadyIdentical) {
      invokeExec(execFn, 'git', ['add', 'registry.json'], { cwd: cloneDir, env });
      try {
        invokeExec(execFn, 'git', ['commit', '-m', commitTitle], {
          cwd: cloneDir,
          env: gitIdentityEnv,
        });
      } catch (commitErr) {
        const commitMsg = String(commitErr?.stderr || commitErr?.message || commitErr);
        if (!/nothing to commit/i.test(commitMsg)) {
          throw commitErr;
        }
      }
    }
    invokeExec(execFn, 'git', ['push', '--force-with-lease', '-u', 'origin', branch], {
      cwd: cloneDir,
      env,
    });

    let forkOwner = '';
    try {
      const originUrl = invokeExec(execFn, 'git', ['remote', 'get-url', 'origin'], {
        cwd: cloneDir,
        env,
      }).trim();
      forkOwner = extractOwnerFromRemoteUrl(originUrl);
    } catch {
      forkOwner = '';
    }

    const headSpec =
      forkOwner && forkOwner.toLowerCase() !== baseOwner.toLowerCase()
        ? `${forkOwner}:${branch}`
        : branch;

    const prCreateArgs = [
      'pr',
      'create',
      '--repo',
      cleanHangarRepo,
      ...(forkOwner && forkOwner.toLowerCase() !== baseOwner.toLowerCase()
        ? ['--head', `${forkOwner}:${branch}`]
        : []),
      '--title',
      commitTitle,
      '--body',
      prBody,
    ];

    let prOut = '';
    try {
      prOut = invokeExec(execFn, 'gh', prCreateArgs, { cwd: cloneDir, env });
    } catch (prErr) {
      const errText = String(prErr?.stderr || prErr?.message || prErr);
      if (!/already exists/i.test(errText)) {
        throw prErr;
      }
      const embeddedUrl = errText.match(/https:\/\/\S+/g);
      if (embeddedUrl && isHttpsUrl(embeddedUrl[embeddedUrl.length - 1])) {
        return { branch, prUrl: embeddedUrl[embeddedUrl.length - 1].trim() };
      }
      const listOut = invokeExec(
        execFn,
        'gh',
        ['pr', 'list', '--repo', cleanHangarRepo, '--head', headSpec, '--json', 'url'],
        { cwd: cloneDir, env }
      );
      let parsedList = [];
      try {
        parsedList = JSON.parse(listOut);
      } catch {
        parsedList = [];
      }
      const existingUrl = Array.isArray(parsedList) ? parsedList[0]?.url : '';
      if (isHttpsUrl(existingUrl)) {
        return { branch, prUrl: existingUrl.trim() };
      }
      throw prErr;
    }
    const urlMatch = prOut.match(/https:\/\/\S+/g);
    const prUrl = urlMatch ? urlMatch[urlMatch.length - 1].trim() : prOut.trim();
    if (!isHttpsUrl(prUrl)) {
      throw new Error(`gh pr create did not return a valid HTTPS pull request URL: "${prOut.trim()}"`);
    }

    return { branch, prUrl };
  } finally {
    removeLinkOrDir(tempRoot);
  }
}
