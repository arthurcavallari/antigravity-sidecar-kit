/**
 * @fileoverview Zero-dependency syntax highlighter for JS/MJS, HTML, CSS, JSON, and Bash snippets.
 * Always escapes HTML metacharacters on every segment so raw tags can never inject into the DOM.
 */

export function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const JS_TOKEN_RE = new RegExp(
  [
    '(\\/\\*[\\s\\S]*?\\*\\/|\\/\\/[^\\n]*)',
    '(`(?:\\\\[\\s\\S]|[^\\\\`])*`|\'(?:\\\\.|[^\\\\\'\\n])*\'|"(?:\\\\.|[^\\\\"\\n])*")',
    '\\b(import|export|from|default|async|await|function|return|const|let|var|if|else|for|while|switch|case|break|continue|new|class|extends|try|catch|finally|throw|typeof|instanceof|in|of|true|false|null|undefined|void)\\b',
    '\\b(0x[0-9a-fA-F]+|\\d+(?:\\.\\d+)?)\\b',
    '(\\b[A-Z][A-Za-z0-9_]*\\b)',
  ].join('|'),
  'g'
);

const HTML_TAG_RE = /(<!--[\s\S]*?--!?>)|(<\/?[a-zA-Z][a-zA-Z0-9_-]*(?:\s+(?:[^<>"']|"[^"]*"|'[^']*')*)?\s*\/?>)/g;
const HTML_ATTR_RE = /(\s+)([.?]?[a-zA-Z0-9_:-]+)(?:(\s*=\s*)("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g;
const CSS_TOKEN_RE = /(\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(--[a-zA-Z0-9_-]+)|(@[a-zA-Z-]+)|\b(\d+(?:\.\d+)?(?:px|rem|em|vh|vw|dvh|dvw|svh|ms|s|%)?)\b/g;
const BASH_TOKEN_RE = /(#[^\n]*)|("(?:\\.|[^"\\])*"|'[^']*')|(\s--?[a-zA-Z0-9_-]+)|\b(npm|npx|node|cd|git|agy|mkdir|rm|cp)\b/g;
const JSON_TOKEN_RE = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;

function highlightWithRegex(source, regex, classifyMatch) {
  let out = '';
  let lastIdx = 0;
  for (const match of source.matchAll(regex)) {
    const idx = match.index ?? 0;
    if (idx > lastIdx) {
      out += escHtml(source.slice(lastIdx, idx));
    }
    out += classifyMatch(match);
    lastIdx = idx + match[0].length;
  }
  if (lastIdx < source.length) {
    out += escHtml(source.slice(lastIdx));
  }
  return out;
}

function formatHtmlTag(rawTag) {
  const openMatch = rawTag.match(/^(\/?[a-zA-Z][a-zA-Z0-9_-]*)([\s\S]*?)(\s*\/?)$/);
  if (!openMatch) {
    return escHtml(rawTag);
  }
  const tagName = openMatch[1];
  const attrPart = openMatch[2] || '';
  const closeSlash = openMatch[3] || '';
  const attrsHtml = highlightWithRegex(attrPart, HTML_ATTR_RE, (m) => {
    const ws = escHtml(m[1] || '');
    const name = `<span class="tok-attr">${escHtml(m[2])}</span>`;
    if (!m[3]) return `${ws}${name}`;
    return `${ws}${name}${escHtml(m[3])}<span class="tok-str">${escHtml(m[4] || '')}</span>`;
  });
  return `&lt;<span class="tok-tag">${escHtml(tagName)}</span>${attrsHtml}${escHtml(closeSlash)}&gt;`;
}

export function highlightCode(code, lang = 'js') {
  const src = String(code ?? '');
  const normalized = String(lang || 'text').toLowerCase();
  if (normalized === 'html' || normalized === 'xml' || normalized === 'svg') {
    return highlightWithRegex(src, HTML_TAG_RE, (m) => {
      if (m[1]) return `<span class="tok-com">${escHtml(m[1])}</span>`;
      const inner = m[2].slice(1, -1);
      return formatHtmlTag(inner);
    });
  }
  if (normalized === 'css') {
    return highlightWithRegex(src, CSS_TOKEN_RE, (m) => {
      if (m[1]) return `<span class="tok-com">${escHtml(m[1])}</span>`;
      if (m[2]) return `<span class="tok-str">${escHtml(m[2])}</span>`;
      if (m[3]) return `<span class="tok-attr">${escHtml(m[3])}</span>`;
      if (m[4]) return `<span class="tok-kw">${escHtml(m[4])}</span>`;
      return `<span class="tok-num">${escHtml(m[5])}</span>`;
    });
  }
  if (normalized === 'bash' || normalized === 'sh' || normalized === 'shell') {
    return highlightWithRegex(src, BASH_TOKEN_RE, (m) => {
      if (m[1]) return `<span class="tok-com">${escHtml(m[1])}</span>`;
      if (m[2]) return `<span class="tok-str">${escHtml(m[2])}</span>`;
      if (m[3]) return `<span class="tok-attr">${escHtml(m[3])}</span>`;
      return `<span class="tok-kw">${escHtml(m[4])}</span>`;
    });
  }
  if (normalized === 'json' || normalized === 'jsonc') {
    return highlightWithRegex(src, JSON_TOKEN_RE, (m) => {
      if (m[1]) {
        const cls = m[2] ? 'tok-attr' : 'tok-str';
        return `<span class="${cls}">${escHtml(m[1])}</span>${escHtml(m[2] || '')}`;
      }
      if (m[3]) return `<span class="tok-kw">${escHtml(m[3])}</span>`;
      return `<span class="tok-num">${escHtml(m[4])}</span>`;
    });
  }
  if (normalized === 'js' || normalized === 'mjs' || normalized === 'jsx' || normalized === 'ts') {
    return highlightWithRegex(src, JS_TOKEN_RE, (m) => {
      if (m[1]) return `<span class="tok-com">${escHtml(m[1])}</span>`;
      if (m[2]) return `<span class="tok-str">${escHtml(m[2])}</span>`;
      if (m[3]) return `<span class="tok-kw">${escHtml(m[3])}</span>`;
      if (m[4]) return `<span class="tok-num">${escHtml(m[4])}</span>`;
      return `<span class="tok-type">${escHtml(m[5])}</span>`;
    });
  }
  return escHtml(src);
}
