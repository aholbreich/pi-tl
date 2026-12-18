# pi-tl

**A task board you share with your coding agent, kept in Git.**

[![npm](https://img.shields.io/npm/v/@aholbreich/pi-tl)](https://www.npmjs.com/package/@aholbreich/pi-tl)
[![Checks](https://github.com/aholbreich/pi-tl/actions/workflows/ci.yml/badge.svg)](https://github.com/aholbreich/pi-tl/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

pi-tl adds [task ledgers](https://github.com/aholbreich/tl-spec) to [Pi](https://pi.dev). Plan work as tasks in your
repository and see what's ready at a glance. Hand a task to the agent with one key. The agent claims it, records
its progress and closes it. If the agent needs a decision, answer from the editor and send it back to work.

![The Pi task board with three questions above work in progress and a preview of the selected question](docs/images/tl-board.png)

```sh
pi install npm:@aholbreich/pi-tl
```

## Why pi-tl

- **Tasks live with your code.** A ledger is Markdown files plus an append-only event log in `.tl/`. Review it in pull
  requests, branch it, grep it. No account, no server.
- **The agent follows the workflow.** It finds ready work, claims a task before editing, and notes progress. Then it
  closes the task, marks it blocked or asks you a question. It won't start a task someone else has claimed.
- **One key from task to work.** `Alt+I` claims the top ready task and asks the agent to implement it.
- **Answer without losing your place.** `Alt+A` opens the [question inbox](#the-question-inbox). Save a batch of answers or resume one task immediately.
- **Always in view.** A two-row summary sits above the editor. It refreshes after every agent turn and when another
  program changes the ledger.
- **Every change has a name.** Agent changes are recorded as `pi:<session-id>`, yours as `human`.
- **Nothing else to install.** pi-tl reads and writes the ledger itself. The [`tl`](https://github.com/aholbreich/tl)
  CLI can still work on the same ledger.

## Quick start

1. Install the extension: `pi install npm:@aholbreich/pi-tl`. Add `-l` to install it for the current project only.
2. Start Pi in a Git repository and accept the invitation to create `.tl/`, or press `Alt+L` when you're ready.
3. Press `n` on the board. Type a title and press `Enter` for immediate creation, or `Tab` for AI suggestions.
4. Press `Alt+I` to start the top ready task, or `Alt+L` to open the board.
5. When a question appears, press `Alt+A`, type your answer and press `F2` to continue the task.

Pi uses an existing ledger in the current directory or a parent. Otherwise, interactive startup offers setup at
the Git root. **Not now** skips this session. **Don't ask again for this project** skips future startup prompts
for this checkout. Pi stores that choice under `pi-tl/dismissed/` in your Pi agent directory, outside the repository.

Commands and shortcuts still offer setup on demand and continue after confirmation. Outside Git, setup is only
on demand and uses the current directory. Headless sessions and agent tools never prompt for setup.

You need Pi with a configured model and Node.js 22.19 or newer, 24 or 26. Upgrading from 0.6 or earlier? Read
[Upgrading to 1.0](docs/upgrade-1.0.md): the `tl` CLI is no longer needed, and `tl_bulk_create` was replaced by
`tl_create`.

## Ready work, above the editor

The summary above the editor takes at most two rows. Most of the time it shows the next ready task with its
shortcuts, then the ready tasks after it:

```text
next: task-e4r Board layout presets with a key to switch between them   alt: i implement · r refine
then: task-5fa, task-f9u
```

While this session's agent works on a task, it shows that task and how long it has been claimed, then the task the
shortcuts act on:

```text
now:  task-e4r Board layout presets with a key to switch between them   working 4m
next: task-5fa Show the current task ID in the editor status          alt: i implement · r refine
```

While Pi streams a response, the editor spinner shows the `now:` task ID instead of `Working`, even when the
summary is hidden. Pi returns to `Working` when this session has no active claim.

If the agent needs your input, the second row shows the question. `+2` means two more questions are waiting.
Questions take priority over expired claims (`◇`) and blocked tasks (`⊘`), which don’t count toward that number.

![The two-row summary shows the next task, a question about fractions and the Alt+A hint](docs/images/tl-summary.png)

Titles are cut to one line, and the priority mark `▲` appears only when the ready tasks differ in priority.
Work other sessions hold is left to the footer.

The footer leads with what you can start, then
what is moving or stuck, then overall progress and the keys to open the ledger or create a task:
`tasks: 4 ready ◐1 ◌2 ⊘1 ?1 · 12/20 done · alt: l ledger · n new`. `◐` active, `◌` waiting on prerequisites, `⊘` blocked,
`?` waiting for your answer, `◇` expired claim; cancelled tasks do not count. A finished ledger shows
`tasks: ✓ 20/20 done`; without a ledger it shows `tasks: no ledger · alt: n new`. On
macOS the hint reads `⌥ l ledger · n new`; your terminal must send Option as Alt (Esc+ in iTerm2, "Use Option as Meta
key" in Terminal.app). `Alt+I` and `Alt+R` act on the `next:` task, with or without a task in progress.

| Key | Action |
| --- | --- |
| `Alt+I` | Claim the first ready task for this session and ask the agent to implement it |
| `Alt+R` | Ask the agent to refine the first ready task |
| `Alt+A` | Answer the first pending question directly from the editor, even when the summary is hidden |
| `Alt+T` | Hide or show the summary |
| `Alt+L` | Open or close the board, including from task details |
| `Alt+N` | Create a new task; offers to create the ledger first if there is none |

If a claim fails, for example because someone else just took the task, nothing is sent to the agent.

## Create tasks on the board

Press `Alt+N`, or `Alt+L` then `n` on the board. From task details, `n` starts a follow-up referencing that task (not a blocking dependency).

- **Enter** saves the title directly as `human`. No model is called.
- **Tab** asks the current Pi model for drafts. Paste several ideas for a batch, or leave the field blank to
  suggest unfinished work from the conversation. Only this action sends the idea, recent user/assistant text,
  the related task's title and description (if any), and up to 100 ledger IDs and titles to the model.
- **Review:** `↑/↓` select a draft, `j/k` scroll its preview, `Space` toggle inclusion, `e` edit fields and
  description, `Tab` retry, `Esc` go back. Possible duplicates start unchecked: `Space` creates separately,
  `m` appends the title and description as a note, `f` creates a follow-up referencing the match.
- **Enter** applies only selected changes and returns to the board with the first saved task selected.
  Drafts never go to the main chat. Use `/tl-capture` for a conversation with the agent instead.

![AI draft preview: two recipe tasks selected and a possible duplicate skipped](docs/images/tl-drafts.png)

## The board

`Alt+L` or `/tl-board` opens the board. Tasks waiting for your answer come first, followed by work in progress,
ready tasks, tasks waiting on prerequisites, blocked tasks and expired claims. Press `f` to include done and cancelled tasks.

| Key | Action |
| --- | --- |
| `↑`/`↓` or `k`/`j` | Move through the list, or scroll the body of the task details (the header stays in place) |
| `n` | New task, or a follow-up when viewing details |
| `Enter` or `d` | Open the task details: a fixed header with the task facts above the scrolling notes |
| `a` or `Alt+A` | Answer the selected pending task in the list or details, regardless of task summary order |
| `f` | In the list: switch between the focused view and all tasks |
| `h` | In details: show or hide the task history at the end of the body |
| `w` | Cycle through fitting layouts: Compact (80 columns), Wide (120), Split (160). The board starts at the widest fit and remembers your choice for the session. |
| `i` / `r` | Ask the agent to implement or refine the task (`i` claims it first) |
| `e` | In details: edit the task body in the editor |
| `m` | In details: edit the metadata (title, priority, type, tags, dependencies, references) in a form. Dependencies must be existing tasks and may not form a cycle |
| `E` | In details: edit title, priority, type, tags, dependencies, references and body as one YAML front matter + markdown document. Problems are listed and the editor reopens with your text; nothing is saved until the document is valid |
| `o` | In details: open the actions menu: answer a question, add a note, change priority, close, block, unblock or release |
| `Tab` | In details: list every reference on its own line, or fold them again |
| `c` / `x` | In details: cancel the task, or remove a cancelled one. Both ask for confirmation and a reason |
| `Esc`, `q` or `b` | Go back to the list. `Esc` or `q` in the list closes the board |

Only the selected pending task shows a one-line question preview in the list. After the last answer or `Esc`,
the board refreshes and keeps the original task selected, even if it moved to a different section.

![Task details for the weekly meal planner, with an active claim, references and acceptance criteria](docs/images/tl-task-details.png)

## The question inbox

Press **`Alt+A`** from the editor to open the first pending question (highest priority first, then task ID).
From the board, press **`a`** to answer the selected task instead.

![The first of three questions, with a draft answer about measuring cups and shortcuts to save or resume](docs/images/tl-inbox.png)

When several questions are pending, `F3 ‹ 1 of 3 › F4` shows your position. Press `F3` for the previous
question or `F4` for the next in summary order. Navigation wraps around and keeps a separate draft for
each question while the panel is open.

In the answer panel, press `Tab` to show or hide the task description and notes. `PgUp` / `PgDn` scroll the
context while it’s visible, or the question when it’s hidden. You can keep typing without losing your place.
Use `Shift+Enter` for a new line. `Esc` discards unsent drafts but keeps answers you’ve already saved.

- `Enter` saves your answer and reopens the task without starting the agent. The panel advances to the
  next pending question, skipping any that someone else has answered.
- `Ctrl+Enter` or `F2` saves your answer, claims that task for this session, and asks the agent to read the
  history and latest answer before continuing. If the agent is busy, Pi queues a follow-up. Use `F2` if your
  terminal sends the same key sequence for `Ctrl+Enter` and `Enter`.

If saving fails, the draft stays in the panel. If the claim or handoff fails after saving, the answer is
already in the ledger. You don’t need to enter it again.

After the last answer or `Esc`, you return to your Pi draft or the original board selection.

## What the agent can do

The agent works with the ledger through six tools. Each covers a whole step of the workflow, which keeps prompts
short and needs fewer calls. See [the design](docs/agent-tool-surface.md).

| Tool | Purpose |
| --- | --- |
| `tl_find` | List ready, active, blocked, pending, stale, open or all tasks, filtered by text and paged. Changes nothing |
| `tl_task` | Read one task with its notes and, if asked, its history |
| `tl_claim` | Claim or renew a task for this session. If the claim is rejected, the agent must not start |
| `tl_update` | Add a note and change the status: done, released, blocked, unblocked, pending a human answer, resolved, cancelled |
| `tl_create` | Create tasks you approved, in order, with tags, references and dependencies (`#2` links to the second task of the batch) |
| `tl_refine` | Edit the title, description, priority, type, tags, references and dependencies |

When a tool makes several changes and one fails, it stops and reports what was already saved, so nothing is done
twice. Only you can remove tasks or create a ledger.

## Commands

| Command | What it does |
| --- | --- |
| `/tl-capture [todos]` | Open an editor for rough todos. The agent proposes clean tasks and creates them after you approve |
| `/tl-triage` | Ask the agent to review the ledger for duplicates, gaps, stale work and missing dependencies. Nothing changes until you approve |
| `/tl-board` | Open the board, like `Alt+L` |
| `/tl-new` | Create a new task, like `Alt+N` |

## Working with the tl CLI and other tools

pi-tl uses the nearest ledger in the current directory or a parent directory, including one created with `tl init`.
When the ledger changes outside Pi, for example through the `tl` CLI, another session or `git pull`, the summary
updates shortly after.

Avoid changing tasks with the CLI while the agent is changing them. Pi runs on Bun, where pi-tl cannot load the
native file lock and uses the SDK's fallback lock instead. The fallback lock does not keep the CLI out, so pi-tl
shows you an info note about it once per session, on the first change. The agent's tool replies leave it out.

## Contributing

Issues and pull requests are welcome. [Developing pi-tl](docs/development.md) covers running a local checkout, the
checks and the tests. Behavior is specified in [`features/`](features), following the
[Gherkin guidelines](docs/gherkin-guidelines.md). Releases follow the [release workflow](docs/release-workflow.md).

## License

[MIT](LICENSE)
