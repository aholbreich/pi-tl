---
id: task-fud
title: Extend Refine to make tasks implementation-ready (acceptance criteria, approach, split)
status: open
priority: medium
type: feature
created_at: 2026-12-15T22:39:15Z
updated_at: 2026-12-15T22:39:15Z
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

The Plan action (alt+p / board `p`) was removed: its output lived only in chat and was lost for later sessions. Refine should absorb the useful part and persist it on the task.

### Change
Rewrite the refine prompt in `buildTaskWorkflowPrompt` (`src/pi/context/workflows.ts`) roughly as:

1. Read the task with tl_task (history: true). Reading repository files for context is allowed; editing them is not.
2. Clarify title, type, priority, tags, references and dependencies.
3. If missing, add to the description:
   - **Acceptance criteria**: observable outcomes that define done.
   - For non-trivial work, a short **Approach** section: affected areas/files, key steps, risks, verification. Skip for trivial tasks.
4. If the task is too large for one focused session, propose splitting it into smaller tasks with dependencies.
5. Present proposals first if ambiguous or when splitting; apply accepted changes with tl_refine (tl_create for splits).

Also fix the wording "Be good Product owner".

### Acceptance criteria
- Refine prompt (alt+r, board `r`) contains the steps above; no new shortcut or WorkflowAction.
- Prompt still forbids editing repository files and creating tasks without confirmation.
- Tests asserting the refine prompt are updated; `npm run verify` passes.
- `npm run context:show` output reviewed for token size (keep the prompt concise).
