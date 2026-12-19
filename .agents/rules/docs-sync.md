---
trigger: always_on
description: Mandatory docs-sync checklist for Antigravity compatibility PRs and public SDK/CLI/UI behavior changes in antigravity-sidecar-kit.
---

# Docs-Sync Rule (`antigravity-sidecar-kit`)

Passing `test/docs-site.test.mjs` only proves exported symbol names are rendered — it does not verify prose accuracy for modified existing exports or Antigravity version freshness.

Whenever a PR targets a new Antigravity build `<ver>` or changes public behavior under `bin/` or `lib/`, complete all four checks in the same PR:

## 1. Antigravity Compatibility Badges (Keep All 4 Locations Identical)
When updating compatibility for Antigravity `<ver>`, update the `2.0–<ver>` badge URL (`2.0%E2%80%93<ver>`) and `alt="Antigravity 2.0–<ver>"` identically across:
- `README.md`
- `packages/create-agy/README.md`
- `packages/create-antigravity-sidecar/README.md`
- `test/cli-registry-entry.test.mjs` (badge assertion)

## 2. `README.md` Counts & Summaries (`<= 240` Lines)
- Keep ``all N `window.AgyShell` browser APIs`` equal to `Object.keys(win.AgyShell).length`.
- Update the CLI subcommand bullets and the Section 4 subpath table summaries whenever subcommands, flags, or key exports change.
- Only backtick `fn()` calls that exist in exported symbols and `.agy-*` classes that exist in `AGY_SHELL_CSS` / `AGY_UI_CSS`.

## 3. Interactive Docs Site (`site/pages/**`) for Both New & Modified Exports
For every modified file in `lib/**` or `bin/**`, audit its corresponding page under `site/pages/{sdk,ui,getting-started}/*.mjs`:
- Update API table descriptions and prose for **changed behavior in existing exports** (new options, return/envelope fields, retry/error semantics, validator rules, `agy` CLI semver skew thresholds, and theme/preload parity) — not just newly added exports.
- Update `site/pages/sdk/index-barrel.mjs` subpath responsibility summaries when a module's scope expands.
- Respect `test/docs-site.test.mjs` gates: `<= 320` lines per file in `site/`, `<= 140` chars per API signature cell, `<= 96` chars per code-block line, zero raw `**` outside code blocks, and no Windows-broken `new URL(..., import.meta.url).pathname`.

## 4. Required Verification Before Completing the PR
Run and confirm exit `0`:
1. `npm test` (includes `test/docs-site.test.mjs` and `test/cli-registry-entry.test.mjs` drift gates)
2. `npm run docs:build`
3. `npm run test:e2e`
4. If sibling `../antigravity-rea` has `builds/<ver>`, run `node ../antigravity-rea/scripts/runtime-compat.mjs --build ../antigravity-rea/builds/<ver> --static-only --kit . --out <tmp>` and verify the `Docs (static)` row reports `PASS`.
