/**
 * @fileoverview Shared page-header metadata for the HTML and llms renderers: which `subpaths` are Node
 * import subpaths, which are the CLI bin, and which pages are served to the browser as `window.AgyUI`.
 */

import { escHtml } from '../scripts/highlight.mjs';

export const MODULES_HREF = 'ui/setup/index.html#choosing-modules';
export const MODULES_TITLE = 'Include in setupSidecarServer({ uiModules })';

/**
 * `./cli` is a bin entry point and `./ui` is a Node bundle builder, so neither is an import subpath for the
 * browser helpers a component page documents (`window.AgyUI`).
 */
export function pageEntryPoints(page) {
  const modules = page.uiModules || [];
  const subpaths = page.subpaths || [];
  const browserShell = Boolean(page.coveredBrowserGlobals?.AgyShell?.length);
  return {
    modules,
    cli: subpaths.includes('./cli'),
    browserUi: modules.length > 0,
    browserShell,
    imports: subpaths.filter((s) => s !== './cli' && !(modules.length > 0 && s === './ui')),
  };
}

export function renderBadgesHtml(page, rootPrefix) {
  const ep = pageEntryPoints(page);
  const badge = (cls, text) => `<span class="agy-badge ${cls}">${escHtml(text)}</span>`;
  return [
    ...ep.imports.map((s) => badge('accent', `antigravity-sidecar-kit${s === '.' ? '' : s.slice(1)}`)),
    ep.cli ? badge('accent', 'CLI: npx antigravity-sidecar-kit') : '',
    ep.browserShell ? badge('accent', 'window.AgyShell') : '',
    ep.browserUi ? badge('accent', 'window.AgyUI') : '',
    ...ep.modules.map(
      (m) =>
        `<a class="agy-badge ok" href="${escHtml(rootPrefix + MODULES_HREF)}" title="${escHtml(MODULES_TITLE)}">ui module: ${escHtml(m)}</a>`
    ),
  ].join('');
}
