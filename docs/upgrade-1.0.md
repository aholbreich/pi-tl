# Upgrading to pi-tl 1.0.0

pi-tl 1.0.0 works with task ledgers through the bundled [tl TypeScript SDK](https://github.com/aholbreich/tl-sdk-typescript)
(`@aholbreich/tl-sdk` 0.12.2). **The `tl` CLI is no longer needed**: not for browsing, setup, board actions, shortcuts or
the agent. The extension runs no processes.

## What changes for you

- **No CLI requirement.** Start Pi anywhere inside a repository with a `.tl/` ledger (format version 1). The nearest ledger in the
  current or a parent directory is used. `/tl-board` offers to create one after confirmation and never replaces an existing ledger.
- **Agent tools replace CLI commands.** The agent now uses six tools instead of running `tl` in bash: `tl_find`, `tl_task`,
  `tl_claim`, `tl_update`, `tl_create` and `tl_refine` (see [the design](agent-tool-surface.md)).
  - **Breaking:** `tl_bulk_create` was removed. Prompts, skills or `AGENTS.md` files that name it should use `tl_create`, which
    takes one or more tasks.
  - The system prompt tells the agent not to run the `tl` CLI for ledger changes.
- **Who changed what.** Agent changes are recorded as `pi:<session-id>`, changes you make on the board as `human`.
  - `Alt+I` and the board's `i` claim the task for the session before asking the agent. If the claim is rejected, nothing is
    sent to the agent.
- **Board.**
  - In task details, `o` opens the actions menu (`e` edits the task body): answer a pending question, add a note, change priority, close, block, unblock or release.
  - Details show the task's history, pending question, tags and claim expiry.
  - Close, release and cancel need the claim holder: you can act on unclaimed tasks and on tasks this session's agent holds, but
    not on tasks someone else holds.
  - **Changed:** remove only works on cancelled tasks, as the ledger format requires. Cancel first, then remove. The former
    forced removal is gone.
- **Summary.**
  - It refreshes shortly after the ledger changes on disk, for example from the CLI, another session or a `git pull`.
  - The footer no longer shows the `tl` version: `tl: ○3 ▲1`, `tl: no ledger`, `tl: 0r`, or `tl: !` for an invalid or
    unsupported ledger.

## Platforms and locking

- **Requirements:** the SDK is tested on Linux, macOS and Windows (x64 and ARM64) with Node 22.19+, 24 or 26, including
  concurrent writes, with and without install scripts.
- **Locking:** writes use the same native lock as the `tl` CLI when the bundled prebuilt lock binding loads. Otherwise the SDK
  falls back to its own lock, which excludes other fallback writers but **not** the CLI. pi-tl then warns once per session.
  On such systems, don't run `tl` writes while the agent or board changes tasks.
- **Pi's Bun runtime:** the `pi` binary runs on Bun, which cannot run the native lock binding (it would crash Pi). pi-tl
  therefore uses the fallback lock there unless you set `TL_SDK_LOCK` yourself, and shows the warning once per session.

## Using the CLI alongside

The CLI and the extension read and write the same ledger. CI checks this against `tl` 0.12.0: ledgers created by either side
pass `tl doctor`, and claims made by one exclude the other.

## Going back

Install the last CLI-based version; it reads and writes the same ledgers:

```sh
pi install npm:@aholbreich/pi-tl@0.6.0
```

0.6.0 needs `tl` 0.9.0 or newer on `PATH` and offers `tl_bulk_create` again.
