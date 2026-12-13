# @aholbreich/pi-tl

Pi extension package for [task ledgers](https://github.com/aholbreich/tl-spec): Git-native `.tl/` task tracking, compatible with the [`tl`](https://github.com/aholbreich/tl) CLI.

The board, summary, commands, shortcuts and agent tools read and write `.tl/` through the bundled [TypeScript SDK](https://github.com/aholbreich/tl-sdk-typescript); the `tl` CLI is not required.

![Task Ledger modal board showing active and closed tasks](docs/images/tl-board.png)

*Example board in All view (earlier layout). See [Commands](#commands) for current controls.*

Upgrading from 0.6 or earlier? Read [Upgrading to 1.0.0](https://github.com/aholbreich/pi-tl/blob/v1.0.0/docs/upgrade-1.0.md): `tl_bulk_create` was replaced and the CLI is no longer needed.

## Requirements

- [Pi](https://pi.dev) installed and configured with a model/provider
- Node.js 22.19 or newer, 24 or 26 (as for the SDK)
- Start Pi in a directory containing a project ledger (format version 1) or any of its subdirectories, or create one with `/tl-init`

## Installation

```sh
pi install npm:@aholbreich/pi-tl
```

This installs the extension for your user.

For project-local installation, run this from the target repository with `-l`:

```sh
pi install -l npm:@aholbreich/pi-tl
```

### Initialize a repository

Start Pi in the repository root and run `/tl-init`. After confirmation it creates `.tl/` in the current directory. It never touches an existing ledger in this or a parent directory, and installs nothing. Restart Pi or run `/reload` if you installed the extension during an existing session. Accept Pi's project trust prompt for project-local packages only in repositories you trust.

A ledger created with `tl init` works the same way, and the `tl` CLI can keep working on a ledger the extension uses. Avoid running the CLI while the agent changes tasks, though: on systems where the SDK falls back to its own lock, the two do not exclude each other. The extension warns once per session when that happens. The `pi` binary runs on Bun, where the native lock binding cannot load, so there the fallback lock is always used unless `TL_SDK_LOCK` is set.

Use `/tl-capture` to collect your first tasks, then `/tl-board` to browse them. An empty ledger has no task summary to display.

## Try locally

Clone this repository to work with local sources:

```sh
git clone https://github.com/aholbreich/pi-tl.git
cd pi-tl
npm ci
```

From the target repository root, load that checkout for one run without adding it to Pi settings:

```sh
pi -e /absolute/path/to/pi-tl
```

Replace `/absolute/path/to/pi-tl` with your checkout path. To keep loading the checkout in future sessions, use `pi install /absolute/path/to/pi-tl` instead. Avoid also loading an installed npm copy when testing local changes.

## Agent usage

The agent works with the ledger through six workflow tools backed by the SDK; they need no `tl` CLI. Each tool covers a whole step of the workflow instead of one CLI command, which keeps the prompt small and needs fewer calls. See [the design](docs/agent-tool-surface.md).

| Tool | Purpose |
| --- | --- |
| `tl_find` | List ready (default), active, blocked, pending, stale, open (unfinished) or all tasks, optionally filtered by text and paged; never changes anything |
| `tl_task` | Read one task with its notes and, optionally, its event history |
| `tl_claim` | Claim or renew a task for this Pi session; if the claim is rejected, the agent must not start |
| `tl_update` | Add a progress note and/or change the status: done, released, blocked, unblocked, pending_human (ask a question), resolved, cancelled |
| `tl_create` | Create one or more user-approved tasks in order, with tags, references and dependencies (`#N` links to the Nth task of the same batch) |
| `tl_refine` | Edit title, description, priority, type, tags, references and dependencies |

Writes are recorded with the actor `pi:<session-id>`, so claims and notes show which Pi session did the work. A tool that makes several changes stops at the first failure, reports what was already saved and never repeats it. Removal and initialization stay with the user (board and `/tl-init`).

## Commands

The board and summary overlay are interactive-terminal features.

- `/tl-capture [rough todos]` - open an editor, then ask the agent to refine the captured todos into tasks; task creation requires approval
- `/tl-triage` - ask the agent to review duplicates, gaps, stale work, and missing dependencies; propose changes without applying them until approved
- `/tl-board` or `Alt+L` - open the keyboard-navigable modal board
- `/tl-init` - create `.tl/` in the current directory after confirmation

### Summary overlay

The summary shows actionable work above the editor. The footer shows counts, for example `tl: ○3 ▲1` (three ready, one blocked). Expired claims remain Active in the summary but appear under Stale claims on the board. Ready shortcuts skip them and target open, ready work in priority order (high to low), then by task ID.

With no ledger the footer shows `tl: no ledger`; an empty ledger shows `tl: 0r`. An invalid or unsupported ledger shows `tl: !` with an explanation in the summary.

The summary refreshes from the SDK on session start/reload, after every agent turn (including agent tool calls), after compaction/tree navigation, and after successful initialization or board cancel/remove actions. It also watches the ledger directory and refreshes shortly after changes made outside Pi, for example by the `tl` CLI, another session or a `git pull`. Where the platform cannot watch the directory, hide and show the summary to refresh while idle.

- `Alt+T` - hide/show the summary during the current session; showing it refreshes the snapshot
- `Alt+I` - claim the first Ready task in the cached summary for this Pi session (actor `pi:<session-id>`), then ask the agent to implement it as that actor. If the claim is rejected, for example because someone else claimed it meanwhile, nothing is sent to the agent
- `Alt+R` - ask the agent to refine that first Ready task without claiming it
- `Alt+P` - ask the agent to plan that first Ready task without claiming it

The dim `↳ Alt: i implement · r refine · p plan` legend is nested beneath the Ready task these shortcuts target. The quick actions notify you if no Ready task is cached. They target the first Ready task, not the board selection or an earlier Pending/Active task.

### Board controls

| Key | Action |
| --- | --- |
| `↑`/`↓` or `k`/`j` | Move through the list, or scroll the task details |
| `Enter` or `d` | Open selected task details, including its history |
| `Esc` or `q` | Return from details to the list; close from the list |
| `b` | Return from details to the list |
| `a` | Toggle Focused/All in the list |
| `i` / `r` / `v` / `p` | Ask the agent to implement / refine / review / plan the selected task |
| `e` | In details only: edit the task — answer a pending question, add a note, change priority, close (after confirmation), block, unblock or release |
| `c` / `x` | In details only: cancel / remove after confirmation and a reason prompt; only cancelled tasks can be removed |

Edits, cancel and remove are recorded with the actor `human`; the board reopens afterwards. `i` claims the task for this Pi session before asking the agent, like `Alt+I`; if the claim is rejected the board stays open. Removal follows the ledger format: cancel a task first, then remove it; its history is kept, and a task that others depend on cannot be removed. The board reopens after cancel/remove. Workflow actions close the board and send a request to the agent (queued as a follow-up if it is busy).

The board's **Waiting** (`◌`) section keeps open tasks that are not ready
(including tasks waiting on prerequisites) visible in both views. This is
separate from explicitly **Blocked** tasks. Open a task's details with `enter`
or `d` to inspect its **Depends On** information.

**All** uses the complete SDK task inventory, including Done/Cancelled. Each task appears
once; stale claims take precedence over other non-closed sections. The passive
overlay remains a compact actionable summary, not the full board inventory.
The board normally opens in **Focused** view (excluding Done/Cancelled), but
opens in **All** when there is at most one focused task and additional closed tasks.

The board summary counts all sections, including zero counts and Done/Cancelled, independently of the Focused/All list toggle. When space is limited, middle sections are elided to keep the closed-task counts visible where they fit. Task details wrap to the view width and can be scrolled with `↑`/`↓` or `k`/`j`.

## Development

Run these from the extension checkout with Node.js and npm installed:

```sh
npm ci
npm run check         # static checks: typecheck, lint, arch, knip
npm run verify        # full gate as in CI: check, all tests, package smoke test

npm run typecheck     # TypeScript only
npm run lint          # type-aware ESLint checks for src/**/*.ts
npm test              # unit/integration tests via node:test
npm run test:bdd      # Cucumber features
npm run test:all      # node:test followed by Cucumber
npm run test:package  # pack, install and load the extension in Pi
npm run test:interop  # with tl on PATH: interoperability with the Go CLI
npm run test:pi-runtime # with pi on PATH: write to a ledger inside the real pi binary (Bun)
```

Lint uses TypeScript's type information to flag ignored promises, promises used where a boolean or void callback is expected, and `await` on non-promises. `eslint-plugin-sonarjs` adds its recommended rules for likely bugs and hard-to-follow code, such as functions above a cognitive complexity of 15; split those into smaller functions. All findings are errors, so they block `npm run check`, CI and releases. Lint does not format files or run the extension.

### Push and pull request checks

Every branch push, pull request and release tag runs `npm ci` and `npm run verify` on Node 24. A separate `go-interop` job, also run before publishing a tag, builds the pinned `tl` CLI and runs `npm run test:interop`: the CLI and the extension work on the same ledgers, and their claims exclude each other. Any failure blocks, including Knip findings, and a failing tag is not published.

The package smoke test needs Bash and npm registry access: it packs the extension, installs the tarball with the locked Pi peer versions in a temporary project, and, with an empty `PATH`, runs `/tl-init`, `/tl-board` and the agent tools through creating, linking, claiming, noting, handing off, closing and reading history. It doesn't call a model or run `tl`.

CodeQL scans pull requests and `main` for security problems. Dependabot proposes weekly npm and GitHub Actions updates.

### Checking import boundaries with dependency-cruiser

Run `npm run arch` locally. It scans `src/` without running Pi and fails `npm run check` if any forbidden import is found. To see the graph rather than the verdict, run `npm run --silent arch -- --output-type dot > /tmp/pi-tl.dot` (optionally render with Graphviz: `dot -Tsvg /tmp/pi-tl.dot -o /tmp/pi-tl.svg`).

`.dependency-cruiser.cjs` defines rules as `from` (importer) and `to` (imported module) pairs:

- Extension modules must not form import cycles, even through intermediate files.
- Pure helpers (`board-state.ts`, `keys.ts`, `prompts.ts`, `text.ts`) may import one another and `src/domain/`, but not the UI, Pi, or Node. Domain modules may import only other domain modules. Section styles and task rows shared by the board and overlay live in `src/pi/shared/task-row.ts`.
- Only `src/infrastructure/sdk-adapter.ts` imports the ledger SDK. The extension entry point wires one ledger port per Pi session. Consumers depend on application contracts and domain types, not on the SDK, filesystem or concrete adapter.
- Ledger access (`ledger-*.ts`) must not import UI modules.
- `board-view.ts` only renders: `board.ts` loads the data and `board-state.ts` handles keys, selection and scrolling.
- Extension code must not import Node’s `child_process`: the extension runs no processes. This checks imports, not method calls: it cannot detect someone calling `pi.exec()`; the tests fail on any `pi.exec` call instead.
- Imports must resolve. The configuration reads `tsconfig.json`, maps `.js` specifiers back to `.ts` sources, and includes type-only imports. External dependencies are resolved but their internals are not traversed.

### Finding unused code with Knip

```sh
npm run knip                             # full report; nonzero if issues found
npm run knip -- --files                  # files unreachable from known entry points
npm run knip -- --exports                # unused exports and exported types
npm run knip -- --dependencies           # dependency and import-resolution issues
npm run knip -- --trace-export formatTask  # investigate one export
```

Knip follows imports from entry points instead of executing code. `knip.json` includes Pi's manifest entry point, Node tests, and Cucumber steps. An **unused export** can still be used inside its own file: the fix may be to remove `export`, not the implementation. An **unused dependency** is declared but has no detected consumer; an **unlisted dependency** is referenced without being declared. An **unresolved import** points to something Knip can't find. These are review leads, not proof that deletion is safe. Tests call `loadTlModule(name)` dynamically, so Knip cannot see exports used only by tests: mark those with a `@testonly` JSDoc tag. Search for the symbol and check runtime entry points before editing; rerun tests and the package smoke test afterward. No automatic fixes run in CI.

Behavior specifications live in `features/`; follow the [Gherkin guidelines](docs/gherkin-guidelines.md) when changing behavior.

Generate Markdown release notes from commits since the last tag:

```sh
npm run release-notes                 # print to stdout
npm run release-notes -- -o NOTES.md  # write to a file
```

See [Release workflow](docs/release-workflow.md) for versioning and publishing.

Pi loads TypeScript extensions directly, so no build step is required. Restart your local test session after changing the extension.
