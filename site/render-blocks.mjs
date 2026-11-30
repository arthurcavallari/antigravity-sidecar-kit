/**
 * @fileoverview Block, demo card, tabbed snippet, and responsive API table HTML renderers.
 */

import { escHtml, highlightCode } from '../scripts/highlight.mjs';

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

export function stripBackticks(rawText) {
  return String(rawText ?? '').replace(/`([^`]+)`/g, '$1');
}

function formatCodeSpans(rawText) {
  const src = String(rawText ?? '');
  return src
    .split(/(`[^`]+`)/g)
    .map((part) => {
      if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
        return `<code class="docs-inline-code">${escHtml(part.slice(1, -1))}</code>`;
      }
      return escHtml(part);
    })
    .join('');
}

export function formatInlineText(rawText) {
  const src = String(rawText ?? '');
  const out = [];
  const tokenRe = /(`[^`\r\n]+`|\[((?:`[^`\r\n]+`|[^`\]\r\n])+)\]\(((?:https?:\/\/|\.\.?\/|#)[^)\s]+)\))/g;
  let last = 0;
  let m;
  while ((m = tokenRe.exec(src)) !== null) {
    if (m.index > last) out.push(escHtml(src.slice(last, m.index)));
    if (m[0].startsWith('`')) {
      out.push(`<code class="docs-inline-code">${escHtml(m[0].slice(1, -1))}</code>`);
    } else {
      out.push(`<a class="docs-inline-link" href="${escHtml(m[3])}">${formatCodeSpans(m[2])}</a>`);
    }
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push(escHtml(src.slice(last)));
  return out.join('');
}

function renderCodeBlock(code, lang = 'js', label = '') {
  const rawEncoded = encodeURIComponent(String(code ?? ''));
  const highlighted = highlightCode(code, lang);
  const barTitle = label || String(lang || 'code').toUpperCase();
  return [
    '<div class="docs-code-frame" data-code-block>',
    '  <div class="docs-code-header">',
    `    <span class="docs-code-lang">${escHtml(barTitle)}</span>`,
    `    <button type="button" class="agy-btn agy-btn-xs agy-btn-ghost" data-snippet-copy data-raw-code="${rawEncoded}">Copy</button>`,
    '  </div>',
    `  <pre class="docs-pre"><code class="docs-code lang-${escHtml(lang)}">${highlighted}</code></pre>`,
    '</div>',
  ].join('\n');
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

export function renderInlineTocHtml(headings = []) {
  if (!headings.length) return '';
  const items = headings
    .map((h) => `<li><a class="docs-toc-link" href="#${escHtml(h.id)}">${escHtml(stripBackticks(h.text))}</a></li>`)
    .join('');
  return `<details class="docs-toc-inline"><summary class="docs-toc-inline-summary">On this page</summary><ul class="docs-toc-list">${items}</ul></details>`;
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

export function renderDemoCard(demo, headingId) {
  const defaultWidth = demo.defaultWidth || 'full';
  const snippets = Array.isArray(demo.snippets) ? demo.snippets : [];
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

  const snippetTabs = snippets
    .map((s, idx) => {
      const active = idx === 0;
      const tabId = `${escHtml(headingId)}-tab-${idx}`;
      return `<button type="button" role="tab" id="${tabId}" class="agy-tab${active ? ' active' : ''}" aria-selected="${active ? 'true' : 'false'}" tabindex="${active ? '0' : '-1'}" data-snippet-tab="${idx}"><span class="agy-tab-label">${escHtml(stripBackticks(s.label))}</span></button>`;
    })
    .join('');

  const snippetPanels = snippets
    .map((s, idx) => {
      const active = idx === 0;
      const tabId = `${escHtml(headingId)}-tab-${idx}`;
      const panelId = `${escHtml(headingId)}-panel-${idx}`;
      const stateAttrs = active ? ' tabindex="0"' : ' hidden="until-found"';
      const rawEncoded = encodeURIComponent(String(s.code ?? ''));
      const highlighted = highlightCode(s.code, s.lang || 'js');
      return `<div id="${panelId}" role="tabpanel" aria-labelledby="${tabId}" class="docs-snippet-panel" data-snippet-panel="${idx}" data-raw-code="${rawEncoded}"${stateAttrs}><pre class="docs-pre"><code class="docs-code lang-${escHtml(s.lang || 'js')}">${highlighted}</code></pre></div>`;
    })
    .join('\n');

  const firstRaw = snippets[0] ? encodeURIComponent(String(snippets[0].code ?? '')) : '';
  const footerHtml = snippets.length
    ? [
        '  <div class="docs-demo-code" data-snippet-group>',
        '    <div class="docs-demo-code-bar">',
        `      <div class="agy-tab-strip agy-tab-strip-sub" role="tablist" aria-label="${escHtml(stripBackticks(demo.heading))} code">${snippetTabs}</div>`,
        '      <div class="docs-demo-code-actions">',
        `        <button type="button" class="agy-btn agy-btn-xs agy-btn-secondary" data-snippet-copy data-raw-code="${firstRaw}">Copy</button>`,
        '      </div>',
        '    </div>',
        snippetPanels,
        '  </div>',
      ].join('\n')
    : '';

  const switcherHtml = demo.hideWidthSwitcher
    ? ''
    : `    <div class="agy-toggle-group docs-width-switcher" role="group" aria-label="Preview pane width">${widthButtons}</div>`;

  return [
    `<section class="docs-demo-card" id="${escHtml(headingId)}" data-demo-card>`,
    '  <div class="docs-demo-header">',
    '    <div class="docs-demo-heading-group">',
    `      <h2 class="docs-h2"><a class="docs-anchor" href="#${escHtml(headingId)}">${formatInlineText(demo.heading)}</a></h2>`,
    demo.description ? `      <p class="docs-demo-desc">${formatInlineText(demo.description)}</p>` : '',
    '    </div>',
    switcherHtml,
    '  </div>',
    '  <div class="docs-demo-canvas">',
    `    <div class="docs-demo-viewport" data-width="${escHtml(defaultWidth)}">`,
    `      <div class="docs-demo-stage" data-demo-mount="${escHtml(demo.id)}"></div>`,
    '    </div>',
    '  </div>',
    footerHtml,
    '</section>',
  ]
    .filter(Boolean)
    .join('\n');
}

export function renderResponsiveTable(table, headingId) {
  const cols = table.columns || [];
  const rows = table.rows || [];
  const colVars = cols
    .map((c, idx) => `--col-${idx + 1}: "${String(c).replace(/["\\\r\n]/g, '')}"`)
    .join('; ');

  const ths = cols.map((c) => `<th scope="col">${escHtml(c)}</th>`).join('');
  const trs = rows
    .map((row) => {
      const cells = cols
        .map((colLabel, idx) => {
          const val = String(row[idx] ?? '');
          const colLow = String(colLabel || '').toLowerCase();
          if (idx === 0) {
            if (colLow === 'need' || val.includes('`') || val.includes('](')) {
              return `<th scope="row">${formatInlineText(val)}</th>`;
            }
            return `<th scope="row"><code class="docs-api-name">${escHtml(val)}</code></th>`;
          }
          if (
            idx === 1 &&
            (colLow.includes('type') ||
              colLow.includes('signature') ||
              colLow.includes('element') ||
              colLow.includes('flag') ||
              colLow.includes('example'))
          ) {
            return `<td><code class="docs-api-sig">${escHtml(val)}</code></td>`;
          }
          if (idx === 2 && (colLow.includes('default') || colLow.includes('return') || colLow.includes('exit'))) {
            return `<td><code class="docs-api-default">${escHtml(val)}</code></td>`;
          }
          return `<td>${formatInlineText(val)}</td>`;
        })
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('\n');

  return [
    `<div tabindex="0" role="region" aria-labelledby="${escHtml(headingId)}" class="docs-table-wrap">`,
    `  <table class="docs-table" style="${escHtml(colVars)}">`,
    `    <thead><tr>${ths}</tr></thead>`,
    `    <tbody>\n${trs}\n    </tbody>`,
    '  </table>',
    '</div>',
  ].join('\n');
}

function toRelHref(rootPrefix, targetRoute = '/') {
  if (!targetRoute || targetRoute === '/') return `${rootPrefix}index.html`;
  const clean = String(targetRoute).replace(/^\/+|\/+$/g, '');
  return `${rootPrefix}${clean}/index.html`;
}

function renderGalleryBlock(block, rootPrefix = './') {
  const isComponents = block.variant === 'components';
  const gridCls = isComponents ? 'docs-gallery-grid' : 'docs-sdk-grid';
  const cardCls = isComponents ? 'agy-card docs-gallery-card' : 'agy-card docs-sdk-card';
  const cards = (block.items || [])
    .map((it) => {
      const href = toRelHref(rootPrefix, it.route);
      const media =
        isComponents && it.previewId
          ? `  <div class="media docs-gallery-preview" data-gallery-preview="${escHtml(it.previewId)}"></div>`
          : '';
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

export function renderSectionBlocks(blocks = [], sectionId = 'sec', rootPrefix = './') {
  return blocks
    .map((b, idx) => {
      if (b.type === 'p') {
        return `<p class="docs-p">${formatInlineText(b.text)}</p>`;
      }
      if (b.type === 'callout') {
        const variantCls = b.variant === 'warn' ? ' warn' : b.variant === 'err' ? ' err' : b.variant === 'ok' ? ' ok' : ' is-info';
        return `<div class="agy-banner${variantCls}"><div>${b.title ? `<strong>${escHtml(b.title)}:</strong> ` : ''}${formatInlineText(b.text)}</div></div>`;
      }
      if (b.type === 'list') {
        const lis = (b.items || []).map((it) => `<li>${formatInlineText(it)}</li>`).join('');
        return `<ul class="docs-list">${lis}</ul>`;
      }
      if (b.type === 'code') {
        return renderCodeBlock(b.code, b.lang || 'js', b.label || '');
      }
      if (b.type === 'table') {
        const tblId = `${sectionId}-tbl-${idx + 1}`;
        const cap = b.heading ? `<h3 class="docs-h3" id="${escHtml(tblId)}">${formatInlineText(b.heading)}</h3>` : `<span id="${escHtml(tblId)}" class="docs-sr-only">Table</span>`;
        return `${cap}\n${renderResponsiveTable(b, tblId)}`;
      }
      if (b.type === 'gallery') {
        return renderGalleryBlock(b, rootPrefix);
      }
      return '';
    })
    .filter(Boolean)
    .join('\n');
}
