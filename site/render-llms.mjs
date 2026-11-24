/**
 * @fileoverview Compiles structured page descriptors into llms.txt and llms-full.txt bundles.
 */

function joinSiteUrl(siteUrl, route) {
  const cleanBase = String(siteUrl || '').replace(/\/+$/, '');
  const cleanRoute = route === '/' ? '/' : `/${String(route || '').replace(/^\/+|\/+$/g, '')}/`;
  return `${cleanBase}${cleanRoute}`;
}

function renderMarkdownTable(columns, rows) {
  const header = `| ${columns.join(' | ')} |`;
  const divider = `| ${columns.map(() => '---').join(' | ')} |`;
  const body = rows.map((row) => {
    const cells = columns.map((_, idx) => String(row[idx] ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' '));
    return `| ${cells.join(' | ')} |`;
  });
  return [header, divider, ...body].join('\n');
}

function renderPageMarkdown(page, siteUrl) {
  const lines = [];
  lines.push(`# ${page.title}`);
  lines.push('');
  lines.push(`URL: ${joinSiteUrl(siteUrl, page.route)}`);
  if (page.subpaths?.length) {
    lines.push(`Subpaths: ${page.subpaths.map((s) => `\`antigravity-sidecar-kit${s === '.' ? '' : s.slice(1)}\``).join(', ')}`);
  }
  if (page.uiModules?.length) {
    lines.push(`AgyUI Modules: ${page.uiModules.map((m) => `\`${m}\``).join(', ')}`);
  }
  lines.push('');
  lines.push(page.description);
  lines.push('');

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
        lines.push(`> **${block.title || 'Note'}:** ${block.text}`);
        lines.push('');
      } else if (block.type === 'list') {
        for (const item of block.items || []) {
          lines.push(`- ${item}`);
        }
        lines.push('');
      } else if (block.type === 'code') {
        lines.push(`\`\`\`${block.lang || 'js'}`);
        lines.push(String(block.code || '').trimEnd());
        lines.push('```');
        lines.push('');
      } else if (block.type === 'table') {
        lines.push(renderMarkdownTable(block.columns || [], block.rows || []));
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
    lines.push(renderMarkdownTable(tbl.columns || [], tbl.rows || []));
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

export function renderLlmsFiles(pages = [], siteUrl = 'https://arthurcavallari.github.io/antigravity-sidecar-kit') {
  const grouped = new Map();
  for (const page of pages) {
    const sec = page.section || 'Documentation';
    if (!grouped.has(sec)) grouped.set(sec, []);
    grouped.get(sec).push(page);
  }

  const indexLines = [
    '# Antigravity Sidecar Kit (`antigravity-sidecar-kit`)',
    '',
    '> Zero-dependency Node.js SDK, Light-DOM UI component library (`AgyUI` & `AgyShell`), archetype scaffolder (`create-agy`), and packaging CLI for Google Antigravity sidecars and native plugins.',
    '',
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
    '# Antigravity Sidecar Kit — Complete Reference (`llms-full.txt`)',
    '',
    ...pages.map((page) => renderPageMarkdown(page, siteUrl)),
  ];

  return {
    llmsTxt: `${indexLines.join('\n').trimEnd()}\n`,
    llmsFullTxt: `${fullBlocks.join('\n\n---\n\n').trimEnd()}\n`,
  };
}
