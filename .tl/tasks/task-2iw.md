---
id: task-2iw
title: 'Migration: Publish SDK release for Pi integration'
status: done
priority: medium
type: chore
created_at: 2026-12-11T00:50:37Z
updated_at: 2026-12-12T01:33:21Z
created_by: claude-code
assignee: null
depends_on:
  - task-hmb
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags: []
references:
  - ../tl-sdk-typescript/package.json
  - ../tl-sdk-typescript/.github/workflows/release.yml
  - ../tl-sdk-typescript/README.md
---

## Description

Target: ../tl-sdk-typescript. Publish the candidate verified in task-hmb to npm as the next 0.12.x version, with release notes covering init, remove, tags, supported platforms and the weaker lock. Get human approval before publishing. Verify a fresh install from npm can read and write, then record the exact version for pi-tl to depend on.

## Notes

- 2026-12-12T01:33:21Z [pi-agent] note: User approved publish. Released @aholbreich/tl-sdk@0.12.2: version bump c5078b7 fast-forwarded to main, tag v0.12.2, release workflow run 48913153751 passed check/test and published via trusted publishing. GitHub release notes cover init, remove, tags, platforms and the fallback lock warning. Fresh npm install of 0.12.2 on Linux x64 Node 22.19.0/24.20.0/26.13.1, with install scripts on and off: reads plus 4-process native and fallback write races passed. npm integrity sha512-o+iiSddyd1pFteOj64XaOkJS7qTE59nuNZKFqxQCdTfoQONEtLqE86u3R0/b+QlV18TAA5XEiseoxsx227d3nQ==. pi-tl should depend on @aholbreich/tl-sdk 0.12.2.
