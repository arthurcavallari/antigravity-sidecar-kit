/**
 * @fileoverview Compiles structured page descriptors into per-page Markdown, llms.txt, and llms-full.txt bundles.
 */

import { pageEntryPoints } from './page-meta.mjs';

function joinSiteUrl(siteUrl, route) {
  const cleanBase = String(siteUrl || '').replace(/\/+$/, '');
  const cleanRoute = route === '/' ? '/' : `/${String(route || '').replace(/^\/+|\/+$/g, '')}/`;
  return `${cleanBase}${cleanRoute}`;
}

function wrapCodeSpan(raw) {
  const s = String(raw ?? '').trim();
  if (!s || s === '—' || s.startsWith('`') || s.startsWith('[') || s.startsWith('**')) return s;
  const fence = s.includes('`') ? '``' : '`';
  const pad = s.startsWith('`') || s.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${s}${pad}${fence}`;
}

function isRawCodeColumn(colLabel, idx) {
  const colLow = String(colLabel || '').toLowerCase();
  if (idx === 0) return colLow !== 'need';
  if (idx === 1) return /type|signature|element|flag|example/.test(colLow);
  if (idx === 2) return /default|return|exit/.test(colLow);
  return false;
}

function resolveMarkdownLinks(text, pageUrl = '') {
  const s = String(text ?? '');
  if (!pageUrl) return s;
  return s.replace(/\]\((\.\.?\/[^)\s]+)\)/g, (match, relHref) => {
    try {
      const abs = new URL(relHref, pageUrl).href.replace(/\/index\.html(#|$)/, '/$1');
      return `](${abs})`;
    } catch {
      return match;
    }
  });
}

function renderMarkdownTable(columns, rows, pageUrl = '') {
  const header = `| ${columns.join(' | ')} |`;
  const divider = `| ${columns.map(() => '---').join(' | ')} |`;
  const body = rows.map((row) => {
    const cells = columns.map((col, idx) => {
      let cell = resolveMarkdownLinks(String(row[idx] ?? '').replace(/\n/g, ' '), pageUrl);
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

function renderDemoMarkdownLines(demo, headingPrefix = '##', pageUrl = '') {
  const out = [`${headingPrefix} ${demo.heading}`];
  if (demo.description) out.push('', resolveMarkdownLinks(demo.description, pageUrl));
  const subPrefix = headingPrefix === '###' ? '####' : '###';
  for (const snip of demo.snippets || []) {
    out.push('', `${subPrefix} ${snip.label}`, `\`\`\`${snip.lang || 'js'}`, String(snip.code || '').trimEnd(), '```');
  }
  out.push('');
  return out;
}

export function renderPageMarkdown(page, siteUrl = '') {
  const lines = [];
  const ep = pageEntryPoints(page);
  const pageUrl = siteUrl ? joinSiteUrl(siteUrl, page.route) : '';
  const allDemos = page.demos || [];
  const topLevelDemos = allDemos.filter((d) => !d.inlineOnly);
  const inlineDemosMap = new Map(allDemos.filter((d) => d.inlineOnly).map((d) => [d.id, d]));

  lines.push(`# ${page.title}`, '');
  if (pageUrl) lines.push(`URL: ${pageUrl}`);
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
  lines.push('', resolveMarkdownLinks(page.description, pageUrl), '');
  const coverage = renderCoverageLines(page);
  if (coverage.length) lines.push(...coverage, '');

  for (const demo of topLevelDemos) {
    lines.push(...renderDemoMarkdownLines(demo, '##', pageUrl));
  }

  for (const sec of page.sections || []) {
    lines.push(`## ${sec.heading}`, '');
    for (const block of sec.blocks || []) {
      if (block.type === 'p') {
        lines.push(resolveMarkdownLinks(block.text, pageUrl), '');
      } else if (block.type === 'callout') {
        const tag = block.variant === 'warn' || block.variant === 'err' ? 'Warning' : 'Note';
        const heading = block.title ? `${tag}: ${block.title}` : tag;
        lines.push(`> **${heading}:** ${resolveMarkdownLinks(block.text, pageUrl)}`, '');
      } else if (block.type === 'list') {
        for (const item of block.items || []) lines.push(`- ${resolveMarkdownLinks(item, pageUrl)}`);
        lines.push('');
      } else if (block.type === 'code') {
        if (block.label) lines.push(`File: \`${block.label}\``);
        lines.push(`\`\`\`${block.lang || 'js'}`, String(block.code || '').trimEnd(), '```', '');
      } else if (block.type === 'code-tabs') {
        for (const tab of block.tabs || []) {
          lines.push(`#### ${tab.label}`, `\`\`\`${tab.lang || 'bash'}`, String(tab.code || '').trimEnd(), '```', '');
        }
      } else if (block.type === 'h3') {
        lines.push(`### ${block.text}`, '');
      } else if (block.type === 'table') {
        if (block.heading) lines.push(`### ${block.heading}`, '');
        lines.push(renderMarkdownTable(block.columns || [], block.rows || [], pageUrl), '');
      } else if (block.type === 'demo') {
        const demo = inlineDemosMap.get(block.id);
        if (demo) lines.push(...renderDemoMarkdownLines(demo, '###', pageUrl));
      } else if (block.type === 'gallery') {
        for (const item of block.items || []) {
          const itemHref = siteUrl
            ? joinSiteUrl(siteUrl, item.route)
            : item.route === '/'
              ? './index.html'
              : `./${String(item.route).replace(/^\/+|\/+$/g, '')}/index.html`;
          lines.push(`- [${item.title}](${itemHref}): ${resolveMarkdownLinks(item.desc, pageUrl)}`);
        }
        lines.push('');
      }
    }
  }

  for (const tbl of page.apiTables || []) {
    lines.push(`## ${tbl.heading}`, '', renderMarkdownTable(tbl.columns || [], tbl.rows || [], pageUrl), '');
  }

  if (page.a11y?.length) {
    lines.push('## Keyboard & Accessibility', '');
    for (const note of page.a11y) lines.push(`- ${resolveMarkdownLinks(note, pageUrl)}`);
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
    indexLines.push(`## ${sec}`, '');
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
