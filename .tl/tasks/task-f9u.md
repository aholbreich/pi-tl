---
id: task-f9u
title: "Ledger context: show this session's claims each turn, plus rules for matching tasks and stopping early"
status: "done"
priority: medium
type: feature
created_at: 2026-12-15T22:57:34Z
updated_at: 2026-12-17T23:26:11Z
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

## Notes

- 2026-12-16T22:13:20Z [pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc] note: Reviewed the turn hook and SDK adapter. The existing summary path calls both list and ready, so the prompt will use a single list read instead. Plan: show up to three active claims, earliest expiry first, with exact UTC timestamps. Prompt review and approval will precede any commit.
- 2026-12-16T22:15:25Z [pi:01a280a4-3bb3-7523-a8bd-0ddbcec237dc] note: Implemented one list read per turn, active session filtering, up to three expiry-ordered reminders with bounded quoted titles, silent failure, and two proposed tool guidelines. npm run verify passed: 335 unit tests, 106 scenarios (471 steps), static checks and package smoke tests. git diff --check passed. No commit yet; unrelated editor-status changes remain separate.
- 2026-12-17T22:28:00Z [human] resolved: yes looks fine
- 2026-12-17T23:25:38Z [pi:01a2861d-26b6-706c-9542-6904fc1d062f] note: Confirmed the recorded human approval and retained the approved prompt text. Fixed npm run context:show, which imported the removed constant, to render both no-claim and example-claim sections. Verified the isolated task-only staged tree: npm run verify passed (334 unit tests, 106 scenarios / 469 steps, static checks and package smoke), context:show and git diff --cached --check passed.
- 2026-12-17T23:26:11Z [pi:01a2861d-26b6-706c-9542-6904fc1d062f] note: Committed the approved claim reminders, guidelines, context preview and tests as 4e4ce67, excluding unrelated work. Full checkout npm run verify passed as well: 368 unit tests, 121 BDD scenarios (572 steps), static checks and package smoke. npm run context:show confirmed both approved guidelines and the claim example.
