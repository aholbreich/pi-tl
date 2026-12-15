# Architecture of pi-tl

This describes the source as it is today. `.dependency-cruiser.cjs` enforces the layer rules (`npm run arch`, part of `npm run verify`). The original migration proposal is archived in [plans/architecture-proposal-task-hl0.md](plans/architecture-proposal-task-hl0.md).

## Layout

```text
src/
  index.ts              # Pi entry point and the only composition root: builds the ledger port and registers commands, tools and the overlay
  domain/               # task model, sections, claim/actor rules, shared action vocabulary (actions.ts)
  application/
    ledger-port.ts      # LedgerPort: the read and named-mutation capabilities consumers use
    ledger-backend.ts   # storage access used by application orchestration only
    ledger-application.ts # ordered writes that never replay completed steps
    ledger-errors.ts    # owned failures produced at the storage boundary
    use-cases/          # claims, edits, metadata and raw edits, transitions, find, create, refine
  infrastructure/
    sdk-adapter.ts      # the only module that imports @aholbreich/tl-sdk
    create-ledger-port.ts, ledger-discovery.ts, ledger-changes.ts  # port construction, .tl discovery, change watching
  pi/
    capture/            # board task entry, model-assisted drafting and approval
    commands/           # slash commands (/tl-board, /tl-capture, /tl-triage), dialogs and edit forms
    tools/              # agent tools (tl_find, tl_task, tl_claim, tl_update, tl_create, tl_refine)
    board/              # board controller, state and key input, panel view, task details and markdown rendering
    overlay/            # passive task overlay: refresh controller, shortcuts, view
    context/            # system prompt addition and workflow prompts
    shared/             # task rows, task details text, text wrapping
```

## Dependency rule

Imports point inward; `import type` counts as well.

- `domain/` imports only `domain/`: no Pi, Node, TypeBox or SDK.
- `application/` imports only `application/` and `domain/`.
- `pi/` and `infrastructure/` may import `application/` and `domain/` but **not each other**.
- `infrastructure/` imports no Pi packages (`@earendil-works/*`, TypeBox).
- Only `src/index.ts` may sit at the root of `src/`, and it is the only place that wires `pi/` and `infrastructure/` together.
- Only `infrastructure/sdk-adapter.ts` imports `@aholbreich/tl-sdk`.
- Only `infrastructure/` uses Node built-ins (filesystem, path, process); nothing runs child processes.
- `pi/board/view.ts` only renders: it does not import `application/`, the board controller, commands or tools. Data is loaded in `pi/board/controller.ts`; state changes live in `pi/board/state.ts`.
- No import cycles and no unresolved imports.

## Known exceptions

- Board navigation state (`pi/board/state.ts`) decodes terminal keys, so it lives in `pi/board/` rather than `domain/`. Only the action vocabulary it emits (`domain/actions.ts`) is domain.
- Text that formats terminal output (task rows, task details, prompts) belongs to `pi/`, even when the function is pure.

## Where new code goes

- **A rule about tasks** (status, claims, priority ordering): `domain/`.
- **A ledger operation or validation** that does not need Pi (e.g. a new edit, dependency checks, parsing an edit document): `application/use-cases/`, with unit tests. Reach storage through `LedgerPort`; never pass SDK objects across the boundary.
- **A new storage capability**: extend `LedgerPort` in `application/` and implement it in `infrastructure/sdk-adapter.ts`.
- **A slash command or dialog**: `pi/commands/`, registered in `pi/commands/register.ts`.
- **An agent tool**: one file in `pi/tools/`, registered in `pi/tools/register.ts`.
- **Board behaviour**: keys and state in `pi/board/state.ts`, drawing in `pi/board/view.ts` (details layout in `details.ts`, body rendering in `markdown.ts`), loading in `pi/board/controller.ts`. The resulting action is handled in `pi/commands/board.ts`.
- **Shared presentation** used by the board, overlay and tools: `pi/shared/`.

## Packaging and verification

`package.json` ships `src` and `README.md`; `pi.extensions` points to `./src/index.ts`, which `knip.json` also lists as the entry. Run `npm run verify` (types, lint, arch, knip, unit and BDD tests, packed-extension smoke test) after every change.
