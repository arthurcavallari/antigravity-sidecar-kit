/**
 * @fileoverview Shell header, theme/font controls, inline TOC, collapsible sidebar, dialogs, and footer HTML helpers.
 */

import { escHtml } from '../scripts/highlight.mjs';

export const HEAD_BOOTSTRAP_JS = `(function(){
  try {
    var root = document.documentElement;
    root.setAttribute('data-js', '');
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

export const BODY_ONYX_BOOTSTRAP_JS = `(function(){
  try {
    if (window.__agyInitialOnyx === false) document.body.removeAttribute('data-newux-theme');
  } catch (err) {}
})();`;

export const SIDEBAR_BOOTSTRAP_JS = `(function(){
  try {
    var sb = document.querySelector('.docs-sidebar');
    if (!sb) return;
    var raw = window.sessionStorage && window.sessionStorage.getItem('agy-docs-nav-groups');
    var saved = raw ? JSON.parse(raw) : null;
    if (saved && typeof saved === 'object') {
      var groups = sb.querySelectorAll('[data-nav-group]');
      for (var i = 0; i < groups.length; i++) {
        var grp = groups[i];
        var slug = grp.getAttribute('data-nav-group');
        if (!slug || grp.querySelector('[aria-current="page"]')) continue;
        if (Object.prototype.hasOwnProperty.call(saved, slug)) {
          var btn = grp.querySelector('[data-nav-toggle]');
          if (btn) btn.setAttribute('aria-expanded', saved[slug] ? 'true' : 'false');
        }
      }
    }
    var sc = window.sessionStorage && window.sessionStorage.getItem('agy-docs-sidebar-scroll');
    if (sc) sb.scrollTop = Number(sc) || 0;
  } catch (err) {}
})();`;

const CHEVRON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" class="agy-icon docs-nav-chevron" aria-hidden="true"><path d="M480-345 240-585l56-56 184 183 184-183 56 56-240 240Z"/></svg>';

const INLINE_MD_RE =
  /`([^`\r\n]+)`|\[((?:`[^`\r\n]+`|[^`\]\r\n])+)\]\((?:https?:\/\/|\.\.?\/|#)[^)\s]+\)|\*\*((?:`[^`\r\n]+`|\*(?!\*)|[^`*\r\n])+)\*\*/g;

export function stripInlineMarkdown(rawText) {
  return String(rawText ?? '').replace(INLINE_MD_RE, (_, code, link, bold) => {
    if (code !== undefined) return code;
    return String(link ?? bold ?? '').replace(/`([^`\r\n]+)`/g, '$1');
  });
}

export function routeToRelHref(rootPrefix, targetRoute = '/', hash = '') {
  const suffix = hash ? (hash.startsWith('#') ? hash : `#${hash}`) : '';
  if (!targetRoute || targetRoute === '/') return `${rootPrefix}index.html${suffix}`;
  return `${rootPrefix}${String(targetRoute).replace(/^\/+|\/+$/g, '')}/index.html${suffix}`;
}

export function renderThemeOptionsHtml(builtInThemes = {}) {
  const darkNames = Object.keys(builtInThemes.dark || {});
  const lightNames = Object.keys(builtInThemes.light || {});
  const fmtLabel = (n) => `${escHtml(n)}${n === 'Default Dark' || n === 'Default Light' ? ' (Onyx)' : ''}`;
  const darkOpts = darkNames
    .map((n) => `<option value="dark::${escHtml(n)}"${n === 'Default Dark' ? ' selected' : ''}>${fmtLabel(n)}</option>`)
    .join('');
  const lightOpts = lightNames
    .map((n) => `<option value="light::${escHtml(n)}">${fmtLabel(n)}</option>`)
    .join('');
  return `<optgroup label="Dark Themes (${darkNames.length})">${darkOpts}</optgroup><optgroup label="Light Themes (${lightNames.length})">${lightOpts}</optgroup>`;
}

export function renderFontChooserHtml() {
  return [
    '<div class="docs-font-chooser" role="group" aria-label="Documentation font size">',
    '  <button type="button" class="docs-font-btn" data-docs-font-step="-1" aria-label="Decrease font size" title="Decrease font size">A&minus;</button>',
    '  <button type="button" class="docs-font-readout" data-docs-font-reset aria-live="polite" aria-label="Reset font size (currently 100%)" title="Reset font size to 100%">100%</button>',
    '  <button type="button" class="docs-font-btn" data-docs-font-step="1" aria-label="Increase font size" title="Increase font size">A+</button>',
    '</div>',
  ].join('');
}

export function renderInlineTocHtml(headings = []) {
  if (!headings.length) return '';
  const items = headings
    .map((h) => {
      const cls = h.level === 3 ? 'docs-toc-link is-sub' : 'docs-toc-link';
      return `<li><a class="${cls}" href="#${escHtml(h.id)}">${escHtml(stripInlineMarkdown(h.text))}</a></li>`;
    })
    .join('');
  return `<details class="docs-toc-inline"><summary class="docs-toc-inline-summary">On this page</summary><ul class="docs-toc-list">${items}</ul></details>`;
}

export function renderSidebarNav(pages, currentPage, rootPrefix, navSections = [], idPrefix = 'sidebar') {
  const groups = new Map();
  for (const sec of navSections) groups.set(sec, []);
  for (const p of pages) {
    const sec = p.section || 'Documentation';
    if (!groups.has(sec)) groups.set(sec, []);
    groups.get(sec).push(p);
  }
  const activeSec = currentPage.section || 'Documentation';
  const chunks = [];
  for (const [sec, items] of groups.entries()) {
    if (!items.length) continue;
    const secSlug = String(sec).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'nav';
    const listId = `${idPrefix}-nav-${secSlug}`;
    const isOpen = sec === 'Getting Started' || sec === activeSec;
    const stateStr = isOpen ? 'true' : 'false';
    const links = items
      .map((item) => {
        const aria = item.route === currentPage.route ? ' aria-current="page"' : '';
        const href = routeToRelHref(rootPrefix, item.route);
        return `<li><a class="docs-nav-link" href="${escHtml(href)}"${aria}>${escHtml(stripInlineMarkdown(item.title))}</a></li>`;
      })
      .join('\n');
    chunks.push(
      `<div class="docs-nav-group" data-nav-group="${escHtml(secSlug)}" data-default-open="${stateStr}"><button type="button" class="docs-nav-heading" data-nav-toggle aria-expanded="${stateStr}" aria-controls="${escHtml(listId)}"><span>${escHtml(sec)}</span>${CHEVRON_SVG}</button><ul id="${escHtml(listId)}" class="docs-nav-list">\n${links}\n</ul></div>`
    );
  }
  return chunks.join('\n');
}

export function renderHeaderHtml({ rootPrefix, version, repoUrl, themeOptionsHtml }) {
  return [
    '  <header class="docs-header">',
    '    <div class="docs-header-left">',
    '      <button type="button" class="agy-icon-btn docs-mobile-menu-btn" data-docs-drawer-open aria-label="Open navigation menu" aria-controls="docs-mobile-drawer" aria-expanded="false">☰</button>',
    `      <a class="docs-brand" href="${escHtml(routeToRelHref(rootPrefix, '/'))}"><span class="docs-brand-name">Antigravity Sidecar Kit</span><span class="agy-count-pill">v${escHtml(version)}</span></a>`,
    '    </div>',
    '    <div class="docs-header-center">',
    '      <button type="button" class="docs-search-trigger" data-docs-search-open aria-controls="docs-search-dialog" aria-haspopup="dialog"><span class="docs-search-label-full">Search components &amp; SDK...</span><span class="docs-search-label-short">Search</span><kbd class="docs-kbd">Ctrl K</kbd></button>',
    '    </div>',
    '    <div class="docs-header-right">',
    '      <label class="docs-sr-only" for="docs-theme-select">IDE Theme Preset</label>',
    `      <select id="docs-theme-select" class="agy-select docs-theme-select" data-docs-theme-select title="Antigravity IDE Theme Preset">${themeOptionsHtml}</select>`,
    `      ${renderFontChooserHtml()}`,
    '      <button type="button" class="agy-btn agy-btn-xs agy-btn-outline" data-docs-contrast-toggle aria-pressed="false" title="Toggle High Contrast">High Contrast</button>',
    `      <a class="agy-btn agy-btn-xs agy-btn-ghost" href="${escHtml(repoUrl)}" target="_blank" rel="noopener">GitHub</a>`,
    '    </div>',
    '  </header>',
  ].join('\n');
}

export function renderPageFooterHtml({ page, rootPrefix, repoUrl, version }) {
  const cleanRepo = String(repoUrl || '').replace(/\/+$/, '');
  const editLink = page.sourcePath
    ? `<a class="docs-footer-link" href="${escHtml(`${cleanRepo}/blob/main/${page.sourcePath}`)}" target="_blank" rel="noopener">Edit this page on GitHub</a>`
    : '';
  return [
    '<footer class="docs-footer">',
    '  <div class="docs-footer-links">',
    editLink,
    '    <a class="docs-footer-link" href="./index.md" target="_blank" rel="noopener">Raw .md</a>',
    `    <a class="docs-footer-link" href="${escHtml(`${rootPrefix}llms.txt`)}" target="_blank" rel="noopener">llms.txt</a>`,
    `    <a class="docs-footer-link" href="${escHtml(`${rootPrefix}llms-full.txt`)}" target="_blank" rel="noopener">llms-full.txt</a>`,
    '  </div>',
    `  <span class="docs-footer-meta">Antigravity Sidecar Kit v${escHtml(version)}</span>`,
    '</footer>',
  ]
    .filter(Boolean)
    .join('\n');
}

export function renderDialogsHtml({ drawerNavMarkup, repoUrl, themeOptionsHtml }) {
  return [
    '  <dialog id="docs-search-dialog" class="docs-search-dialog" closedby="any" aria-labelledby="docs-search-title">',
    '    <div class="docs-search-modal-head">',
    '      <h2 id="docs-search-title" class="docs-sr-only">Search Documentation</h2>',
    '      <div class="agy-search-box"><label class="docs-sr-only" for="docs-search-input">Search Documentation</label><input type="search" id="docs-search-input" class="agy-search-input" data-docs-search-input placeholder="Search components, custom elements, CSS classes, or SDK exports..." autocomplete="off" autofocus></div>',
    '      <form method="dialog"><button type="submit" class="agy-btn agy-btn-xs agy-btn-ghost">Esc</button></form>',
    '    </div>',
    '    <ul class="docs-search-results" data-docs-search-results></ul>',
    '    <div class="docs-search-footer"><span><kbd class="docs-kbd">&uarr;&darr;</kbd> Navigate</span><span><kbd class="docs-kbd">&crarr;</kbd> Open</span><span><kbd class="docs-kbd">Esc</kbd> Close</span></div>',
    '  </dialog>',
    '  <dialog id="docs-mobile-drawer" class="docs-mobile-drawer" closedby="any" aria-label="Documentation navigation">',
    '    <div class="docs-drawer-sheet">',
    '      <div class="docs-drawer-head"><span class="docs-brand-name">Navigation</span><form method="dialog"><button type="submit" class="agy-icon-btn" aria-label="Close navigation menu">×</button></form></div>',
    '      <div class="docs-drawer-actions">',
    '        <label class="docs-sr-only" for="docs-drawer-theme-select">IDE Theme Preset</label>',
    `        <select id="docs-drawer-theme-select" class="agy-select docs-theme-select" data-docs-theme-select title="Antigravity IDE Theme Preset">${themeOptionsHtml}</select>`,
    `        ${renderFontChooserHtml()}`,
    '        <button type="button" class="agy-btn agy-btn-xs agy-btn-outline" data-docs-contrast-toggle aria-pressed="false">High Contrast</button>',
    `        <a class="agy-btn agy-btn-xs agy-btn-secondary" href="${escHtml(repoUrl)}" target="_blank" rel="noopener">GitHub</a>`,
    '      </div>',
    `      <nav aria-label="Mobile Documentation">\n${drawerNavMarkup}\n      </nav>`,
    '    </div>',
    '  </dialog>',
  ].join('\n');
}
