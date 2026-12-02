#!/usr/bin/env node
/**
 * @fileoverview Pure-Node static documentation builder for antigravity-sidecar-kit.
 */

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGY_CLIENT_JS, AGY_SHELL_CSS } from '../lib/shell.mjs';
import { BUILT_IN_THEMES, computeRelativeLuminance, parseCssColor, resolveHostTheme } from '../lib/theme.mjs';
import { AGY_UI_CSS, AGY_UI_JS } from '../lib/ui.mjs';
import { buildDocsDemosJs } from '../site/demos/index.mjs';
import { NAV_SECTIONS, PAGES } from '../site/registry.mjs';
import { renderLlmsFiles, renderPageMarkdown } from '../site/render-llms.mjs';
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

function lumRatio(l1, l2) {
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function resolveDocsContrastMix(fg, bg, minRatio, startPct, fallbackHex) {
  const bgRgb = parseCssColor(bg);
  if (!bgRgb) return `color-mix(in srgb, ${fg} ${startPct}%, ${bg})`;
  const bgLum = computeRelativeLuminance(bgRgb);
  for (const [hex, rgb] of [
    [fg, parseCssColor(fg)],
    [fallbackHex, parseCssColor(fallbackHex)],
  ]) {
    if (!rgb) continue;
    for (let pct = startPct; pct <= 100; pct += 2) {
      const w = pct / 100;
      const mixed = rgb.map((c, i) => Math.round(c * w + bgRgb[i] * (1 - w)));
      if (lumRatio(computeRelativeLuminance(mixed), bgLum) >= minRatio) {
        return pct === 100 ? hex : `color-mix(in srgb, ${hex} ${pct}%, ${bg})`;
      }
    }
  }
  return fallbackHex;
}

function computeDocsWcagVars(cv, mode, isHigh) {
  const isLight = mode === 'light';
  const bg = cv['--background'] || (isLight ? '#FFFFFF' : '#070708');
  const fg = cv['--foreground'] || (isLight ? '#0A0A0C' : '#FFFFFF');
  const pri = cv['--primary'] || '#2F71E3';
  const bgRgb = parseCssColor(bg);
  const fgRgb = parseCssColor(fg);
  const priRgb = parseCssColor(pri);
  const bgLum = bgRgb ? computeRelativeLuminance(bgRgb) : isLight ? 1 : 0;
  const fgLum = fgRgb ? computeRelativeLuminance(fgRgb) : isLight ? 0 : 1;
  const priLum = priRgb ? computeRelativeLuminance(priRgb) : 0.2;
  const darkerHex = fgLum < bgLum ? fg : bg;
  const darkerLum = Math.min(fgLum, bgLum);
  const whiteRatio = lumRatio(1, priLum);
  const darkRatio = lumRatio(priLum, darkerLum);
  const blackRatio = lumRatio(priLum, 0);
  const docsSkipFg =
    whiteRatio >= 4.5 && whiteRatio >= darkRatio
      ? '#ffffff'
      : darkRatio >= 4.5
        ? darkerHex
        : blackRatio >= whiteRatio
          ? '#000000'
          : '#ffffff';

  let docsBorder = cv['--border'];
  if (isHigh && bgRgb) {
    const baseRgb = isLight ? [0, 0, 0] : [255, 255, 255];
    let chosen = isLight ? 0.42 : 0.36;
    for (let a = chosen; a <= 0.68; a = +(a + 0.02).toFixed(2)) {
      chosen = a;
      const mixed = baseRgb.map((c, i) => Math.round(c * a + bgRgb[i] * (1 - a)));
      if (lumRatio(computeRelativeLuminance(mixed), bgLum) >= 3.0) break;
    }
    docsBorder = isLight ? `rgba(0, 0, 0, ${chosen})` : `rgba(255, 255, 255, ${chosen})`;
  }

  return {
    '--docs-muted': resolveDocsContrastMix(fg, bg, isHigh ? 6.0 : 4.5, isHigh ? 72 : 52, isLight ? '#000000' : '#ffffff'),
    '--docs-border': docsBorder,
    '--docs-link': cv['--link'] || (isLight ? '#1d588e' : '#6a9fcb'),
    '--docs-skip-fg': docsSkipFg,
  };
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
          cssVariables: {
            ...resolved.cssVariables,
            ...computeDocsWcagVars(resolved.cssVariables, mode, contrastLabel === 'high'),
          },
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

  const docsCss = ['docs-shell.css', 'docs-content.css', 'docs-tables.css', 'docs-demos.css', 'docs-responsive.css']
    .map((f) => readFileSync(join(SITE_ASSETS_DIR, f), 'utf8'))
    .join('\n');
  const docsClientJs = ['docs-client.js', 'docs-snippets.js', 'docs-search.js', 'docs-nav.js']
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

  const navSections = options.navSections || NAV_SECTIONS;
  const allSearchEntries = [];
  for (const page of pages) {
    const { html, searchEntries } = renderPageHtml(page, {
      pages,
      navSections,
      version: pkg.version,
      devReload,
    });
    const outPath = routeToFilePath(outDir, page.route);
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, html, 'utf8');
    writeFileSync(join(dirname(outPath), 'index.md'), `${renderPageMarkdown(page, siteUrl)}\n`, 'utf8');
    allSearchEntries.push(...searchEntries);
  }

  writeFileSync(join(assetsDir, 'search-index.json'), JSON.stringify(allSearchEntries, null, 2), 'utf8');

  const { llmsTxt, llmsFullTxt } = renderLlmsFiles(pages, siteUrl, { version: pkg.version });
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
