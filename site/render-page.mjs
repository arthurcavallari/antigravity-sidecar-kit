/**
 * @fileoverview Renders a full 3-column HTML documentation page with zero-flash theme restoration,
 * collapsible sidebar navigation, 2-level TOC, per-page Copy Markdown, and search index extraction.
 */

import { BUILT_IN_THEMES } from '../lib/theme.mjs';
import { escHtml } from '../scripts/highlight.mjs';
import {
  formatInlineText,
  renderDemoCard,
  renderInlineTocHtml,
  renderResponsiveTable,
  renderSectionBlocksWithMeta,
  slugifyHeading,
  stripBackticks,
} from './render-blocks.mjs';
import { renderBadgesHtml } from './page-meta.mjs';
import {
  BODY_ONYX_BOOTSTRAP_JS,
  HEAD_BOOTSTRAP_JS,
  SIDEBAR_BOOTSTRAP_JS,
  renderDialogsHtml,
  renderHeaderHtml,
  renderPageFooterHtml,
  renderSidebarNav,
  renderThemeOptionsHtml,
  routeToRelHref,
} from './render-shell.mjs';

export { slugifyHeading };

function computeRootPrefix(route = '/') {
  if (!route || route === '/') return './';
  const segments = String(route).replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  return segments.length === 0 ? './' : '../'.repeat(segments.length);
}

function summarizeApiRows(rows = []) {
  const names = rows
    .slice(0, 5)
    .map((r) => stripBackticks(r[0]))
    .filter(Boolean);
  if (!names.length) return `${rows.length} documented API entries`;
  const extra = rows.length > names.length ? ` (+${rows.length - names.length} more)` : '';
  return `API: ${names.join(', ')}${extra}`;
}

export function renderPageHtml(page, ctx = {}) {
  const allPages = ctx.pages || [page];
  const version = ctx.version || '1.11.0';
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

  const allDemos = page.demos || [];
  const topLevelDemos = allDemos.filter((d) => !d.inlineOnly);
  const inlineDemosMap = new Map(allDemos.filter((d) => d.inlineOnly).map((d) => [d.id, d]));
  const multiDemoPage = topLevelDemos.length > 1;
  const bodyParts = [];

  for (const demo of topLevelDemos) {
    const hid = slugifyHeading(demo.id || demo.heading, seenSlugs);
    const firstLines = String(demo.snippets?.[0]?.code || '').split(/\r?\n/).length;
    const collapseCode = demo.collapseCode ?? ((multiDemoPage || firstLines > 18) && !demo.defaultCodeOpen);
    headings.push({ id: hid, text: demo.heading, level: 2 });
    searchEntries.push({
      title: `${stripBackticks(page.title)} — ${stripBackticks(demo.heading)}`,
      section: page.section || 'UI Components',
      route: page.route,
      hash: `#${hid}`,
      summary: stripBackticks(demo.description || ''),
      tokens: `${page.title} ${demo.heading}`,
    });
    bodyParts.push(renderDemoCard(demo, hid, { collapseCode }));
  }

  for (const sec of page.sections || []) {
    const hid = slugifyHeading(sec.id || sec.heading, seenSlugs);
    headings.push({ id: hid, text: sec.heading, level: 2 });
    searchEntries.push({
      title: `${stripBackticks(page.title)} — ${stripBackticks(sec.heading)}`,
      section: page.section || 'Documentation',
      route: page.route,
      hash: `#${hid}`,
      summary: stripBackticks(sec.blocks?.find((b) => b.type === 'p')?.text || ''),
      tokens: `${page.title} ${sec.heading}`,
    });
    const { html: blocksHtml, subHeadings } = renderSectionBlocksWithMeta(sec.blocks, hid, rootPrefix, {
      inlineDemosMap,
      seenSlugs,
    });
    headings.push(...subHeadings);
    bodyParts.push(
      `<section class="docs-section" id="${escHtml(hid)}">\n  <h2 class="docs-h2"><a class="docs-anchor" href="#${escHtml(hid)}">${formatInlineText(sec.heading)}</a></h2>\n${blocksHtml}\n</section>`
    );
  }

  for (const tbl of page.apiTables || []) {
    const hid = slugifyHeading(tbl.id || tbl.heading, seenSlugs);
    headings.push({ id: hid, text: tbl.heading, level: 2 });
    const rowTokens = (tbl.rows || []).map((r) => r[0]).join(' ');
    searchEntries.push({
      title: `${stripBackticks(page.title)} — ${stripBackticks(tbl.heading)}`,
      section: page.section || 'API Reference',
      route: page.route,
      hash: `#${hid}`,
      summary: summarizeApiRows(tbl.rows || []),
      tokens: `${page.title} ${tbl.heading} ${rowTokens}`,
    });
    bodyParts.push(
      `<section class="docs-section" id="${escHtml(hid)}">\n  <h2 class="docs-h2"><a class="docs-anchor" href="#${escHtml(hid)}">${formatInlineText(tbl.heading)}</a></h2>\n${renderResponsiveTable(tbl, hid)}\n</section>`
    );
  }

  if (page.a11y?.length) {
    const hid = slugifyHeading('keyboard-and-accessibility', seenSlugs);
    headings.push({ id: hid, text: 'Keyboard & Accessibility', level: 2 });
    const notes = page.a11y.map((n) => `<li>${formatInlineText(n)}</li>`).join('');
    bodyParts.push(
      `<section class="docs-section" id="${escHtml(hid)}">\n  <h2 class="docs-h2"><a class="docs-anchor" href="#${escHtml(hid)}">Keyboard &amp; Accessibility</a></h2>\n  <ul class="docs-list">${notes}</ul>\n</section>`
    );
  }

  const badgesHtml = renderBadgesHtml(page, rootPrefix);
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
        .map((h) => {
          const cls = h.level === 3 ? 'docs-toc-link is-sub' : 'docs-toc-link';
          return `<li><a class="${cls}" href="#${escHtml(h.id)}">${escHtml(stripBackticks(h.text))}</a></li>`;
        })
        .join('')}</ul>`
    : '';
  const inlineTocHtml = renderInlineTocHtml(headings);
  const themeOptionsHtml = renderThemeOptionsHtml(BUILT_IN_THEMES);
  const sidebarNavMarkup = renderSidebarNav(allPages, page, rootPrefix, ctx.navSections || [], 'sidebar');
  const drawerNavMarkup = renderSidebarNav(allPages, page, rootPrefix, ctx.navSections || [], 'drawer');
  const headerHtml = renderHeaderHtml({ rootPrefix, version, repoUrl, themeOptionsHtml });
  const footerHtml = renderPageFooterHtml({ page, rootPrefix, repoUrl, version });
  const dialogsHtml = renderDialogsHtml({ drawerNavMarkup, repoUrl, themeOptionsHtml });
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
  <meta name="description" content="${escHtml(stripBackticks(page.description || ''))}">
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
${headerHtml}
  <div class="docs-layout">
    <aside class="docs-sidebar"><nav aria-label="Documentation">\n${sidebarNavMarkup}\n    </nav><script>${SIDEBAR_BOOTSTRAP_JS}</script></aside>
    <main class="docs-main" id="main-content">
      <div class="docs-hero">
        <div class="docs-eyebrow">${escHtml(page.section || 'Documentation')}</div>
        <h1 class="docs-h1">${formatInlineText(page.title)}</h1>
        <p class="docs-lead">${formatInlineText(page.description || '')}</p>
        <div class="docs-hero-bar">
          ${badgesHtml ? `<div class="docs-badges">${badgesHtml}</div>` : ''}
          <button type="button" class="agy-btn agy-btn-xs agy-btn-outline docs-copy-md-btn" data-copy-page-md="./index.md" title="Copy this page as Markdown for AI agents">Copy Markdown</button>
        </div>
      </div>
      ${inlineTocHtml}
${bodyParts.join('\n')}
${pagerHtml}
${footerHtml}
    </main>
    <aside class="docs-toc"><nav aria-label="On this page">${tocHtml}</nav></aside>
  </div>
${dialogsHtml}
  ${devScript}
</body>
</html>
`;

  return { html, headings, searchEntries };
}
