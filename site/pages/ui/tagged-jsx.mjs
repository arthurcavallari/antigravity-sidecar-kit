export default {
  id: 'ui-tagged-jsx',
  route: '/ui/tagged-jsx/',
  section: 'UI System',
  title: 'HTML Templates (`AgyUI.html`) & Core Runtime',
  description:
    'Build DOM with the `AgyUI.html` tagged template, the `el`/`h` hyperscript helper, `apiCall`, and the host visibility helpers.',
  uiModules: ['core', 'controls', 'surfaces'],
  subpaths: ['./ui'],
  coveredBrowserGlobals: {
    AgyUI: ['html', 'el', 'h', 'clear', 'escHtml', 'esc', 'apiCall', 'VISIBILITY_MESSAGE_TYPE', 'readHostVisibility'],
  },
  sections: [
    {
      id: 'html-template-safety',
      heading: 'Escaping and Sanitizing',
      blocks: [
        {
          type: 'p',
          text: 'Interpolated children are inserted as `Text` nodes, so markup in strings is not parsed. Attribute values are not sanitized, and an `innerHTML=${…}` attribute inserts raw HTML. The syntax is HTML in a tagged template literal with lit-style `.prop` and `?attr` prefixes, not JSX: there is no transpile step.',
        },
      ],
    },
  ],
  demos: [
    {
      id: 'jsx-reactive-list',
      heading: '`AgyUI.html` checklist demo',
      description:
        'Type plain text or an HTML tag such as `<img onerror=alert(1)>` into the input. Interpolated strings are inserted as `Text` nodes, so the tag is shown as text and not parsed. `onClick`, `onChange`, and `?checked` bind directly.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'AgyUI.html template',
          lang: 'js',
          code: `const { html, clear } = window.AgyUI; // requires 'controls' & 'surfaces'
let items = [{ id: 1, text: 'First item', done: false }];
let draft = '';
const addItem = (root) => {
  if (!draft.trim()) return;
  items = [...items, { id: Date.now(), text: draft.trim(), done: false }];
  draft = '';
  render(root);
};
function render(root) {
  clear(root);
  root.appendChild(html\`<div class="agy-card">
    <input class="agy-input" .value=\${draft} onInput=\${(e) => { draft = e.target.value; }} />
    <button type="button" class="agy-btn agy-btn-primary" onClick=\${() => addItem(root)}>
      Add
    </button>
    \${items.map((it) => html\`<div>
      <agy-switch size="sm" ?checked=\${it.done}
        onChange=\${(ev) => { it.done = ev.detail.checked; render(root); }}></agy-switch>
      <span>\${it.text}</span>
    </div>\`)}
  </div>\`);
}
render(document.getElementById('app'));`,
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
        ['on<Event>=${fn}', 'onClick=${save} / onTabSelect=${fn}', 'Binds `addEventListener`; maps `onTab*` and `onSplit*` camelCase names to kebab-case custom events (`tab-select`, `split-resize`; `onTabContextMenu` maps to `tab-contextmenu`). Other camelCase names are lower-cased without hyphens, so `onToggleChange` listens for `togglechange`. Non-function values are ignored.'],
        ['on-<name>=${fn}', 'on-toggle-change=${fn}', 'Listens for `<name>` exactly as written. Use for kebab-case custom events not starting with `tab`/`split`.'],
        ['.prop=${val}', '.tabs=${items} / .options=${opts}', 'Assigns JS property `node[prop] = val` directly (use for arrays and objects passed to Custom Elements).'],
        ['?attr=${bool}', '?disabled=${busy} / ?checked=${on}', 'Sets or removes the attribute only. Use a plain `disabled=${bool}` to also set the DOM property.'],
        ['dataset=${obj}', 'dataset=${{ tabId: "logs" }}', 'Copies defined entries into `node.dataset`.'],
        ['style=${objOrStr}', 'style=${{ gap: "8px", "--col": 2 }}', 'Applies inline style string or object (including `--*` custom properties via `style.setProperty`).'],
        ['ref=${fnOrObj}', 'ref=${(el) => (inputEl = el)}', 'Invokes callback with the created element or assigns `ref.current = el`.'],
        ['${array}', '${items.map((i) => html`<li>${i}</li>`)}', 'Arrays and iterables are flattened into children.'],
        ['attr="a ${b}"', 'class="pill ${state}"', 'Parts are concatenated into one string; `false`/`null`/`undefined` become an empty string.'],
        ['<>...</>', '<><span>A</span><span>B</span></>', 'Returns a `DocumentFragment` containing multiple root nodes; `null`, `false`, `true`, and `undefined` children are ignored.'],
      ],
    },
    {
      id: 'core-runtime-api',
      heading: 'Core DOM & Runtime Helpers (`window.AgyUI`)',
      columns: ['Symbol', 'Signature', 'Return', 'Description'],
      rows: [
        ['html', 'html`...`', 'Element | DocumentFragment', 'Parses the template once per call site (cached by `TemplateStringsArray`). Returns the element when the template has exactly one top-level element (an `SVGElement` for a root `<svg>`), otherwise a `DocumentFragment`.'],
        ['el / h', 'el(tag, attrs?, ...children)', 'HTMLElement | SVGElement | DocumentFragment', 'Hyperscript element builder (`h` is an alias for `el`); uses the SVG namespace for `<svg>`, `<path>`, etc.'],
        ['clear', 'clear(el)', 'void', 'Removes all child nodes from `el` via `replaceChildren()`.'],
        ['escHtml / esc', 'escHtml(str)', 'string', 'Escapes `&`, `<`, `>`, `"`, and `\'` (`&#39;`) for string-template helpers (`esc` aliases `escHtml`).'],
        ['apiCall', 'apiCall(path, body = {}, init = {})', 'Promise<any>', 'Sends `path` with `fetch` (`window.sidecar.fetch` when present), defaulting to POST with a JSON body. Adds `X-Sidecar-Token` from `?token=` or `window.__AGY_TOKEN__`. `init` overrides method/headers. Resolves the parsed JSON (`{}` if the body is not JSON). Throws `Error(data.error || \'HTTP <status>\')` when `!res.ok` or `data.ok === false`.'],
        ['VISIBILITY_MESSAGE_TYPE', '"sidecar-visibility"', 'string', 'Host `postMessage` event `data.type` emitted when a sidecar iframe enters or leaves view.'],
        ['readHostVisibility', 'readHostVisibility(msgData)', 'boolean | null', 'Returns `msgData.payload.visible` when `msgData.type === \'sidecar-visibility\'` and `visible` is a boolean; otherwise `null`.'],
      ],
    },
  ],
};
