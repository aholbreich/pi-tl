---
id: task-fud
title: "Extend Refine to make tasks implementation-ready (acceptance criteria, approach, split, blockers, duplicates)"
status: "done"
priority: medium
type: feature
created_at: 2026-12-15T22:39:15Z
updated_at: 2026-12-15T22:44:38Z
created_by: pi:01a27bd2-6fbf-711f-9a4c-80857c63e177
tags:
  - "workflow"
  - "refine"
  - "prompt"
references:
  - src/pi/context/workflows.ts
  - tests/extension.test.mjs
  - scripts/show-context.ts
---

## Description

The Plan action (alt+p / board `p`) and the Review action (board `v`) were removed (commit 7ac4346): their output lived only in chat and overlapped with Refine and /tl-triage. Refine should absorb the useful parts and persist them on the task.

### Change
Rewrite the refine prompt in `buildTaskWorkflowPrompt` (`src/pi/context/workflows.ts`) roughly as:

1. Read the task with tl_task (history: true). Reading repository files for context is allowed; editing them is not.
2. Check readiness (from former Review): look for blockers (unfinished prerequisites, open questions, pending_human history), likely duplicates or overlapping open tasks (use tl_find with text), and stale context (references or assumptions no longer matching the code). Report findings; propose dependency links, merging or cancelling instead of applying them silently.
3. Clarify title, type, priority, tags, references and dependencies.
4. If missing, add to the description:
   - **Acceptance criteria**: observable outcomes that define done.
   - For non-trivial work, a short **Approach** section: affected areas/files, key steps, risks, verification. Skip for trivial tasks.
5. If the task is too large for one focused session, propose splitting it into smaller tasks with dependencies.
6. Present proposals first if ambiguous, when splitting, or when suggesting to merge/cancel a duplicate; apply accepted changes with tl_refine (tl_create for splits).

Also fix the wording "Be good Product owner".

### Acceptance criteria
- Refine prompt (alt+r, board `r`) contains the steps above; no new shortcut or WorkflowAction.
- Duplicate check stays local to the task (a targeted tl_find), not a full ledger triage; ledger-wide review remains /tl-triage.
- Prompt still forbids editing repository files, and creating, merging or cancelling tasks without confirmation.
- Tests asserting the refine prompt are updated; `npm run verify` passes.
- `npm run context:show` output reviewed for token size (keep the prompt concise).


## Notes

- 2026-12-15T22:44:38Z [pi:01a27bd2-6fbf-711f-9a4c-80857c63e177] note: Rewrote the refine prompt in src/pi/context/workflows.ts: readiness check (blockers, duplicates via targeted tl_find, stale references), clarify fields, acceptance criteria + Approach for non-trivial work, propose splits, confirmation before split/merge/cancel, report findings. Fixed "Be good Product owner" wording. No new shortcut or WorkflowAction. Added test in tests/extension.test.mjs for the prompt contract (no tl_claim, no code edits). Prompt is ~158 words (was ~70), checked via npm run context:show. npm run verify: 333 tests pass, 82 BDD scenarios pass, typecheck/lint/arch/knip/package smoke OK.
