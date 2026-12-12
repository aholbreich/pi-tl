---
id: task-3ag
title: 'Migration: Define SDK scope and compatibility contract'
status: done
priority: medium
type: task
created_at: 2026-12-11T00:43:21Z
updated_at: 2026-12-11T01:11:59Z
created_by: pi-agent
assignee: null
depends_on: []
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - migration
references:
  - ../tl-sdk-typescript/docs/feature-parity.md
  - https://github.com/aholbreich/tl-spec/tree/v0.12.0/spec
---

## Description

Target: ../tl-sdk-typescript/docs/feature-parity.md. Supersede the historical init/remove decision for the next SDK release. Define supported operations against tl-spec v0.12.0 (project ledger v1), runtime expectations and exclusions; keep repair out of scope.

Decided by the user on 2026-12-11:
- The SDK supports all major platforms and older Node versions. Proposed meaning, to confirm: Linux, macOS and Windows on x64 and ARM64, and Node from Pi's minimum of 22.19.
- Writes must work there even if locking gets weaker. See task-5fm.

Still to decide, with a recommendation for each:
- Board remove: the spec only allows removing cancelled tasks, but the board uses tl remove --force today. Should x cancel the task first, or refuse until it is cancelled?
- Actor names: which stable name do Pi users, the agent and bulk creation write into the ledger?
- Agent tools: which small set is worth its prompt space? See task-ibg.

Get human approval of the contract before closing this task.

## Notes

- 2026-12-11T00:53:19Z [pi:migration] note: Drafted the next-release contract in ../tl-sdk-typescript/docs/feature-parity.md. Checked removal/refinement/events and lock primitives against the v0.12.0 tag; git diff --check passes. Documentation only. No runtime claims added. Awaiting human review.
- 2026-12-11T01:09:57Z [pi:migration] resolved: Review requests revision: use a caller-supplied agent name or ID and session ID, not a Pi identity. Design the agent tool surface in the extension, not in the SDK. Remaining contract not yet approved.
- 2026-12-11T01:10:18Z [pi:migration] note: Removed Pi UI and tool recommendations from proposed SDK contract. Generic actor convention is caller guidance, not extra format validation. Extension tool design moved to task-ibg with workflow-based evaluation. Extension recommendation for task-n31: refuse board remove until explicitly cancelled, confirm and ask reason; use human for direct actions and same agent session actor for delegated Implement claim. SDK documentation diff --check passed.
- 2026-12-11T01:11:48Z [pi:migration] resolved: User agreed to the revised SDK-only scope and compatibility contract as currently written. Extension tool design remains deferred to task-ibg.
