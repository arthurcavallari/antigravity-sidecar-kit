#!/usr/bin/env node
process.env.AGY_CREATE_LAUNCHER = '1';
await import('antigravity-sidecar-kit/cli');
