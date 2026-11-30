/**
 * @fileoverview Compiles structured page descriptors into llms.txt and llms-full.txt bundles.
 */

import { pageEntryPoints } from './page-meta.mjs';

function joinSiteUrl(siteUrl, route) {
  const cleanBase = String(siteUrl || '').replace(/\/+$/, '');
  const cleanRoute = route === '/' ? '/' : `/${String(route || '').replace(/^\/+|\/+$/g, '')}/`;
  return `${cleanBase}${cleanRoute}`;
}

function wrapCodeSpan(raw) {
  const s = String(raw ?? '').trim();
  if (!s || s === '—' || s.startsWith('`') || s.startsWith('[')) return s;
  const fence = s.includes('`') ? '``' : '`';
  const pad = s.startsWith('`') || s.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${s}${pad}${fence}`;
}

function isRawCodeColumn(colLabel, idx) {
  const colLow = String(colLabel || '').toLowerCase();
  if (idx === 0) return colLow !== 'need';
  if (idx === 1) {
    return (
      colLow.includes('type') ||
      colLow.includes('signature') ||
      colLow.includes('element') ||
      colLow.includes('flag') ||
      colLow.includes('example')
    );
  }
  if (idx === 2) {
    return colLow.includes('default') || colLow.includes('return') || colLow.includes('exit');
  }
  return false;
}

function renderMarkdownTable(columns, rows, siteUrl = '') {
  const header = `| ${columns.join(' | ')} |`;
  const divider = `| ${columns.map(() => '---').join(' | ')} |`;
  const body = rows.map((row) => {
    const cells = columns.map((col, idx) => {
      let cell = String(row[idx] ?? '').replace(/\n/g, ' ');
      if (siteUrl) {
        cell = cell.replace(/\]\(\.\.\/([^)#]+)\/index\.html(#[^)]+)?\)/g, (_, slug, hash = '') => {
          return `](${joinSiteUrl(siteUrl, `/sdk/${slug}/`)}${hash})`;
        });
      }
      if (isRawCodeColumn(col, idx)) cell = wrapCodeSpan(cell);
      return cell.replace(/(?<!\\)\|/g, '\\|');
    });
    return `| ${cells.join(' | ')} |`;
  });
  return [header, divider, ...body].join('\n');
}

function listLine(label, items) {
  return items?.length ? `- ${label}: ${items.join(', ')}` : '';
}

/** Machine-readable "what can I import from where" lines built from the page's covered* inventories. */
function renderCoverageLines(page) {
  const pkgSpec = (subpath) => `antigravity-sidecar-kit${subpath === '.' ? '' : subpath.slice(1)}`;
  return [
    ...Object.entries(page.coveredExports || {}).map(([subpath, names]) =>
      listLine(`Exports (\`${pkgSpec(subpath)}\`)`, names)
    ),
    ...Object.entries(page.coveredBrowserGlobals || {}).map(([name, keys]) =>
      keys?.length ? `- Browser globals: window.${name}.{${keys.join(', ')}}` : ''
    ),
    listLine('Custom elements', (page.coveredElements || []).map((tag) => `<${tag}>`)),
    listLine('Icons', page.coveredIcons),
  ].filter(Boolean);
}

function renderPageMarkdown(page, siteUrl) {
  const lines = [];
  const ep = pageEntryPoints(page);
  lines.push(`# ${page.title}`);
  lines.push('');
  lines.push(`URL: ${joinSiteUrl(siteUrl, page.route)}`);
  if (ep.imports.length) {
    lines.push(`Subpaths: ${ep.imports.map((s) => `\`antigravity-sidecar-kit${s === '.' ? '' : s.slice(1)}\``).join(', ')}`);
  }
  if (ep.cli) lines.push('CLI: `npx antigravity-sidecar-kit` (bin entry point, not an import subpath)');
  if (ep.browserShell) lines.push('Browser API: `window.AgyShell` (loaded by `<script src="/shell.js">`)');
  if (ep.browserUi) {
    lines.push(
      `Browser API: \`window.AgyUI\` (loaded by \`<script src="/ui.js">\`; server must include modules: ${ep.modules.join(', ')})`
    );
  }
  lines.push('');
  lines.push(page.description);
  lines.push('');
  const coverage = renderCoverageLines(page);
  if (coverage.length) lines.push(...coverage, '');

  for (const demo of page.demos || []) {
    lines.push(`## ${demo.heading}`);
    if (demo.description) {
      lines.push('');
      lines.push(demo.description);
    }
    for (const snip of demo.snippets || []) {
      lines.push('');
      lines.push(`### ${snip.label}`);
      lines.push(`\`\`\`${snip.lang || 'js'}`);
      lines.push(String(snip.code || '').trimEnd());
      lines.push('```');
    }
    lines.push('');
  }

  for (const sec of page.sections || []) {
    lines.push(`## ${sec.heading}`);
    lines.push('');
    for (const block of sec.blocks || []) {
      if (block.type === 'p') {
        lines.push(block.text);
        lines.push('');
      } else if (block.type === 'callout') {
        const tag = block.variant === 'warn' || block.variant === 'err' ? 'Warning' : 'Note';
        const heading = block.title ? `${tag}: ${block.title}` : tag;
        lines.push(`> **${heading}:** ${block.text}`);
        lines.push('');
      } else if (block.type === 'list') {
        for (const item of block.items || []) {
          lines.push(`- ${item}`);
        }
        lines.push('');
      } else if (block.type === 'code') {
        if (block.label) lines.push(`File: \`${block.label}\``);
        lines.push(`\`\`\`${block.lang || 'js'}`);
        lines.push(String(block.code || '').trimEnd());
        lines.push('```');
        lines.push('');
      } else if (block.type === 'table') {
        if (block.heading) lines.push(`### ${block.heading}`, '');
        lines.push(renderMarkdownTable(block.columns || [], block.rows || [], siteUrl));
        lines.push('');
      } else if (block.type === 'gallery') {
        for (const item of block.items || []) {
          lines.push(`- [${item.title}](${joinSiteUrl(siteUrl, item.route)}): ${item.desc}`);
        }
        lines.push('');
      }
    }
  }

  for (const tbl of page.apiTables || []) {
    lines.push(`## ${tbl.heading}`);
    lines.push('');
    lines.push(renderMarkdownTable(tbl.columns || [], tbl.rows || [], siteUrl));
    lines.push('');
  }

  if (page.a11y?.length) {
    lines.push('## Keyboard & Accessibility');
    lines.push('');
    for (const note of page.a11y) {
      lines.push(`- ${note}`);
    }
    lines.push('');
  }

  return lines.join('\n').trimEnd();
}

export function renderLlmsFiles(
  pages = [],
  siteUrl = 'https://arthurcavallari.github.io/antigravity-sidecar-kit',
  { version } = {}
) {
  const grouped = new Map();
  for (const page of pages) {
    const sec = page.section || 'Documentation';
    if (!grouped.has(sec)) grouped.set(sec, []);
    grouped.get(sec).push(page);
  }
  const versionNote = version ? `> Documents antigravity-sidecar-kit@${version}.` : '';

  const indexLines = [
    '# Antigravity Sidecar Kit (`antigravity-sidecar-kit`)',
    '',
    '> Node.js server helpers, a browser UI component library (`window.AgyUI`, `window.AgyShell`), and a CLI for building Google Antigravity sidecars and native plugins.',
    '',
    ...(versionNote ? [versionNote, ''] : []),
    `- [Full LLM Reference Bundle](${joinSiteUrl(siteUrl, '/').replace(/\/$/, '')}/llms-full.txt): Complete single-file SDK, CLI, and AgyUI component documentation.`,
    '',
  ];

  for (const [sec, items] of grouped.entries()) {
    indexLines.push(`## ${sec}`);
    indexLines.push('');
    for (const page of items) {
      indexLines.push(`- [${page.title}](${joinSiteUrl(siteUrl, page.route)}): ${page.description}`);
    }
    indexLines.push('');
  }

  const fullBlocks = [
    ['# Antigravity Sidecar Kit: Complete Reference (llms-full.txt)', versionNote].filter(Boolean).join('\n\n'),
    ...pages.map((page) => renderPageMarkdown(page, siteUrl)),
  ];

  return {
    llmsTxt: `${indexLines.join('\n').trimEnd()}\n`,
    llmsFullTxt: `${fullBlocks.join('\n\n---\n\n').trimEnd()}\n`,
  };
}
