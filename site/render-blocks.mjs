/**
 * @fileoverview Block, demo card, synced tabbed snippet, SVG callout, and responsive API table HTML renderers.
 */

import { escHtml, highlightCode } from '../scripts/highlight.mjs';
import {
  renderFontChooserHtml,
  renderInlineTocHtml,
  renderThemeOptionsHtml,
  stripInlineMarkdown as stripBackticks,
} from './render-shell.mjs';

export { renderFontChooserHtml, renderInlineTocHtml, renderThemeOptionsHtml, stripBackticks };

const CALLOUT_PATHS = {
  warn: 'M40-120l440-760 440 760H40Zm138-80h604L480-720 178-200Zm302-40q17 0 28.5-11.5T520-280q0-17-11.5-28.5T480-320q-17 0-28.5 11.5T440-280q0 17 11.5 28.5T480-240Zm-40-120h80v-200h-80v200Z',
  err: 'M480-280q17 0 28.5-11.5T520-320q0-17-11.5-28.5T480-360q-17 0-28.5 11.5T440-320q0 17 11.5 28.5T480-280Zm-40-160h80v-240h-80v240Zm40 360q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Z',
  ok: 'M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z',
  info: 'M440-280h80v-240h-80v240Zm40-320q17 0 28.5-11.5T520-640q0-17-11.5-28.5T480-680q-17 0-28.5 11.5T440-640q0 17 11.5 28.5T480-600Zm0 520q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Z',
};

export function slugifyHeading(text, seen = new Map()) {
  const base =
    String(text ?? '')
      .toLowerCase()
      .replace(/<[^>]+>/g, (tag) => tag.slice(1, -1))
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'section';
  const count = seen.get(base) || 0;
  seen.set(base, count + 1);
  return count === 0 ? base : `${base}-${count + 1}`;
}

function formatCodeSpans(rawText) {
  return String(rawText ?? '')
    .split(/(`[^`]+`)/g)
    .map((p) => (p.startsWith('`') && p.endsWith('`') && p.length >= 2 ? `<code class="docs-inline-code">${escHtml(p.slice(1, -1))}</code>` : escHtml(p)))
    .join('');
}

export function formatInlineText(rawText) {
  const src = String(rawText ?? '');
  const out = [];
  const tokenRe =
    /(`[^`\r\n]+`|\[((?:`[^`\r\n]+`|[^`\]\r\n])+)\]\(((?:https?:\/\/|\.\.?\/|#)[^)\s]+)\)|\*\*((?:`[^`\r\n]+`|\*(?!\*)|[^`*\r\n])+)\*\*)/g;
  let last = 0;
  let m;
  while ((m = tokenRe.exec(src)) !== null) {
    if (m.index > last) out.push(escHtml(src.slice(last, m.index)));
    if (m[0].startsWith('`')) out.push(`<code class="docs-inline-code">${escHtml(m[0].slice(1, -1))}</code>`);
    else if (m[4] !== undefined) out.push(`<strong>${formatCodeSpans(m[4])}</strong>`);
    else out.push(`<a class="docs-inline-link" href="${escHtml(m[3])}">${formatCodeSpans(m[2])}</a>`);
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push(escHtml(src.slice(last)));
  return out.join('');
}

function renderCodeBlock(code, lang = 'js', label = '') {
  const rawEncoded = encodeURIComponent(String(code ?? ''));
  const barTitle = label || String(lang || 'code').toUpperCase();
  return [
    '<div class="docs-code-frame" data-code-block>',
    `  <div class="docs-code-header"><span class="docs-code-lang">${escHtml(barTitle)}</span><button type="button" class="agy-btn agy-btn-xs agy-btn-ghost" data-snippet-copy data-raw-code="${rawEncoded}">Copy</button></div>`,
    `  <pre class="docs-pre"><code class="docs-code lang-${escHtml(lang)}">${highlightCode(code, lang)}</code></pre>`,
    '</div>',
  ].join('\n');
}

function renderTabbedSnippets(snippets, idBase, ariaLabel, opts = {}) {
  if (!snippets.length) return '';
  const { syncKey = '', collapseCode = false, extraActionsHtml = '', wrapperClass = 'docs-demo-code' } = opts;
  const tabsHtml = snippets
    .map((s, idx) => {
      const active = idx === 0;
      const tabId = `${escHtml(idBase)}-tab-${idx}`;
      const syncAttr = syncKey ? ` data-sync-id="${escHtml(s.syncId || slugifyHeading(s.label))}"` : '';
      return `<button type="button" role="tab" id="${tabId}" class="agy-tab${active ? ' active' : ''}" aria-selected="${active ? 'true' : 'false'}" tabindex="${active ? '0' : '-1'}" data-snippet-tab="${idx}"${syncAttr}><span class="agy-tab-label">${escHtml(stripBackticks(s.label))}</span></button>`;
    })
    .join('');
  const panelsHtml = snippets
    .map((s, idx) => {
      const tabId = `${escHtml(idBase)}-tab-${idx}`;
      const panelId = `${escHtml(idBase)}-panel-${idx}`;
      const stateAttrs = idx === 0 ? ' tabindex="0"' : ' hidden="until-found"';
      const rawEncoded = encodeURIComponent(String(s.code ?? ''));
      return `<div id="${panelId}" role="tabpanel" aria-labelledby="${tabId}" class="docs-snippet-panel" data-snippet-panel="${idx}" data-raw-code="${rawEncoded}"${stateAttrs}><pre class="docs-pre"><code class="docs-code lang-${escHtml(s.lang || 'js')}">${highlightCode(s.code, s.lang || 'js')}</code></pre></div>`;
    })
    .join('\n');

  const firstRaw = encodeURIComponent(String(snippets[0].code ?? ''));
  const syncAttr = syncKey ? ` data-sync-key="${escHtml(syncKey)}"` : '';
  const toggleBtn = collapseCode
    ? '<button type="button" class="agy-btn agy-btn-xs agy-btn-ghost" data-demo-code-toggle aria-expanded="false">Expand code</button>'
    : '';
  const bodyHtml = collapseCode
    ? `<div class="docs-demo-code-body" data-demo-code-body hidden="until-found">\n${panelsHtml}\n</div>`
    : panelsHtml;

  return [
    `<div class="${escHtml(wrapperClass)}" data-snippet-group${syncAttr}>`,
    '  <div class="docs-demo-code-bar">',
    `    <div class="agy-tab-strip agy-tab-strip-sub" role="tablist" aria-label="${escHtml(stripBackticks(ariaLabel))}">${tabsHtml}</div>`,
    `    <div class="docs-demo-code-actions">${toggleBtn}<button type="button" class="agy-btn agy-btn-xs agy-btn-secondary" data-snippet-copy data-raw-code="${firstRaw}">Copy</button>${extraActionsHtml}</div>`,
    '  </div>',
    bodyHtml,
    '</div>',
  ].join('\n');
}

export function renderDemoCard(demo, headingId, opts = {}) {
  const defaultWidth = demo.defaultWidth || 'full';
  const snippets = Array.isArray(demo.snippets) ? demo.snippets : [];
  const hTag = opts.headingTag === 'h3' ? 'h3' : 'h2';
  const resetBtn = `<button type="button" class="agy-btn agy-btn-xs agy-btn-ghost" data-demo-reset="${escHtml(demo.id)}" title="Reset demo state">Reset</button>`;
  const widthButtons = [
    ['full', 'Full'],
    ['aux', 'Aux 340px'],
    ['sidebar', 'Sidebar 280px'],
  ]
    .map(([val, label]) => {
      const active = val === defaultWidth;
      return `<button type="button" class="agy-toggle-item${active ? ' active' : ''}" data-demo-width="${val}" aria-pressed="${active ? 'true' : 'false'}">${label}</button>`;
    })
    .join('');

  const footerHtml = renderTabbedSnippets(snippets, headingId, `${demo.heading} code`, {
    collapseCode: Boolean(opts.collapseCode),
    extraActionsHtml: resetBtn,
  });
  const switcherHtml = demo.hideWidthSwitcher
    ? snippets.length
      ? ''
      : `    <div class="docs-demo-code-actions">${resetBtn}</div>`
    : `    <div class="docs-demo-code-actions"><div class="agy-toggle-group docs-width-switcher" role="group" aria-label="Preview pane width">${widthButtons}</div>${snippets.length ? '' : resetBtn}</div>`;

  return [
    `<section class="docs-demo-card" id="${escHtml(headingId)}" data-demo-card>`,
    '  <div class="docs-demo-header">',
    '    <div class="docs-demo-heading-group">',
    `      <${hTag} class="docs-h2"><a class="docs-anchor" href="#${escHtml(headingId)}">${formatInlineText(demo.heading)}</a></${hTag}>`,
    demo.description ? `      <p class="docs-demo-desc">${formatInlineText(demo.description)}</p>` : '',
    '    </div>',
    switcherHtml,
    '  </div>',
    `  <div class="docs-demo-canvas"><div class="docs-demo-viewport" data-width="${escHtml(defaultWidth)}"><div class="docs-demo-stage" data-demo-mount="${escHtml(demo.id)}"></div></div></div>`,
    footerHtml,
    '</section>',
  ]
    .filter(Boolean)
    .join('\n');
}

export function renderResponsiveTable(table, headingId) {
  const cols = table.columns || [];
  const rows = table.rows || [];
  const colVars = cols.map((c, idx) => `--col-${idx + 1}: "${String(c).replace(/["\\\r\n]/g, '')}"`).join('; ');
  const ths = cols.map((c) => `<th scope="col">${escHtml(c)}</th>`).join('');
  const isSigCol = (l) => /type|signature|element|flag|example/.test(l);
  const isDefCol = (l) => /default|return|exit/.test(l);
  const trs = rows
    .map((row) => {
      const cells = cols
        .map((colLabel, idx) => {
          const val = String(row[idx] ?? '');
          const colLow = String(colLabel || '').toLowerCase();
          if (idx === 0) {
            return colLow === 'need' || /`|\]\(|\*\*/.test(val)
              ? `<th scope="row">${formatInlineText(val)}</th>`
              : `<th scope="row"><code class="docs-api-name">${escHtml(val)}</code></th>`;
          }
          if (idx === 1 && isSigCol(colLow)) return `<td><code class="docs-api-sig">${escHtml(val)}</code></td>`;
          if (idx === 2 && isDefCol(colLow)) return `<td><code class="docs-api-default">${escHtml(val)}</code></td>`;
          return `<td>${formatInlineText(val)}</td>`;
        })
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('\n');

  return [
    `<div tabindex="0" role="region" aria-labelledby="${escHtml(headingId)}" class="docs-table-wrap">`,
    `  <table class="docs-table" style="${escHtml(colVars)}"><thead><tr>${ths}</tr></thead><tbody>\n${trs}\n</tbody></table>`,
    '</div>',
  ].join('\n');
}

function toRelHref(rootPrefix, targetRoute = '/') {
  if (!targetRoute || targetRoute === '/') return `${rootPrefix}index.html`;
  return `${rootPrefix}${String(targetRoute).replace(/^\/+|\/+$/g, '')}/index.html`;
}

function renderGalleryBlock(block, rootPrefix = './') {
  const isComponents = block.variant === 'components';
  const gridCls = isComponents ? 'docs-gallery-grid' : 'docs-sdk-grid';
  const cardCls = isComponents ? 'agy-card docs-gallery-card' : 'agy-card docs-sdk-card';
  const cards = (block.items || [])
    .map((it) => {
      const href = toRelHref(rootPrefix, it.route);
      const media =
        isComponents && it.previewId ? `  <div class="media docs-gallery-preview" data-gallery-preview="${escHtml(it.previewId)}"></div>` : '';
      return [
        `<article class="${cardCls}">`,
        media,
        `  <h3 class="docs-gallery-title"><a class="docs-card-link" href="${escHtml(href)}">${formatInlineText(it.title)}</a></h3>`,
        `  <p class="docs-gallery-desc">${formatInlineText(it.desc)}</p>`,
        '</article>',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');
  return `<div class="${gridCls}">\n${cards}\n</div>`;
}

function renderCalloutBlock(block) {
  const v = block.variant;
  const variantCls = v === 'warn' ? ' warn' : v === 'err' ? ' err' : v === 'ok' ? ' ok' : ' is-info';
  const iconKey = v === 'warn' || v === 'err' || v === 'ok' ? v : 'info';
  const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" class="agy-icon docs-callout-icon" aria-hidden="true"><path d="${CALLOUT_PATHS[iconKey]}"/></svg>`;
  const titleHtml = block.title ? `<strong>${escHtml(block.title)}:</strong> ` : '';
  return `<div class="agy-banner docs-callout${variantCls}">${iconSvg}<div class="docs-callout-body">${titleHtml}${formatInlineText(block.text)}</div></div>`;
}

export function renderSectionBlocksWithMeta(blocks = [], sectionId = 'sec', rootPrefix = './', opts = {}) {
  const subHeadings = [];
  const seen = opts.seenSlugs;
  const html = blocks
    .map((b, idx) => {
      if (b.type === 'p') return `<p class="docs-p">${formatInlineText(b.text)}</p>`;
      if (b.type === 'callout') return renderCalloutBlock(b);
      if (b.type === 'list') return `<ul class="docs-list">${(b.items || []).map((it) => `<li>${formatInlineText(it)}</li>`).join('')}</ul>`;
      if (b.type === 'code') return renderCodeBlock(b.code, b.lang || 'js', b.label || '');
      if (b.type === 'code-tabs') {
        return renderTabbedSnippets(b.tabs || [], `${sectionId}-tabs-${idx + 1}`, b.label || 'Command options', {
          syncKey: b.syncKey || '',
          wrapperClass: 'docs-code-frame',
        });
      }
      if (b.type === 'h3') {
        const h3Id = seen ? slugifyHeading(b.id || b.text, seen) : `${sectionId}-h3-${idx + 1}`;
        subHeadings.push({ id: h3Id, text: b.text, level: 3 });
        return `<h3 class="docs-h3" id="${escHtml(h3Id)}"><a class="docs-anchor" href="#${escHtml(h3Id)}">${formatInlineText(b.text)}</a></h3>`;
      }
      if (b.type === 'table') {
        const tblId = `${sectionId}-tbl-${idx + 1}`;
        if (b.heading) subHeadings.push({ id: tblId, text: b.heading, level: 3 });
        const cap = b.heading
          ? `<h3 class="docs-h3" id="${escHtml(tblId)}"><a class="docs-anchor" href="#${escHtml(tblId)}">${formatInlineText(b.heading)}</a></h3>`
          : `<span id="${escHtml(tblId)}" class="docs-sr-only">Table</span>`;
        return `${cap}\n${renderResponsiveTable(b, tblId)}`;
      }
      if (b.type === 'demo') {
        const demo = opts.inlineDemosMap?.get(b.id);
        if (!demo) return '';
        const hid = seen ? slugifyHeading(demo.id || demo.heading, seen) : demo.id;
        subHeadings.push({ id: hid, text: demo.heading, level: 3 });
        return renderDemoCard(demo, hid, { collapseCode: demo.collapseCode ?? !demo.defaultCodeOpen, headingTag: 'h3' });
      }
      if (b.type === 'gallery') return renderGalleryBlock(b, rootPrefix);
      return '';
    })
    .filter(Boolean)
    .join('\n');
  return { html, subHeadings };
}

export function renderSectionBlocks(blocks = [], sectionId = 'sec', rootPrefix = './') {
  return renderSectionBlocksWithMeta(blocks, sectionId, rootPrefix).html;
}
