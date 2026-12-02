/**
 * @fileoverview Ordered navigation sections and page manifest registry for the docs site.
 */

import overviewPage from './pages/getting-started/overview.mjs';
import quickStartPage from './pages/getting-started/quick-start.mjs';
import archetypesPage from './pages/getting-started/archetypes.mjs';
import cliPage from './pages/getting-started/cli.mjs';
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
import sdkHooksPage from './pages/sdk/hooks.mjs';
import sdkSkillRouterPage from './pages/sdk/skill-router.mjs';
import sdkBinaryStreamPage from './pages/sdk/binary-stream.mjs';
import sdkModelsPage from './pages/sdk/models.mjs';

export const NAV_SECTIONS = Object.freeze([
  'Getting Started',
  'UI System',
  'UI Components',
  'Sidecar SDK',
  'Plugin & Tooling SDK',
]);

export const PAGES = Object.freeze([
  overviewPage,
  quickStartPage,
  archetypesPage,
  cliPage,
  uiSetupPage,
  themesPage,
  iconsPage,
  taggedJsxPage,
  tabsPage,
  toggleGroupPage,
  buttonsPage,
  switchPage,
  inputsPage,
  cardsPage,
  badgesPage,
  emptyStatePage,
  contextMenuPage,
  toastPage,
  modalPage,
  bannersPage,
  layoutPage,
  sdkOverviewPage,
  sdkServerPage,
  sdkStateSyncPage,
  sdkRpcPage,
  sdkBinaryStreamPage,
  sdkModelsPage,
  sdkThemePage,
  sdkShellPage,
  sdkUiPage,
  sdkConfigPage,
  sdkSetupPage,
  sdkWorkspacePage,
  sdkLifecyclePage,
  sdkLauncherPage,
  sdkHooksPage,
  sdkSkillRouterPage,
  sdkScaffolderPage,
  sdkValidatorPage,
]);
