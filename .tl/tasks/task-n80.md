---
id: task-n80
title: 'Architecture: Split LedgerService into a port and a tl-sdk adapter'
status: "done"
priority: high
type: task
created_at: 2026-12-12T15:43:25Z
updated_at: 2026-12-13T00:46:09Z
created_by: claude-code
assignee: null
depends_on:
  - task-hl0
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

## Notes

- 2026-12-13T00:38:32Z [pi:01a26cc3-6cac-75a4-824c-730fb04c8ed7] note: Added task-detail/claim BDD characterization before implementation and ran it successfully on the original extension. Splitting the adapter/ports and Pi consumers in isolated worktrees; updating integration coverage and dependency rules in the main checkout.
- 2026-12-13T00:46:09Z [pi:01a26cc3-6cac-75a4-824c-730fb04c8ed7] note: Integrated and committed the split locally (d710752, 31ba8f6, 3468e1f). Pi consumers use narrow application contracts; owned task/claim types, discovery/watch ports, adapter, composition and presentation formatting are separated. Confirmed src/infrastructure/sdk-adapter.ts is the only SDK importer under src. Added in-memory overlay refresh coverage and real partial-write checks. npm run verify passed: types/lint/arch/knip, 261 unit tests, 62 BDD scenarios (267 steps), packed install and tool workflow. npm run test:pi-runtime passed in Pi 1.8.0. No release or push.
