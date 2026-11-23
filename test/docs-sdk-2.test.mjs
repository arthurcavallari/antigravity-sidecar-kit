import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildDocsSite } from '../scripts/build-docs.mjs';
import { PAGES } from '../site/registry.mjs';

const BATCH_2_SUBPATHS = [
  ['./workspace', '../lib/workspace.mjs', '/sdk/workspace/', 'sdk/workspace/index.html'],
  ['./lifecycle', '../lib/lifecycle.mjs', '/sdk/lifecycle/', 'sdk/lifecycle/index.html'],
  ['./scaffolder', '../lib/scaffolder.mjs', '/sdk/scaffolder/', 'sdk/scaffolder/index.html'],
  ['./launcher', '../lib/launcher.mjs', '/sdk/launcher/', 'sdk/launcher/index.html'],
  ['./validator', '../lib/manifest-validator.mjs', '/sdk/validator/', 'sdk/validator/index.html'],
  ['./manifest-validator', '../lib/manifest-validator.mjs', '/sdk/validator/', 'sdk/validator/index.html'],
  ['./hooks', '../lib/hooks.mjs', '/sdk/hooks/', 'sdk/hooks/index.html'],
  ['./skill-router', '../lib/skill-router.mjs', '/sdk/skill-router/', 'sdk/skill-router/index.html'],
  ['./binary-stream', '../lib/binary-stream.mjs', '/sdk/binary-stream/', 'sdk/binary-stream/index.html'],
  ['./models', '../lib/model-catalog.mjs', '/sdk/models/', 'sdk/models/index.html'],
];

describe('Task 6: Backend & Plugin SDK pages Batch 2 (Workspace, Scaffolding, Plugins & Models)', () => {
  it('renders 100% of Node exports for workspace, lifecycle, scaffolder, launcher, validator, hooks, skill-router, binary-stream, and models', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'agy-docs-sdk2-'));
    try {
      buildDocsSite({ outDir });

      for (const [subpath, target, route, relHtml] of BATCH_2_SUBPATHS) {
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
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });
});
