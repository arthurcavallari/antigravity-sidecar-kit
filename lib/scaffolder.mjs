/**
 * @fileoverview Scaffolds Antigravity sidecar and native plugin archetypes (`sidecar-ui`, `sidecar-mcp`, `plugin`, `plugin-sidecar`).
 */

import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { writeJsonNoBom } from './config.mjs';
import { lintPluginOrSidecar } from './manifest-validator.mjs';
import { removeLinkOrDir } from './setup.mjs';
import { buildBaseLayer, normalizeGithubOwner } from './scaffolder/base-layer.mjs';
import {
  ARCHETYPES,
  PLUGIN_COMPONENTS,
  RESOLVED_INIT_RESULTS,
  resolveProjectNames,
  toDisplayName,
} from './scaffolder/naming.mjs';
import { buildPluginLayer } from './scaffolder/plugin-layers.mjs';
import { buildPluginProject } from './cli/build-plugin.mjs';
import { compareSemver, resolveAgyExecutable, spawnAgyIsolated } from './cli/agy-bin.mjs';
import { runPackSmoke } from './cli/pack-smoke.mjs';
import {
  buildRegistryEntry,
  inferPluginTier,
  openRegistryPr,
  upsertRegistryFile,
  validateRegistryEntry,
} from './cli/registry-entry.mjs';
import {
  buildIndexHtml,
  buildSidecarGitHooks,
  buildSidecarLayer,
  buildSidecarServerMjs,
  buildStylesCss,
} from './scaffolder/sidecar-layers.mjs';

export {
  ARCHETYPES,
  PLUGIN_COMPONENTS,
  buildIndexHtml,
  buildPluginProject,
  buildRegistryEntry,
  buildSidecarGitHooks,
  buildStylesCss,
  compareSemver,
  inferPluginTier,
  openRegistryPr,
  resolveAgyExecutable,
  resolveProjectNames,
  runPackSmoke,
  spawnAgyIsolated,
  upsertRegistryFile,
  validateRegistryEntry,
};

const KIT_VERSION = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
).version;

export function sanitizeSidecarName(raw = '') {
  let clean = String(raw || '').trim().toLowerCase();
  for (const prefix of ['antigravity-sidecar-', 'antigravity-', 'agy-']) {
    if (clean.startsWith(prefix)) {
      clean = clean.slice(prefix.length);
      break;
    }
  }
  clean = clean.replace(/[^a-z0-9-_]+/g, '-');
  let start = 0;
  let end = clean.length;
  while (start < end && clean.charCodeAt(start) === 45) start++;
  while (end > start && clean.charCodeAt(end - 1) === 45) end--;
  return clean.slice(start, end);
}

export function generateHubManifest(opts = {}) {
  const id = sanitizeSidecarName(opts.id || opts.name || 'sidecar') || 'sidecar';
  const displayName = opts.title || opts.displayName || toDisplayName(id) || id;
  const description =
    opts.description || `${displayName} Auxiliary Pane sidecar for Google Antigravity.`;
  const tagline = opts.tagline || description;
  const manifest = {
    id,
    name: displayName,
    tagline,
    description,
    version: opts.version || '1.0.0',
    author: {
      name: opts.authorName || opts.author?.name || 'Sidecar Author',
      github: opts.authorGithub || opts.author?.github || 'https://github.com/example',
    },
    license: opts.license || 'MIT',
    pricing: opts.pricing || 'free',
    categories:
      Array.isArray(opts.categories) && opts.categories.length > 0 ? opts.categories : ['utilities'],
    capabilityTier: opts.capabilityTier || 'TIER_1_TELEMETRY',
    workspaceTriggers: opts.workspaceTriggers || { files: ['package.json'] },
    minAntigravityVersion: opts.minAntigravityVersion || '2.0.0',
  };
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export function buildServerMjs(id, options = {}) {
  return buildSidecarServerMjs({
    id,
    archetype: options?.archetype || 'sidecar-ui',
  });
}

const ENTRYPOINT_MAP = {
  aux_pane: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
  'aux-pane': 'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
  SIDECAR_UI_ENTRYPOINT_AUX_PANE: 'SIDECAR_UI_ENTRYPOINT_AUX_PANE',
  sidebar: 'SIDECAR_UI_ENTRYPOINT_SIDEBAR',
  SIDECAR_UI_ENTRYPOINT_SIDEBAR: 'SIDECAR_UI_ENTRYPOINT_SIDEBAR',
  full_pane: 'SIDECAR_UI_ENTRYPOINT_FULL_PANE',
  'full-pane': 'SIDECAR_UI_ENTRYPOINT_FULL_PANE',
  SIDECAR_UI_ENTRYPOINT_FULL_PANE: 'SIDECAR_UI_ENTRYPOINT_FULL_PANE',
};

export function normalizeEntrypoint(raw = 'aux_pane') {
  const key = String(raw ?? 'aux_pane').trim();
  const mapped = Object.hasOwn(ENTRYPOINT_MAP, key)
    ? ENTRYPOINT_MAP[key]
    : Object.hasOwn(ENTRYPOINT_MAP, key.toLowerCase())
      ? ENTRYPOINT_MAP[key.toLowerCase()]
      : '';
  if (!mapped) {
    throw new Error(
      `Invalid entrypoint "${raw}" (expected aux_pane, sidebar, full_pane, or SIDECAR_UI_ENTRYPOINT_*)`
    );
  }
  return mapped;
}

function tryLstat(targetPath) {
  try {
    return lstatSync(targetPath);
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
}

function writeMergedLayerFiles(baseDir, merged, { unlinkExistingLinks = false } = {}) {
  for (const [relPath, value] of merged.entries()) {
    const dest = join(baseDir, relPath);
    if (unlinkExistingLinks) {
      const st = tryLstat(dest);
      if (st && (st.isSymbolicLink() || st.isDirectory())) {
        removeLinkOrDir(dest);
      }
    }
    if (value && typeof value === 'object') {
      writeJsonNoBom(dest, value);
    } else if (relPath.endsWith('.json')) {
      writeJsonNoBom(dest, JSON.parse(String(value)));
    } else {
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, String(value).replace(/\r\n/g, '\n'), 'utf8');
      if (relPath.startsWith('.githooks/')) {
        chmodSync(dest, 0o755);
      }
    }
  }
}

function assertStrictScaffoldLint(rootDir, isPlugin) {
  const lint = lintPluginOrSidecar(rootDir, { strict: true });
  const pluginDir = join(rootDir, 'plugin');
  const pluginLint =
    isPlugin && existsSync(pluginDir)
      ? lintPluginOrSidecar(pluginDir, { strict: true })
      : { valid: true, errors: [], warnings: [] };

  if (!lint.valid || !pluginLint.valid) {
    const diagnostics = [
      ...lint.errors,
      ...lint.warnings,
      ...pluginLint.errors,
      ...pluginLint.warnings,
    ]
      .map((item) => `${item.ruleId} (${item.file}): ${item.message}`)
      .join('; ');
    throw new Error(`Scaffolded project failed strict lint: ${diagnostics}`);
  }
}

/**
 * Scaffolds a complete Antigravity sidecar or native plugin project across any of the 4 archetypes.
 */
export function scaffoldProject(rawOptions = {}) {
  const opts = rawOptions ?? {};
  const {
    name,
    archetype = 'sidecar-ui',
    targetDir,
    pkgName,
    title,
    description,
    entrypoint = 'aux_pane',
    hideTitleBar = false,
    components = ['skills', 'mcp'],
    author,
    github = '',
    ci = true,
    force = false,
  } = opts;

  if (!RESOLVED_INIT_RESULTS.has(opts)) {
    const isStandalone = archetype === 'sidecar-ui' || archetype === 'sidecar-mcp';
    if (isStandalone && opts.components !== undefined) {
      throw new Error(
        `Option "components" is not supported for archetype "${archetype}" (only "plugin" and "plugin-sidecar" accept components).`
      );
    }
    if (archetype === 'plugin') {
      if (opts.entrypoint !== undefined) {
        throw new Error(
          'Option "entrypoint" is not supported for UI-less archetype "plugin" (use "plugin-sidecar", "sidecar-ui", or "sidecar-mcp").'
        );
      }
      if (opts.hideTitleBar === true) {
        throw new Error(
          'Option "hideTitleBar" is not supported for UI-less archetype "plugin" (use "plugin-sidecar", "sidecar-ui", or "sidecar-mcp").'
        );
      }
    }
  }

  const names = resolveProjectNames({ name, archetype, pkgName });
  const isPlugin = archetype === 'plugin' || archetype === 'plugin-sidecar';
  const resolvedEntrypoint =
    archetype !== 'plugin' || entrypoint !== 'aux_pane'
      ? normalizeEntrypoint(entrypoint)
      : 'SIDECAR_UI_ENTRYPOINT_AUX_PANE';
  const githubOwner = normalizeGithubOwner(github);
  const cleanSingleLine = (val) =>
    typeof val === 'string' ? val.replace(/[\r\n]+/g, ' ').trim() : '';
  const displayName = cleanSingleLine(title) || names.displayName;
  const cleanDescription = cleanSingleLine(description) || undefined;
  const authorName = cleanSingleLine(author) || 'Sidecar Author';
  const outDir = resolve(targetDir || join(process.cwd(), names.folderName));

  const outStat = tryLstat(outDir);
  if (outStat) {
    if (outStat.isSymbolicLink()) {
      throw new Error(`Refusing to scaffold into symbolic link target directory: ${outDir}`);
    }
    if (!outStat.isDirectory()) {
      throw new Error(`Target path exists and is not a directory: ${outDir}`);
    }
  }

  const baseFiles = buildBaseLayer({
    archetype,
    ...names,
    displayName,
    description: cleanDescription,
    authorName,
    githubOwner,
    ci,
  });

  const layerFiles = isPlugin
    ? buildPluginLayer({
        archetype,
        ...names,
        displayName,
        description: cleanDescription,
        entrypoint: resolvedEntrypoint,
        hideTitleBar: Boolean(hideTitleBar),
        components,
        authorName,
        githubOwner,
        kitVersion: KIT_VERSION,
      })
    : buildSidecarLayer({
        archetype,
        ...names,
        displayName,
        description: cleanDescription,
        entrypoint: resolvedEntrypoint,
        hideTitleBar: Boolean(hideTitleBar),
        authorName,
        githubOwner,
        kitVersion: KIT_VERSION,
      });

  const merged = new Map([...baseFiles, ...layerFiles]);

  if (outStat) {
    const checkedInteriorDirs = new Set();
    for (const relPath of merged.keys()) {
      const parts = relPath.split('/').filter(Boolean);
      let cursor = outDir;
      for (let i = 0; i < parts.length - 1; i++) {
        cursor = join(cursor, parts[i]);
        if (checkedInteriorDirs.has(cursor)) continue;
        checkedInteriorDirs.add(cursor);
        const segStat = tryLstat(cursor);
        if (segStat) {
          if (segStat.isSymbolicLink()) {
            throw new Error(
              `Refusing to traverse symbolic link directory "${parts.slice(0, i + 1).join('/')}" inside ${outDir}`
            );
          }
          if (!segStat.isDirectory()) {
            throw new Error(
              `Interior path "${parts.slice(0, i + 1).join('/')}" inside ${outDir} is not a directory`
            );
          }
        }
      }
    }

    if (!force) {
      if (tryLstat(join(outDir, 'package.json'))) {
        throw new Error(`Target directory already contains a package.json: ${outDir}`);
      }
      for (const sentinel of ['sidecar.json', 'hub-manifest.json', 'plugin/plugin.json', ...merged.keys()]) {
        if (tryLstat(join(outDir, sentinel))) {
          throw new Error(
            `Target file "${sentinel}" already exists in ${outDir} (pass --force to overwrite).`
          );
        }
      }
    }
  }

  const stageDir = mkdtempSync(join(tmpdir(), 'agy-scaffold-stage-'));
  try {
    writeMergedLayerFiles(stageDir, merged);
    assertStrictScaffoldLint(stageDir, isPlugin);
  } finally {
    removeLinkOrDir(stageDir);
  }

  if (force && outStat) {
    const staleCandidates = [
      'sidecar.json',
      'hub-manifest.json',
      'setup.mjs',
      'launch.mjs',
      'server.mjs',
      'mcp.mjs',
      'ui',
      'plugin',
      'lib/shared.mjs',
    ];
    for (const staleRel of staleCandidates) {
      const keptByMerged =
        merged.has(staleRel) || [...merged.keys()].some((k) => k.startsWith(`${staleRel}/`));
      if (keptByMerged) continue;
      const segments = staleRel.split('/').filter(Boolean);
      let safeParents = true;
      let parentCursor = outDir;
      for (let i = 0; i < segments.length - 1; i++) {
        parentCursor = join(parentCursor, segments[i]);
        const parentStat = tryLstat(parentCursor);
        if (!parentStat || parentStat.isSymbolicLink() || !parentStat.isDirectory()) {
          safeParents = false;
          break;
        }
      }
      if (safeParents && tryLstat(join(outDir, staleRel))) {
        removeLinkOrDir(join(outDir, staleRel));
      }
    }
    if (!merged.has('lib/shared.mjs')) {
      const libDir = join(outDir, 'lib');
      const libStat = tryLstat(libDir);
      if (libStat && !libStat.isSymbolicLink() && libStat.isDirectory() && readdirSync(libDir).length === 0) {
        removeLinkOrDir(libDir);
      }
    }
  }

  writeMergedLayerFiles(outDir, merged, { unlinkExistingLinks: Boolean(force) });
  assertStrictScaffoldLint(outDir, isPlugin);

  return {
    id: names.id,
    archetype,
    pkgName: names.pkgName,
    pluginName: names.pluginName,
    displayName,
    outDir,
  };
}

export function scaffoldSidecarProject(opts = {}) {
  return scaffoldProject({
    ...opts,
    archetype: opts?.archetype || 'sidecar-ui',
  });
}
