---
id: task-f9u
title: "Ledger context: show this session's claims each turn, plus rules for matching tasks and stopping early"
status: open
priority: medium
type: feature
created_at: 2026-12-15T22:57:34Z
updated_at: 2026-12-15T22:57:34Z
created_by: pi:01a27bd2-6fbf-711f-9a4c-80857c63e177
tags:
  - "context"
  - "system-prompt"
  - "claims"
references:
  - src/index.ts
  - src/pi/context/system.ts
  - src/pi/context/workflows.ts
  - src/pi/tools/tl-claim.ts
  - src/pi/tools/tl-update.ts
  - src/pi/tools/tl-find.ts
  - src/pi/tools/tool-context.ts
---

## Description

The claim rule already reaches the agent through the tools' `promptGuidelines`, and the system prompt is rebuilt every turn. Three gaps remain, though.

### 1. This session's claims in the context (main part)
After a compaction the agent knows about its claim only from the summary. It may forget to renew the lease or to finish the task.
- In `before_agent_start` (`src/index.ts`), read the active claims held by this session's actor (`actorOf(ctx)`) and add one short line per claim to `LEDGER_CONTEXT`, e.g. `This session holds the claim on task-x ("title", lease expires in 25 min).`
- Add nothing when the session holds no claims. Keep it cheap: a single ledger read per turn, and never let a failure block the turn.
- Show at most a few claims, and say so when the list is cut.

### 2. Rule: look for a matching task before larger work (optional, decide in review)
If the user says "fix X" and a task for X exists, nothing prompts the agent to check first.
- Candidate guideline on `tl_find`: *Before starting larger work that the user did not tie to a task, check tl_find for a matching task.*
- Weigh it against the cost of extra tool calls on small requests. Show the trade-off in review and drop the rule if it is not worth it.

### 3. Rule: stopping before the task is done
- Add a guideline on `tl_update`: *If you stop before a claimed task is done, set it to released or blocked with a note on where you stopped.*

### Review by the user (required)
- Before committing, present the exact new prompt texts (context line format and each new or changed guideline) and an example of the rendered system prompt section, with and without a claim.
- Wait for the user's approval or changes, then commit.

### Acceptance criteria
- With an active claim, the system prompt for the next turn names the task, its title and the lease expiry. Without one, the context is unchanged.
- The context still appears only when `.tl/` exists.
- Feature scenarios cover: claim shown, no claim, several claims, ledger read failure; `npm run verify` passes.
- The user has reviewed and approved the prompt texts.
