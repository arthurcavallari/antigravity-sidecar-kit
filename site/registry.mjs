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
]);
