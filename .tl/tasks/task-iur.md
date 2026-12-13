---
id: task-iur
title: 'Migration: Release pi-tl without the CLI requirement'
status: "done"
priority: medium
type: chore
created_at: 2026-12-11T00:50:37Z
updated_at: 2026-12-13T00:31:17Z
created_by: claude-code
assignee: null
depends_on:
  - task-qt3
tags: []
references:
  - docs/release-workflow.md
  - package.json
  - README.md
---

## Description

Target: package.json, README.md and release notes. Last step of the migration, after the review in task-qt3 passes.

- Choose the version and write upgrade notes: tl is no longer needed by the extension, supported platforms, weaker lock on some setups, and any changed board or agent tool behavior.
- Document the way back: how to install the last CLI-based version, and that it can still read the same ledger.
- Get human approval before tagging. Then verify npm, a fresh install in Pi and the GitHub release.

## Notes

- 2026-12-12T15:48:14Z [pi-agent] note: Prepared: docs/upgrade-0.7.md (no CLI, breaking tl_bulk_create removal, actors, board changes incl. remove-only-cancelled, platforms and fallback lock, CLI alongside, way back via @0.6.0), README link, release-workflow mentions interop. Proposed version 0.7.0 (breaking change in 0.x => minor). Not yet: push branch, hosted CI, merge to main (preversion requires main), npm version, tag. Awaiting human approval.
- 2026-12-12T16:11:13Z [pi-agent] note: Release blocker found in manual test and fixed (b93348f on main): the pi binary is Bun 1.4.4; the SDK native lock addon (fs-ext-extra-prebuilt, NAN) loads but its first flock call aborts Pi with "symbol lookup error ... v8::TryCatch". pi-tl now sets TL_SDK_LOCK=fallback under Bun unless the user set it. New npm run test:pi-runtime runs tl-init/tl_create/tl_update inside the real pi binary; verified it fails without the fix. Consequence: under Pi the CLI is never excluded by the lock (fallback); proposed SDK follow-up: Bun-safe native flock (bun:ffi) or Bun guard in the SDK.
- 2026-12-13T00:25:59Z [pi:01a26cc3-6cac-75a4-824c-730fb04c8ed7] resolved: Maintainer selected 1.0.0 for the CLI-free release and authorized publishing after verification. No separate permission to commit unrelated ledger changes.
- 2026-12-13T00:27:29Z [pi:01a26cc3-6cac-75a4-824c-730fb04c8ed7] note: Prepared and pushed afff5d7 to main with 1.0 upgrade guide, result-first batch-create output retaining fallback warnings, and lock-mode-aware board test. Local verify green (260 unit, 61 BDD, package smoke); real Pi runtime smoke green. Waiting for hosted verify and pinned Go interop before tagging. Local ledger edits remain uncommitted.
- 2026-12-13T00:31:17Z [pi:01a26cc3-6cac-75a4-824c-730fb04c8ed7] note: Released v1.0.0 (7028dc6). Hosted Checks 49045729891 passed verify and Go interop; publish run 49045820057 repeated both and published with npm provenance. Verified non-draft GitHub release https://github.com/aholbreich/pi-tl/releases/tag/v1.0.0. After registry propagation, a fresh project-local pi install of npm:@aholbreich/pi-tl@1.0.0 succeeded; checked installed version and ran tl-init/create/update against those installed sources inside Pi 1.8.0. Local .tl/ changes were not included in the release commit.
