import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';
import { AGY_CLIENT_JS } from '../lib/shell.mjs';
import { buildDocsSite } from '../scripts/build-docs.mjs';
import { PAGES } from '../site/registry.mjs';

const BATCH_1_SUBPATHS = [
  ['.', '../lib/index.mjs', '/sdk/overview/', 'sdk/overview/index.html'],
  ['./shell', '../lib/shell.mjs', '/sdk/shell/', 'sdk/shell/index.html'],
  ['./ui', '../lib/ui.mjs', '/sdk/ui/', 'sdk/ui/index.html'],
  ['./server', '../lib/server.mjs', '/sdk/server/', 'sdk/server/index.html'],
  ['./state-sync', '../lib/state-sync.mjs', '/sdk/state-sync/', 'sdk/state-sync/index.html'],
  ['./rpc', '../lib/rpc.mjs', '/sdk/rpc/', 'sdk/rpc/index.html'],
  ['./theme', '../lib/theme.mjs', '/sdk/theme/', 'sdk/theme/index.html'],
  ['./config', '../lib/config.mjs', '/sdk/config/', 'sdk/config/index.html'],
  ['./setup', '../lib/setup.mjs', '/sdk/setup/', 'sdk/setup/index.html'],
];

describe('Task 5: Backend & Plugin SDK pages Batch 1 (Core Runtime & Host)', () => {
  it('renders 100% of Node exports for ., ./shell, ./ui, ./server, ./state-sync, ./rpc, ./theme, ./config, ./setup and all 22 window.AgyShell APIs', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'agy-docs-sdk1-'));
    try {
      buildDocsSite({ outDir });

      for (const [subpath, target, route, relHtml] of BATCH_1_SUBPATHS) {
        const page = PAGES.find((p) => p.route === route);
        assert.ok(page, `PAGES includes ${route}`);
        const mod = await import(target);
        const html = readFileSync(join(outDir, relHtml), 'utf8');
        const declared = page.coveredExports?.[subpath] || [];
        for (const sym of Object.keys(mod)) {
          assert.ok(declared.includes(sym), `${route} coveredExports[${subpath}] includes ${sym}`);
          assert.match(html, new RegExp(`>${sym}<`), `${relHtml} visibly renders <code>${sym}</code>`);
        }
      }

      const { window: win, document: doc } = parseHTML('<!DOCTYPE html><html><body></body></html>');
      vm.runInNewContext(AGY_CLIENT_JS, { window: win, document: doc, URLSearchParams, URL, setTimeout, clearTimeout });
      const shellPage = PAGES.find((p) => p.route === '/sdk/shell/');
      const shellHtml = readFileSync(join(outDir, 'sdk/shell/index.html'), 'utf8');
      const shellGlobals = shellPage.coveredBrowserGlobals?.AgyShell || [];
      for (const key of Object.keys(win.AgyShell)) {
        assert.ok(shellGlobals.includes(key), `/sdk/shell/ coveredBrowserGlobals.AgyShell includes ${key}`);
        assert.match(shellHtml, new RegExp(`>${key}<`), `sdk/shell/index.html visibly renders <code>${key}</code>`);
      }
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });
});
