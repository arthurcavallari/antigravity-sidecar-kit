export default {
  id: 'components-switch',
  route: '/components/switch/',
  section: 'Components',
  title: 'Switch',
  description:
    'Accessible binary toggle (`<agy-switch>`, `renderSwitch`, `syncSwitchState`) wrapping a native `<button role="switch">` with Medium (`44×24px`) and Small (`28×16px`) sizes.',
  uiModules: ['controls'],
  subpaths: ['./ui'],
  coveredElements: ['agy-switch'],
  coveredBrowserGlobals: {
    AgyUI: ['renderSwitch', 'syncSwitchState'],
  },
  demos: [
    {
      id: 'switch-sizes-states',
      heading: 'Switch Sizes, Disabled States & Programmatic Sync',
      description:
        'Click or press `Space` / `Enter` on focused switches, or toggle state externally via `AgyUI.syncSwitchState()`.',
      defaultWidth: 'full',
      snippets: [
        {
          label: 'HTML / Custom Element',
          lang: 'html',
          code: `<agy-switch checked title="Enable live telemetry"></agy-switch>
<agy-switch size="sm" checked title="Compact card switch"></agy-switch>
<agy-switch disabled title="Unavailable"></agy-switch>`,
        },
        {
          label: 'AgyUI.html (JSX)',
          lang: 'js',
          code: `const { html } = window.AgyUI;

const toggleRow = html\`
  <label class="docs-demo-row">
    <span>Auto-restart sidecar</span>
    <agy-switch
      size="sm"
      ?checked=\${enabled}
      ?disabled=\${saving}
      onChange=\${(e) => updateConfig(e.detail.checked)}
    ></agy-switch>
  </label>
\`;`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'switch-api',
      heading: '`<agy-switch>` & Switch Helpers API',
      columns: ['Symbol / Attribute', 'Type', 'Default', 'Description'],
      rows: [
        ['<agy-switch>', 'Custom Element', '—', 'Light-DOM switch dispatching `change` (`CustomEvent` with `{ detail: { checked: boolean } }`).'],
        ['checked', 'boolean', 'false', 'Reflected boolean attribute/property controlling `.on` and `aria-checked="true"`.'],
        ['disabled', 'boolean', 'false', 'Reflected boolean attribute/property preventing pointer and keyboard toggling.'],
        ['size', '"md" | "sm"', '"md"', '`"md"` renders `44×24px`; `"sm"` renders `28×16px` for compact card headers.'],
        ['renderSwitch', 'renderSwitch({ on, size, disabled, title, attrs })', 'string', 'Returns accessible `<button type="button" role="switch" class="agy-switch ...">` HTML string.'],
        ['syncSwitchState', 'syncSwitchState(el, checked, disabled?)', 'void', 'Synchronizes `.on`, `aria-checked`, `.checked`, and `.disabled` across `<agy-switch>` or `[role="switch"]` wrappers.'],
      ],
    },
  ],
  a11y: [
    'Delegates focus and `Space` / `Enter` activation to an inner `<button type="button" role="switch" aria-checked="true|false">` while marking the outer `<agy-switch>` host `role="presentation"` so screen readers never announce duplicate controls.',
  ],
};
