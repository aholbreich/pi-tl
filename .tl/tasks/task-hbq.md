---
id: task-hbq
title: Post-done human acceptance of intent (convention, no spec/SDK change)
status: open
priority: medium
type: feature
created_at: 2026-12-16T01:09:05Z
updated_at: 2026-12-16T01:09:05Z
created_by: pi:01a27bed-c361-7184-9cac-2e2c6fbb92e1
assignee: null
depends_on: []
claim:
  actor: null
  claimed_at: null
  expires_at: null
  heartbeat_at: null
tags:
  - acceptance
  - workflow
references:
  - /home/aho/git/ab-research/wiki/research/agent-task-acceptance-layers.md
  - /home/aho/git/tl-sdk-typescript/src/types.ts
---

## Description

Implement post-done human acceptance of intent, by convention, as researched in ab-research task-vty (`ab-research/wiki/research/agent-task-acceptance-layers.md`, sections "Revised design" and "Does tl-spec or tl-sdk need to change?"). No change to tl-spec 0.12.0, the tl CLI or tl-sdk 0.12.2 is needed; use existing SDK reads and writes only.

### Requirements (Alexander, 2026-12-16)
- Acceptance checks intent ("did I get what I ordered"), by a human.
- Dependent tasks do not wait: acceptance happens after `done`.
- The implementing actor must not accept its own work.
- tl CLI stays independent; enforcement lives in pi-tl only.
- Reopen is not needed; a rejection creates a follow-up task.

### Convention
- A task wants acceptance if it has an `## Acceptance` body section or the tag `needs-acceptance` (both set before done).
- Verdict = a `note` line on the done task, message starting with `accepted:` or `rejected:`, written by a human actor `human-<id>` (e.g. `human-aho`; configurable, stable).
- Eligible acceptor: not the actor of the `closed` event and not any actor of a `claimed` event (`ledger.history(id)`).
- Awaiting acceptance (derived, nothing stored): status `done` + wants acceptance + no `accepted:`/`rejected:` note from an eligible actor.
- On reject: create a follow-up task that names the original in its description, and add the follow-up ID as a reference on the done task (`refine({addReferences})` is allowed on final tasks).

### Scope in pi-tl
- Board filter "to accept" (no dedicated view needed) and optionally a count in the status line.
- Accept / Reject actions (human UI only) that show the Acceptance list and the implementer's evidence note, write the verdict note under the configured human actor, and refuse when that actor closed or claimed the task. Reject offers to create the follow-up.
- Model-facing tools (tl_update etc.) must refuse to write a `human-*` actor or an `accepted:`/`rejected:` note, so agents cannot self-accept.
- Implement prompt: before `done`, write one note mapping each acceptance item to evidence (what, where, how verified).
- Refine prompt: when acceptance criteria are written, ask whether the task needs human acceptance (section is enough; tag for tasks without a section).

### Acceptance
- [ ] A done task with `## Acceptance` and no verdict appears in the "to accept" filter; after Accept it disappears.
- [ ] Accept/Reject refuse when the configured human actor equals the closer or a claimant.
- [ ] Model-facing tools reject `human-*` actors and `accepted:`/`rejected:` note prefixes.
- [ ] Reject creates a follow-up task and adds its ID as a reference on the done task.
- [ ] Task files written this way still pass `tl show` and are unchanged by a later `tl note` (no frontmatter additions).
- [ ] README documents the convention.

### Out of scope
- tl-spec or tl-sdk changes (revisit only when a second program must compute "awaiting acceptance"; then spec first, SDK helper second).
- Agent quality review before done (separate, optional; does not satisfy acceptance).
