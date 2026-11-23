export default {
  id: 'sdk-ui',
  route: '/sdk/ui/',
  section: 'Backend & Plugin SDK',
  title: 'UI Assembler & Test DOM (`./ui`)',
  description:
    'Node-side `AgyUI` CSS/JS module resolvers, subset bundlers (`buildAgyUiCss`, `buildAgyUiJs`), and `attachAgyUI` helper for `linkedom` / `node:test` unit suites.',
  subpaths: ['./ui'],
  coveredExports: {
    './ui': [
      'ALL_AGY_UI_MODULES',
      'AGY_UI_CSS_MODULES',
      'AGY_UI_JS_MODULES',
      'AGY_UI_CSS',
      'AGY_UI_JS',
      'readModuleCss',
      'readModuleJs',
      'resolveAgyUiModules',
      'buildAgyUiCss',
      'buildAgyUiJs',
      'installDomPolyfills',
      'attachAgyUI',
    ],
  },
  sections: [
    {
      id: 'unit-testing-ui-in-node',
      heading: 'Testing Sidecar UI in `node --test` with `linkedom`',
      blocks: [
        {
          type: 'p',
          text: '`attachAgyUI(window, { modules })` installs missing DOM event/tabIndex polyfills on lightweight DOM implementations (`linkedom`) and evaluates `AgyUI` Custom Elements and helpers without launching a headless browser:',
        },
        {
          type: 'code',
          lang: 'js',
          label: 'test/ui.test.mjs',
          code: `import { parseHTML } from 'linkedom';
import { attachAgyUI } from 'antigravity-sidecar-kit/ui';

const { window } = parseHTML('<!DOCTYPE html><html><body></body></html>');
const ui = attachAgyUI(window, { modules: ['core', 'tabs', 'controls'] });

const sw = ui.html\`<agy-switch checked size="sm"></agy-switch>\`;
window.document.body.appendChild(sw);`,
        },
      ],
    },
  ],
  apiTables: [
    {
      id: 'ui-node-exports-table',
      heading: 'Exports (`antigravity-sidecar-kit/ui`)',
      columns: ['Symbol', 'Signature / Type', 'Description'],
      rows: [
        ['ALL_AGY_UI_MODULES', 'readonly string[]', 'Frozen tuple `["core", "tabs", "tab-drag", "layout", "overlays", "controls", "surfaces"]`.'],
        ['AGY_UI_CSS_MODULES', 'Readonly<Record<string, string>>', 'Frozen map of module name -> raw `.css` file contents.'],
        ['AGY_UI_JS_MODULES', 'Readonly<Record<string, string>>', 'Frozen map of module name -> concatenated `.js` file contents.'],
        ['AGY_UI_CSS', 'string', 'Complete pre-assembled CSS bundle containing all 7 modules.'],
        ['AGY_UI_JS', 'string', 'Complete pre-assembled browser JS bundle containing all 7 modules + `enabledModules` footer.'],
        ['readModuleCss', 'readModuleCss(mod) -> string', 'Returns the CSS string for a single `mod` name (`""` if unknown).'],
        ['readModuleJs', 'readModuleJs(mod) -> string', 'Returns the JS string for a single `mod` name (`""` if unknown).'],
        ['resolveAgyUiModules', 'resolveAgyUiModules(modules?) -> string[]', 'Normalizes `"all"`, comma-separated strings, or arrays into a deduplicated valid module list with `"core"` always first.'],
        ['buildAgyUiCss', 'buildAgyUiCss(modules = "all") -> string', 'Concatenates CSS solely for the resolved module subset.'],
        ['buildAgyUiJs', 'buildAgyUiJs(modules = "all") -> string', 'Concatenates JS solely for the resolved module subset and stamps `window.AgyUI.enabledModules`.'],
        ['installDomPolyfills', 'installDomPolyfills(win) -> void', 'Polyfills `MouseEvent`, `PointerEvent`, `KeyboardEvent`, `WheelEvent`, and `HTMLElement.prototype.tabIndex` on minimal DOM windows.'],
        ['attachAgyUI', 'attachAgyUI(globalObj?, { modules? }) -> AgyUI', 'Binds `AgyUI` and Custom Elements onto `globalObj` (`window`) and returns `win.AgyUI`.'],
      ],
    },
  ],
};
