/**
 * @fileoverview Ordered navigation sections and page manifest registry for the docs site.
 */

import overviewPage from './pages/getting-started/overview.mjs';
import quickStartPage from './pages/getting-started/quick-start.mjs';
import archetypesPage from './pages/getting-started/archetypes.mjs';
import cliPage from './pages/getting-started/cli.mjs';
import llmsPage from './pages/getting-started/llms.mjs';
import uiSetupPage from './pages/ui/setup.mjs';
import themesPage from './pages/ui/themes-and-tokens.mjs';
import iconsPage from './pages/ui/icons.mjs';
import taggedJsxPage from './pages/ui/tagged-jsx.mjs';
import tabsPage from './pages/ui/tabs.mjs';
import toggleGroupPage from './pages/ui/toggle-group.mjs';
import buttonsPage from './pages/ui/buttons.mjs';
import switchPage from './pages/ui/switch.mjs';
import inputsPage from './pages/ui/inputs-and-select.mjs';
import layoutPage from './pages/ui/layout-and-split-sash.mjs';
import cardsPage from './pages/ui/cards.mjs';
import badgesPage from './pages/ui/badges-and-status.mjs';
import emptyStatePage from './pages/ui/empty-state.mjs';
import contextMenuPage from './pages/ui/context-menu.mjs';
import toastPage from './pages/ui/toast.mjs';
import modalPage from './pages/ui/modal.mjs';
import bannersPage from './pages/ui/banners-and-consent.mjs';
import sdkOverviewPage from './pages/sdk/index-barrel.mjs';
import sdkShellPage from './pages/sdk/shell.mjs';
import sdkUiPage from './pages/sdk/ui.mjs';
import sdkServerPage from './pages/sdk/server.mjs';
import sdkStateSyncPage from './pages/sdk/state-sync.mjs';
import sdkRpcPage from './pages/sdk/rpc.mjs';
import sdkThemePage from './pages/sdk/theme.mjs';
import sdkConfigPage from './pages/sdk/config.mjs';
import sdkSetupPage from './pages/sdk/setup.mjs';
import sdkWorkspacePage from './pages/sdk/workspace.mjs';
import sdkLifecyclePage from './pages/sdk/lifecycle.mjs';
import sdkScaffolderPage from './pages/sdk/scaffolder.mjs';
import sdkLauncherPage from './pages/sdk/launcher.mjs';
import sdkValidatorPage from './pages/sdk/validator.mjs';
import sdkScannerPage from './pages/sdk/scanner.mjs';
import sdkHooksPage from './pages/sdk/hooks.mjs';
import sdkSkillRouterPage from './pages/sdk/skill-router.mjs';
import sdkBinaryStreamPage from './pages/sdk/binary-stream.mjs';
import sdkModelsPage from './pages/sdk/models.mjs';

const withSource = (page, sourcePath) => Object.freeze({ ...page, sourcePath });

export const NAV_SECTIONS = Object.freeze([
  'Getting Started',
  'UI System',
  'UI Components',
  'Sidecar SDK',
  'Plugin & Tooling SDK',
]);

export const PAGES = Object.freeze([
  withSource(overviewPage, 'site/pages/getting-started/overview.mjs'),
  withSource(quickStartPage, 'site/pages/getting-started/quick-start.mjs'),
  withSource(archetypesPage, 'site/pages/getting-started/archetypes.mjs'),
  withSource(cliPage, 'site/pages/getting-started/cli.mjs'),
  withSource(llmsPage, 'site/pages/getting-started/llms.mjs'),
  withSource(uiSetupPage, 'site/pages/ui/setup.mjs'),
  withSource(themesPage, 'site/pages/ui/themes-and-tokens.mjs'),
  withSource(iconsPage, 'site/pages/ui/icons.mjs'),
  withSource(taggedJsxPage, 'site/pages/ui/tagged-jsx.mjs'),
  withSource(tabsPage, 'site/pages/ui/tabs.mjs'),
  withSource(toggleGroupPage, 'site/pages/ui/toggle-group.mjs'),
  withSource(buttonsPage, 'site/pages/ui/buttons.mjs'),
  withSource(switchPage, 'site/pages/ui/switch.mjs'),
  withSource(inputsPage, 'site/pages/ui/inputs-and-select.mjs'),
  withSource(cardsPage, 'site/pages/ui/cards.mjs'),
  withSource(badgesPage, 'site/pages/ui/badges-and-status.mjs'),
  withSource(emptyStatePage, 'site/pages/ui/empty-state.mjs'),
  withSource(contextMenuPage, 'site/pages/ui/context-menu.mjs'),
  withSource(toastPage, 'site/pages/ui/toast.mjs'),
  withSource(modalPage, 'site/pages/ui/modal.mjs'),
  withSource(bannersPage, 'site/pages/ui/banners-and-consent.mjs'),
  withSource(layoutPage, 'site/pages/ui/layout-and-split-sash.mjs'),
  withSource(sdkOverviewPage, 'site/pages/sdk/index-barrel.mjs'),
  withSource(sdkServerPage, 'site/pages/sdk/server.mjs'),
  withSource(sdkStateSyncPage, 'site/pages/sdk/state-sync.mjs'),
  withSource(sdkRpcPage, 'site/pages/sdk/rpc.mjs'),
  withSource(sdkBinaryStreamPage, 'site/pages/sdk/binary-stream.mjs'),
  withSource(sdkModelsPage, 'site/pages/sdk/models.mjs'),
  withSource(sdkThemePage, 'site/pages/sdk/theme.mjs'),
  withSource(sdkShellPage, 'site/pages/sdk/shell.mjs'),
  withSource(sdkUiPage, 'site/pages/sdk/ui.mjs'),
  withSource(sdkConfigPage, 'site/pages/sdk/config.mjs'),
  withSource(sdkSetupPage, 'site/pages/sdk/setup.mjs'),
  withSource(sdkWorkspacePage, 'site/pages/sdk/workspace.mjs'),
  withSource(sdkLifecyclePage, 'site/pages/sdk/lifecycle.mjs'),
  withSource(sdkLauncherPage, 'site/pages/sdk/launcher.mjs'),
  withSource(sdkHooksPage, 'site/pages/sdk/hooks.mjs'),
  withSource(sdkSkillRouterPage, 'site/pages/sdk/skill-router.mjs'),
  withSource(sdkScaffolderPage, 'site/pages/sdk/scaffolder.mjs'),
  withSource(sdkValidatorPage, 'site/pages/sdk/validator.mjs'),
  withSource(sdkScannerPage, 'site/pages/sdk/scanner.mjs'),
]);
