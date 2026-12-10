import { execFileSync } from 'node:child_process';
import {
  chmodSync, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync,
  realpathSync, rmdirSync, symlinkSync, unlinkSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CONFIG_JSON_PATH, GLOBAL_SIDECARS_DIR, HANGAR_PACKAGES_DIR,
  readJsonSafe, updateAgySidecarConfig,
} from './config.mjs';
import { callLsRpc, getLsConfig, killSidecarProcessByPortOrPid } from './rpc.mjs';

const __dirname = realpathSync(dirname(fileURLToPath(import.meta.url)));
export const KIT_ROOT = resolve(__dirname, '..');

// Deletes a tree without rmSync. On Windows, the Node 24 that Antigravity runs
// sidecars on has two rmSync bugs: it follows directory junctions inside the tree
// and deletes the files behind them, and it can't delete read-only files, which a
// git clone's pack files are. So this walks the tree itself, unlinks links
// without entering them, and makes a read-only file writable before deleting it.
function removeTree(targetPath) {
  let stat;
  try {
    stat = lstatSync(targetPath);
  } catch (err) {
    if (err.code === 'ENOENT') return;
    throw err;
  }
  if (stat.isDirectory()) {
    for (const name of readdirSync(targetPath)) removeTree(join(targetPath, name));
    rmdirSync(targetPath);
    return;
  }
  try {
    unlinkSync(targetPath);
  } catch (err) {
    if (err.code !== 'EPERM' || stat.isSymbolicLink()) throw err;
    chmodSync(targetPath, 0o666);
    unlinkSync(targetPath);
  }
}

export function removeLinkOrDir(targetPath) {
  let stat;
  try {
    stat = lstatSync(targetPath);
  } catch {
    return false;
  }
  try {
    if (stat.isSymbolicLink()) unlinkSync(targetPath);
    else removeTree(targetPath);
  } catch {
    removeTree(targetPath);
  }
  return true;
}

export function isRealDirectory(targetPath) {
  try {
    const stat = lstatSync(targetPath);
    return stat.isDirectory() && !stat.isSymbolicLink();
  } catch {
    return false;
  }
}

function assertNotInPlaceCheckout(linkPath, sourceRealPath, force) {
  if (force || !isRealDirectory(linkPath) || realpathSync(linkPath) === sourceRealPath) return;
  const err = new Error(`Refusing to replace ${linkPath}: it is a real directory (an in-place checkout?), not a link. Run setup from inside that directory, move it away, or re-run with --force to replace it.`);
  err.code = 'EINPLACECHECKOUT';
  throw err;
}

export function createSidecarLink(sourceDir, linkPath, { force = false } = {}) {
  mkdirSync(resolve(linkPath, '..'), { recursive: true });
  const resolvedSource = realpathSync(resolve(sourceDir));
  let alreadyLinked = false;
  if (existsSync(linkPath)) {
    try {
      alreadyLinked = realpathSync(linkPath) === resolvedSource;
    } catch {
      alreadyLinked = false;
    }
  }
  if (!alreadyLinked) {
    assertNotInPlaceCheckout(linkPath, resolvedSource, force);
    removeLinkOrDir(linkPath);
    symlinkSync(resolvedSource, linkPath, process.platform === 'win32' ? 'junction' : 'dir');
  }
  return resolvedSource;
}

function pathFromRoot(root, src) {
  let rel = relative(root, src);
  if (rel.startsWith('..') || isAbsolute(rel)) {
    try {
      rel = relative(realpathSync.native(root), realpathSync.native(src));
    } catch {
      // keep first relative path
    }
  }
  rel = rel.replace(/\\/g, '/');
  return rel ? `/${rel}` : '';
}

const KIT_SHIPPED_ALLOWLIST = Object.freeze([
  'package.json',
  'bin',
  'lib',
  'README.md',
  'LICENSE',
]);

function copyContainedKitEntry(realKitRoot, srcPath, destPath) {
  const st = lstatSync(srcPath);
  if (st.isSymbolicLink()) {
    throw new Error(`Refusing to bundle symbolic link inside antigravity-sidecar-kit: ${srcPath}`);
  }
  const realSrc = realpathSync.native(srcPath);
  const rel = relative(realKitRoot, realSrc);
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`Kit entry escapes antigravity-sidecar-kit root (${realKitRoot}): ${srcPath}`);
  }
  if (st.isDirectory()) {
    mkdirSync(destPath, { recursive: true });
    for (const child of readdirSync(srcPath)) {
      copyContainedKitEntry(realKitRoot, join(srcPath, child), join(destPath, child));
    }
  } else if (st.isFile()) {
    mkdirSync(dirname(destPath), { recursive: true });
    copyFileSync(srcPath, destPath);
  }
}

export function bundleSidecarKit(targetDir, kitRoot = KIT_ROOT) {
  if (!targetDir || !kitRoot) return false;
  let realKitRoot;
  try {
    realKitRoot = realpathSync.native(resolve(kitRoot));
  } catch {
    return false;
  }
  const kitPkg = readJsonSafe(join(realKitRoot, 'package.json'), null);
  if (!kitPkg || kitPkg.name !== 'antigravity-sidecar-kit') return false;

  const targetKitDir = join(targetDir, 'node_modules', 'antigravity-sidecar-kit');
  mkdirSync(join(targetDir, 'node_modules'), { recursive: true });
  removeLinkOrDir(targetKitDir);
  mkdirSync(targetKitDir, { recursive: true });

  for (const relEntry of KIT_SHIPPED_ALLOWLIST) {
    const srcEntry = join(realKitRoot, relEntry);
    try {
      lstatSync(srcEntry);
    } catch (err) {
      if (err?.code === 'ENOENT') continue;
      throw err;
    }
    copyContainedKitEntry(realKitRoot, srcEntry, join(targetKitDir, relEntry));
  }
  return true;
}

function resolveRealTargetPath(targetPath) {
  const abs = resolve(targetPath);
  const tail = [];
  let cur = abs;
  while (!existsSync(cur)) {
    const parent = dirname(cur);
    if (parent === cur) break;
    tail.unshift(relative(parent, cur));
    cur = parent;
  }
  const realBase = existsSync(cur) ? realpathSync(cur) : cur;
  return tail.length > 0 ? join(realBase, ...tail) : realBase;
}

export function resolvePermanentLinkSource(
  repoRoot,
  { sidecarId = '', version = '', packagesDir = HANGAR_PACKAGES_DIR, kitRoot = KIT_ROOT, copy = false } = {}
) {
  const resolvedRoot = realpathSync(resolve(repoRoot));
  if (!copy && !/[\\/]_npx[\\/]|[\\/]node_modules[\\/]/i.test(resolvedRoot)) return resolvedRoot;
  const pkgJson = readJsonSafe(join(resolvedRoot, 'package.json'), {});
  const droppedDeps = Object.keys(pkgJson.dependencies || {}).filter((dep) => dep !== 'antigravity-sidecar-kit');
  if (droppedDeps.length > 0) {
    console.warn(`[antigravity-sidecar-kit] Warning: the permanent copy only bundles antigravity-sidecar-kit; these dependencies will be missing at runtime: ${droppedDeps.join(', ')}`);
  }
  const cleanVer = String(version || pkgJson.version || '1.0.0').replace(/[^a-z0-9._-]+/gi, '') || '1.0.0';
  const rawPkgName = String(pkgJson.name || 'sidecar').trim();
  const unscopedPkg =
    rawPkgName.startsWith('@') && rawPkgName.includes('/')
      ? rawPkgName.slice(rawPkgName.indexOf('/') + 1)
      : rawPkgName;
  const id = String(
    sidecarId || unscopedPkg.replace(/^antigravity-sidecar-|^antigravity-|^agy-/i, '')
  ).trim();
  if (!id || id.includes('..') || !/^[a-z0-9][a-z0-9._-]*$/i.test(id)) {
    throw new Error(`Invalid sidecarId "${id}": expected a flat slug without path separators.`);
  }
  const destDir = join(packagesDir, `${id}@${cleanVer}`);
  const realPackagesDir = resolveRealTargetPath(packagesDir);
  const realDestDir = join(realPackagesDir, `${id}@${cleanVer}`);
  const relDest = relative(realPackagesDir, realDestDir);
  if (!relDest || relDest.startsWith('..') || isAbsolute(relDest)) {
    throw new Error(`Snapshot destination escapes packagesDir: ${destDir}`);
  }
  if (realDestDir === resolvedRoot) return resolvedRoot;
  const relPackages = relative(resolvedRoot, realPackagesDir);
  if (!relPackages || (!relPackages.startsWith('..') && !isAbsolute(relPackages))) {
    throw new Error(`packagesDir must not be inside repoRoot when copying a snapshot: ${packagesDir}`);
  }
  const nestedKitPath = join(resolvedRoot, 'node_modules', 'antigravity-sidecar-kit');
  const nestedKitIsLink = (() => {
    try {
      return lstatSync(nestedKitPath).isSymbolicLink();
    } catch {
      return false;
    }
  })();
  mkdirSync(packagesDir, { recursive: true });
  removeTree(destDir);
  cpSync(resolvedRoot, destDir, {
    recursive: true,
    filter: (src) => {
      const rel = pathFromRoot(resolvedRoot, src);
      if (!rel) return true;
      if (/^\/(\.git|\.superpowers|\.idea|\.vscode|node_modules)(\/|$)/.test(rel)) return false;
      return true;
    },
  });
  const kitSource =
    !nestedKitIsLink && existsSync(join(nestedKitPath, 'package.json')) ? nestedKitPath : kitRoot;
  bundleSidecarKit(destDir, kitSource);
  return realpathSync(destDir);
}

async function notifyManageSidecar(sidecarId, action, rpcOptions = {}) {
  const opts = { ...rpcOptions, sidecarId };
  const { lsAddress, csrfToken } = getLsConfig(opts);
  if (!lsAddress || !csrfToken) {
    return { notified: false, reason: `linked & enabled in config.json — select ${sidecarId} in the Antigravity Auxiliary Pane` };
  }
  try {
    return { notified: true, body: await callLsRpc('ManageSidecar', { action, sidecarId }, opts) };
  } catch (err) {
    if (action === 'SIDECAR_ACTION_ENABLE' && /project name already exists/i.test(String(err?.message || err))) {
      const restartBody = await callLsRpc('ManageSidecar', { action: 'SIDECAR_ACTION_RESTART', sidecarId }, opts).catch(() => null);
      const listBody = !restartBody ? await callLsRpc('GetSidecars', {}, opts).catch(() => null) : null;
      return { notified: true, alreadyRegistered: true, body: restartBody || listBody || { ok: true } };
    }
    throw err;
  }
}

export function configureRepoGitHooks(repoRoot, { execFn = execFileSync } = {}) {
  if (!repoRoot || typeof repoRoot !== 'string') return false;
  let resolvedRoot;
  try {
    resolvedRoot = realpathSync(resolve(repoRoot));
  } catch {
    resolvedRoot = resolve(repoRoot);
  }
  if (!existsSync(join(resolvedRoot, '.git')) || !existsSync(join(resolvedRoot, '.githooks'))) {
    return false;
  }
  const cleanGitEnv = { ...process.env };
  for (const k of [
    'GIT_DIR',
    'GIT_WORK_TREE',
    'GIT_INDEX_FILE',
    'GIT_COMMON_DIR',
    'GIT_OBJECT_DIRECTORY',
    'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  ]) {
    delete cleanGitEnv[k];
  }
  try {
    execFn('git', ['config', 'core.hooksPath', '.githooks'], {
      cwd: resolvedRoot,
      env: cleanGitEnv,
      stdio: 'pipe',
    });
    return true;
  } catch {
    return false;
  }
}

export async function runSidecarSetup({
  sidecarId, repoRoot, version = '', copy = false, requiredFiles = ['sidecar.json', 'server.mjs'], testFiles = [],
  onBeforeSetup, onBeforeLink, onUninstall, args = process.argv.slice(2), globalSidecarsDir = GLOBAL_SIDECARS_DIR,
  configJsonPath = CONFIG_JSON_PATH, packagesDir = HANGAR_PACKAGES_DIR, rpcOptions = {}, execFn = execFileSync, restartDelayMs = 350,
} = {}) {
  if (!sidecarId) throw new Error('sidecarId is required');
  if (!repoRoot) throw new Error('repoRoot is required');
  if (Number.parseInt(process.versions.node.split('.')[0], 10) < 20) {
    throw new Error(`Node.js >= 20.0.0 is required (current: ${process.version}). Switch Node versions (e.g. "nvm use 22") and try again.`);
  }
  const argList = Array.isArray(args) ? args : [];
  const [resolvedRepoRoot, junctionPath, cliArgs] = [realpathSync(resolve(repoRoot)), join(globalSidecarsDir, sidecarId), new Set(argList)];
  const [isUninstall, skipTests, force] = [cliArgs.has('--uninstall'), cliArgs.has('--skip-tests'), cliArgs.has('--force')];
  let useCopy = Boolean(copy);
  for (const arg of argList) {
    if (arg === '--copy') useCopy = true;
    else if (arg === '--link') useCopy = false;
  }
  const safeRpcOptions = rpcOptions && typeof rpcOptions === 'object' ? rpcOptions : {};
  const hasExplicitDataRoot = Boolean(safeRpcOptions.sidecarDataRoot);
  const isSandboxed =
    resolve(globalSidecarsDir) !== resolve(GLOBAL_SIDECARS_DIR) ||
    resolve(configJsonPath) !== resolve(CONFIG_JSON_PATH);
  const isolateAmbientLs =
    isSandboxed &&
    safeRpcOptions.lsAddress === undefined &&
    safeRpcOptions.csrfToken === undefined &&
    safeRpcOptions.env === undefined;
  const effectiveRpcOptions = isSandboxed
    ? {
        ...safeRpcOptions,
        ...(!hasExplicitDataRoot
          ? { sidecarDataRoot: join(dirname(resolve(configJsonPath)), '_sidecar_data') }
          : {}),
        ...(isolateAmbientLs ? { lsAddress: '', csrfToken: '' } : {}),
      }
    : safeRpcOptions;
  console.log(`[${sidecarId}] Repository root: ${resolvedRepoRoot}`);
  if (isUninstall) {
    if (isRealDirectory(junctionPath) && realpathSync(junctionPath) === resolvedRepoRoot) {
      console.log(`[${sidecarId}] Preserving in-place repository directory at ${junctionPath}.`);
    } else if (isRealDirectory(junctionPath) && !force) {
      console.log(`[${sidecarId}] Not removing ${junctionPath}: it is a real directory, not a link (re-run with --force to delete it).`);
    } else {
      removeLinkOrDir(junctionPath);
    }
    for (const entry of existsSync(packagesDir) ? readdirSync(packagesDir) : []) {
      if (!entry.startsWith(`${sidecarId}@`)) continue;
      const entryPath = join(packagesDir, entry);
      try { if (realpathSync(entryPath) === resolvedRepoRoot) continue; } catch { /* dangling */ }
      removeLinkOrDir(entryPath);
    }
    if (typeof onUninstall === 'function') await onUninstall({ sidecarId, repoRoot: resolvedRepoRoot, configJsonPath, globalSidecarsDir, removeLinkOrDir });
    updateAgySidecarConfig(sidecarId, false, configJsonPath, { createIfMissing: false });
    await notifyManageSidecar(sidecarId, 'SIDECAR_ACTION_DISABLE', effectiveRpcOptions).catch(() => {});
    console.log(`[${sidecarId}] Uninstalled cleanly.`);
    return { uninstalled: true, sidecarId };
  }
  for (const rel of requiredFiles) {
    const full = isAbsolute(rel) ? rel : join(resolvedRepoRoot, rel);
    if (!existsSync(full)) throw new Error(`Missing required file: ${full}`);
  }
  assertNotInPlaceCheckout(junctionPath, resolvedRepoRoot, force);
  if (typeof onBeforeSetup === 'function') await onBeforeSetup({ sidecarId, repoRoot: resolvedRepoRoot, configJsonPath, globalSidecarsDir, removeLinkOrDir });
  if (!skipTests && Array.isArray(testFiles) && testFiles.length > 0) {
    console.log(`[${sidecarId}] Running unit tests...`);
    execFn(process.execPath, ['--test', ...testFiles.map((f) => (isAbsolute(f) ? f : join(resolvedRepoRoot, f)))], { cwd: resolvedRepoRoot, stdio: 'inherit' });
  }
  const targetSourceDir = resolvePermanentLinkSource(resolvedRepoRoot, { sidecarId, version, packagesDir, copy: useCopy });
  const installMode = targetSourceDir !== resolvedRepoRoot ? 'copy' : 'link';
  if (!isSandboxed && installMode === 'link') {
    configureRepoGitHooks(resolvedRepoRoot, { execFn });
  }
  if (typeof onBeforeLink === 'function') {
    await onBeforeLink({
      sidecarId,
      repoRoot: resolvedRepoRoot,
      targetSourceDir,
      installMode,
      configJsonPath,
      globalSidecarsDir,
    });
  }
  createSidecarLink(targetSourceDir, junctionPath, { force });
  console.log(`[${sidecarId}] Linked ${junctionPath} -> ${realpathSync(junctionPath)}`);
  updateAgySidecarConfig(sidecarId, true, configJsonPath, { createIfMissing: true });
  let rpcRes = await notifyManageSidecar(sidecarId, 'SIDECAR_ACTION_RESTART', effectiveRpcOptions).catch((err) => ({ notified: false, reason: err.message }));
  if (!rpcRes.notified) {
    if (restartDelayMs > 0) await new Promise((r) => setTimeout(r, restartDelayMs));
    rpcRes = await notifyManageSidecar(sidecarId, 'SIDECAR_ACTION_ENABLE', effectiveRpcOptions).catch((err) => ({ notified: false, reason: err.message }));
  }
  if (!rpcRes.notified && (!isSandboxed || hasExplicitDataRoot)) {
    const killed = killSidecarProcessByPortOrPid(sidecarId, { execFn, ...effectiveRpcOptions });
    if (killed.restarted) rpcRes = { notified: true, viaProcessRestart: killed.method };
  }
  console.log(rpcRes.notified ? `[${sidecarId}] Enabled and restarted (${rpcRes.viaProcessRestart || 'Language Server RPC'}).` : `[${sidecarId}] Setup complete (${rpcRes.reason || 'ready'}).`);
  return { uninstalled: false, sidecarId, linkedTo: targetSourceDir, installMode, rpcRes };
}
