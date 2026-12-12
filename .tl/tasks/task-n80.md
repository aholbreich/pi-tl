---
id: task-n80
title: 'Architecture: Split LedgerService into a port and a tl-sdk adapter'
status: open
priority: high
type: task
created_at: 2026-12-12T15:43:25Z
updated_at: 2026-12-12T15:43:25Z
created_by: claude-code
assignee: null
depends_on:
  - task-hl0
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - architecture
  - refactor
  - solid
references:
  - src/ledger-service.ts
  - src/ledger-feedback.ts
  - src/commands.ts
  - src/agent-tools.ts
  - src/task-summary-overlay.ts
  - src/board.ts
---

## Description

ledger-service.ts (275 lines) does too much (SRP), and every caller depends on the concrete class and on SDK types (DIP).

It currently holds:
- ledger discovery
- the SDK adapter
- fs watching
- the write-step runner
- text formatting for agents (formatTask, formatHistory)
- actor rules (HUMAN_ACTOR, agentActor, activeClaimHolder)
- re-exported SDK types

Do:
- Define a ledger port (interface) and domain task types in the inner layers. Implement the port with tl-sdk in infrastructure, so only the adapter imports @aholbreich/tl-sdk.
- Move discovery and fs watching into infrastructure behind small interfaces.
- Move formatTask and formatHistory to the agent tools (presentation). Move actor and claim rules to the domain.
- Wire everything in index.ts (composition root). Tests then use an in-memory fake of the port instead of a real ledger, where that is enough.
- Update the dependency-cruiser rules to match.

Acceptance: no module outside the adapter imports the SDK or its types. npm run verify passes, and the BDD suite stays green.
