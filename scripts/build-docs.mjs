#!/usr/bin/env node
/**
 * @fileoverview Pure-Node static documentation builder for antigravity-sidecar-kit.
 */

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGY_CLIENT_JS, AGY_SHELL_CSS } from '../lib/shell.mjs';
import { BUILT_IN_THEMES, resolveHostTheme } from '../lib/theme.mjs';
import { AGY_UI_CSS, AGY_UI_JS } from '../lib/ui.mjs';
import { buildDocsDemosJs } from '../site/demos/index.mjs';
import { NAV_SECTIONS, PAGES } from '../site/registry.mjs';
import { renderLlmsFiles } from '../site/render-llms.mjs';
import { renderPageHtml } from '../site/render-page.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITE_ASSETS_DIR = join(REPO_ROOT, 'site', 'assets');
const DEFAULT_OUT_DIR = join(REPO_ROOT, 'dist', 'docs');
const DEFAULT_SITE_URL = 'https://arthurcavallari.github.io/antigravity-sidecar-kit';

const normCmp = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);

function assertSafeOutDir(outDir) {
  const outCmp = normCmp(outDir);
  const repoCmp = normCmp(REPO_ROOT);
  const distCmp = normCmp(join(REPO_ROOT, 'dist'));
  const homeCmp = normCmp(resolve(homedir()));
  if (
    dirname(outDir) === outDir ||
    outCmp === homeCmp ||
    outCmp === repoCmp ||
    repoCmp.startsWith(outCmp + sep) ||
    existsSync(join(outDir, '.git')) ||
    existsSync(join(outDir, 'package.json')) ||
    (outCmp.startsWith(repoCmp + sep) && outCmp !== distCmp && !outCmp.startsWith(distCmp + sep))
  ) {
    throw new Error(`Refusing to wipe unsafe docs outDir: ${outDir}`);
  }
}

export function parseBuildDocsArgs(cliArgs = []) {
  const devReload = cliArgs.includes('--dev');
  const outIdx = cliArgs.indexOf('--out');
  let outDir;
  if (outIdx >= 0) {
    const val = cliArgs[outIdx + 1];
    if (!val || !val.trim() || val.startsWith('-')) {
      throw new Error('Missing valid directory path after --out');
    }
    outDir = val;
  }
  return { outDir, devReload };
}

function buildThemesMatrix() {
  const matrix = {};
  for (const mode of ['dark', 'light']) {
    const presets = Object.keys(BUILT_IN_THEMES[mode] || {});
    for (const preset of presets) {
      for (const [contrastLabel, contrastNum] of [
        ['normal', 1],
        ['high', 2],
      ]) {
        const resolved = resolveHostTheme({
          themeMode: mode,
          preset,
          contrast: contrastNum,
        });
        matrix[`${mode}::${preset}::${contrastLabel}`] = {
          mode,
          preset,
          contrast: contrastLabel,
          cssVariables: resolved.cssVariables,
        };
      }
    }
  }
  return matrix;
}

function routeToFilePath(outDir, route = '/') {
  if (!route || route === '/') {
    return join(outDir, 'index.html');
  }
  const segments = String(route).replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  return join(outDir, ...segments, 'index.html');
}

export function buildDocsSite(options = {}) {
  const outDir = resolve(options.outDir || DEFAULT_OUT_DIR);
  assertSafeOutDir(outDir);
  const pages = options.pages || PAGES;
  const siteUrl = options.siteUrl || DEFAULT_SITE_URL;
  const devReload = Boolean(options.devReload);
  const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'));

  rmSync(outDir, { recursive: true, force: true });
  const assetsDir = join(outDir, 'assets');
  mkdirSync(assetsDir, { recursive: true });

  const themesMatrix = buildThemesMatrix();
  const themesJs = `window.AGY_DOCS_THEMES = ${JSON.stringify(themesMatrix)};\n`;

  const docsCss = ['docs-shell.css', 'docs-content.css', 'docs-demos.css']
    .map((f) => readFileSync(join(SITE_ASSETS_DIR, f), 'utf8'))
    .join('\n');
  const docsClientJs = ['docs-client.js', 'docs-search.js']
    .map((f) => readFileSync(join(SITE_ASSETS_DIR, f), 'utf8'))
    .join('\n');

  writeFileSync(join(assetsDir, 'shell.css'), AGY_SHELL_CSS, 'utf8');
  writeFileSync(join(assetsDir, 'shell.js'), AGY_CLIENT_JS, 'utf8');
  writeFileSync(join(assetsDir, 'ui.css'), AGY_UI_CSS, 'utf8');
  writeFileSync(join(assetsDir, 'ui.js'), AGY_UI_JS, 'utf8');
  writeFileSync(join(assetsDir, 'themes.js'), themesJs, 'utf8');
  writeFileSync(join(assetsDir, 'demos.js'), buildDocsDemosJs(), 'utf8');
  writeFileSync(join(assetsDir, 'docs.css'), docsCss, 'utf8');
  writeFileSync(join(assetsDir, 'docs-client.js'), docsClientJs, 'utf8');
  writeFileSync(join(outDir, '.nojekyll'), '', 'utf8');

  const allSearchEntries = [];
  for (const page of pages) {
    const { html, searchEntries } = renderPageHtml(page, {
      pages,
      navSections: NAV_SECTIONS,
      version: pkg.version,
      devReload,
    });
    const outPath = routeToFilePath(outDir, page.route);
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, html, 'utf8');
    allSearchEntries.push(...searchEntries);
  }

  writeFileSync(join(assetsDir, 'search-index.json'), JSON.stringify(allSearchEntries, null, 2), 'utf8');

  const { llmsTxt, llmsFullTxt } = renderLlmsFiles(pages, siteUrl);
  writeFileSync(join(outDir, 'llms.txt'), llmsTxt, 'utf8');
  writeFileSync(join(outDir, 'llms-full.txt'), llmsFullTxt, 'utf8');

  return {
    outDir,
    pagesBuilt: pages.length,
    themesCount: Object.keys(themesMatrix).length,
  };
}

const isCliEntry = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCliEntry) {
  const { outDir, devReload } = parseBuildDocsArgs(process.argv.slice(2));
  const res = buildDocsSite({ outDir, devReload });
  console.log(`[docs:build] Built ${res.pagesBuilt} pages and ${res.themesCount} theme states -> ${res.outDir}`);
}
