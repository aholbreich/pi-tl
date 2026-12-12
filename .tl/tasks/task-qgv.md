---
id: task-qgv
title: 'Migration: Move Pi ledger reads to SDK'
status: done
priority: medium
type: task
created_at: 2026-12-11T00:43:21Z
updated_at: 2026-12-12T13:34:58Z
created_by: pi-agent
assignee: null
depends_on:
  - task-3ag
  - task-ss5
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - migration
references:
  - src/ledger.ts
  - src/ledger-queries.ts
---

## Description

Target: src/ledger.ts, src/ledger-queries.ts, board and summary overlay. Start with BDD scenarios. Use SDK discovery and typed reads for inventory, details and ready/expired work. Writes stay on the CLI until task-n31, so this task does not wait for the SDK write features.

- Add the SDK as a runtime dependency and cover it in the package smoke test, which installs with --ignore-scripts.
- Sort by priority (high, medium, low), then by ID, as the CLI does. The SDK sorts by ID only, which changes the first Ready task and so the target of Alt+I, Alt+R and Alt+P.
- SDK and CLI both count in-progress tasks with an expired claim as ready. Keep today's behavior: the summary lists them as Active, the board as Stale claims, and the Ready shortcuts skip them.
- Render task details from typed data; tl show returned finished text.
- The SDK also finds a ledger in a parent directory, while pi-tl only checks the current one. Cover this with a scenario.
- Verify distinct absent, invalid, unsupported and empty states without tl on PATH.

## Notes

- 2026-12-12T13:24:18Z [pi-agent] note: Installed published SDK 0.12.2. Board, details and summary now read via the SDK without probing the CLI; adapting fixtures and verifying the packed extension.
- 2026-12-12T13:26:31Z [pi-agent] note: Manual nested-directory check against this repository: SDK inventory, ready, and expired ID sets agree with CLI; details for task-qgv match tl show. Current tl list --all uses a different ordering than priority/ID across all statuses, so views explicitly use the task-specified priority/ID contract rather than relying on either native order.
- 2026-12-12T13:34:58Z [pi-agent] note: Full npm run verify passes on Node 26.13.1: static checks, 272 unit/integration tests, 47 BDD scenarios (201 steps), and an --ignore-scripts packed install invoking /tl-board with an empty PATH. CLI writes remain in place.
