import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT_PKG = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const PKG_NAME = ROOT_PKG.name;
const PKG_EXPORTS = ROOT_PKG.exports || {};

const LAYER_ORDER = Object.freeze({
  foundation: 0,
  system: 1,
  ui: 2,
  'sdk-runtime': 3,
  'sdk-tooling': 4,
  barrel: 5,
  cli: 6,
});

const FOUNDATION_FILES = new Set([
  'lib/config.mjs',
  'lib/lifecycle.mjs',
  'lib/workspace.mjs',
  'lib/model-catalog.mjs',
  'lib/skill-router.mjs',
  'lib/capability-scanner.mjs',
]);

const SYSTEM_FILES = new Set([
  'lib/theme.mjs',
  'lib/theme-presets.mjs',
  'lib/shell.mjs',
]);

const SDK_RUNTIME_FILES = new Set([
  'lib/state-sync.mjs',
  'lib/binary-stream.mjs',
  'lib/rpc.mjs',
  'lib/setup.mjs',
  'lib/hooks.mjs',
  'lib/launcher.mjs',
  'lib/server.mjs',
]);

const UI_COMPONENT_DIRS = new Set([
  'controls',
  'layout',
  'overlays',
  'surfaces',
  'tab-drag',
  'tabs',
]);

export function classifyKitModule(relPosixPath) {
  if (FOUNDATION_FILES.has(relPosixPath)) return 'foundation';
  if (SYSTEM_FILES.has(relPosixPath)) return 'system';
  if (relPosixPath.startsWith('lib/ui/shell/') || relPosixPath.startsWith('lib/ui/core/')) {
    return 'system';
  }
  if (relPosixPath === 'lib/ui.mjs') return 'ui';
  if (relPosixPath.startsWith('lib/ui/')) {
    const subDir = relPosixPath.split('/')[2] || '';
    if (UI_COMPONENT_DIRS.has(subDir)) return 'ui';
  }
  if (SDK_RUNTIME_FILES.has(relPosixPath)) return 'sdk-runtime';
  if (
    relPosixPath === 'lib/manifest-validator.mjs' ||
    relPosixPath === 'lib/scaffolder.mjs' ||
    relPosixPath.startsWith('lib/scaffolder/') ||
    relPosixPath.startsWith('lib/cli/')
  ) {
    return 'sdk-tooling';
  }
  if (relPosixPath === 'lib/index.mjs') return 'barrel';
  if (relPosixPath === 'bin/cli.mjs' || relPosixPath === 'bin/create-cli.mjs') return 'cli';
  return null;
}

const REGEX_PRECEDING_KEYWORDS = new Set([
  'return',
  'throw',
  'case',
  'delete',
  'void',
  'typeof',
  'yield',
  'await',
  'in',
  'of',
  'instanceof',
  'else',
  'do',
]);

const ALL_LEX_KEYWORDS = new Set(['import', 'export', 'from', ...REGEX_PRECEDING_KEYWORDS]);
const COND_PAREN_KEYWORDS = new Set(['if', 'while', 'for', 'with']);

/**
 * Lexes JS/MJS source into identifier/keyword/punctuator/string tokens while skipping
 * comments and nested `${...}` template literal contents, then extracts static `import`,
 * `export ... from`, and dynamic `import('...')` / ``import(`...`)`` module specifiers.
 */
export function extractModuleEdges(source) {
  const tokens = [];
  const len = source.length;
  let i = 0;

  const canStartRegex = () => {
    const prev = tokens[tokens.length - 1];
    if (!prev) return true;
    if (prev.condClose) return true;
    if (prev.type === 'kw') return REGEX_PRECEDING_KEYWORDS.has(prev.value);
    if (prev.type === 'punct') return !['++', '--', ')', ']', '}'].includes(prev.value);
    return false;
  };

  const scanCode = (stopOnBrace = false) => {
    let braceDepth = 0;
    const parenStack = [];
    while (i < len) {
      const ch = source[i];
      if (/\s/.test(ch)) {
        i++;
        continue;
      }
      if (ch === '/' && source[i + 1] === '/') {
        i += 2;
        while (i < len && source[i] !== '\n') i++;
        continue;
      }
      if (ch === '/' && source[i + 1] === '*') {
        i += 2;
        while (i < len && !(source[i] === '*' && source[i + 1] === '/')) i++;
        i += 2;
        continue;
      }
      if (ch === "'" || ch === '"') {
        const quote = ch;
        let val = '';
        i++;
        while (i < len && source[i] !== quote && source[i] !== '\n' && source[i] !== '\r') {
          if (source[i] === '\\') {
            const esc = source[i + 1];
            if (esc === '\r' && source[i + 2] === '\n') {
              i += 3;
            } else if (esc === '\n' || esc === '\r') {
              i += 2;
            } else {
              val += esc === 'n' ? '\n' : esc === 'r' ? '\r' : esc === 't' ? '\t' : (esc ?? '');
              i += 2;
            }
          } else {
            val += source[i++];
          }
        }
        if (i < len && source[i] === quote) i++;
        tokens.push({ type: 'str', value: val });
        continue;
      }
      if (ch === '`') {
        i++;
        const tplTok = { type: 'tpl' };
        tokens.push(tplTok);
        let staticVal = '';
        let hasInterp = false;
        while (i < len && source[i] !== '`') {
          if (source[i] === '\\') {
            const esc = source[i + 1];
            if (esc === '\r' && source[i + 2] === '\n') {
              i += 3;
            } else if (esc === '\n' || esc === '\r') {
              i += 2;
            } else {
              staticVal += esc === 'n' ? '\n' : esc === 'r' ? '\r' : esc === 't' ? '\t' : (esc ?? '');
              i += 2;
            }
          } else if (source[i] === '$' && source[i + 1] === '{') {
            hasInterp = true;
            i += 2;
            scanCode(true);
          } else {
            staticVal += source[i++];
          }
        }
        if (i < len && source[i] === '`') i++;
        if (!hasInterp) tplTok.staticValue = staticVal;
        continue;
      }
      if (ch === '/' && canStartRegex()) {
        i++;
        let inClass = false;
        while (i < len) {
          if (source[i] === '\\') {
            i += 2;
          } else if (source[i] === '[') {
            inClass = true;
            i++;
          } else if (source[i] === ']') {
            inClass = false;
            i++;
          } else if (source[i] === '/' && !inClass) {
            i++;
            while (i < len && /[a-z]/i.test(source[i])) i++;
            break;
          } else if (source[i] === '\n' || source[i] === '\r') {
            break;
          } else {
            i++;
          }
        }
        tokens.push({ type: 'regex' });
        continue;
      }
      if (ch === '(') {
        const prev = tokens[tokens.length - 1];
        const isCond = Boolean(
          prev && !prev.isProp && (prev.type === 'kw' || prev.type === 'id') && COND_PAREN_KEYWORDS.has(prev.value)
        );
        parenStack.push(isCond);
        tokens.push({ type: 'punct', value: '(' });
        i++;
        continue;
      }
      if (ch === ')') {
        const condClose = Boolean(parenStack.pop());
        tokens.push(condClose ? { type: 'punct', value: ')', condClose: true } : { type: 'punct', value: ')' });
        i++;
        continue;
      }
      if (ch === '{') {
        braceDepth++;
        tokens.push({ type: 'punct', value: '{' });
        i++;
        continue;
      }
      if (ch === '}') {
        if (stopOnBrace && braceDepth === 0) {
          i++;
          return;
        }
        if (braceDepth > 0) braceDepth--;
        tokens.push({ type: 'punct', value: '}' });
        i++;
        continue;
      }
      if ((ch === '+' && source[i + 1] === '+') || (ch === '-' && source[i + 1] === '-')) {
        tokens.push({ type: 'punct', value: ch + ch });
        i += 2;
        continue;
      }
      if (/[A-Za-z_$]/.test(ch)) {
        let id = '';
        while (i < len && /[A-Za-z0-9_$]/.test(source[i])) id += source[i++];
        const prev = tokens[tokens.length - 1];
        const isProp = Boolean(prev?.type === 'punct' && prev.value === '.');
        tokens.push({
          type: !isProp && ALL_LEX_KEYWORDS.has(id) ? 'kw' : 'id',
          value: id,
          ...(isProp ? { isProp: true } : {}),
        });
        continue;
      }
      if (/[0-9]/.test(ch)) {
        while (i < len && /[0-9a-fA-FxXoObBn_.]/.test(source[i])) i++;
        tokens.push({ type: 'num' });
        continue;
      }
      tokens.push({ type: 'punct', value: ch });
      i++;
    }
  };

  scanCode(false);

  const readSpecLiteral = (t) => {
    if (!t) return null;
    if (t.type === 'str') return t.value;
    if (t.type === 'tpl' && typeof t.staticValue === 'string') return t.staticValue;
    return null;
  };

  const specifiers = [];
  let hasComputedDynamicImport = false;
  for (let idx = 0; idx < tokens.length; idx++) {
    const tok = tokens[idx];
    if (tok.type === 'kw' && tok.value === 'import') {
      const next = tokens[idx + 1];
      if (!next) continue;
      // import.meta / import.defer(...) / import.source(...)
      if (next.type === 'punct' && next.value === '.') {
        if (
          (tokens[idx + 2]?.value === 'defer' || tokens[idx + 2]?.value === 'source') &&
          tokens[idx + 3]?.type === 'punct' &&
          tokens[idx + 3]?.value === '('
        ) {
          const phaseSpec = readSpecLiteral(tokens[idx + 4]);
          const afterPhase = tokens[idx + 5];
          if (phaseSpec !== null && afterPhase?.type === 'punct' && (afterPhase.value === ')' || afterPhase.value === ',')) {
            specifiers.push(phaseSpec);
          } else {
            hasComputedDynamicImport = true;
          }
        }
        continue;
      }
      // import 'spec'
      if (next.type === 'str') {
        specifiers.push(next.value);
        continue;
      }
      // import('spec') / import(`spec`)
      if (next.type === 'punct' && next.value === '(') {
        const dynSpec = readSpecLiteral(tokens[idx + 2]);
        const afterArg = tokens[idx + 3];
        if (dynSpec !== null && afterArg?.type === 'punct' && (afterArg.value === ')' || afterArg.value === ',')) {
          specifiers.push(dynSpec);
        } else {
          hasComputedDynamicImport = true;
        }
        continue;
      }
      // import ... from 'spec'
      let brace = 0;
      for (let j = idx + 1; j < tokens.length; j++) {
        const cur = tokens[j];
        if (cur.type === 'punct' && cur.value === '{') {
          brace++;
        } else if (cur.type === 'punct' && cur.value === '}') {
          brace = Math.max(0, brace - 1);
        } else if (brace === 0 && cur.type === 'kw' && cur.value === 'from' && tokens[j + 1]?.type === 'str') {
          specifiers.push(tokens[j + 1].value);
          idx = j + 1;
          break;
        } else if (
          brace === 0 &&
          ((cur.type === 'punct' && cur.value === ';') ||
            (cur.type === 'kw' && (cur.value === 'import' || cur.value === 'export')))
        ) {
          break;
        }
      }
    } else if (tok.type === 'kw' && tok.value === 'export') {
      // export * from 'spec' / export * as x from 'spec' / export { ... } from 'spec'
      let brace = 0;
      for (let j = idx + 1; j < tokens.length; j++) {
        const cur = tokens[j];
        if (cur.type === 'punct' && cur.value === '{') brace++;
        else if (cur.type === 'punct' && cur.value === '}') brace = Math.max(0, brace - 1);
        else if (brace === 0 && cur.type === 'kw' && cur.value === 'from' && tokens[j + 1]?.type === 'str') {
          specifiers.push(tokens[j + 1].value);
          idx = j + 1;
          break;
        } else if (
          brace === 0 &&
          ((cur.type === 'punct' && (cur.value === ';' || cur.value === '=')) ||
            (cur.type === 'kw' && (cur.value === 'import' || cur.value === 'export')) ||
            (cur.type === 'id' &&
              (['const', 'let', 'var', 'function', 'class', 'async'].includes(cur.value) ||
                (cur.value === 'default' && j === idx + 1))))
        ) {
          break;
        }
      }
    }
  }
  return { specifiers, hasComputedDynamicImport };
}

export function extractModuleSpecifiers(source) {
  return extractModuleEdges(source).specifiers;
}

export function analyzeLayerGraph(
  filesMap,
  classifyFn = classifyKitModule,
  { pkgName = PKG_NAME, pkgExports = PKG_EXPORTS } = {}
) {
  const unclassified = [];
  const boundaryViolations = [];
  const missingTargets = [];
  const edges = new Map();

  for (const [relFile, source] of filesMap.entries()) {
    const srcLayer = classifyFn(relFile);
    if (!srcLayer || !(srcLayer in LAYER_ORDER)) {
      unclassified.push(relFile);
      continue;
    }
    const srcRank = LAYER_ORDER[srcLayer];
    const dir = posix.dirname(relFile);
    const outTargets = [];
    const { specifiers, hasComputedDynamicImport } = extractModuleEdges(source);
    if (hasComputedDynamicImport) {
      boundaryViolations.push(`${relFile} (${srcLayer}) uses non-static dynamic import(...) expression`);
    }

    for (const spec of specifiers) {
      const cleanSpec = String(spec || '').replace(/[?#].*$/, '');
      if (cleanSpec === 'node:module' || cleanSpec === 'module') {
        boundaryViolations.push(`${relFile} (${srcLayer}) must not import ${cleanSpec} (createRequire bypass)`);
        continue;
      }
      let targetRel = '';
      if (cleanSpec.startsWith('.')) {
        targetRel = posix.normalize(posix.join(dir, cleanSpec.replace(/\\/g, '/')));
      } else if (cleanSpec === pkgName || cleanSpec.startsWith(`${pkgName}/`)) {
        const expKey = cleanSpec === pkgName ? '.' : `./${cleanSpec.slice(pkgName.length + 1)}`;
        const expEntry = Object.hasOwn(pkgExports, expKey) ? pkgExports[expKey] : null;
        const expTarget =
          typeof expEntry === 'string'
            ? expEntry
            : expEntry && typeof expEntry === 'object'
              ? expEntry.import || expEntry.default || ''
              : '';
        if (!expTarget) {
          missingTargets.push(`${relFile} -> ${spec}`);
          continue;
        }
        targetRel = posix.normalize(expTarget.replace(/^\.\//, '').replace(/\\/g, '/'));
      } else {
        continue;
      }

      if (!filesMap.has(targetRel)) {
        missingTargets.push(`${relFile} -> ${targetRel}`);
        continue;
      }
      outTargets.push(targetRel);
      const dstLayer = classifyFn(targetRel);
      if (!dstLayer || !(dstLayer in LAYER_ORDER)) {
        unclassified.push(targetRel);
        continue;
      }
      const dstRank = LAYER_ORDER[dstLayer];
      if (dstLayer === 'barrel') {
        boundaryViolations.push(`${relFile} (${srcLayer}) must not import root barrel ${targetRel}`);
      } else if (dstRank > srcRank) {
        boundaryViolations.push(
          `${relFile} (${srcLayer}, rank ${srcRank}) must not import higher layer ${targetRel} (${dstLayer}, rank ${dstRank})`
        );
      }
    }
    edges.set(relFile, outTargets);
  }

  // DFS cycle detection
  const cycles = [];
  const state = new Map(); // 0 = unvisited, 1 = visiting, 2 = visited
  const stack = [];
  const visit = (node) => {
    state.set(node, 1);
    stack.push(node);
    for (const next of edges.get(node) || []) {
      const nextState = state.get(next) || 0;
      if (nextState === 1) {
        const idx = stack.indexOf(next);
        cycles.push([...stack.slice(idx), next].join(' -> '));
      } else if (nextState === 0) {
        visit(next);
      }
    }
    stack.pop();
    state.set(node, 2);
  };
  for (const node of edges.keys()) {
    if ((state.get(node) || 0) === 0) visit(node);
  }

  return { unclassified, missingTargets, boundaryViolations, cycles };
}

function walkJsFiles(absDir, out = []) {
  for (const entry of readdirSync(absDir, { withFileTypes: true })) {
    const full = join(absDir, entry.name);
    if (entry.isDirectory()) walkJsFiles(full, out);
    else if (['.mjs', '.js'].includes(extname(entry.name))) out.push(full);
  }
  return out;
}

describe('Internal 3-Layer Import Boundary & DAG Gate (System <- UI <- SDK <- CLI)', () => {
  it('catches upward layer leaks, barrel self-imports, cycles, and unclassified modules while ignoring template strings', () => {
    const synthetic = new Map([
      ['lib/config.mjs', 'export const X = 1;\n'],
      ['lib/theme.mjs', "import './ui.mjs';\n"],
      ['lib/ui.mjs', "import './server.mjs';\n"],
      ['lib/ui/controls/controls.js', "import '../../cli/prompts.mjs';\n"],
      ['lib/cli/prompts.mjs', 'export {};\n'],
      ['lib/server.mjs', "import './scaffolder.mjs';\nimport '../bin/cli.mjs';\n"],
      ['lib/scaffolder.mjs', 'export {};\n'],
      ['lib/theme-presets.mjs', "export const tpl = `import { x } from './server.mjs';`;\n"],
      ['lib/state-sync.mjs', "import './rpc.mjs';\n"],
      ['lib/rpc.mjs', "import './state-sync.mjs';\nimport './index.mjs';\n"],
      ['lib/index.mjs', 'export {};\n'],
      ['bin/cli.mjs', 'export {};\n'],
      ['lib/unmapped-helper.mjs', 'export {};\n'],
    ]);

    const report = analyzeLayerGraph(synthetic);
    assert.deepEqual(report.unclassified, ['lib/unmapped-helper.mjs']);
    assert.ok(report.boundaryViolations.some((v) => v.includes('lib/theme.mjs (system') && v.includes('lib/ui.mjs (ui')));
    assert.ok(report.boundaryViolations.some((v) => v.includes('lib/ui.mjs (ui') && v.includes('lib/server.mjs (sdk-runtime')));
    assert.ok(report.boundaryViolations.some((v) => v.includes('lib/ui/controls/controls.js (ui') && v.includes('lib/cli/prompts.mjs (sdk-tooling')));
    assert.ok(report.boundaryViolations.some((v) => v.includes('lib/server.mjs (sdk-runtime') && v.includes('lib/scaffolder.mjs (sdk-tooling')));
    assert.ok(report.boundaryViolations.some((v) => v.includes('lib/server.mjs (sdk-runtime') && v.includes('bin/cli.mjs (cli')));
    assert.ok(report.boundaryViolations.some((v) => v.includes('lib/rpc.mjs') && v.includes('root barrel lib/index.mjs')));
    assert.equal(
      report.boundaryViolations.some((v) => v.startsWith('lib/theme-presets.mjs ')),
      false,
      'imports inside template literals must not trigger false-positive edges'
    );
    assert.ok(report.cycles.some((c) => c.includes('lib/state-sync.mjs -> lib/rpc.mjs -> lib/state-sync.mjs')));

    // Peer review regressions: lexer regex/quote sync, import.meta ASI, static tpl import(`...`), export * as default, and self-package exports
    assert.deepEqual(
      extractModuleSpecifiers("const r = a++ / b; // don't break\nimport './server.mjs';"),
      ['./server.mjs']
    );
    assert.deepEqual(
      extractModuleSpecifiers("const r = a-- / b; // don't break\nimport './server.mjs';"),
      ['./server.mjs']
    );
    assert.deepEqual(
      extractModuleSpecifiers("if (ok && (a || b)) /'/.test(x);\nimport './server.mjs';"),
      ['./server.mjs']
    );
    assert.deepEqual(
      extractModuleSpecifiers("if (a) foo(); else /'/.test(x);\nimport './server.mjs';"),
      ['./server.mjs']
    );
    assert.deepEqual(
      extractModuleSpecifiers("do /'/.test(x); while (false);\nimport './server.mjs';"),
      ['./server.mjs']
    );
    assert.deepEqual(
      extractModuleSpecifiers("const u = import.meta.url\nimport './server.mjs'\nimport { x } from './config.mjs'"),
      ['./server.mjs', './config.mjs']
    );
    assert.deepEqual(extractModuleSpecifiers('await import(`./server.mjs`);'), ['./server.mjs']);
    assert.deepEqual(extractModuleSpecifiers("export * as default from './server.mjs';"), ['./server.mjs']);

    const selfPkgSynthetic = new Map([
      ['lib/theme.mjs', "import { createSidecarApp } from 'antigravity-sidecar-kit/server';\nimport * as kit from 'antigravity-sidecar-kit';\nimport 'antigravity-sidecar-kit/no-such-subpath';\n"],
      ['lib/ui.mjs', "import './server.mjs?cacheBust=1#top';\nawait import('./' + 'server.mjs');\nimport { createRequire } from 'node:module';\n"],
      ['lib/server.mjs', 'export {};\n'],
      ['lib/index.mjs', 'export {};\n'],
    ]);
    const selfPkgReport = analyzeLayerGraph(selfPkgSynthetic);
    assert.ok(
      selfPkgReport.boundaryViolations.some((v) => v.includes('lib/theme.mjs (system') && v.includes('lib/server.mjs (sdk-runtime')),
      'self-package subpath import must be checked against layer rank'
    );
    assert.ok(
      selfPkgReport.boundaryViolations.some((v) => v.includes('lib/theme.mjs (system)') && v.includes('root barrel lib/index.mjs')),
      'self-package root import must be flagged as barrel self-import'
    );
    assert.ok(
      selfPkgReport.missingTargets.some((m) => m.includes('antigravity-sidecar-kit/no-such-subpath')),
      'unexported self-package subpath must be flagged in missingTargets'
    );
    assert.ok(
      selfPkgReport.boundaryViolations.some((v) => v.includes('lib/ui.mjs (ui') && v.includes('lib/server.mjs (sdk-runtime')),
      'relative specifier with ?query/#hash must still enforce layer boundary'
    );
    assert.ok(
      selfPkgReport.boundaryViolations.some((v) => v.includes('non-static dynamic import(...)')),
      'concatenated or variable dynamic import(...) must be flagged'
    );
    assert.ok(
      selfPkgReport.boundaryViolations.some((v) => v.includes('createRequire bypass')),
      'node:module createRequire import must be flagged'
    );
  });

  it('enforces strict foundation <- system (theme/shell) <- ui <- sdk-runtime <- sdk-tooling <- cli boundaries and zero cycles across lib/ and bin/', async () => {
    const absFiles = [...walkJsFiles(join(ROOT, 'lib')), ...walkJsFiles(join(ROOT, 'bin'))];
    const filesMap = new Map();
    for (const abs of absFiles) {
      const relPosix = relative(ROOT, abs).replace(/\\/g, '/');
      filesMap.set(relPosix, readFileSync(abs, 'utf8'));
    }

    const report = analyzeLayerGraph(filesMap);
    assert.deepEqual(report.unclassified, [], `Unclassified modules in lib/ or bin/: ${report.unclassified.join(', ')}`);
    assert.deepEqual(report.missingTargets, [], `Broken relative imports: ${report.missingTargets.join(', ')}`);
    assert.deepEqual(report.boundaryViolations, [], `Layer boundary violations:\n${report.boundaryViolations.join('\n')}`);
    assert.deepEqual(report.cycles, [], `Circular dependencies detected:\n${report.cycles.join('\n')}`);

    // Also verify fs-bundled asset directories in lib/shell.mjs (system) and lib/ui.mjs (ui) stay within their layer bounds
    const shellSrc = filesMap.get('lib/shell.mjs') || '';
    assert.match(shellSrc, /join\(dirname\(fileURLToPath\(import\.meta\.url\)\),\s*'ui',\s*'shell'\)/);
    assert.doesNotMatch(shellSrc, /controls|layout|overlays|surfaces|tab-drag|tabs/);

    const { ALL_AGY_UI_MODULES } = await import('../lib/ui.mjs');
    for (const modName of ALL_AGY_UI_MODULES) {
      assert.equal(modName === 'shell', false, 'lib/ui.mjs must not re-bundle shell runtime');
      assert.equal(
        modName === 'core' || UI_COMPONENT_DIRS.has(modName),
        true,
        `lib/ui.mjs module "${modName}" must map to core (system) or UI_COMPONENT_DIRS (ui)`
      );
    }
  });
});
