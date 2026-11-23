export default {
  id: 'ui-tagged-jsx',
  route: '/ui/tagged-jsx/',
  section: 'UI Foundations',
  title: 'Tagged JSX (`AgyUI.html`) & Core Runtime',
  description:
    'Zero-build tagged template compiler (`html`), hyperscript helper (`el`/`h`), XSS auto-escaping, authenticated `apiCall`, and visibility helpers.',
  uiModules: ['core'],
  subpaths: ['./ui'],
  coveredBrowserGlobals: {
    AgyUI: ['html', 'el', 'h', 'clear', 'escHtml', 'esc', 'apiCall', 'VISIBILITY_MESSAGE_TYPE', 'readHostVisibility'],
  },
  demos: [
    {
      id: 'jsx-reactive-list',
      heading: 'Zero-Build `AgyUI.html` Tagged JSX Demo',
      description:
        'Type plain text or HTML tags like `<img onerror=alert(1)>` into the input — interpolated strings become safe DOM `Text` nodes automatically while `onClick`, `onChange`, and `?checked` bind directly.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `const { html, clear } = window.AgyUI;

const card = html\`
  <div class="agy-card" dataset=\${{ itemId: 42 }}>
    <agy-tab-strip .tabs=\${tabs} onTabSelect=\${(e) => selectTab(e.detail.id)}></agy-tab-strip>
    <button
      type="button"
      class="agy-btn agy-btn-primary"
      ?disabled=\${isSaving}
      onClick=\${handleSave}
    >
      \${untrustedUserLabel}
    </button>
  </div>
\`;`,
        },
        {
          label: 'Hyperscript (el / h) & apiCall',
          lang: 'js',
          code: `const { el, clear, apiCall } = window.AgyUI;

const data = await apiCall('/api/overview', { refresh: true });
clear(containerEl);
containerEl.appendChild(
  el('div', { className: 'agy-card' }, el('strong', {}, data.title))
);`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'html-binding-syntax',
      heading: '`AgyUI.html` Attribute & Child Binding Rules',
      columns: ['Syntax', 'Example', 'Behavior'],
      rows: [
        ['on<Event>=${fn}', 'onClick=${save} / onTabSelect=${fn}', 'Binds `addEventListener`; maps `onTab*` and `onSplit*` camelCase names to kebab-case custom events (`tab-select`, `split-resize`).'],
        ['.prop=${val}', '.tabs=${items} / .options=${opts}', 'Assigns JS property `node[prop] = val` directly (ideal for Custom Element arrays/objects).'],
        ['?attr=${bool}', '?disabled=${busy} / ?checked=${on}', 'Toggles boolean attribute presence via `setAttribute(attr, "")` / `removeAttribute(attr)`.'],
        ['dataset=${obj}', 'dataset=${{ tabId: "logs" }}', 'Copies defined entries into `node.dataset`.'],
        ['style=${objOrStr}', 'style=${{ gap: "8px", "--col": 2 }}', 'Applies inline style string or object (including `--*` custom properties via `style.setProperty`).'],
        ['ref=${fnOrObj}', 'ref=${(el) => (inputEl = el)}', 'Invokes callback with the created element or assigns `ref.current = el`.'],
        ['<>...</>', '<><span>A</span><span>B</span></>', 'Returns a `DocumentFragment` containing multiple root nodes; `null`, `false`, `true`, and `undefined` children are ignored.'],
      ],
    },
    {
      id: 'core-runtime-api',
      heading: 'Core DOM & Runtime Helpers (`window.AgyUI`)',
      columns: ['Symbol', 'Signature', 'Return', 'Description'],
      rows: [
        ['html', 'html`...`', 'HTMLElement | DocumentFragment', 'Compiles JSX-like template literal once per `TemplateStringsArray` (`WeakMap` cache) and returns live DOM nodes.'],
        ['el / h', 'el(tag, attrs?, ...children)', 'HTMLElement | SVGElement | DocumentFragment', 'Hyperscript element builder (`h` is an alias for `el`); automatically uses SVG namespace for `<svg>`, `<path>`, etc.'],
        ['clear', 'clear(el)', 'void', 'Removes all child nodes from `el` via `replaceChildren()`.'],
        ['escHtml / esc', 'escHtml(str)', 'string', 'Escapes `&`, `<`, `>`, `"`, and `\'` (`&#39;`) for safe string-template helpers (`esc` aliases `escHtml`).'],
        ['apiCall', 'apiCall(path, body = {}, init = {})', 'Promise<any>', 'POSTs JSON via `window.sidecar.fetch` (or `fetch` with `X-Sidecar-Token` from `?token=` / `window.__AGY_TOKEN__`) and throws on `!res.ok` or `data.ok === false`.'],
        ['VISIBILITY_MESSAGE_TYPE', '"sidecar-visibility"', 'string', 'Host `postMessage` event `data.type` emitted when a sidecar iframe enters or leaves view.'],
        ['readHostVisibility', 'readHostVisibility(msgData)', 'boolean | null', 'Extracts `Boolean(msgData.payload.visible)` from a `sidecar-visibility` message, or `null` if unrelated.'],
      ],
    },
  ],
};
