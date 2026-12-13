# Architecture proposal (task-hl0)

> **Historical. Superseded by [docs/architecture.md](../architecture.md).**
> This is the pre-migration proposal written against `b93348f` and approved under task-hl0. It was implemented by task-n80, task-qez, task-hnr and task-w3m. File paths and line numbers refer to the source tree of that time and no longer exist. Kept unchanged as a decision record.

**Decision requested (task-hl0):** approve the four folders below and retain `src/index.ts` as the composition root. This is a proposal against `b93348f`, not a description of a completed migration. No source moves before approval. The goal is to change the ledger backend, Pi UI or task rules independently without changing user-visible behavior.

## Target layout and dependency rule

```text
src/
  index.ts                      # Pi entry point; construct and connect adapters
  domain/                       # task, sections, board state, claim and actor rules
  application/
    ports/                      # ledger reads/writes, discovery, change source, clock
    use-cases/                  # inventory, details, claims, edits, transitions, batch create
  infrastructure/               # tl-sdk adapter, ledger discovery, fs watcher, system clock
  pi/
    commands/                   # slash commands, dialogs and shortcuts
    tools/                      # tool schemas, handlers and registration list
    board/                      # board controller, key bindings and panel view
    overlay/                    # refresh controller, footer/widget and layout
    shared/                     # task rows, text formatting, prompts and feedback
```

Imports (including `import type`) point inward. Domain imports only domain. Application imports application and domain. Pi and infrastructure may each import their own folder, application and domain, **not each other**. Only the root imports both adapters. Domain and application depend on neither Node, Pi, TypeBox nor tl-sdk. Only the infrastructure SDK adapter imports tl-sdk; only infrastructure uses filesystem APIs. Keep cycle, unresolved-import and child-process bans. Folder rules replace the fragile filename allowlists; a pure function that formats terminal output still belongs in Pi.

For example, implementing a task from the board passes its ID and session actor to the claim use case. The use case requests a claim through an application-owned `LedgerPort`; the SDK adapter maps the result to success or a typed rejection. Pi sends the workflow prompt only on success. Ownership of the interface, not the runtime call direction, determines the import direction.

`LedgerPort` is a set of narrow read and mutation capabilities, not an alias for SDK `Ledger`. Readers get domain tasks, summaries and events; writers accept named operations with actor, fields and reason and return owned outcomes (including warnings and IDs of already-stored tasks). Never pass a callback receiving the SDK ledger across the boundary. Discovery distinguishes available, absent and unsafe-to-open; the change source returns an optional unsubscribe handle. Inject `Clock.now()` into use cases and pass its value to pure claim rules. Tests can supply only the capabilities they exercise. SDK/real filesystem integration tests remain necessary for locks, partial writes and watching.

## Migration map

Paths on the left are relative to today's `src/`. Private helpers follow the operation they serve unless listed separately.

| Current file | Target ownership |
| --- | --- |
| `tasks.ts` | `TaskSummary` → domain/task alongside owned `Task`, `Priority`, claim and event data. `TaskVisualColor`, `TaskLineTheme`, `RenderTaskLineOptions`, `RenderedLine`, `TITLE_BREAK_LOOKBACK`, `priorityIcon`, `renderTaskLine` → pi/shared/task-row, used by board and overlay. |
| `board-sections.ts` | `BoardSection`, `SectionDefinition`, section order, `sectionLabel`, `groupIntoSections`, `isClosedSection` → domain/sections. Split color fields out of `SECTIONS`; `sectionColor` and palette → pi/shared/task-row. |
| `board-state.ts` | Selection, entry and window types, `boardEntries`, `BoardState` navigation, clamp and scroll rules → domain/board-state. Accept semantic actions rather than terminal input. `WORKFLOW_KEYS`, byte decoding, detail wrapping/viewport sizing and `BoardCallbacks` doing IO → pi/board controller; supply detail data to state. |
| `keys.ts` | All byte constants, patterns and `isEscape`/`isEnter`/arrow predicates → pi/board/input. |
| `text.ts` | `truncateText`, `wrapText`, `lastSpace` → pi/shared/text. |
| `prompts.ts` | `WorkflowAction` → domain (shared selection vocabulary); prompt builders → pi/context/workflows; ledger system prompt addition → pi/context/system. |
| `ledger-service.ts` | Retire the concrete facade; split by operation as below. |
| `ledger-feedback.ts` | SDK error identification, lock mode, `LedgerWriteFeedback` and stored-ID recovery → infrastructure SDK adapter. Convert missing-ledger and failure codes to owned results. Human-readable error and warning copy → pi/shared/feedback. |
| `commands.ts` | `registerTlCommands` becomes a registration list; selection, prompts, confirmations, edit form builders, `heldMessage`, notifier and `requestWorkflow` → pi/commands. Move active/final and guarded actor rules to domain; cancellation eligibility, claim-before-prompt, guarded removal and edit execution → application/use-cases. No Pi context in policy functions. |
| `agent-tools.ts` | Schemas, tool context/session extraction, result envelopes, pagination display, `guarded`, `reportText`, `taskLine` and registrations → pi/tools (one handler per tool). Find/detail queries, status transitions and reason validation, ordered edits, `createOne`, batch link resolution and partial-success accounting → application/use-cases. |
| `schemas.ts` | `Priority` string-enum **schema** → pi/tools; validate against domain priority values, do not import the schema into domain. |
| `board.ts` | `openTaskLedgerBoard`, `TaskLedgerBoardComponent` and TUI callbacks → pi/board/controller. Load inventory/details through application queries. |
| `board-view.ts` | `renderBoard`, `Panel`, chrome, hints, line and segment helpers → pi/board/view. Consume shared row/section styling; no data access. |
| `task-summary-overlay.ts` | `TaskSummaryController` context, refresh scheduling and unsubscribe/dispose → pi/overlay/controller consuming summary and change ports. Footer/widget updates → pi/overlay/status and widget; snapshots, `renderOverlayLines`, layout, sections and connector helpers → pi/overlay/view, using shared task rows. |
| `index.ts` | Keep default `taskLedgerExtension` here; construct adapter(s), clock and use cases and inject them into registration and lifecycle handlers. Shortcut behavior belongs to Pi, not the root. |

### Unpacking `LedgerService`

- `HUMAN_ACTOR`, `agentActor`, `activeClaimHolder`, `PRIORITY_RANK`, `byPriorityThenId` → domain. Move claim rejection and holder **wording** (`CLAIM_REJECTIONS`, `claimHolder`) to Pi. Replace SDK re-exports with owned data at the adapter boundary; do not recreate the entire SDK model.
- `discover`, `ledgerDir`, `findLedgerDir` and `watch`/debounce → infrastructure behind discovery and change ports; `LedgerDiscovery` is the application contract. `avoidNativeLockUnderBun`, SDK open/init and lock feedback remain infrastructure concerns.
- `inventoryAndReady`, `readSummary`, `readInventory`, `readTask`, `showTask` → application queries returning data, not Markdown. `formatHistory`, `formatTask`, `detailList`, `referenceLabel` → pi/shared/task-details for both tools and board.
- `read`, `changeAs` and private `write` no longer expose SDK callbacks. `init`, `claim`, `cancel`, `remove` orchestrate named port operations in application. `WriteStep`, `writeSteps`, `StepReport` → application ordered execution and partial-result reporting: stop at first failure, preserve successful writes, never replay the whole batch. `Notify` stays in Pi; map application results to notifications there.

## Findings and implementation order

| Evidence (current source) | Design issue and owner |
| --- | --- |
| `src/ledger-service.ts:17–25,62–155`; `src/commands.ts:5`; `src/agent-tools.ts:4`; `src/task-summary-overlay.ts:56` | DIP/ISP: readers depend on a concrete writer; even the type-only imports give callers SDK task shapes and ledger callbacks. **task-n80** introduces owned types, ports, fakes and adapter wiring. |
| `src/ledger-service.ts:69–116,158–218,243–274` | SRP: filesystem lifetime, write policy, output formatting and claim expiry have different reasons to change. **task-n80** separates them. |
| `src/tasks.ts:14–61`; `src/board-sections.ts:25–39`; `src/task-summary-overlay.ts:255–292` | SRP: changing icons, theme or wrapping changes purported model code. **task-qez** extracts shared rendering; separate presentation input/layout from board rules during that split. |
| `src/commands.ts:38–104,201–225`; `src/agent-tools.ts:77–89,244–264` | SRP/OCP: each new action edits a central registration function alongside policy. **task-hnr** uses small handlers, registration lists and Pi-independent use cases. |
| `src/task-summary-overlay.ts:76–119,167–214,271–298` | SRP: refreshing data, owning the widget and drawing rows share one lifecycle class/module. **task-qez** extracts the view; **task-hnr** separates the remaining controller/status concerns. |
| `.dependency-cruiser.cjs:2,14–37`; `src/board-state.ts:1–5` | Filename boundaries treat terminal keys, text and task policy as peers. **task-w3m** finishes physical moves and enforces folder direction, including type-only imports; keep interim checks working during earlier splits. |

After approval, n80 and qez may start; hnr follows n80, and w3m follows all three. No user workflow, tool schema or package entry change is intended.

## Packaging and verification

`package.json` ships `files: ["src", "README.md"]`: nested source folders ship recursively; architecture docs remain repository documentation. `pi.extensions` still points to `./src/index.ts`. `knip.json` already lists that file as an entry and `src/**/*.ts` as project code: keep the entry, not every adapter as an entry (that would hide unused code). Keep tests, interop and step definitions as entry points. Update their imports and any packed smoke-test paths when moving modules.

At each refactor run `npm run verify` (types, lint, arch, knip, unit/BDD and packed-extension smoke test). At w3m verify a temporary domain → infrastructure type import fails `npm run arch`, then remove it. Inspect `npm pack --dry-run` for the root and nested modules. Human approval of this document, not a green test run, unlocks the refactors.
