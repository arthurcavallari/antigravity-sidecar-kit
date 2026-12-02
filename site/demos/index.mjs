/**
 * @fileoverview Aggregates browser demo scripts from site/demos/*.js for static bundling and linkedom tests.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const DEMOS_DIR = dirname(fileURLToPath(import.meta.url));

export const DEMO_FILES = Object.freeze([
  'mosaic.js',
  'quick-start.js',
  'themes-and-tokens.js',
  'icons.js',
  'tagged-jsx.js',
  'tabs.js',
  'toggle-group.js',
  'buttons.js',
  'switch.js',
  'inputs-and-select.js',
  'layout-and-split-sash.js',
  'cards.js',
  'badges-and-status.js',
  'empty-state.js',
  'context-menu.js',
  'toast.js',
  'modal.js',
  'banners-and-consent.js',
]);

export function buildDocsDemosJs(files = DEMO_FILES) {
  const chunks = [
    '(function(w) {',
    '  w.AgyDocsDemos = w.AgyDocsDemos || {};',
    '})(typeof window !== "undefined" ? window : globalThis);',
  ];
  for (const file of files) {
    chunks.push(readFileSync(join(DEMOS_DIR, file), 'utf8'));
  }
  return `${chunks.join('\n')}\n`;
}

export function attachDocsDemos(win, files = DEMO_FILES) {
  const doc = win?.document;
  const code = buildDocsDemosJs(files);
  vm.runInNewContext(code, {
    window: win,
    document: doc,
    globalThis: win,
    HTMLElement: win?.HTMLElement,
    CustomEvent: win?.CustomEvent,
    Event: win?.Event,
    Blob: typeof Blob !== 'undefined' ? Blob : undefined,
    URL: win?.URL || URL,
    URLSearchParams: win?.URLSearchParams || URLSearchParams,
    navigator: win?.navigator,
    setTimeout,
    clearTimeout,
  });
  return win.AgyDocsDemos;
}
