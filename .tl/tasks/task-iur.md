---
id: task-iur
title: 'Migration: Release pi-tl without the CLI requirement'
status: pending_human
priority: medium
type: chore
created_at: 2026-12-11T00:50:37Z
updated_at: 2026-12-12T15:48:14Z
created_by: claude-code
assignee: null
depends_on:
  - task-qt3
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
pending:
  question: 'Approve releasing pi-tl 0.7.0 per docs/upgrade-0.7.md: push migration/sdk, wait for CI incl. go-interop, merge to main, npm version 0.7.0, push tag (publishes to npm)? Also commit the .tl/ ledger changes with it?'
  requester: pi-agent
  requested_at: 2026-12-12T15:48:14Z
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
