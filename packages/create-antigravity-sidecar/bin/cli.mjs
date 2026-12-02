#!/usr/bin/env node
// `npm create antigravity-sidecar <name>` runs this; the scaffolder lives in antigravity-sidecar-kit.
process.env.AGY_CREATE_LAUNCHER = '1';
await import('antigravity-sidecar-kit/cli');
