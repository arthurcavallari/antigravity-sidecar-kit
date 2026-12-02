#!/usr/bin/env node
/**
 * @fileoverview Local HTTP preview server with SSE live-reload for the static docs site.
 */

import { execFile } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync, watch } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDocsSite } from './build-docs.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_OUT_DIR = join(REPO_ROOT, 'dist', 'docs');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const normCmp = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);

function isInsideRoot(canonicalRoot, targetPath) {
  const r = normCmp(canonicalRoot);
  const t = normCmp(targetPath);
  return t === r || t.startsWith(r + sep);
}

function indexSafeAssets(canonicalRoot) {
  const files = new Map();
  const dirs = new Map([['', '/']]);
  const walk = (absDir, relPrefix) => {
    for (const entry of readdirSync(absDir, { withFileTypes: true })) {
      const fullPath = join(absDir, entry.name);
      const relKey = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      let realTarget;
      try {
        realTarget = realpathSync(fullPath);
      } catch {
        continue;
      }
      if (!isInsideRoot(canonicalRoot, realTarget)) continue;
      if (entry.isDirectory()) {
        dirs.set(relKey, `/${relKey}/`);
        walk(realTarget, relKey);
      } else if (entry.isFile()) {
        files.set(relKey, realTarget);
      }
    }
  };
  walk(canonicalRoot, '');
  return { files, dirs };
}

function resolveSafeAssetPath(assetIndex, rawUrlPath) {
  const [noHash] = rawUrlPath.split('#');
  const qIdx = noHash.indexOf('?');
  const rawPathname = qIdx >= 0 ? noHash.slice(0, qIdx) : noHash;
  let decoded;
  try {
    decoded = decodeURIComponent(rawPathname);
  } catch {
    return { status: 400 };
  }
  if (decoded.includes('\0') || decoded.includes('\\')) {
    return { status: 403 };
  }
  const parts = decoded.split('/').filter(Boolean);
  if (parts.some((seg) => seg === '.' || seg === '..')) {
    return { status: 403 };
  }
  const relKey = parts.join('/');
  const dirSlashPath = assetIndex.dirs.get(relKey);
  if (dirSlashPath !== undefined) {
    if (!rawPathname.endsWith('/')) {
      return { status: 302, location: dirSlashPath };
    }
    const idxFile = assetIndex.files.get(relKey ? `${relKey}/index.html` : 'index.html');
    return idxFile ? { status: 200, filePath: idxFile } : { status: 404 };
  }
  const hitFile = assetIndex.files.get(relKey);
  return hitFile ? { status: 200, filePath: hitFile } : { status: 404 };
}

function listenWithFallback(server, requestedPort) {
  return new Promise((resolveListen, rejectListen) => {
    const tryPort = (p, retriesLeft) => {
      const onError = (err) => {
        server.removeListener('listening', onListening);
        if (err.code === 'EADDRINUSE' && p !== 0 && retriesLeft > 0) {
          tryPort(p + 1, retriesLeft - 1);
          return;
        }
        rejectListen(err);
      };
      const onListening = () => {
        server.removeListener('error', onError);
        const addr = server.address();
        resolveListen(typeof addr === 'object' && addr ? addr.port : p);
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(p, '127.0.0.1');
    };
    tryPort(requestedPort, 10);
  });
}

function normalizeBasePath(raw = '') {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed === '/') return '';
  return `/${trimmed.replace(/^\/+|\/+$/g, '')}`;
}

function parseDevDocsArgs(argv = []) {
  let basePath = '';
  let port;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--base-path' && argv[i + 1]) {
      basePath = argv[++i];
    } else if (argv[i] === '--port' && argv[i + 1]) {
      port = Number(argv[++i]);
    }
  }
  return { basePath: normalizeBasePath(basePath), port };
}

export async function startDocsDevServer(options = {}) {
  const outDir = resolve(options.outDir || DEFAULT_OUT_DIR);
  const requestedPort = options.port ?? Number(process.env.PORT || 4173);
  const enableWatch = options.watch !== false;
  const basePath = normalizeBasePath(options.basePath || '');

  if (!existsSync(join(outDir, 'index.html'))) {
    buildDocsSite({ outDir, devReload: true });
  }
  const canonicalRoot = realpathSync(outDir);
  let assetIndex = indexSafeAssets(canonicalRoot);
  const sseClients = new Set();
  const watchers = [];
  let rebuildTimer = null;

  const server = createServer((req, res) => {
    const urlStr = req.url || '/';
    if (
      urlStr.startsWith('/__docs_events') ||
      (basePath && urlStr.startsWith(`${basePath}/__docs_events`))
    ) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(': connected\n\n');
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }

    let scopedUrl = urlStr;
    if (basePath) {
      const qIdx = urlStr.indexOf('?');
      const pathname = qIdx >= 0 ? urlStr.slice(0, qIdx) : urlStr;
      if (pathname === '/' || pathname === basePath) {
        res.writeHead(302, { Location: `${basePath}/` });
        res.end();
        return;
      }
      if (!pathname.startsWith(`${basePath}/`)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found (outside basePath)');
        return;
      }
      scopedUrl = pathname.slice(basePath.length);
    }

    const resolved = resolveSafeAssetPath(assetIndex, scopedUrl);
    if (resolved.status === 302) {
      res.writeHead(302, { Location: `${basePath}${resolved.location}` });
      res.end();
      return;
    }
    if (resolved.status !== 200) {
      res.writeHead(resolved.status, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(resolved.status === 403 ? 'Forbidden' : 'Not Found');
      return;
    }

    const mime = MIME_TYPES[extname(resolved.filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' });
    res.end(readFileSync(resolved.filePath));
  });

  if (enableWatch) {
    let isBuilding = false;
    let pendingRebuild = false;
    const runBuild = () => {
      if (isBuilding) {
        pendingRebuild = true;
        return;
      }
      isBuilding = true;
      execFile(process.execPath, [join(REPO_ROOT, 'scripts', 'build-docs.mjs'), '--dev', '--out', outDir], (err, _stdout, stderr) => {
        isBuilding = false;
        if (err) {
          console.error(`[docs:dev] Rebuild failed:\n${stderr || err.message}`);
        } else {
          assetIndex = indexSafeAssets(canonicalRoot);
          for (const client of sseClients) {
            client.write('event: reload\ndata: {}\n\n');
          }
        }
        if (pendingRebuild) {
          pendingRebuild = false;
          runBuild();
        }
      });
    };
    const triggerRebuild = () => {
      if (rebuildTimer) clearTimeout(rebuildTimer);
      rebuildTimer = setTimeout(runBuild, 100);
    };
    for (const dir of [join(REPO_ROOT, 'site'), join(REPO_ROOT, 'lib')]) {
      if (existsSync(dir)) {
        try {
          watchers.push(watch(dir, { recursive: true }, triggerRebuild));
        } catch {}
      }
    }
  }

  const boundPort = await listenWithFallback(server, requestedPort);
  const url = `http://127.0.0.1:${boundPort}${basePath}/`;

  return {
    server,
    port: boundPort,
    basePath,
    url,
    close: () =>
      new Promise((resolveClose) => {
        if (rebuildTimer) clearTimeout(rebuildTimer);
        for (const w of watchers) w.close();
        for (const c of sseClients) c.end();
        sseClients.clear();
        server.close(() => resolveClose());
      }),
  };
}

const isCliEntry = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCliEntry) {
  const cliOpts = parseDevDocsArgs(process.argv.slice(2));
  buildDocsSite({ outDir: DEFAULT_OUT_DIR, devReload: true });
  const srv = await startDocsDevServer({ outDir: DEFAULT_OUT_DIR, watch: true, ...cliOpts });
  console.log(`[docs] Serving live docs at ${srv.url}`);
}
