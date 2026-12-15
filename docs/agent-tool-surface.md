# Agent tool surface (task-ibg proposal)

Status: **approved 2026-12-12 and implemented** (decisions below accepted as proposed). Workflows: `features/agent-ledger-tools.feature`.

Today the agent uses the `tl` CLI through bash, guided by the system prompt, plus one tool, `tl_bulk_create`.
After migration the agent uses Pi tools backed by the session `LedgerService`. The tools set the actor
`pi:<session-id>` themselves, so the agent never passes or guesses an identity.

## Options compared

| | A: fine-grained (one tool per SDK operation) | B: workflow-oriented (recommended) |
|---|---|---|
| Tools | 17: list, ready, show, history, claim, note, release, close, block, unblock, ask, resolve, cancel, create, refine, dep add, dep remove | 6: `tl_find`, `tl_task`, `tl_claim`, `tl_update`, `tl_create`, `tl_refine` |
| Registered schema size* | ≈ 790 tokens with one-line descriptions; ≈ 1,300–1,600 with usable descriptions | ≈ 730 tokens with full descriptions |
| Find and inspect work | 3 calls (ready, show, history) | 2 (`tl_find`, `tl_task` with history) |
| Claim, note, close | 3 | 2 (`tl_claim`, `tl_update` with note and status) |
| Hand off (note and block or ask) | 2 | 1 |
| Batch of 5 tasks with 2 links | 7 | 1 |
| Refine and link during triage | 2 | 1 |
| Rejected claim | Reason returned; the model must stop on its own | Reason and holder returned with `isError`; the description says not to start |
| Partial failure | The model tracks what succeeded | Each tool reports every step done and not done, and never repeats them |

\* JSON schema, names and descriptions measured with the drafted TypeBox schemas, chars / 4. Pi adds per-tool overhead,
which favors fewer tools.

Option C, a single tool with an `action` enum, would be smallest. It was rejected because its schema can't say which fields
belong to which action, so the model makes more invalid calls.

## Proposed tools (B)

| Tool | Does | SDK |
|---|---|---|
| `tl_find` | Compact list, 40 per page (`offset` pages on). `view`: `ready` (default, priority order), `active`, `blocked`, `pending`, `stale`, `open` (all unfinished), `all`; optional text filter | `list`, `ready`, `expired` |
| `tl_task` | One task: fields, description, notes; `history: true` adds events | `readTask`, `history` |
| `tl_claim` | Claim or renew for this session. Rejection: do not start work | `claim` |
| `tl_update` | Optional `note`, then optional `status`: `done`, `released`, `blocked`, `unblocked`, `pending_human` (question), `resolved` (answer), `cancelled` (reason) | `appendNote`, transitions |
| `tl_create` | One or more approved tasks in order: title, description, priority, type, tags, references, `depends_on` (IDs or `#N` within the batch) | `create`, `addDependency` |
| `tl_refine` | Title, description, priority, type, add/remove tags, references and dependencies | `refine`, `add`/`removeDependency` |

`tl_create` replaces `tl_bulk_create`; one task is a batch of one.

Multi-step tools write sequentially and stop at the first failure. They report completed steps, for example
"note saved, status unchanged: …", using the `task-4fl` messages, and never retry. Reads never write.

## UI-only (no agent tool)

- **Initialize** (interactive startup or first use): creates a repository-level directory, so it is a human decision.
- **Remove**: destructive; the board does it as `human` after confirmation.
- **Overriding another actor's claim**: the SDK has no override, by design.

## Decisions needed

1. Adopt B (6 workflow tools) rather than A?
2. Replace `tl_bulk_create` with `tl_create` (breaking change for prompts that name `tl_bulk_create`)?
3. May the agent set `resolved` and `cancelled`? Proposal: yes, but the guidelines restrict both to an answer or agreement
   the user gave in the conversation.
4. Should the agent keep the `tl` CLI as a fallback? Proposal: no. `task-ne1` removes CLI guidance, because a CLI writer
   alongside an SDK fallback lock is unsafe.
