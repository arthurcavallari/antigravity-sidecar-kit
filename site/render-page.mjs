/**
 * @fileoverview Renders a full 3-column HTML documentation page with zero-flash theme restoration,
 * native <dialog> search & mobile drawer, and structured search index extraction.
 */

import { BUILT_IN_THEMES } from '../lib/theme.mjs';
import { escHtml } from '../scripts/highlight.mjs';
import {
  formatInlineText,
  renderDemoCard,
  renderFontChooserHtml,
  renderInlineTocHtml,
  renderResponsiveTable,
  renderSectionBlocks,
  renderThemeOptionsHtml,
  slugifyHeading,
  stripBackticks,
} from './render-blocks.mjs';

export { slugifyHeading };

function computeRootPrefix(route = '/') {
  if (!route || route === '/') return './';
  const segments = String(route).replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  return segments.length === 0 ? './' : '../'.repeat(segments.length);
}

function routeToRelHref(rootPrefix, targetRoute = '/', hash = '') {
  const suffix = hash ? (hash.startsWith('#') ? hash : `#${hash}`) : '';
  if (!targetRoute || targetRoute === '/') {
    return `${rootPrefix}index.html${suffix}`;
  }
  const clean = String(targetRoute).replace(/^\/+|\/+$/g, '');
  return `${rootPrefix}${clean}/index.html${suffix}`;
}

function renderSidebarNav(pages, currentPage, rootPrefix, navSections = []) {
  const groups = new Map();
  for (const sec of navSections) {
    groups.set(sec, []);
  }
  for (const p of pages) {
    const sec = p.section || 'Documentation';
    if (!groups.has(sec)) groups.set(sec, []);
    groups.get(sec).push(p);
  }
  const chunks = [];
  for (const [sec, items] of groups.entries()) {
    if (!items.length) continue;
    const links = items
      .map((item) => {
        const isCurrent = item.route === currentPage.route;
        const aria = isCurrent ? ' aria-current="page"' : '';
        const href = routeToRelHref(rootPrefix, item.route);
        return `<li><a class="docs-nav-link" href="${escHtml(href)}"${aria}>${escHtml(stripBackticks(item.title))}</a></li>`;
      })
      .join('\n');
    chunks.push(
      `<div class="docs-nav-group"><div class="docs-nav-heading">${escHtml(sec)}</div><ul class="docs-nav-list">\n${links}\n</ul></div>`
    );
  }
  return chunks.join('\n');
}

const HEAD_BOOTSTRAP_JS = `(function(){
  try {
    var meta = document.querySelector('meta[name="color-scheme"]');
    var raw = null;
    try { raw = window.localStorage && window.localStorage.getItem('agy-docs-prefs'); } catch (e) {}
    var prefs = raw ? JSON.parse(raw) : null;
    var sysLight = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: light)').matches;
    var pinned = Boolean(prefs && prefs.pinned);
    var mode = (pinned && (prefs.mode === 'light' || prefs.mode === 'dark')) ? prefs.mode : (sysLight ? 'light' : 'dark');
    var rawPreset = (pinned && prefs.preset) ? prefs.preset : (mode === 'light' ? 'Default Light' : 'Default Dark');
    var preset = rawPreset === 'Onyx Dark' ? 'Default Dark' : (rawPreset === 'Onyx Light' ? 'Default Light' : rawPreset);
    var contrast = (prefs && prefs.contrast === 'high') ? 'high' : 'normal';
    var scales = [0.9, 1, 1.1, 1.25, 1.4];
    var fs = (prefs && scales.indexOf(prefs.fontScale) !== -1) ? prefs.fontScale : 1;
    if (meta) meta.setAttribute('content', pinned ? mode : 'light dark');
    var root = document.documentElement;
    root.setAttribute('data-theme', mode);
    root.setAttribute('data-follow-host', 'true');
    root.style.setProperty('--docs-font-scale', String(fs));
    var key = mode + '::' + preset + '::' + contrast;
    window.__agyInitialOnyx = (preset === 'Default Dark' || preset === 'Default Light');
    var entry = window.AGY_DOCS_THEMES && window.AGY_DOCS_THEMES[key];
    if (entry && entry.cssVariables) {
      var vars = entry.cssVariables;
      var names = Object.keys(vars);
      for (var i = 0; i < names.length; i++) {
        root.style.setProperty(names[i], vars[names[i]]);
      }
    }
  } catch (err) {}
})();`;

const BODY_ONYX_BOOTSTRAP_JS = `(function(){
  try {
    if (window.__agyInitialOnyx === false) document.body.removeAttribute('data-newux-theme');
  } catch (err) {}
})();`;

export function renderPageHtml(page, ctx = {}) {
  const allPages = ctx.pages || [page];
  const version = ctx.version || '1.9.0';
  const repoUrl = ctx.repoUrl || 'https://github.com/arthurcavallari/antigravity-sidecar-kit';
  const rootPrefix = computeRootPrefix(page.route);
  const seenSlugs = new Map();
  const headings = [];
  const searchEntries = [
    {
      title: stripBackticks(page.title),
      section: page.section || 'Documentation',
      route: page.route,
      hash: '',
      summary: stripBackticks(page.description || ''),
      tokens: [
        page.title,
        ...(page.uiModules || []),
        ...(page.subpaths || []),
        ...(page.coveredElements || []),
        ...Object.values(page.coveredExports || {}).flat(),
        ...Object.values(page.coveredBrowserGlobals || {}).flat(),
      ].join(' '),
    },
  ];

  const bodyParts = [];

  for (const demo of page.demos || []) {
    const hid = slugifyHeading(demo.id || demo.heading, seenSlugs);
    headings.push({ id: hid, text: demo.heading });
    searchEntries.push({
      title: `${stripBackticks(page.title)} — ${stripBackticks(demo.heading)}`,
      section: page.section || 'Components',
      route: page.route,
      hash: `#${hid}`,
      summary: stripBackticks(demo.description || ''),
      tokens: `${page.title} ${demo.heading}`,
    });
    bodyParts.push(renderDemoCard(demo, hid));
  }

  for (const sec of page.sections || []) {
    const hid = slugifyHeading(sec.id || sec.heading, seenSlugs);
    headings.push({ id: hid, text: sec.heading });
    searchEntries.push({
      title: `${stripBackticks(page.title)} — ${stripBackticks(sec.heading)}`,
      section: page.section || 'Documentation',
      route: page.route,
      hash: `#${hid}`,
      summary: stripBackticks(sec.blocks?.find((b) => b.type === 'p')?.text || ''),
      tokens: `${page.title} ${sec.heading}`,
    });
    bodyParts.push(
      `<section class="docs-section" id="${escHtml(hid)}">\n  <h2 class="docs-h2"><a class="docs-anchor" href="#${escHtml(hid)}">${formatInlineText(sec.heading)}</a></h2>\n${renderSectionBlocks(sec.blocks, hid, rootPrefix)}\n</section>`
    );
  }

  for (const tbl of page.apiTables || []) {
    const hid = slugifyHeading(tbl.id || tbl.heading, seenSlugs);
    headings.push({ id: hid, text: tbl.heading });
    const rowTokens = (tbl.rows || []).map((r) => r[0]).join(' ');
    searchEntries.push({
      title: `${stripBackticks(page.title)} — ${stripBackticks(tbl.heading)}`,
      section: page.section || 'API Reference',
      route: page.route,
      hash: `#${hid}`,
      summary: `${(tbl.rows || []).length} documented API entries`,
      tokens: `${page.title} ${tbl.heading} ${rowTokens}`,
    });
    bodyParts.push(
      `<section class="docs-section" id="${escHtml(hid)}">\n  <h2 class="docs-h2"><a class="docs-anchor" href="#${escHtml(hid)}">${formatInlineText(tbl.heading)}</a></h2>\n${renderResponsiveTable(tbl, hid)}\n</section>`
    );
  }

  if (page.a11y?.length) {
    const hid = slugifyHeading('keyboard-and-accessibility', seenSlugs);
    headings.push({ id: hid, text: 'Keyboard & Accessibility' });
    const notes = page.a11y.map((n) => `<li>${formatInlineText(n)}</li>`).join('');
    bodyParts.push(
      `<section class="docs-section" id="${escHtml(hid)}">\n  <h2 class="docs-h2"><a class="docs-anchor" href="#${escHtml(hid)}">Keyboard &amp; Accessibility</a></h2>\n  <ul class="docs-list">${notes}</ul>\n</section>`
    );
  }

  const badgesHtml = [
    ...(page.subpaths || []).map(
      (s) => `<span class="agy-badge accent">antigravity-sidecar-kit${escHtml(s === '.' ? '' : s.slice(1))}</span>`
    ),
    ...(page.uiModules || []).map((m) => `<span class="agy-badge ok">ui module: ${escHtml(m)}</span>`),
  ].join('');

  const pageIdx = allPages.findIndex((p) => p.route === page.route);
  const prevPage = pageIdx > 0 ? allPages[pageIdx - 1] : null;
  const nextPage = pageIdx >= 0 && pageIdx < allPages.length - 1 ? allPages[pageIdx + 1] : null;
  const pagerHtml =
    prevPage || nextPage
      ? [
          '<nav class="docs-pager" aria-label="Pagination">',
          prevPage
            ? `  <a class="agy-card docs-pager-link" href="${escHtml(routeToRelHref(rootPrefix, prevPage.route))}"><span class="docs-pager-dir">Previous</span><span class="docs-pager-title">${escHtml(stripBackticks(prevPage.title))}</span></a>`
            : '  <span></span>',
          nextPage
            ? `  <a class="agy-card docs-pager-link is-next" href="${escHtml(routeToRelHref(rootPrefix, nextPage.route))}"><span class="docs-pager-dir">Next</span><span class="docs-pager-title">${escHtml(stripBackticks(nextPage.title))}</span></a>`
            : '  <span></span>',
          '</nav>',
        ].join('\n')
      : '';

  const tocHtml = headings.length
    ? `<div class="docs-toc-heading">On this page</div><ul class="docs-toc-list">${headings
        .map((h) => `<li><a class="docs-toc-link" href="#${escHtml(h.id)}">${escHtml(stripBackticks(h.text))}</a></li>`)
        .join('')}</ul>`
    : '';
  const inlineTocHtml = renderInlineTocHtml(headings);

  const navMarkup = renderSidebarNav(allPages, page, rootPrefix, ctx.navSections || []);
  const devScript = ctx.devReload
    ? `<script>\nif (typeof EventSource === 'function') {\n  const es = new EventSource('${rootPrefix}__docs_events');\n  es.addEventListener('reload', () => window.location.reload());\n}\n</script>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="en" data-root-prefix="${escHtml(rootPrefix)}" data-page-route="${escHtml(page.route)}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="text-scale" content="scale">
  <meta name="color-scheme" content="light dark">
  <title>${escHtml(stripBackticks(page.title))} — Antigravity Sidecar Kit</title>
  <meta name="description" content="${escHtml(page.description || '')}">
  <script src="${rootPrefix}assets/themes.js"></script>
  <script>${HEAD_BOOTSTRAP_JS}</script>
  <link rel="stylesheet" href="${rootPrefix}assets/shell.css">
  <link rel="stylesheet" href="${rootPrefix}assets/ui.css">
  <link rel="stylesheet" href="${rootPrefix}assets/docs.css">
  <script defer src="${rootPrefix}assets/shell.js"></script>
  <script defer src="${rootPrefix}assets/ui.js"></script>
  <script defer src="${rootPrefix}assets/demos.js"></script>
  <script defer src="${rootPrefix}assets/docs-client.js"></script>
</head>
<body data-newux-theme="onyx">
  <script>${BODY_ONYX_BOOTSTRAP_JS}</script>
  <a class="docs-skip-link" href="#main-content">Skip to main content</a>
  <header class="docs-header">
    <div class="docs-header-left">
      <button type="button" class="agy-icon-btn docs-mobile-menu-btn" data-docs-drawer-open aria-label="Open navigation menu" aria-controls="docs-mobile-drawer" aria-expanded="false">☰</button>
      <a class="docs-brand" href="${escHtml(routeToRelHref(rootPrefix, '/'))}">
        <span class="docs-brand-name">Antigravity Sidecar Kit</span>
        <span class="agy-count-pill">v${escHtml(version)}</span>
      </a>
    </div>
    <div class="docs-header-center">
      <button type="button" class="docs-search-trigger" data-docs-search-open aria-controls="docs-search-dialog" aria-haspopup="dialog">
        <span>Search components &amp; SDK...</span>
        <kbd class="docs-kbd">Ctrl K</kbd>
      </button>
    </div>
    <div class="docs-header-right">
      <label class="docs-sr-only" for="docs-theme-select">IDE Theme Preset</label>
      <select id="docs-theme-select" class="agy-select docs-theme-select" data-docs-theme-select title="Antigravity IDE Theme Preset">${renderThemeOptionsHtml(BUILT_IN_THEMES)}</select>
      ${renderFontChooserHtml()}
      <button type="button" class="agy-btn agy-btn-xs agy-btn-outline" data-docs-contrast-toggle aria-pressed="false" title="Toggle High Contrast">High Contrast</button>
      <a class="agy-btn agy-btn-xs agy-btn-ghost" href="${escHtml(repoUrl)}" target="_blank" rel="noopener">GitHub</a>
    </div>
  </header>
  <div class="docs-layout">
    <aside class="docs-sidebar"><nav aria-label="Documentation">\n${navMarkup}\n    </nav></aside>
    <main class="docs-main" id="main-content">
      <div class="docs-hero">
        <div class="docs-eyebrow">${escHtml(page.section || 'Documentation')}</div>
        <h1 class="docs-h1">${formatInlineText(page.title)}</h1>
        <p class="docs-lead">${formatInlineText(page.description || '')}</p>
        ${badgesHtml ? `<div class="docs-badges">${badgesHtml}</div>` : ''}
      </div>
      ${inlineTocHtml}
${bodyParts.join('\n')}
${pagerHtml}
    </main>
    <aside class="docs-toc"><nav aria-label="On this page">${tocHtml}</nav></aside>
  </div>
  <dialog id="docs-search-dialog" class="docs-search-dialog" closedby="any" aria-labelledby="docs-search-title">
    <div class="docs-search-modal-head">
      <h2 id="docs-search-title" class="docs-sr-only">Search Documentation</h2>
      <div class="agy-search-box">
        <label class="docs-sr-only" for="docs-search-input">Search Documentation</label>
        <input type="search" id="docs-search-input" class="agy-search-input" data-docs-search-input placeholder="Search components, custom elements, CSS classes, or SDK exports..." autocomplete="off" autofocus>
      </div>
      <form method="dialog"><button type="submit" class="agy-btn agy-btn-xs agy-btn-ghost">Esc</button></form>
    </div>
    <ul class="docs-search-results" data-docs-search-results></ul>
  </dialog>
  <dialog id="docs-mobile-drawer" class="docs-mobile-drawer" closedby="any" aria-label="Documentation navigation">
    <div class="docs-drawer-sheet">
      <div class="docs-drawer-head">
        <span class="docs-brand-name">Navigation</span>
        <form method="dialog"><button type="submit" class="agy-icon-btn" aria-label="Close navigation menu">×</button></form>
      </div>
      <div class="docs-drawer-actions">
        ${renderFontChooserHtml()}
        <button type="button" class="agy-btn agy-btn-xs agy-btn-outline" data-docs-contrast-toggle aria-pressed="false">High Contrast</button>
        <a class="agy-btn agy-btn-xs agy-btn-secondary" href="${escHtml(repoUrl)}" target="_blank" rel="noopener">GitHub</a>
      </div>
      <nav aria-label="Mobile Documentation">\n${navMarkup}\n      </nav>
    </div>
  </dialog>
  ${devScript}
</body>
</html>
`;

  return { html, headings, searchEntries };
}
