export default {
  id: 'components-inputs',
  route: '/components/inputs/',
  section: 'Components',
  title: 'Inputs, Search & Select',
  description:
    'Antigravity Customizations-matched search boxes (`.agy-search-box`), pill selects (`.agy-select`), text fields (`.agy-input`), and labelled form stacks (`renderField`).',
  uiModules: ['controls'],
  subpaths: ['./ui'],
  coveredBrowserGlobals: {
    AgyUI: ['renderField'],
  },
  demos: [
    {
      id: 'inputs-search-select',
      heading: 'Search Box & Pill Select',
      description:
        '`.agy-search-input` is a 32px pill filled with `--agy-sunken` and a leading 8px icon; `.agy-select` sets an opaque `--agy-card` background on `<option>` and `<optgroup>` so Chromium dropdown lists stay legible in dark mode.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<div class="agy-search-box">
  <input type="search" class="agy-search-input" placeholder="Search trajectories..." />
</div>
<select class="agy-select" aria-label="Filter tier">
  <option value="all">All Tiers</option>
  <option value="t1">Tier 1 — Telemetry</option>
</select>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `const { html, iconEl } = window.AgyUI;

const filterBar = html\`
  <div class="agy-toolbar">
    <div class="agy-search-box">
      \${iconEl('search', 15, 'agy-search-icon')}
      <input type="search" class="agy-search-input" placeholder="Filter..." onInput=\${onFilter} />
    </div>
  </div>
\`;`,
        },
      ],
    },
    {
      id: 'inputs-form-fields',
      heading: 'Labelled Form Fields, Textarea & Invalid State (`renderField`)',
      description:
        '`AgyUI.renderField()` wires `<label for="...">`, `aria-required`, and `aria-describedby` help text automatically. Add `.is-invalid` on `.agy-form-field` or `aria-invalid="true"` on `.agy-input` for error styling.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<div class="agy-form-field">
  <label class="agy-field-label" for="sc-id">Sidecar Identifier</label>
  <input id="sc-id" type="text" class="agy-input" placeholder="my-sidecar" aria-describedby="sc-id-help" required />
  <p id="sc-id-help" class="agy-field-help">Lowercase kebab-case ID.</p>
</div>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `const fieldHtml = window.AgyUI.renderField({
  id: 'sidecar-id',
  label: 'Sidecar Identifier',
  placeholder: 'my-sidecar',
  help: 'Lowercase kebab-case directory name.',
  required: true,
  multiline: false, // true renders <textarea class="agy-input">
});`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'inputs-api',
      heading: 'Form Controls API & Classes',
      columns: ['Symbol / Class', 'Signature / Element', 'Description'],
      rows: [
        ['renderField', 'renderField({ id, label?, help?, placeholder?, value?, type?, required?, multiline?, attrs? })', 'Throws if `id` is omitted; returns escaped `.agy-form-field` HTML with linked `<label>` and `#<id>-help` description.'],
        ['.agy-search-box / .agy-search-input', 'div > svg + input[type="search"]', '32px pill search input with leading icon highlight on `:focus-within`.'],
        ['.agy-select', 'select.agy-select', '28px pill `<select>` with opaque `--agy-card` option list styling.'],
        ['.agy-input', 'input.agy-input / textarea.agy-input', '32px pill text input (`12px` radius with `min-height: 64px` and vertical resize when applied to `<textarea>`).'],
        ['.agy-form-field.is-invalid', 'Modifier class', 'Tints both `.agy-input` border and `.agy-field-help` text with `--agy-err`.'],
      ],
    },
  ],
};
