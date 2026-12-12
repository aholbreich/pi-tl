---
id: task-hmb
title: 'Migration: Verify SDK changes against spec and Go'
status: done
priority: medium
type: task
created_at: 2026-12-11T00:43:21Z
updated_at: 2026-12-12T01:27:44Z
created_by: pi-agent
assignee: null
depends_on:
  - task-ss5
  - task-u20
  - task-pkg
  - task-q44
  - task-5fm
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - migration
references:
  - ../tl-sdk-typescript/tests/interop
  - ../tl-sdk-typescript/docs/feature-parity.md
---

## Description

Target: ../tl-sdk-typescript/tests/interop and docs/feature-parity.md. On disposable fixtures verify new writer operations against spec v0.12.0 and read the results with Go. Produce a packed SDK candidate, test evidence and a reviewable SDK-only diff before publishing in task-2iw. Include the platform matrix results for writes from task-5fm.

## Notes

- 2026-12-12T01:27:44Z [pi-agent] note: SDK commit 3d230bc (migration/sdk) adds Go interop tests for initLedger, tags and remove, plus an SDK-init README.md so Go doctor stays clean. Recorded next-release verification and the write platform matrix in docs/feature-parity.md. Go 0.12.0 doctor warns after removal for both Go's own and SDK removals; the test asserts parity. Local: npm run check, 46 tests, 8/8 Go writer interop and fixture smoke passed. CI run 48912700881: 20/20 jobs passed. Packed candidate aholbreich-tl-sdk-0.12.1.tgz (version not bumped; task-2iw) at /tmp/tl-sdk-candidate, sha256 df94f2e885c58a55d37b03fbdbf0fbd7a058a1fce96b50f2366be656130b1b23. Review diff: https://github.com/aholbreich/tl-sdk-typescript/compare/main...migration/sdk (29 files, +720/-60).
