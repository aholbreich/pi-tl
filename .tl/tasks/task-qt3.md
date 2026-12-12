---
id: task-qt3
title: 'Migration: Review packaged no-CLI workflow'
status: done
priority: medium
type: task
created_at: 2026-12-11T00:43:21Z
updated_at: 2026-12-12T15:47:44Z
created_by: pi-agent
assignee: null
depends_on:
  - task-ne1
  - task-jl9
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - migration
references:
  - scripts/smoke-package.sh
  - .github/workflows/ci.yml
---

## Description

Target: scripts/smoke-package.sh, features and CI. Independently review SDK and Pi diffs; install packed extension and verify create/link/discover/claim/note/handoff/close/history without Go on PATH. Retain a separate Go interoperability job; record verdict and gaps.

## Notes

- 2026-12-12T15:06:57Z [pi-agent] note: Plan check 2026-12-12: "link" (dependencies) is now explicitly in task-ibg scope so this review can cover it.
- 2026-12-12T15:35:30Z [pi-agent] note: Packaged no-CLI workflow: smoke-package.sh now installs the packed tarball (--ignore-scripts), empties PATH, runs /tl-init, /tl-board and the agent tools through create+link, find, claim, note, pending/resolve hand-off, close and history (events attributed to pi:smoke). Go interop retained as separate CI job go-interop (pinned tl 0.12.0, npm run test:interop): CLI-created ledger + extension tools, CLI show/history/ready/doctor agree, CLI claim rejects tool claim. Local interop run passed. Independent review running (reviewer, github-copilot/claude-opus-5.5).
- 2026-12-12T15:43:48Z [pi-agent] note: Review verdict: needs fixes (no data loss/unintended writes found). Fixed in src (uncommitted): (1) tl_create treats EVENT_APPEND_FAILED as created via storedTaskId, no retry hint; (2) board close/release/cancel use the claim holder: human if unclaimed/expired, this session agent if it holds the claim, refused with explanation otherwise; (3) formatTask shows type, tags, claim expiry, pending question; (4) StringEnum for view/status; (5) tl_find view open + offset paging, triage prompt uses it; (6) description schemas forbid ## headings; (7) README/package description/upgrade-audit updated, CI comment; (8) overlay disposed flag, serial recheck, catch in watcher callback; (9) rejected claims name holder; (10) publish.yml runs Go interop; tl_update keeps reasons as note. Tests for these delegated to worker.
- 2026-12-12T15:47:44Z [pi-agent] note: Verdict: ready for release review. All review findings 1-12 addressed with tests (except cosmetic wording of step reports). npm run verify: 259 tests, 60 BDD scenarios, packed no-CLI workflow smoke; npm run test:interop: 2 tests vs tl 0.12.0 (CLI-created and /tl-init-created ledgers, doctor clean, claims exclude each other). Gaps: hosted CI incl. go-interop not yet run (branch not pushed); writes on the fallback lock remain only Linux x64 Node 26-verified in the SDK (task-5fm).
