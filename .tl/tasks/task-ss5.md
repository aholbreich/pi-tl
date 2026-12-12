---
id: task-ss5
title: 'Migration: Verify SDK reads and installs on supported platforms'
status: done
priority: medium
type: task
created_at: 2026-12-11T00:43:21Z
updated_at: 2026-12-12T00:14:17Z
created_by: pi-agent
assignee: null
depends_on:
  - task-3ag
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - migration
references:
  - ../tl-sdk-typescript/package.json
  - ../tl-sdk-typescript/.github/workflows/ci.yml
---

## Description

Target: ../tl-sdk-typescript/package.json, .github/workflows, README.md. Run a CI matrix on Linux, macOS and Windows, x64 and ARM64 where runners exist, with Node 22.19, 24 and 26. Test packed installs and reads, with and without install scripts. Align engines, CI and docs with demonstrated support; engines currently allows only 26.x. Writes and locking are covered by task-5fm, so this task does not wait for them.

## Notes

- 2026-12-11T23:07:13Z [pi-agent] note: SDK implementation on migration/sdk at dda1223. Linux x64 packed installs and reads passed on Node 22.19.0, 24.20.0, 26.13.1, each with scripts enabled and disabled. npm run check and all 35 SDK tests passed. Next: push the SDK branch and verify the hosted 18-cell matrix before closing; no remote branch pushed.
- 2026-12-12T00:14:17Z [pi-agent] note: Hosted CI run 48903674609 on migration/sdk (0da8f9c) passed: package, go-interop and all 18 packed-reads cells (Linux/macOS/Windows, x64/ARM64, Node 22.19.0/24.x/26.x), each installing the packed SDK with install scripts enabled and disabled and reading the canonical fixture. Engines and README aligned to ^22.19.0 || 24.x || 26.x for reads; writes remain Linux x64 Node 26 (task-5fm).
