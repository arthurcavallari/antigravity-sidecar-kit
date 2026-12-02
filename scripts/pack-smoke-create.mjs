#!/usr/bin/env node
/**
 * @fileoverview Packs the kit and both create-* launcher wrappers (`create-antigravity-sidecar` and
 * `create-agy`), installs all tarballs offline into an empty project, and checks that both bins
 * scaffold valid projects via the kit CLI. Installing the kit from its tarball with an npm override
 * means this works offline and before the matching kit version is published on the registry.
 */

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseNpmPackJson, runNpm } from '../lib/cli/pack-smoke.mjs';
import { removeLinkOrDir } from '../lib/setup.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WRAPPER_SIDECAR = join(ROOT, 'packages', 'create-antigravity-sidecar');
const WRAPPER_AGY = join(ROOT, 'packages', 'create-agy');
const work = mkdtempSync(join(tmpdir(), 'kit-pack-create-'));

const pack = (cwd) =>
  join(
    work,
    parseNpmPackJson(
      runNpm(['pack', '--ignore-scripts', '--json', '--pack-destination', work], { cwd }),
      cwd
    )[0].filename
  );

try {
  const kitTgz = pack(ROOT);
  const wrapperTgz = pack(WRAPPER_SIDECAR);
  const createAgyTgz = pack(WRAPPER_AGY);

  const app = join(work, 'app');
  mkdirSync(app);
  writeFileSync(
    join(app, 'package.json'),
    JSON.stringify(
      {
        name: 'smoke',
        private: true,
        type: 'module',
        overrides: {
          'antigravity-sidecar-kit': `file:../${basename(kitTgz)}`,
        },
      },
      null,
      2
    )
  );
  runNpm(
    [
      'install',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      `../${basename(kitTgz)}`,
      `../${basename(wrapperTgz)}`,
      `../${basename(createAgyTgz)}`,
    ],
    { cwd: app }
  );

  assert.match(
    runNpm(['exec', '--no', '--', 'create-antigravity-sidecar', '--help'], { cwd: app }),
    /init <sidecar-name>/
  );
  runNpm(['exec', '--no', '--', 'create-antigravity-sidecar', 'demo', '--dir', 'demo', '-y'], {
    cwd: app,
  });
  for (const rel of ['package.json', 'sidecar.json', 'server.mjs', 'setup.mjs', 'ui/index.html']) {
    assert.equal(existsSync(join(app, 'demo', rel)), true, `scaffolded sidecar ${rel}`);
  }

  assert.match(
    runNpm(['exec', '--no', '--', 'create-agy', '--help'], { cwd: app }),
    /init <sidecar-name>/
  );
  runNpm(
    [
      'exec',
      '--no',
      '--',
      'create-agy',
      'demo-plug',
      '--archetype',
      'plugin',
      '--components',
      'skills,mcp',
      '--github',
      'octocat',
      '--dir',
      'demo-plug',
      '-y',
    ],
    { cwd: app }
  );
  for (const rel of [
    'package.json',
    'plugin/plugin.json',
    'plugin/skills/demo-plug/SKILL.md',
    'plugin/mcp_config.json',
    'plugin/mcp/server.mjs',
  ]) {
    assert.equal(existsSync(join(app, 'demo-plug', rel)), true, `scaffolded plugin ${rel}`);
  }

  console.log(
    '[pack-smoke-create] create-antigravity-sidecar and create-agy scaffold projects via the kit CLI'
  );
} finally {
  removeLinkOrDir(work);
}
