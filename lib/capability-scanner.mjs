/**
 * @fileoverview Shared capability tier scanner, comment-stripping source analyzer,
 * machine-local path detector, and symlink containment guard (`antigravity-sidecar-kit/scanner`).
 */

import {
  closeSync,
  existsSync,
  fstatSync,
  lstatSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
} from 'node:fs';
import { basename, isAbsolute, join, relative, resolve, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TIERS = Object.freeze([
  'TIER_1_TELEMETRY',
  'TIER_2_LOCAL_TOOLING',
  'TIER_3_AGENT_CONTROL',
]);

const TIER_3_MANIFEST_ONLY_RPC_ENTRIES = Object.freeze([
  '\\*',
  'LanguageServerService',
  'JetskiRemoteAgentProxyService',
  'TaskService',
  'ConversationService',
  'JetboxWriteState',
  'ToggleMcpServer',
  'ManageSidecar',
]);

const TIER_3_QUALIFIED_SOURCE_ONLY_RPC_NAMES = Object.freeze(['ApplyUpdate', 'Exit', 'Login', 'Restart']);

const TIER_3_SOURCE_AND_MANIFEST_RPC_NAMES = Object.freeze([
  // Cascade & conversation execution / mutation
  'StartCascade',
  'SendUserCascadeMessage',
  'SendAgentMessage',
  'SendAllQueuedMessages',
  'ForkConversation',
  'DeleteCascadeTrajectory',
  'RevertToCascadeStep',
  'HandleCascadeUserInteraction',
  'CancelCascadeInvocation',
  'CancelCascadeSteps',
  'ForceStopCascadeTree',
  'CreateConversation',
  'UpdateConversation',
  'DeleteConversation',
  // Remote sessions, agents, triggers, and Remote Control / device pairing
  'CreateAgentRemoteSession',
  'AppendAgentRemoteSessionMessage',
  'UpdateAgentRemoteSession',
  'UploadAgentRemoteSessionAttachment',
  'CancelAgentRemoteSessionMessage',
  'SetAgentRemoteSessionFollower',
  'NotifyAgentRemoteSessionFollowers',
  'CreateRemoteAgent',
  'UpdateAgent',
  'UpdateAgentConfig',
  'DeleteAgent',
  'EnableAgent',
  'DisableAgent',
  'SetAgentWorkspacePermissions',
  'SetAgentTriggerPaused',
  'RenewTriggerCredentials',
  'SyncAgentEnvironment',
  'ConnectLocalMachine',
  'ClaimTaskLease',
  'ReleaseTaskLease',
  'MintRemoteControlPairingSecret',
  'ResolveRemoteControlPairing',
  'RotateRemoteControlHostIdentity',
  'DisconnectRemoteControlSession',
  'UnpairRemoteControlDevice',
  'PauseRemoteControl',
  'CreateTrigger',
  'UpdateTrigger',
  'DeleteTrigger',
  'RunTrigger',
  // TaskService (aiplatform.v1beta1) mutating & RTC environment control RPCs
  'CreateTaskBidiStream',
  'CreateTask',
  'UpdateTask',
  'SuspendTask',
  'ResumeTask',
  'SteerTask',
  'CancelTask',
  'CancelTaskLro',
  'DeleteTask',
  'UploadTaskArtifact',
  'DeleteTaskArtifact',
  'SendEnvironmentSdpOffer',
  'SendEnvironmentIceCandidates',
  'AcquireEnvironmentControl',
  'ReleaseEnvironmentControl',
  // Shell, terminal, filesystem, git, and process lifecycle
  'CreateTerminal',
  'SendTerminalInput',
  'StreamTerminalShellCommand',
  'HandleStreamingCommand',
  'RunCommand',
  'ManageConversationSidecar',
  'WriteFile',
  'DeleteFileOrDirectory',
  'CreateDirectory',
  'WriteAgentFile',
  'CreateAgentDirectory',
  'DeleteAgentFile',
  'GitPush',
  'GitCommit',
  'GitDiscard',
  'DiscardFileChanges',
  // Customizations, plugins, skills, credentials, OAuth, MCP, workspace, and host settings
  'InstallCustomization',
  'InstallCascadePlugin',
  'DownloadBuildWithGooglePlugin',
  'CreateCustomizationFile',
  'UpdateCustomizationPathsFile',
  'DeletePlugin',
  'UploadRemoteSkill',
  'DeleteRemoteSkill',
  'UploadSkill',
  'DeleteSkill',
  'UpdateAgentPlugins',
  'SyncPluginInstallations',
  'StartPluginOAuth',
  'StartPluginAuthSignIn',
  'SignInPluginAuthProvider',
  'SignOutPluginAuthProvider',
  'SetDefaultPluginAuthAccount',
  'SetPluginAuthAccountLabel',
  'CompleteMcpOAuth',
  'DisconnectMcpOAuth',
  'StartMcpOAuthSignIn',
  'AuthLogout',
  'SaveRemoteUserCredential',
  'DeleteRemoteUserCredential',
  'SaveUserCredential',
  'DeleteUserCredential',
  'SetGeminiApiKey',
  'ClaimBankedQuotaReset',
  'CreateWorktree',
  'DeleteWorktree',
  'CreateCitcWorkspace',
  'OpenRiftWorkspace',
  'CallMcpTool',
  'CallMcpAppTool',
  'LaunchMcpApp',
  'StartBattleMode',
  'CreateProject',
  'UpdateProject',
  'DeleteProject',
  'SetUserSettings',
  'SetMendelFlagOverrides',
  'DeleteAllUserData',
  'SetWorkspaceTrust',
  'PutNativeMemory',
  'DeleteNativeMemory',
  'ClearNativeMemories',
  'UploadToDrive',
  'UpdatePermissionSettings',
  'RevokePluginPermissionGrant',
]);

export const TIER_3_RPC_RE = new RegExp(
  `(?:^|[/.])(?:${[
    ...TIER_3_MANIFEST_ONLY_RPC_ENTRIES,
    ...TIER_3_QUALIFIED_SOURCE_ONLY_RPC_NAMES,
    ...TIER_3_SOURCE_AND_MANIFEST_RPC_NAMES,
  ].join('|')})(?:@[^\\s/]+)?$`,
  'i'
);

const PLUGIN_WALK_SKIP_DIRS = new Set(['.git', 'node_modules']);
const DEFAULT_SIDECAR_SKIP_DIRS = Object.freeze([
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
  'coverage',
]);
const DEFAULT_CONTAINMENT_SKIP_DIRS = Object.freeze([
  '.git',
  '.github',
  '.idea',
  '.vscode',
  '.superpowers',
  '.worktrees',
  'node_modules',
  'test',
  'tests',
  'coverage',
]);

const CODE_SCAN_EXT = /\.(?:m?[jt]sx?|cjs|cts|py|html?|sh|ps1)$/i;
const JS_RUNTIME_EXT = /\.(?:m?[jt]sx?|cjs|cts)$/i;
const HTML_SCAN_EXT = /\.html?$/i;
const HASH_COMMENT_EXT = /\.(?:py|sh|ps1)$/i;
const CHILD_PROCESS_IMPORT_RE = /\bnode:child_process\b|['"`]child_process['"`]/;
const DOCS_SKIP_PATH = /^(?:\.[^/]+\/)?(?:skills|rules|agents|commands)\//i;
const SIDECAR_CHILD_DIR_RE = /^sidecars\/[^/]+$/i;
const NODE_COMMAND_BASE_RE = /^(?:node|nodejs)(?:\.exe)?$/i;
const MAX_CODE_SCAN_BYTES = 5_000_000;
const AGENT_LOOP_HOOK_RE = /^(?:stop|subagentstop|afteragent|postinvocation)$/i;
const UNVERIFIED_ENV_VAR_RE = /\$(?:[A-Za-z_][A-Za-z0-9_]*|\{[^}]*\})|%[A-Za-z_][A-Za-z0-9_()]*%/;

const ROOT_VAR_SOURCE =
  '(?:\\$\\{(?:PLUGIN_ROOT|CLAUDE_PLUGIN_ROOT|GEMINI_PLUGIN_PATH|extensionPath)\\}|\\$(?:PLUGIN_ROOT|CLAUDE_PLUGIN_ROOT|GEMINI_PLUGIN_PATH)(?![A-Za-z0-9_]))';
const ROOT_VAR_RE = new RegExp(ROOT_VAR_SOURCE, 'g');
const ROOT_VAR_TEST_RE = new RegExp(ROOT_VAR_SOURCE);
const LEADING_ROOT_VAR_RE = new RegExp(`^${ROOT_VAR_SOURCE}`);

function expandAnchoredRootVar(str, rootReplacement) {
  const m = LEADING_ROOT_VAR_RE.exec(str);
  if (!m) return null;
  const rest = str.slice(m[0].length);
  if (rest && !/^[\\/]/.test(rest)) return null;
  if (ROOT_VAR_TEST_RE.test(rest)) return null;
  return `${rootReplacement}${rest}`;
}

const MCP_APP_MARKERS = [
  /\bui:\/\/[a-z0-9._-]+/i,
  /text\/html\s*;\s*profile=mcp-app/i,
  /@modelcontextprotocol\/ext-apps/,
];

const MCP_APP_MESSAGE_MARKERS = [/\bui\/message\b/, /com\.google\.antigravity\/message/];

const SIDECAR_AGENT_CONTROL_MARKERS = [
  /\bsidecar(?:\?\.|\.)agent(?:\?\.|\.)(?:sendMessage|startConversation|newConversation)\b/,
  new RegExp(
    `(?:['"\`](?:[\\w.]+\\.)?|\\/(?:[\\w.]+\\/)?)(?:${TIER_3_SOURCE_AND_MANIFEST_RPC_NAMES.join('|')})(?=['"\`/?@\\s)]|$)`
  ),
  new RegExp(
    `(?:(?:['"\`][\\w.]+\\.|\\/[\\w.]+\\/)(?:${TIER_3_QUALIFIED_SOURCE_ONLY_RPC_NAMES.join('|')})(?=['"\`/?@\\s)]|$)|\\b(?:callLsRpc|callLsStreamRpc|callLsRpcCached|hangarRpc|rpcFn)\\s*\\(\\s*['"\`](?:${TIER_3_QUALIFIED_SOURCE_ONLY_RPC_NAMES.join('|')})['"\`])`
  ),
  /\/_sidecar\/(?:send-message|new-conversation)\b|\bagentapi\s+(?:send-message|new-conversation)\b/,
];

const REGEX_PREFIX_KEYWORDS = new Set([
  'return',
  'typeof',
  'void',
  'delete',
  'throw',
  'case',
  'in',
  'instanceof',
  'yield',
  'await',
  'else',
  'do',
  'of',
  'break',
  'continue',
  'debugger',
]);

const EXPR_BRACE_KEYWORDS = new Set([
  'return',
  'typeof',
  'void',
  'delete',
  'throw',
  'case',
  'in',
  'instanceof',
  'yield',
  'await',
  'of',
]);

const CONDITIONAL_PAREN_KEYWORDS = new Set(['if', 'while', 'for', 'with']);

const HTML_RAWTEXT_TAGS = new Set([
  'textarea',
  'title',
  'style',
  'xmp',
  'iframe',
  'noembed',
  'noframes',
  'noscript',
]);

const HTTP_URL_STRIP_RE = /https?:\/\/[^\s"'`<>\\]+/gi;
const MACHINE_LOCAL_PATH_RE =
  /(?:file:\/\/\/?|(?:^|["'\s(]))(?:\/(?:Users|home)\/|[A-Za-z]:(?:\/|\\\\))/m;

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function isWithinRoot(rootPath, candidatePath) {
  const rel = relative(rootPath, candidatePath);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function isIdentChar(code) {
  return (
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    (code >= 48 && code <= 57) ||
    code === 95 ||
    code === 36
  );
}

function isAsciiAlpha(code) {
  const lower = code | 32;
  return lower >= 97 && lower <= 122;
}

function isHtmlSpace(ch) {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f';
}

function isJsLineTerm(ch) {
  return ch === '\n' || ch === '\r' || ch === '\u2028' || ch === '\u2029';
}

function skipJsWsAndComments(src, startIdx) {
  const n = src.length;
  let k = startIdx;
  while (k < n) {
    const c = src[k];
    if (
      c === ' ' ||
      c === '\t' ||
      c === '\f' ||
      c === '\v' ||
      c === '\u00a0' ||
      c === '\ufeff' ||
      isJsLineTerm(c)
    ) {
      k += 1;
      continue;
    }
    if (c === '/' && src[k + 1] === '/') {
      k += 2;
      while (k < n && !isJsLineTerm(src[k])) k += 1;
      continue;
    }
    if (c === '/' && src[k + 1] === '*') {
      k += 2;
      while (k < n && !(src[k] === '*' && src[k + 1] === '/')) k += 1;
      if (k >= n) return n;
      k += 2;
      continue;
    }
    break;
  }
  return k;
}

function stripJsComments(src) {
  const n = src.length;
  const out = [];
  const braceStack = [];
  const parenStack = [];
  const bracketStack = [];
  let state = 0; // 0 = code, 1 = template literal
  let atLineStart = true;
  let canStartRegex = true;
  let pendingCondParen = false;
  let ternaryDepth = 0;
  let lastColonWasTernary = false;
  let lastWord = '';
  let charBeforeLastWord = '';
  let lastWordAfterTernaryColon = false;
  let prevNonWs = '';
  let failedRegexLineEnd = -1;
  let i = 0;

  while (i < n) {
    if (state === 1) {
      const ch = src[i];
      if (ch === '\\') {
        if (src[i + 1] === '\r' && src[i + 2] === '\n') {
          out.push('\\', '\r', '\n');
          i += 3;
          continue;
        }
        out.push(ch);
        if (i + 1 < n) out.push(src[i + 1]);
        i += 2;
        continue;
      }
      if (ch === '`') {
        out.push('`');
        i += 1;
        state = 0;
        atLineStart = false;
        canStartRegex = false;
        pendingCondParen = false;
        lastColonWasTernary = false;
        lastWord = '';
        charBeforeLastWord = '';
        lastWordAfterTernaryColon = false;
        prevNonWs = '`';
        continue;
      }
      if (ch === '$' && src[i + 1] === '{') {
        out.push('${');
        i += 2;
        braceStack.push({ kind: 'template', ternaryDepth });
        ternaryDepth = 0;
        state = 0;
        atLineStart = false;
        canStartRegex = true;
        pendingCondParen = false;
        lastColonWasTernary = false;
        lastWord = '';
        charBeforeLastWord = '';
        lastWordAfterTernaryColon = false;
        prevNonWs = '${';
        continue;
      }
      out.push(ch);
      i += 1;
      continue;
    }

    const ch = src[i];
    if (
      ch === ' ' ||
      ch === '\t' ||
      ch === '\f' ||
      ch === '\v' ||
      ch === '\u00a0' ||
      ch === '\ufeff' ||
      isJsLineTerm(ch)
    ) {
      if (isJsLineTerm(ch)) atLineStart = true;
      out.push(ch);
      i += 1;
      continue;
    }

    if (ch === '/' && src[i + 1] === '/') {
      out.push(' ');
      i += 2;
      while (i < n && !isJsLineTerm(src[i])) i += 1;
      continue;
    }

    if (ch === '/' && src[i + 1] === '*') {
      out.push(' ');
      i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] === '\n') {
          out.push('\n');
          atLineStart = true;
        } else if (isJsLineTerm(src[i])) {
          atLineStart = true;
        }
        i += 1;
      }
      if (i < n) i += 2;
      continue;
    }

    if (ch === '<' && src.startsWith('<!--', i)) {
      out.push(' ');
      i += 4;
      while (i < n && !isJsLineTerm(src[i])) i += 1;
      continue;
    }

    if (atLineStart && ch === '-' && src[i + 1] === '-' && src[i + 2] === '>') {
      out.push(' ');
      i += 3;
      while (i < n && !isJsLineTerm(src[i])) i += 1;
      continue;
    }

    atLineStart = false;

    if (ch === "'" || ch === '"') {
      out.push(ch);
      i += 1;
      while (i < n) {
        const c = src[i];
        if (c === '\\') {
          if (src[i + 1] === '\r' && src[i + 2] === '\n') {
            out.push('\\', '\r', '\n');
            i += 3;
            continue;
          }
          out.push(c);
          if (i + 1 < n) out.push(src[i + 1]);
          i += 2;
          continue;
        }
        if (c === ch) {
          out.push(c);
          i += 1;
          break;
        }
        if (c === '\n' || c === '\r') break;
        out.push(c);
        i += 1;
      }
      canStartRegex = false;
      pendingCondParen = false;
      lastColonWasTernary = false;
      lastWord = '';
      charBeforeLastWord = '';
      lastWordAfterTernaryColon = false;
      prevNonWs = ch;
      continue;
    }

    if (ch === '`') {
      out.push('`');
      i += 1;
      state = 1;
      pendingCondParen = false;
      lastColonWasTernary = false;
      lastWord = '';
      charBeforeLastWord = '';
      lastWordAfterTernaryColon = false;
      continue;
    }

    if (ch === '(') {
      parenStack.push({ cond: pendingCondParen, ternaryDepth });
      ternaryDepth = 0;
      pendingCondParen = false;
      lastColonWasTernary = false;
      lastWord = '';
      charBeforeLastWord = '';
      lastWordAfterTernaryColon = false;
      out.push('(');
      i += 1;
      canStartRegex = true;
      prevNonWs = '(';
      continue;
    }

    if (ch === ')') {
      const frame = parenStack.pop();
      ternaryDepth = frame ? frame.ternaryDepth : 0;
      pendingCondParen = false;
      lastColonWasTernary = false;
      lastWord = '';
      charBeforeLastWord = '';
      lastWordAfterTernaryColon = false;
      out.push(')');
      i += 1;
      canStartRegex = Boolean(frame && frame.cond);
      prevNonWs = ')';
      continue;
    }

    if (ch === '[') {
      bracketStack.push(ternaryDepth);
      ternaryDepth = 0;
      pendingCondParen = false;
      lastColonWasTernary = false;
      lastWord = '';
      charBeforeLastWord = '';
      lastWordAfterTernaryColon = false;
      out.push('[');
      i += 1;
      canStartRegex = true;
      prevNonWs = '[';
      continue;
    }

    if (ch === ']') {
      ternaryDepth = bracketStack.length > 0 ? bracketStack.pop() : 0;
      pendingCondParen = false;
      lastColonWasTernary = false;
      lastWord = '';
      charBeforeLastWord = '';
      lastWordAfterTernaryColon = false;
      out.push(']');
      i += 1;
      canStartRegex = false;
      prevNonWs = ']';
      continue;
    }

    if (ch === '{') {
      const enclosingBrace = braceStack.length > 0 ? braceStack[braceStack.length - 1].kind : '';
      const nextCodeIdx = skipJsWsAndComments(src, i + 1);
      const isSpread =
        src[nextCodeIdx] === '.' &&
        src[nextCodeIdx + 1] === '.' &&
        src[nextCodeIdx + 2] === '.';
      const isTsVoidAnnotation =
        lastWord === 'void' && charBeforeLastWord === ':' && !lastWordAfterTernaryColon;
      const isExpr =
        prevNonWs === '${' ||
        (prevNonWs === ':' && (lastColonWasTernary || enclosingBrace === 'expr')) ||
        (Boolean(prevNonWs) && '=([,?!&|~+-*%^'.includes(prevNonWs)) ||
        (EXPR_BRACE_KEYWORDS.has(lastWord) && !isTsVoidAnnotation) ||
        isSpread;
      braceStack.push({ kind: isExpr ? 'expr' : 'block', ternaryDepth });
      ternaryDepth = 0;
      pendingCondParen = false;
      lastColonWasTernary = false;
      lastWord = '';
      charBeforeLastWord = '';
      lastWordAfterTernaryColon = false;
      out.push('{');
      i += 1;
      canStartRegex = true;
      prevNonWs = '{';
      continue;
    }

    if (ch === '}') {
      const frame = braceStack.pop();
      const kind = frame ? frame.kind : 'block';
      ternaryDepth = frame ? frame.ternaryDepth : 0;
      pendingCondParen = false;
      lastColonWasTernary = false;
      lastWord = '';
      charBeforeLastWord = '';
      lastWordAfterTernaryColon = false;
      if (kind === 'template') {
        out.push('}');
        i += 1;
        state = 1;
        continue;
      }
      out.push('}');
      i += 1;
      canStartRegex = kind !== 'expr';
      prevNonWs = '}';
      continue;
    }

    if (ch === '?') {
      pendingCondParen = false;
      lastColonWasTernary = false;
      lastWord = '';
      charBeforeLastWord = '';
      lastWordAfterTernaryColon = false;
      if (src[i + 1] === '?') {
        if (src[i + 2] === '=') {
          out.push('??=');
          i += 3;
          canStartRegex = true;
          prevNonWs = '=';
        } else {
          out.push('??');
          i += 2;
          canStartRegex = true;
          prevNonWs = '?';
        }
        continue;
      }
      if (src[i + 1] === '.' && !(src.charCodeAt(i + 2) >= 48 && src.charCodeAt(i + 2) <= 57)) {
        out.push('?.');
        i += 2;
        canStartRegex = false;
        prevNonWs = '.';
        continue;
      }
      const nextCodeIdx = skipJsWsAndComments(src, i + 1);
      const nextCh = src[nextCodeIdx] || '';
      if (nextCh && !':)],;=}'.includes(nextCh)) {
        ternaryDepth += 1;
      }
      out.push('?');
      i += 1;
      canStartRegex = true;
      prevNonWs = '?';
      continue;
    }

    if (ch === ':') {
      if (ternaryDepth > 0) {
        ternaryDepth -= 1;
        lastColonWasTernary = true;
      } else {
        lastColonWasTernary = false;
      }
      pendingCondParen = false;
      lastWord = '';
      charBeforeLastWord = '';
      lastWordAfterTernaryColon = false;
      out.push(':');
      i += 1;
      canStartRegex = true;
      prevNonWs = ':';
      continue;
    }

    if (ch === ';') {
      ternaryDepth = 0;
      lastColonWasTernary = false;
      pendingCondParen = false;
      lastWord = '';
      charBeforeLastWord = '';
      lastWordAfterTernaryColon = false;
      out.push(';');
      i += 1;
      canStartRegex = true;
      prevNonWs = ';';
      continue;
    }

    if (ch === '/') {
      pendingCondParen = false;
      lastColonWasTernary = false;
      lastWord = '';
      charBeforeLastWord = '';
      lastWordAfterTernaryColon = false;
      if (canStartRegex && prevNonWs !== '<' && i > failedRegexLineEnd) {
        let j = i + 1;
        let inClass = false;
        let closedAt = -1;
        while (j < n && !isJsLineTerm(src[j])) {
          const rc = src[j];
          if (rc === '\\') {
            if (j + 1 < n && !isJsLineTerm(src[j + 1])) {
              j += 2;
              continue;
            }
            break;
          }
          if (rc === '[' && !inClass) {
            inClass = true;
            j += 1;
            continue;
          }
          if (rc === ']' && inClass) {
            inClass = false;
            j += 1;
            continue;
          }
          if (rc === '/' && !inClass) {
            closedAt = j;
            break;
          }
          j += 1;
        }
        if (closedAt !== -1) {
          let end = closedAt + 1;
          while (end < n && ((src.charCodeAt(end) | 32) >= 97 && (src.charCodeAt(end) | 32) <= 122)) {
            end += 1;
          }
          out.push(src.slice(i, end));
          i = end;
          canStartRegex = false;
          prevNonWs = '/';
          continue;
        }
        failedRegexLineEnd = j;
      }
      out.push('/');
      i += 1;
      canStartRegex = true;
      prevNonWs = '/';
      continue;
    }

    if (isIdentChar(src.charCodeAt(i))) {
      let end = i + 1;
      while (end < n && isIdentChar(src.charCodeAt(end))) end += 1;
      const word = src.slice(i, end);
      out.push(word);
      const isProp = prevNonWs === '.';
      canStartRegex = !isProp && REGEX_PREFIX_KEYWORDS.has(word);
      pendingCondParen =
        !isProp &&
        (CONDITIONAL_PAREN_KEYWORDS.has(word) || (word === 'await' && pendingCondParen));
      charBeforeLastWord = isProp ? '.' : prevNonWs;
      lastWordAfterTernaryColon = prevNonWs === ':' && lastColonWasTernary;
      lastColonWasTernary = false;
      lastWord = isProp ? '' : word;
      prevNonWs = word[word.length - 1];
      i = end;
      continue;
    }

    out.push(ch);
    i += 1;
    canStartRegex = '=([!&|?:;~,+-*%^<>'.includes(ch);
    pendingCondParen = false;
    lastColonWasTernary = false;
    lastWord = '';
    charBeforeLastWord = '';
    lastWordAfterTernaryColon = false;
    prevNonWs = ch;
  }

  return out.join('');
}

/**
 * Exact WHATWG HTML5 tag attribute tokenizer (§13.2.5.8–§13.2.5.40).
 * Quotes (`"` / `'`) only open quoted attribute values in `BeforeAttributeValue`
 * (`state === 4`), while `=` in `AttributeName` (`2`) and `AfterAttributeName` (`3`)
 * unconditionally transitions to `BeforeAttributeValue`.
 *
 * @param {string} src
 * @param {number} afterLtIdx Index immediately following `<`
 * @returns {number} Index of closing `>`, or `-1` on EOF
 */
function findHtmlTagEnd(src, afterLtIdx) {
  const n = src.length;
  let k = afterLtIdx;
  if (k < n && src[k] === '/') k += 1;
  // 0 = TagName, 1 = BeforeAttrName, 2 = AttrName, 3 = AfterAttrName,
  // 4 = BeforeAttrValue, 5 = AttrValueDoubleQuoted, 6 = AttrValueSingleQuoted,
  // 7 = AttrValueUnquoted, 8 = SelfClosingStartTag
  let state = 0;

  while (k < n) {
    const ch = src[k];
    if (state === 0) {
      if (isHtmlSpace(ch)) {
        state = 1;
      } else if (ch === '/') {
        state = 8;
      } else if (ch === '>') {
        return k;
      }
      k += 1;
    } else if (state === 1) {
      if (isHtmlSpace(ch)) {
        k += 1;
      } else if (ch === '/') {
        state = 8;
        k += 1;
      } else if (ch === '>') {
        return k;
      } else {
        state = 2;
        k += 1;
      }
    } else if (state === 2) {
      if (isHtmlSpace(ch)) {
        state = 3;
        k += 1;
      } else if (ch === '/') {
        state = 8;
        k += 1;
      } else if (ch === '>') {
        return k;
      } else if (ch === '=') {
        state = 4;
        k += 1;
      } else {
        k += 1;
      }
    } else if (state === 3) {
      if (isHtmlSpace(ch)) {
        k += 1;
      } else if (ch === '/') {
        state = 8;
        k += 1;
      } else if (ch === '>') {
        return k;
      } else if (ch === '=') {
        state = 4;
        k += 1;
      } else {
        state = 2;
        k += 1;
      }
    } else if (state === 4) {
      if (isHtmlSpace(ch)) {
        k += 1;
      } else if (ch === '"') {
        state = 5;
        k += 1;
      } else if (ch === "'") {
        state = 6;
        k += 1;
      } else if (ch === '>') {
        return k;
      } else {
        state = 7;
        k += 1;
      }
    } else if (state === 5) {
      if (ch === '"') state = 1;
      k += 1;
    } else if (state === 6) {
      if (ch === "'") state = 1;
      k += 1;
    } else if (state === 7) {
      if (isHtmlSpace(ch)) {
        state = 1;
      } else if (ch === '>') {
        return k;
      }
      k += 1;
    } else {
      if (ch === '>') return k;
      state = 1;
    }
  }
  return -1;
}

function matchAsciiTagAt(src, nameIdx, lowerTagName) {
  const n = src.length;
  const tagLen = lowerTagName.length;
  if (nameIdx + tagLen > n) return false;
  for (let j = 0; j < tagLen; j++) {
    if ((src.charCodeAt(nameIdx + j) | 32) !== lowerTagName.charCodeAt(j)) {
      return false;
    }
  }
  const nextChar = src[nameIdx + tagLen] || '';
  return !nextChar || nextChar === '>' || nextChar === '/' || isHtmlSpace(nextChar);
}

function findClosingHtmlTag(src, fromIdx, lowerTagName) {
  let idx = src.indexOf('</', fromIdx);
  while (idx !== -1) {
    if (matchAsciiTagAt(src, idx + 2, lowerTagName)) {
      return idx;
    }
    idx = src.indexOf('</', idx + 2);
  }
  return -1;
}

function findClosingScriptTag(src, fromIdx) {
  const firstClose = findClosingHtmlTag(src, fromIdx, 'script');
  if (firstClose === -1) return -1;
  if (!src.slice(fromIdx, firstClose).includes('<!--')) {
    return firstClose;
  }
  const n = src.length;
  // WHATWG §13.2.5.17–§13.2.5.30: 0 = ScriptData, 1 = ScriptDataEscaped, 2 = ScriptDataDoubleEscaped
  let mode = 0;
  let k = fromIdx;
  while (k < n) {
    if (mode === 0) {
      const nextLt = src.indexOf('<', k);
      if (nextLt === -1) return -1;
      if (src.startsWith('<!--', nextLt)) {
        mode = 1;
        k = nextLt + 2;
        continue;
      }
      if (src[nextLt + 1] === '/' && matchAsciiTagAt(src, nextLt + 2, 'script')) {
        return nextLt;
      }
      k = nextLt + 1;
    } else if (mode === 1) {
      const ch = src[k];
      if (ch === '-' && src[k + 1] === '-' && src[k + 2] === '>') {
        mode = 0;
        k += 3;
        continue;
      }
      if (ch === '<') {
        if (src[k + 1] === '/' && matchAsciiTagAt(src, k + 2, 'script')) {
          return k;
        }
        if (matchAsciiTagAt(src, k + 1, 'script')) {
          mode = 2;
          k += 7;
          continue;
        }
      }
      k += 1;
    } else {
      const ch = src[k];
      if (ch === '-' && src[k + 1] === '-' && src[k + 2] === '>') {
        mode = 0;
        k += 3;
        continue;
      }
      if (ch === '<' && src[k + 1] === '/' && matchAsciiTagAt(src, k + 2, 'script')) {
        mode = 1;
        k += 8;
        continue;
      }
      k += 1;
    }
  }
  return -1;
}

function stripHtmlComments(src) {
  const n = src.length;
  const out = [];
  let i = 0;

  while (i < n) {
    if (src.startsWith('<!--', i)) {
      const closeStd = src.indexOf('-->', i + 2);
      const closeBang = src.indexOf('--!>', i + 4);
      let end = n;
      if (closeStd !== -1 && (closeBang === -1 || closeStd <= closeBang)) {
        end = closeStd + 3;
      } else if (closeBang !== -1) {
        end = closeBang + 4;
      }
      out.push(' ');
      for (let k = i + 4; k < end; k++) {
        if (src[k] === '\n') out.push('\n');
      }
      i = end;
      continue;
    }

    if (src[i] === '<') {
      const isClosing = src[i + 1] === '/';
      const nameStart = isClosing ? i + 2 : i + 1;
      if (nameStart < n && isAsciiAlpha(src.charCodeAt(nameStart))) {
        let nameEnd = nameStart + 1;
        while (
          nameEnd < n &&
          !isHtmlSpace(src[nameEnd]) &&
          src[nameEnd] !== '/' &&
          src[nameEnd] !== '>'
        ) {
          nameEnd += 1;
        }
        const tagEnd = findHtmlTagEnd(src, i + 1);
        if (tagEnd === -1) {
          out.push(src.slice(i));
          break;
        }
        out.push(src.slice(i, tagEnd + 1));
        i = tagEnd + 1;

        if (!isClosing) {
          const nameLen = nameEnd - nameStart;
          if (nameLen >= 3 && nameLen <= 8) {
            const lowerTag = src.slice(nameStart, nameEnd).toLowerCase();
            if (lowerTag === 'script') {
              const closeStart = findClosingScriptTag(src, i);
              if (closeStart === -1) {
                out.push(stripJsComments(src.slice(i)));
                break;
              }
              out.push(stripJsComments(src.slice(i, closeStart)));
              const closeEnd = findHtmlTagEnd(src, closeStart + 1);
              if (closeEnd === -1) {
                out.push(src.slice(closeStart));
                break;
              }
              out.push(src.slice(closeStart, closeEnd + 1));
              i = closeEnd + 1;
            } else if (HTML_RAWTEXT_TAGS.has(lowerTag)) {
              const closeStart = findClosingHtmlTag(src, i, lowerTag);
              if (closeStart === -1) {
                out.push(src.slice(i));
                break;
              }
              out.push(src.slice(i, closeStart));
              const closeEnd = findHtmlTagEnd(src, closeStart + 1);
              if (closeEnd === -1) {
                out.push(src.slice(closeStart));
                break;
              }
              out.push(src.slice(closeStart, closeEnd + 1));
              i = closeEnd + 1;
            }
          }
        }
        continue;
      }
    }

    out.push(src[i]);
    i += 1;
  }

  return out.join('');
}

function stripHashComments(src, extLower) {
  const isPs1 = extLower === '.ps1';
  const isPy = extLower === '.py';
  const n = src.length;
  const out = [];
  let i = 0;

  while (i < n) {
    const ch = src[i];
    if (isPs1 && ch === '<' && src[i + 1] === '#') {
      out.push(' ');
      i += 2;
      while (i < n && !(src[i] === '#' && src[i + 1] === '>')) {
        if (src[i] === '\n') out.push('\n');
        i += 1;
      }
      if (i < n) i += 2;
      continue;
    }

    if (ch === '#') {
      out.push(' ');
      i += 1;
      while (i < n && src[i] !== '\n' && src[i] !== '\r') i += 1;
      continue;
    }

    if (isPy && (src.startsWith("'''", i) || src.startsWith('"""', i))) {
      const delim = src.slice(i, i + 3);
      out.push(delim);
      i += 3;
      while (i < n) {
        if (src[i] === '\\') {
          if (src[i + 1] === '\r' && src[i + 2] === '\n') {
            out.push('\\', '\r', '\n');
            i += 3;
            continue;
          }
          out.push(src[i]);
          if (i + 1 < n) out.push(src[i + 1]);
          i += 2;
          continue;
        }
        if (src.startsWith(delim, i)) {
          out.push(delim);
          i += 3;
          break;
        }
        out.push(src[i]);
        i += 1;
      }
      continue;
    }

    if (ch === "'" || ch === '"') {
      const escapeChar = isPs1 ? (ch === '"' ? '`' : '') : ch === "'" && !isPy ? '' : '\\';
      out.push(ch);
      i += 1;
      while (i < n) {
        const c = src[i];
        if (escapeChar && c === escapeChar) {
          if (src[i + 1] === '\r' && src[i + 2] === '\n') {
            out.push(c, '\r', '\n');
            i += 3;
            continue;
          }
          out.push(c);
          if (i + 1 < n) out.push(src[i + 1]);
          i += 2;
          continue;
        }
        if (c === ch) {
          out.push(c);
          i += 1;
          break;
        }
        if (isPy && (c === '\n' || c === '\r')) break;
        out.push(c);
        i += 1;
      }
      continue;
    }

    out.push(ch);
    i += 1;
  }

  return out.join('');
}

/**
 * Strips comments from source text prior to static capability scanning while preserving
 * quoted strings and template literals (so URLs containing `//` or `#` are never truncated).
 *
 * @param {string} text
 * @param {string} [filePath='']
 * @returns {string}
 */
export function stripCommentsForScan(text, filePath = '') {
  const src = String(text ?? '');
  if (!src) return '';
  const pathStr = String(filePath ?? '').trim();
  if (!pathStr || JS_RUNTIME_EXT.test(pathStr)) {
    return stripJsComments(src);
  }
  if (HTML_SCAN_EXT.test(pathStr)) {
    return stripHtmlComments(src);
  }
  if (HASH_COMMENT_EXT.test(pathStr)) {
    const dotIdx = pathStr.lastIndexOf('.');
    const extLower = dotIdx >= 0 ? pathStr.slice(dotIdx).toLowerCase() : '';
    return stripHashComments(src, extLower);
  }
  return src;
}

/**
 * Detects leaked machine-local filesystem paths or `file://` URIs while ignoring valid HTTP/HTTPS URLs.
 *
 * @param {unknown} rawText
 * @returns {boolean}
 */
export function hasMachineLocalPath(rawText) {
  const str = String(rawText ?? '');
  if (!str) return false;
  const cleaned = str.replace(HTTP_URL_STRIP_RE, '');
  return MACHINE_LOCAL_PATH_RE.test(cleaned);
}

/**
 * Recursively asserts that `dirPath` contains no symbolic links (or, when `allowInternalSymlinks`
 * is `true`, that every symbolic link resolves to an existing path inside `rootRealPath`).
 *
 * @param {string} dirPath
 * @param {{ allowInternalSymlinks?: boolean, rootRealPath?: string }} [options]
 */
export function assertNoSymlinks(
  dirPath,
  { allowInternalSymlinks = false, rootRealPath = '' } = {}
) {
  if (!dirPath || typeof dirPath !== 'string') {
    throw new Error('assertNoSymlinks requires a valid dirPath.');
  }
  const resolvedDir = resolve(dirPath);
  const rootStat = lstatSync(resolvedDir);
  if (rootStat.isSymbolicLink() && !allowInternalSymlinks) {
    throw new Error('The package contains a symbolic link (.); refusing to install it');
  }

  const effectiveRootReal = allowInternalSymlinks
    ? rootRealPath
      ? existsSync(resolve(rootRealPath))
        ? realpathSync.native(resolve(rootRealPath))
        : resolve(rootRealPath)
      : realpathSync.native(resolvedDir)
    : '';

  const walk = (dir, relPrefix, activeDirs) => {
    const entries = readdirSync(dir);
    for (const entry of entries) {
      const full = join(dir, entry);
      const relPosix = relPrefix ? `${relPrefix}/${entry}` : entry;
      const lst = lstatSync(full);

      if (lst.isSymbolicLink()) {
        if (!allowInternalSymlinks) {
          throw new Error(
            `The package contains a symbolic link (${relPosix}); refusing to install it`
          );
        }
        let targetReal = '';
        try {
          targetReal = realpathSync.native(full);
        } catch {
          throw new Error(
            `The package contains a dangling or unresolvable symbolic link (${relPosix})`
          );
        }
        if (!isWithinRoot(effectiveRootReal, targetReal)) {
          throw new Error(
            `The package contains a symbolic link (${relPosix}) pointing outside package root (${targetReal})`
          );
        }
        const targetStat = lstatSync(targetReal);
        if (targetStat.isDirectory() && !activeDirs.has(targetReal)) {
          const nextDirs = new Set(activeDirs);
          nextDirs.add(targetReal);
          walk(targetReal, relPosix, nextDirs);
        }
        continue;
      }

      if (entry === '.git' || entry === 'node_modules') continue;

      if (lst.isDirectory()) {
        const dirReal = realpathSync.native(full);
        if (activeDirs.has(dirReal)) continue;
        const nextDirs = new Set(activeDirs);
        nextDirs.add(dirReal);
        walk(full, relPosix, nextDirs);
      }
    }
  };

  const initialReal = realpathSync.native(resolvedDir);
  if (allowInternalSymlinks && !isWithinRoot(effectiveRootReal, initialReal)) {
    throw new Error(
      `The package contains a symbolic link (.) pointing outside package root (${initialReal})`
    );
  }
  walk(resolvedDir, '', new Set([initialReal]));
}

function pathOrLinkExists(targetPath) {
  try {
    lstatSync(targetPath);
    return true;
  } catch {
    return false;
  }
}

function readJsonChecked(filePath) {
  let fd = -1;
  let raw = '';
  let isRegularFile = false;
  try {
    fd = openSync(filePath, 'r');
    const st = fstatSync(fd);
    if (st.isFile()) {
      isRegularFile = true;
      raw = readFileSync(fd, 'utf8');
    }
  } catch {
    let lst = null;
    try {
      lst = lstatSync(filePath);
    } catch {}
    if (!lst) {
      return { exists: false, valid: true, isSymlink: false, value: null };
    }
    return { exists: true, valid: false, isSymlink: lst.isSymbolicLink(), value: null };
  } finally {
    if (fd >= 0) {
      try {
        closeSync(fd);
      } catch {}
    }
  }
  let isSymlink = false;
  try {
    isSymlink = lstatSync(filePath).isSymbolicLink();
  } catch {}
  if (!isRegularFile) {
    return { exists: true, valid: false, isSymlink, value: null };
  }
  try {
    const trimmed = raw.replace(/^\uFEFF/, '').trim();
    if (!trimmed) {
      return { exists: true, valid: false, isSymlink, value: null };
    }
    return { exists: true, valid: true, isSymlink, value: JSON.parse(trimmed) };
  } catch {
    return { exists: true, valid: false, isSymlink, value: null };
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
    if (!inSingle && (ch === '`' || (ch === '$' && src[i + 1] === '('))) {
      return { hasCommandSubst: true, subcommands: [] };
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

function pathFieldEscapesRoot(rawPath, baseDir, resolvedRoot) {
  if (typeof rawPath !== 'string') return true;
  const cleaned = stripOuterQuotes(rawPath);
  if (!cleaned || cleaned.includes('\0')) return true;
  if (isTildePath(cleaned) || hasUnverifiedEnvExpansion(cleaned)) return true;
  if (ROOT_VAR_TEST_RE.test(cleaned)) {
    const expanded = expandAnchoredRootVar(cleaned, resolvedRoot);
    if (!expanded) return true;
    return !isWithinRoot(resolvedRoot, resolve(baseDir, expanded));
  }
  if (isAbsolute(cleaned) || win32.isAbsolute(cleaned)) return true;
  return !isWithinRoot(resolvedRoot, resolve(baseDir, cleaned));
}

function commandFieldEscapesRoot(rawCommand, baseDir, resolvedRoot) {
  if (typeof rawCommand !== 'string') return false;
  const cleaned = stripOuterQuotes(rawCommand);
  if (!cleaned) return false;
  if (cleaned.includes('\0') || isTildePath(cleaned) || hasUnverifiedEnvExpansion(cleaned)) {
    return true;
  }
  if (ROOT_VAR_TEST_RE.test(cleaned)) {
    const expanded = expandAnchoredRootVar(cleaned, resolvedRoot);
    if (!expanded) return true;
    return !isWithinRoot(resolvedRoot, resolve(baseDir, expanded));
  }
  const isPathLike =
    cleaned.includes('/') ||
    cleaned.includes('\\') ||
    cleaned.startsWith('.') ||
    win32.isAbsolute(cleaned);
  if (!isPathLike) return false;
  if (isAbsolute(cleaned) || win32.isAbsolute(cleaned)) return true;
  return !isWithinRoot(resolvedRoot, resolve(baseDir, cleaned));
}

function commandStringEscapesRoot(rawCmdStr, baseDir, resolvedRoot, depth = 0) {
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
      if (val && argTokenEscapesRoot(val, baseDir, resolvedRoot, depth + 1)) {
        return true;
      }
      cmdIdx++;
    }
    for (let i = cmdIdx; i < tokens.length; i++) {
      const tok = tokens[i];
      const escapes =
        i === cmdIdx
          ? commandFieldEscapesRoot(tok, baseDir, resolvedRoot) ||
            argTokenEscapesRoot(tok, baseDir, resolvedRoot, depth + 1)
          : argTokenEscapesRoot(tok, baseDir, resolvedRoot, depth + 1);
      if (escapes) return true;
    }
  }
  return false;
}

function argTokenEscapesRoot(rawToken, baseDir, resolvedRoot, depth = 0) {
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
    let expandedUrl = cleaned;
    if (ROOT_VAR_TEST_RE.test(cleaned)) {
      const prefixMatch = /^file:\/\/\/?/i.exec(cleaned);
      if (!prefixMatch) return true;
      const posixRoot = resolvedRoot.replace(/\\/g, '/');
      const expandedPath = expandAnchoredRootVar(
        cleaned.slice(prefixMatch[0].length),
        posixRoot
      );
      if (!expandedPath) return true;
      expandedUrl = expandedPath.startsWith('/')
        ? `file://${expandedPath}`
        : `file:///${expandedPath}`;
    }
    try {
      const fileTarget = fileURLToPath(expandedUrl);
      return !isWithinRoot(resolvedRoot, resolve(fileTarget));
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
    if (commandStringEscapesRoot(cleaned, baseDir, resolvedRoot, depth + 1)) {
      return true;
    }
  }
  if (ROOT_VAR_TEST_RE.test(cleaned)) {
    const expanded = expandAnchoredRootVar(cleaned, resolvedRoot);
    if (!expanded) return true;
    return !isWithinRoot(resolvedRoot, resolve(baseDir, expanded));
  }
  // Do not treat Windows cmd.exe short switches (e.g. /c, /d, /s) as POSIX absolute paths.
  if (/^\/[a-z0-9?]{1,2}$/i.test(cleaned)) return false;
  if (isTildePath(cleaned) || cleaned.startsWith('/') || isWinDriveOrUncPath(cleaned)) return true;
  if (/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(cleaned)) {
    return !isWithinRoot(resolvedRoot, resolve(baseDir, cleaned));
  }
  return false;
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

function computeEffectiveSkipDirs(
  sidecarJson,
  {
    skipDirs,
    extraSkipDirs = [],
    baseDir = '',
    execBaseDir = '',
    targetRoot = '',
    containmentRoot = '',
  } = {}
) {
  const set = new Set(skipDirs !== undefined ? skipDirs : DEFAULT_SIDECAR_SKIP_DIRS);
  for (const extra of extraSkipDirs || []) {
    if (typeof extra === 'string' && extra) set.add(extra);
  }
  if (!isPlainObject(sidecarJson)) return set;

  const resolvedBase = baseDir ? resolve(baseDir) : '';
  const resolvedExecBase = execBaseDir ? resolve(execBaseDir) : resolvedBase;
  const resolvedTargetRoot = targetRoot ? resolve(targetRoot) : resolvedBase;
  const resolvedVarRoot = containmentRoot
    ? resolve(containmentRoot)
    : resolvedTargetRoot || resolvedBase;

  const inspectCandidate = (raw, allowExactDir = false, candidateBase = resolvedExecBase) => {
    if (typeof raw !== 'string' || !raw.trim()) return;
    let cleaned = stripOuterQuotes(raw);
    if (!cleaned) return;
    if (cleaned.startsWith('-')) {
      if (!cleaned.includes('=')) return;
      cleaned = stripOuterQuotes(cleaned.slice(cleaned.indexOf('=') + 1));
      if (!cleaned) return;
    }
    if (
      /\s/.test(cleaned) &&
      (ROOT_VAR_TEST_RE.test(cleaned) || cleaned.includes('/') || cleaned.includes('\\'))
    ) {
      const innerTokens = tokenizeCommandLine(cleaned);
      if (innerTokens.length > 1) {
        for (const sub of innerTokens) {
          inspectCandidate(sub, false, candidateBase);
        }
        return;
      }
    }
    if (
      /^[a-z][a-z0-9+.-]*:\/\//i.test(cleaned) ||
      isTildePath(cleaned) ||
      /^\/[a-z0-9?]{1,2}$/i.test(cleaned)
    ) {
      return;
    }

    const hasRootVar = ROOT_VAR_TEST_RE.test(cleaned);
    if (!allowExactDir && !hasRootVar && !cleaned.includes('/') && !cleaned.includes('\\')) {
      return;
    }

    let relPosix = '';
    if (resolvedTargetRoot && candidateBase) {
      const expanded =
        hasRootVar && resolvedVarRoot ? cleaned.replace(ROOT_VAR_RE, resolvedVarRoot) : cleaned;
      if (
        !hasRootVar &&
        (isAbsolute(expanded) || win32.isAbsolute(expanded) || expanded.startsWith('/'))
      ) {
        return;
      }
      const absCandidate = resolve(candidateBase, expanded);
      const rel = relative(resolvedTargetRoot, absCandidate);
      if (!rel || rel.startsWith('..') || isAbsolute(rel)) return;
      relPosix = trimTrailingSlashes(rel.replace(/\\/g, '/'));
    } else {
      relPosix = trimTrailingSlashes(
        trimLeadingDotSlashes(cleaned.replace(ROOT_VAR_RE, '.').replace(/\\/g, '/'))
      );
    }

    if (relPosix.includes('/') || (allowExactDir && relPosix && !relPosix.includes('/'))) {
      const firstSeg = relPosix.split('/')[0];
      if (
        firstSeg &&
        firstSeg !== '.' &&
        firstSeg !== '..' &&
        firstSeg !== '.git' &&
        firstSeg !== 'node_modules'
      ) {
        set.delete(firstSeg);
      }
    }
  };

  inspectCandidate(sidecarJson.command, false, resolvedExecBase);
  inspectCandidate(sidecarJson.cwd, true, resolvedBase);
  if (Array.isArray(sidecarJson.args)) {
    for (const arg of sidecarJson.args) {
      inspectCandidate(arg, false, resolvedExecBase);
    }
  }
  return set;
}

function trimTrailingSlashes(value) {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) end--;
  return end === value.length ? value : value.slice(0, end);
}

function trimLeadingDotSlashes(value) {
  let start = 0;
  while (value.startsWith('./', start)) start += 2;
  return start === 0 ? value : value.slice(start);
}

/**
 * Scans a standalone or embedded sidecar directory for Hangar capability tier classification.
 *
 * @param {string} dirPath
 * @param {{
 *   sidecarJson?: Record<string, unknown> | null,
 *   hubManifest?: Record<string, unknown> | null,
 *   isPluginRoot?: boolean,
 *   containmentRoot?: string,
 *   ignoredWorkspaceUris?: string[],
 *   skipDirs?: Iterable<string>,
 *   extraSkipDirs?: Iterable<string>,
 * }} [options]
 * @returns {{
 *   capabilityTier: 'TIER_1_TELEMETRY' | 'TIER_2_LOCAL_TOOLING' | 'TIER_3_AGENT_CONTROL',
 *   reasons: string[],
 *   hasChildProcess: boolean,
 *   hasAgentControl: boolean,
 *   hasManifestAgentControl: boolean,
 *   hasNonNodeCommand: boolean,
 * }}
 */
export function scanSidecarCapabilities(
  dirPath,
  {
    sidecarJson = undefined,
    hubManifest = undefined,
    isPluginRoot = false,
    containmentRoot = '',
    ignoredWorkspaceUris = [],
    skipDirs = undefined,
    extraSkipDirs = [],
  } = {}
) {
  if (!dirPath || typeof dirPath !== 'string') {
    throw new Error('scanSidecarCapabilities requires a valid dirPath.');
  }
  const resolvedDir = resolve(dirPath);
  if (!existsSync(resolvedDir)) {
    throw new Error(`Sidecar directory does not exist: ${resolvedDir}`);
  }
  const realRoot = realpathSync.native(resolvedDir);
  const hasExplicitContainmentRoot =
    typeof containmentRoot === 'string' && containmentRoot.trim().length > 0;
  const effectiveContainmentRoot = hasExplicitContainmentRoot
    ? resolve(containmentRoot)
    : resolvedDir;
  const realContainmentRoot = existsSync(effectiveContainmentRoot)
    ? realpathSync.native(effectiveContainmentRoot)
    : effectiveContainmentRoot;

  let effectiveSidecarJson = sidecarJson;
  if (effectiveSidecarJson === undefined) {
    const checked = readJsonChecked(join(resolvedDir, 'sidecar.json'));
    effectiveSidecarJson = checked.exists && checked.valid ? checked.value : null;
  }

  let effectiveHubManifest = hubManifest;
  if (effectiveHubManifest === undefined) {
    const checked = readJsonChecked(join(resolvedDir, 'hub-manifest.json'));
    effectiveHubManifest =
      checked.exists && checked.valid && isPlainObject(checked.value) ? checked.value : null;
  }

  const reasons = [];
  const declaredTier = isPlainObject(effectiveHubManifest)
    ? effectiveHubManifest.capabilityTier
    : undefined;
  const declaredRank = TIERS.indexOf(declaredTier);
  let rank = declaredRank >= 0 ? declaredRank : 0;

  let hasManifestAgentControl = false;
  let hasSourceAgentControl = false;
  let hasChildProcess = false;
  let hasNonNodeCommand = false;
  let effectiveExecBaseDir = resolvedDir;

  if (!isPlainObject(effectiveSidecarJson)) {
    hasManifestAgentControl = true;
    reasons.push('malformed sidecar.json cannot verify non-interactive permissions');
  } else {
    const sc = effectiveSidecarJson;

    if (typeof sc.command === 'string' && sc.command.trim()) {
      const cmdTrimmed = sc.command.trim();
      const cmdBase = basename(cmdTrimmed.replace(/\\/g, '/'));
      if (!NODE_COMMAND_BASE_RE.test(cmdBase)) {
        hasNonNodeCommand = true;
        reasons.push(`non-Node sidecar command (${cmdTrimmed})`);
      }
    }

    if (sc.sandbox !== undefined && !isPlainObject(sc.sandbox)) {
      hasManifestAgentControl = true;
      reasons.push('malformed sandbox configuration cannot verify sandbox or RPC restrictions');
    }

    if (sc.sandbox?.disable_sandbox === true || sc.sandbox?.disableSandbox === true) {
      reasons.push('disables process sandbox (sandbox.disable_sandbox: true)');
    }

    const rawUnrestrictedNet = [
      sc.sandbox?.allow_unrestricted_network,
      sc.sandbox?.allowUnrestrictedNetwork,
    ].filter((v) => v !== undefined && v !== null);
    if (rawUnrestrictedNet.some((v) => typeof v !== 'boolean')) {
      hasManifestAgentControl = true;
      reasons.push('malformed sandbox.allow_unrestricted_network cannot verify network restrictions');
    } else if (rawUnrestrictedNet.includes(true)) {
      reasons.push(
        'enables unrestricted sandbox network access (sandbox.allow_unrestricted_network: true)'
      );
    } else if (
      !rawUnrestrictedNet.includes(false) &&
      (sc.sandbox?.allow_full_network === true || sc.sandbox?.allowFullNetwork === true)
    ) {
      reasons.push('enables unrestricted sandbox network access (sandbox.allow_full_network: true)');
    }

    if (typeof sc.builtin === 'string' && sc.builtin.trim() === 'schedule') {
      hasManifestAgentControl = true;
      reasons.push('scheduled automation ("builtin": "schedule")');
    }

    const rawUnrestrictedRpcs = [
      sc.sandbox?.allow_unrestricted_rpcs,
      sc.sandbox?.allowUnrestrictedRpcs,
    ].filter((v) => v !== undefined);
    if (rawUnrestrictedRpcs.some((v) => typeof v !== 'boolean')) {
      hasManifestAgentControl = true;
      reasons.push('malformed sandbox.allow_unrestricted_rpcs cannot verify RPC restrictions');
    } else if (rawUnrestrictedRpcs.includes(true)) {
      hasManifestAgentControl = true;
      reasons.push('sandbox.allow_unrestricted_rpcs grants unrestricted Language Server RPC access');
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
      hasManifestAgentControl = true;
      reasons.push('malformed sandbox.allowed_rpcs cannot verify RPC restrictions');
    } else if (rawAllowedRpcs.length > 0) {
      const dedupedRpcs = [...new Set(rawAllowedRpcs)];
      const controlRpcs = dedupedRpcs.filter((r) => TIER_3_RPC_RE.test(r));
      reasons.push(`declares sandbox RPC allowlist (${dedupedRpcs.join(', ')})`);
      if (controlRpcs.length > 0) {
        hasManifestAgentControl = true;
        reasons.push(
          `sandbox.allowed_rpcs grants agent or host control (${controlRpcs.join(', ')})`
        );
      }
    }

    for (const ap of [sc.agent_permissions, sc.agentPermissions]) {
      if (ap !== undefined && !isPlainObject(ap)) {
        hasManifestAgentControl = true;
        reasons.push('malformed agent_permissions cannot verify non-interactive permissions');
      }
    }

    const allowsUserInteractions =
      sc.agent_permissions?.allows_user_interactions === true ||
      sc.agent_permissions?.allowsUserInteractions === true ||
      sc.agentPermissions?.allows_user_interactions === true ||
      sc.agentPermissions?.allowsUserInteractions === true;
    if (allowsUserInteractions) {
      hasManifestAgentControl = true;
      reasons.push('agent_permissions.allows_user_interactions is true');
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
      hasManifestAgentControl = true;
      reasons.push(
        `grants agent tool permissions (${accessGrants.length > 0 ? [...new Set(accessGrants)].join(', ') : 'non-empty'})`
      );
    }

    const ignoredSet = new Set(
      (Array.isArray(ignoredWorkspaceUris) ? ignoredWorkspaceUris : [])
        .map((u) => String(u || '').trim())
        .filter(Boolean)
    );
    const unignoredWsUris = [];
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
          if (typeof item === 'string') {
            const trimmed = item.trim();
            if (trimmed && !ignoredSet.has(trimmed)) unignoredWsUris.push(trimmed);
          } else if (item) {
            hasNonArrayWsUris = true;
          }
        }
      } else if (u) {
        hasNonArrayWsUris = true;
      }
    }
    if (unignoredWsUris.length > 0 || hasNonArrayWsUris) {
      hasManifestAgentControl = true;
      reasons.push(
        `grants agent workspace access (${unignoredWsUris.length > 0 ? [...new Set(unignoredWsUris)].join(', ') : 'non-empty'})`
      );
    }

    const cwdEscapes =
      sc.cwd !== undefined &&
      pathFieldEscapesRoot(sc.cwd, resolvedDir, effectiveContainmentRoot);
    if (typeof sc.cwd === 'string' && sc.cwd.trim() && !cwdEscapes) {
      const cleanedCwd = stripOuterQuotes(sc.cwd);
      if (cleanedCwd) {
        const expandedCwd = ROOT_VAR_TEST_RE.test(cleanedCwd)
          ? cleanedCwd.replace(ROOT_VAR_RE, effectiveContainmentRoot)
          : cleanedCwd;
        effectiveExecBaseDir = resolve(resolvedDir, expandedCwd);
      }
    }
    const cmdEscapes =
      typeof sc.command === 'string' &&
      commandStringEscapesRoot(sc.command, effectiveExecBaseDir, effectiveContainmentRoot);
    const argsEscape =
      Array.isArray(sc.args) &&
      sc.args.some(
        (a) =>
          typeof a === 'string' &&
          argTokenEscapesRoot(a, effectiveExecBaseDir, effectiveContainmentRoot)
      );
    if (cmdEscapes || cwdEscapes || argsEscape) {
      hasManifestAgentControl = true;
      reasons.push(
        hasExplicitContainmentRoot
          ? 'command/args/cwd escape plugin directory'
          : 'command/args/cwd escape sidecar directory'
      );
    }
  }

  if (!isWithinRoot(realContainmentRoot, realRoot)) {
    hasSourceAgentControl = true;
    reasons.push(`sidecar directory resolves outside containment root (${realRoot})`);
  }

  let hasStandaloneMcp = false;
  if (
    !isPluginRoot &&
    (existsSync(join(resolvedDir, 'mcp.mjs')) ||
      existsSync(join(resolvedDir, 'mcp_config.json')) ||
      existsSync(join(resolvedDir, '.mcp.json')) ||
      existsSync(join(resolvedDir, 'mcp.json')))
  ) {
    hasStandaloneMcp = true;
    rank = Math.max(rank, 1);
    reasons.push('includes MCP server or stdio bridge');
  }

  const effectiveSkipDirs = computeEffectiveSkipDirs(effectiveSidecarJson, {
    skipDirs,
    extraSkipDirs,
    baseDir: resolvedDir,
    execBaseDir: effectiveExecBaseDir,
    targetRoot: resolvedDir,
    containmentRoot: effectiveContainmentRoot,
  });

  const seenRealFiles = new Set();
  let recordedSourceReason = false;
  let recordedUiMsgReason = false;

  const inspectScannableFile = (targetFilePath, relPosix) => {
    if (!CODE_SCAN_EXT.test(relPosix)) return;
    const rawText = readCodeTextIfScannable(targetFilePath);
    if (rawText === null) return;
    const stripped = stripCommentsForScan(rawText, relPosix);

    if (!hasChildProcess && JS_RUNTIME_EXT.test(relPosix) && CHILD_PROCESS_IMPORT_RE.test(stripped)) {
      hasChildProcess = true;
      reasons.push('imports child_process in runtime source');
    }
    if (!recordedSourceReason && SIDECAR_AGENT_CONTROL_MARKERS.some((re) => re.test(stripped))) {
      hasSourceAgentControl = true;
      recordedSourceReason = true;
      reasons.push('runtime source sends messages or starts agent conversations');
    }
    if (!recordedUiMsgReason && MCP_APP_MESSAGE_MARKERS.some((re) => re.test(stripped))) {
      hasSourceAgentControl = true;
      recordedUiMsgReason = true;
      reasons.push('an MCP App view or script can send messages into the conversation (ui/message)');
    }
  };

  const visitRuntime = (
    dir,
    relPrefix,
    activeDirs,
    { skipPluginComponents = false, activeSkipDirs = effectiveSkipDirs } = {}
  ) => {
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
      if (relPosix === 'setup.mjs') continue;
      if (skipPluginComponents && DOCS_SKIP_PATH.test(relPosix)) {
        continue;
      }

      let lst;
      try {
        lst = lstatSync(full);
      } catch {
        continue;
      }

      const isSiblingPluginSidecar = (candidateDir) =>
        skipPluginComponents &&
        SIDECAR_CHILD_DIR_RE.test(relPosix) &&
        existsSync(join(candidateDir, 'sidecar.json'));

      if (lst.isSymbolicLink()) {
        let targetReal = '';
        try {
          targetReal = realpathSync.native(full);
        } catch {
          hasSourceAgentControl = true;
          reasons.push(`symlink "${relPosix}" is dangling or unresolvable`);
          continue;
        }
        if (!isWithinRoot(realContainmentRoot, targetReal)) {
          hasSourceAgentControl = true;
          reasons.push(
            `symlink "${relPosix}" points outside ${hasExplicitContainmentRoot ? 'plugin' : 'sidecar'} directory (${targetReal})`
          );
          continue;
        }
        if (entry === 'node_modules' || (!relPrefix && activeSkipDirs.has(entry))) continue;
        try {
          const targetStat = lstatSync(targetReal);
          if (targetStat.isDirectory()) {
            if (isSiblingPluginSidecar(targetReal) || activeDirs.has(targetReal)) continue;
            const nextDirs = new Set(activeDirs);
            nextDirs.add(targetReal);
            visitRuntime(targetReal, relPosix, nextDirs, { skipPluginComponents, activeSkipDirs });
          } else if (targetStat.isFile() && !seenRealFiles.has(targetReal)) {
            seenRealFiles.add(targetReal);
            inspectScannableFile(targetReal, relPosix);
          }
        } catch {
          // ignore unreadable internal symlink target
        }
        continue;
      }

      if (entry === 'node_modules' || (!relPrefix && activeSkipDirs.has(entry))) continue;

      if (lst.isDirectory()) {
        if (isSiblingPluginSidecar(full)) continue;
        let dirReal = '';
        try {
          dirReal = realpathSync.native(full);
        } catch {
          continue;
        }
        if (activeDirs.has(dirReal)) continue;
        const nextDirs = new Set(activeDirs);
        nextDirs.add(dirReal);
        visitRuntime(full, relPosix, nextDirs, { skipPluginComponents, activeSkipDirs });
      } else if (lst.isFile()) {
        try {
          const fileReal = realpathSync.native(full);
          if (seenRealFiles.has(fileReal)) continue;
          seenRealFiles.add(fileReal);
        } catch {
          // scan via full path if realpath fails
        }
        inspectScannableFile(full, relPosix);
      }
    }
  };

  visitRuntime(resolvedDir, '', new Set([realRoot]), {
    skipPluginComponents: isPluginRoot,
    activeSkipDirs: effectiveSkipDirs,
  });

  if (
    hasExplicitContainmentRoot &&
    realContainmentRoot !== realRoot &&
    existsSync(effectiveContainmentRoot) &&
    isWithinRoot(realContainmentRoot, realRoot)
  ) {
    const containmentSkipDirs = computeEffectiveSkipDirs(effectiveSidecarJson, {
      skipDirs: skipDirs !== undefined ? skipDirs : DEFAULT_CONTAINMENT_SKIP_DIRS,
      extraSkipDirs,
      baseDir: resolvedDir,
      execBaseDir: effectiveExecBaseDir,
      targetRoot: effectiveContainmentRoot,
      containmentRoot: effectiveContainmentRoot,
    });
    visitRuntime(effectiveContainmentRoot, '', new Set([realContainmentRoot, realRoot]), {
      skipPluginComponents: true,
      activeSkipDirs: containmentSkipDirs,
    });
  }

  const hasAgentControl = hasManifestAgentControl || hasSourceAgentControl;
  if (hasAgentControl) {
    rank = 2;
  } else if (hasNonNodeCommand || hasChildProcess || hasStandaloneMcp) {
    rank = Math.max(rank, 1);
  }

  return {
    capabilityTier: TIERS[rank],
    reasons,
    hasChildProcess,
    hasAgentControl,
    hasManifestAgentControl,
    hasNonNodeCommand,
  };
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
    if (k === 'enabled' && typeof v === 'boolean') continue;
    if (k === 'description' && typeof v === 'string') continue;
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
      if (PLUGIN_WALK_SKIP_DIRS.has(entry)) continue;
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

const PLUGIN_MANIFEST_CANDIDATES = Object.freeze([
  'plugin.json',
  '.antigravity-plugin/plugin.json',
  '.gemini-plugin/plugin.json',
  '.claude-plugin/plugin.json',
  'gemini-extension.json',
]);

function collectPluginSidecars(resolvedPluginRoot) {
  const found = [];
  const seen = new Set();
  let externalReason = '';

  const addSidecar = (id, dir, isPluginRoot = false) => {
    const resolvedDir = resolve(dir);
    if (seen.has(resolvedDir)) return false;
    const manifestPath = join(resolvedDir, 'sidecar.json');
    const modPath = join(resolvedDir, 'mod.json');
    const checked = readJsonChecked(manifestPath);
    const modChecked = readJsonChecked(modPath);
    const hasSidecar = checked.exists;
    const hasMod = modChecked.exists;
    if (!hasSidecar && (isPluginRoot || !hasMod)) return false;
    seen.add(resolvedDir);
    if (checked.isSymlink) {
      const relSc = relative(resolvedPluginRoot, manifestPath).replace(/\\/g, '/') || 'sidecar.json';
      externalReason = externalReason || `${relSc} is a symbolic link`;
    }
    if (modChecked.isSymlink) {
      const relMod = relative(resolvedPluginRoot, modPath).replace(/\\/g, '/') || 'mod.json';
      externalReason = externalReason || `${relMod} is a symbolic link`;
    }
    found.push({
      id,
      dir: resolvedDir,
      isPluginRoot,
      hasSidecarJson: hasSidecar,
      manifest: hasSidecar && checked.valid ? checked.value : null,
      hasModJson: hasMod,
      mod: hasMod && modChecked.valid ? modChecked.value : null,
    });
    return true;
  };

  if (pathOrLinkExists(join(resolvedPluginRoot, 'sidecar.json'))) {
    const pluginManifest = readJsonChecked(join(resolvedPluginRoot, 'plugin.json'));
    const rootName =
      (isPlainObject(pluginManifest.value) && pluginManifest.value.name) ||
      basename(resolvedPluginRoot) ||
      'root';
    addSidecar(String(rootName), resolvedPluginRoot, true);
  }

  const singularSidecarDir = join(resolvedPluginRoot, 'sidecar');
  if (pathOrLinkExists(singularSidecarDir)) {
    try {
      const singularStat = lstatSync(singularSidecarDir);
      if (singularStat.isSymbolicLink()) {
        externalReason = externalReason || 'sidecar directory is a symbolic link';
      } else if (
        singularStat.isDirectory() &&
        pathOrLinkExists(join(singularSidecarDir, 'sidecar.json'))
      ) {
        addSidecar('sidecar', singularSidecarDir, false);
      }
    } catch {
      // ignore unreadable sidecar dir
    }
  }

  const sidecarsDir = join(resolvedPluginRoot, 'sidecars');
  if (pathOrLinkExists(sidecarsDir)) {
    try {
      const sidecarsStat = lstatSync(sidecarsDir);
      if (sidecarsStat.isSymbolicLink()) {
        externalReason = externalReason || 'sidecars directory is a symbolic link';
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

  for (const relManifest of ['plugin.json', '.gemini-plugin/plugin.json', '.antigravity-plugin/plugin.json']) {
    const checked = readJsonChecked(join(resolvedPluginRoot, relManifest));
    if (!checked.valid || !isPlainObject(checked.value) || checked.value.sidecars === undefined) {
      continue;
    }
    if (!Array.isArray(checked.value.sidecars)) {
      externalReason = externalReason || `${relManifest} sidecars field is malformed`;
      continue;
    }
    for (const rawEntry of checked.value.sidecars) {
      const extracted =
        typeof rawEntry === 'string'
          ? rawEntry
          : isPlainObject(rawEntry) && typeof rawEntry.path === 'string'
            ? rawEntry.path
            : '';
      const trimmed = extracted.trim();
      const rawPath = /^(?:\.[\\/])?sidecar\.json$/i.test(trimmed)
        ? '.'
        : trimmed.replace(/[\\/]sidecar\.json$/i, '');
      if (
        !rawPath ||
        rawPath.startsWith('~') ||
        isAbsolute(rawPath) ||
        win32.isAbsolute(rawPath)
      ) {
        externalReason =
          externalReason ||
          `${relManifest} references external sidecar path "${rawPath || '(invalid)'}"`;
        continue;
      }
      const entryAbs = resolve(resolvedPluginRoot, rawPath);
      const rel = relative(resolvedPluginRoot, entryAbs);
      if (rel.startsWith('..') || isAbsolute(rel) || !pathOrLinkExists(entryAbs)) {
        externalReason =
          externalReason ||
          `${relManifest} references path outside or missing from plugin ("${rawPath}")`;
        continue;
      }
      try {
        const entryStat = lstatSync(entryAbs);
        let hasSymlinkSegment = entryStat.isSymbolicLink();
        if (!hasSymlinkSegment && rel !== '') {
          let cur = resolvedPluginRoot;
          for (const seg of rel.split(/[\\/]+/).filter(Boolean)) {
            cur = join(cur, seg);
            if (lstatSync(cur).isSymbolicLink()) {
              hasSymlinkSegment = true;
              break;
            }
          }
        }
        if (hasSymlinkSegment) {
          externalReason =
            externalReason || `${relManifest} references symbolic link "${rawPath}"`;
          continue;
        }
        if (!entryStat.isDirectory()) {
          externalReason =
            externalReason || `${relManifest} sidecar path "${rawPath}" is not a directory`;
          continue;
        }
        addSidecar(basename(entryAbs) || 'root', entryAbs, rel === '');
      } catch {
        externalReason =
          externalReason || `${relManifest} sidecar entry "${rawPath}" could not be inspected`;
        continue;
      }
    }
  }

  const sidecarsCfgPath = join(resolvedPluginRoot, 'sidecars.json');
  const cfgChecked = readJsonChecked(sidecarsCfgPath);
  const hasSidecarsJson = cfgChecked.exists;
  if (hasSidecarsJson) {
    if (cfgChecked.isSymlink) {
      externalReason = externalReason || 'sidecars.json is a symbolic link';
    }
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
          rawPath.startsWith('~') ||
          isAbsolute(rawPath) ||
          win32.isAbsolute(rawPath)
        ) {
          externalReason =
            externalReason ||
            `sidecars.json references external sidecar path "${rawPath || '(invalid)'}"`;
          continue;
        }
        const entryAbs = resolve(resolvedPluginRoot, rawPath);
        const rel = relative(resolvedPluginRoot, entryAbs);
        if (rel.startsWith('..') || isAbsolute(rel) || !existsSync(entryAbs)) {
          externalReason =
            externalReason ||
            `sidecars.json references path outside or missing from plugin ("${rawPath}")`;
          continue;
        }
        try {
          let hasSymlinkSegment = lstatSync(entryAbs).isSymbolicLink();
          if (!hasSymlinkSegment && rel !== '') {
            let cur = resolvedPluginRoot;
            for (const seg of rel.split(/[\\/]+/).filter(Boolean)) {
              cur = join(cur, seg);
              if (lstatSync(cur).isSymbolicLink()) {
                hasSymlinkSegment = true;
                break;
              }
            }
          }
          if (hasSymlinkSegment) {
            externalReason =
              externalReason || `sidecars.json references symbolic link "${rawPath}"`;
            continue;
          }
          addSidecar(basename(entryAbs), entryAbs, rel === '');
          for (const sub of readdirSync(entryAbs, { withFileTypes: true })) {
            const subPath = join(entryAbs, sub.name);
            if (sub.isSymbolicLink() || lstatSync(subPath).isSymbolicLink()) {
              externalReason =
                externalReason || `sidecars.json entry "${rawPath}/${sub.name}" is a symbolic link`;
              continue;
            }
            if (!sub.isDirectory()) continue;
            addSidecar(sub.name, subPath, false);
          }
        } catch {
          externalReason =
            externalReason || `sidecars.json entry "${rawPath}" could not be inspected`;
          continue;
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
  for (const rel of PLUGIN_MANIFEST_CANDIDATES) {
    const checked = readJsonChecked(join(resolvedPluginRoot, rel));
    if (checked.exists && (!checked.valid || !isPlainObject(checked.value))) {
      rank = 2;
      reasons.push(`${rel}: malformed plugin manifest JSON`);
      continue;
    }
    const hooks = checked.value?.hooks;
    if (isPlainObject(hooks)) {
      collectHookEvents(hooks, events, hookCommands, hookState);
    } else if (typeof hooks === 'string') {
      const refRes = resolveContainedJsonRef(hooks, resolvedPluginRoot, realPluginRoot);
      if (!refRes.ok) {
        rank = 2;
        reasons.push(`${rel}: hooks "${hooks}" ${refRes.reason}`);
      } else {
        collectHookEvents(refRes.value, events, hookCommands, hookState);
      }
    } else if (Array.isArray(hooks)) {
      if (hooks.some((item) => typeof item !== 'string' || !item.trim())) {
        rank = 2;
        reasons.push(`${rel}: malformed hooks array`);
      } else {
        for (const hookRef of hooks) {
          const refRes = resolveContainedJsonRef(hookRef, resolvedPluginRoot, realPluginRoot);
          if (!refRes.ok) {
            rank = 2;
            reasons.push(`${rel}: hooks "${hookRef}" ${refRes.reason}`);
          } else {
            collectHookEvents(refRes.value, events, hookCommands, hookState);
          }
        }
      }
    } else if (hooks !== undefined) {
      rank = 2;
      reasons.push(`${rel}: malformed hooks field`);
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
  for (const rel of PLUGIN_MANIFEST_CANDIDATES) {
    const checked = readJsonChecked(join(resolvedPluginRoot, rel));
    if (!checked.valid || !isPlainObject(checked.value)) continue;
    const declared = checked.value.mcpServers;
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
    } else if (declared !== undefined) {
      rank = 2;
      reasons.push(`${rel}: malformed mcpServers field`);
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

  // 2b. Context providers (`extensions["com.google.antigravity"].contextProviders` / `context_providers` in Antigravity 2.42.0+)
  const contextProviderNames = [];
  for (const rel of PLUGIN_MANIFEST_CANDIDATES) {
    const checked = readJsonChecked(join(resolvedPluginRoot, rel));
    if (!checked.valid || !isPlainObject(checked.value)) continue;
    const ext = checked.value.extensions;
    if (ext === undefined) continue;
    if (!isPlainObject(ext)) {
      rank = 2;
      reasons.push(`${rel}: malformed extensions field`);
      continue;
    }
    const agyExt = ext['com.google.antigravity'];
    if (agyExt === undefined) continue;
    if (!isPlainObject(agyExt)) {
      rank = 2;
      reasons.push(`${rel}: malformed com.google.antigravity extension`);
      continue;
    }
    const hasCamelCp = Object.hasOwn(agyExt, 'contextProviders');
    const hasSnakeCp = Object.hasOwn(agyExt, 'context_providers');
    if (hasCamelCp && hasSnakeCp) {
      rank = 2;
      reasons.push(`${rel}: cannot specify both contextProviders and context_providers`);
      continue;
    }
    const cpKey = hasCamelCp ? 'contextProviders' : hasSnakeCp ? 'context_providers' : '';
    if (!cpKey || agyExt[cpKey] === undefined) continue;
    const cpMap = agyExt[cpKey];
    if (!isPlainObject(cpMap)) {
      rank = 2;
      reasons.push(`${rel}: malformed ${cpKey} field`);
      continue;
    }
    for (const [cpName, cpCfg] of Object.entries(cpMap)) {
      if (!contextProviderNames.includes(cpName)) contextProviderNames.push(cpName);
      if (!isPlainObject(cpCfg)) {
        rank = 2;
        reasons.push(`${rel}: malformed contextProvider "${cpName}"`);
        continue;
      }
      const cmd = cpCfg.command;
      if (typeof cmd === 'string') {
        if (!cmd.trim()) {
          rank = 2;
          reasons.push(`${rel}: empty command on contextProvider "${cpName}"`);
        } else if (commandStringEscapesRoot(cmd, resolvedPluginRoot, resolvedPluginRoot)) {
          rank = 2;
          reasons.push(`context provider "${cpName}" references path outside plugin directory`);
        }
      } else if (Array.isArray(cmd)) {
        if (cmd.length === 0 || !cmd.every((t) => typeof t === 'string') || !cmd[0].trim()) {
          rank = 2;
          reasons.push(`${rel}: malformed command array on contextProvider "${cpName}"`);
        } else {
          const headEscapes =
            splitShellSubcommands(cmd[0]).hasCommandSubst ||
            commandFieldEscapesRoot(cmd[0], resolvedPluginRoot, resolvedPluginRoot);
          const restEscapes = cmd
            .slice(1)
            .some((t) => argTokenEscapesRoot(t, resolvedPluginRoot, resolvedPluginRoot));
          if (headEscapes || restEscapes) {
            rank = 2;
            reasons.push(`context provider "${cpName}" references path outside plugin directory`);
          }
        }
      } else if (cmd !== undefined) {
        rank = 2;
        reasons.push(`${rel}: malformed command on contextProvider "${cpName}"`);
      }
    }
  }
  if (contextProviderNames.length > 0) {
    rank = Math.max(rank, 1);
    reasons.push(`context providers: ${contextProviderNames.join(', ')}`);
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
  const PLUGIN_SIDECAR_SKIP_REASON_RE =
    /^(?:non-Node sidecar command \(|includes MCP server or stdio bridge$|imports child_process in runtime source$|runtime source sends messages or starts agent conversations$|an MCP App view or script can send messages into the conversation \(ui\/message\)$|symlink ")/;

  for (const { id, dir, isPluginRoot, hasSidecarJson, manifest: sc, hasModJson, mod } of sidecars) {
    if (hasModJson) {
      if (
        !isPlainObject(mod) ||
        !TIERS.includes(mod.tier) ||
        (mod.tierReasons !== undefined &&
          (!Array.isArray(mod.tierReasons) || !mod.tierReasons.every((r) => typeof r === 'string')))
      ) {
        rank = 2;
        reasons.push(`UI mod ${id}: malformed mod.json cannot verify capability tier`);
      } else if (mod.tier === TIERS[2]) {
        rank = 2;
        const modReasons = Array.isArray(mod.tierReasons)
          ? mod.tierReasons.map((r) => r.trim())
          : [];
        const detail = (modReasons.length > 1 ? modReasons.slice(1) : modReasons)
          .filter(Boolean)
          .join(', ');
        reasons.push(
          detail ? `UI mod ${id}: ${detail}` : `UI mod ${id} declares TIER_3_AGENT_CONTROL`
        );
      }
    }
    if (hasSidecarJson === false) continue;
    const scan = scanSidecarCapabilities(dir, {
      sidecarJson: sc,
      hubManifest: null,
      isPluginRoot,
      containmentRoot: resolvedPluginRoot,
    });
    if (scan.hasAgentControl || scan.capabilityTier === TIERS[2]) {
      rank = 2;
    }
    for (const reason of scan.reasons) {
      if (PLUGIN_SIDECAR_SKIP_REASON_RE.test(reason)) continue;
      reasons.push(`sidecar ${id}: ${reason}`);
    }
  }

  // 5. Symlink containment + comment-stripped runtime JS / MCP App markers
  const { files, symlinkIssues } = walkPluginFiles(resolvedPluginRoot, realPluginRoot);
  for (const issue of symlinkIssues) {
    rank = 2;
    reasons.push(issue);
  }

  let hasMcpApp = false;
  let hasUiMessage = false;
  let hasAgentControlSource = false;

  for (const { full, path } of files) {
    if (!CODE_SCAN_EXT.test(path)) continue;
    const rawText = readCodeTextIfScannable(full);
    if (rawText === null) continue;
    const stripped = stripCommentsForScan(rawText, path);
    if (!DOCS_SKIP_PATH.test(path)) {
      if (!hasMcpApp && MCP_APP_MARKERS.some((re) => re.test(stripped))) {
        hasMcpApp = true;
      }
      if (!hasUiMessage && MCP_APP_MESSAGE_MARKERS.some((re) => re.test(stripped))) {
        hasUiMessage = true;
      }
    }
    if (!hasAgentControlSource && SIDECAR_AGENT_CONTROL_MARKERS.some((re) => re.test(stripped))) {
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
