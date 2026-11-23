/**
 * @fileoverview Ordered navigation sections and page manifest registry for the docs site.
 */

import overviewPage from './pages/getting-started/overview.mjs';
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

export const NAV_SECTIONS = Object.freeze([
  'Getting Started',
  'UI Foundations',
  'Components',
  'Backend & Plugin SDK',
]);

export const PAGES = Object.freeze([
  overviewPage,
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
]);
