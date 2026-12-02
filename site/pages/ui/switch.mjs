export default {
  id: 'components-switch',
  route: '/components/switch/',
  section: 'UI Components',
  title: 'Switch',
  description:
    'Renders an accessible on/off switch (`<agy-switch>`, `renderSwitch`, `syncSwitchState`) around a native `<button role="switch">`, in Medium (`44×24px`) and Small (`28×16px`) sizes.',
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
          label: 'AgyUI.html',
          lang: 'js',
          code: `const { html } = window.AgyUI;

const toggleRow = html\`
  <label style="display: flex; align-items: center; gap: 8px;">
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
        ['<agy-switch>', 'Custom Element', '—', 'Light-DOM switch that dispatches `change` (`detail: { checked }`, bubbles) on user click or Space/Enter only; setting `.checked` or calling `syncSwitchState` does not fire it. On connect, existing children are replaced by the inner button, so put label text outside the element. Inside a `[role="switch"]` button, it instead adds a thumb and styles the parent button.'],
        ['checked', 'boolean', 'false', 'Attribute and property controlling `.on` and `aria-checked="true"`. The property writes back to the attribute. The literal value `"false"` counts as off.'],
        ['disabled', 'boolean', 'false', 'Attribute and property that block pointer and keyboard toggling. The literal value `"false"` counts as off.'],
        ['size', '"md" | "sm"', '"md"', '`"md"` renders `44×24px`; `"sm"` renders `28×16px` for compact card headers.'],
        ['title', 'string', '—', 'Copied to the inner `<button>`.'],
        ['renderSwitch', 'renderSwitch({ on, size, disabled, title, attrs }) -> string', '—', 'Returns a static `<button type="button" role="switch" class="agy-switch[ sm][ on]">` string with no event handling. Wire `click` yourself and call `syncSwitchState`. `attrs` is inserted verbatim; never pass user input.'],
        ['syncSwitchState', 'syncSwitchState(el, checked, disabled?) -> void', '—', 'Sets `.on`/`aria-checked` on a `[role="switch"]` button, or `.checked` on an `<agy-switch>`. Updates `disabled` only when the argument is passed. Does not dispatch `change`.'],
      ],
    },
  ],
  a11y: [
    'Focus and `Space` / `Enter` go to the inner `<button role="switch" aria-checked>`. The `<agy-switch>` host gets `role="presentation"` so it is not exposed as a second control.',
  ],
};
