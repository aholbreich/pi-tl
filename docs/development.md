# Developing pi-tl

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

## Checks and tests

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
- Every module except the entry point `src/index.ts` lives in a layer folder: `domain/`, `application/`, `pi/` or `infrastructure/` (see [architecture](architecture.md)).
- Imports point inward. `domain/` imports only `domain/`. `application/` imports only `application/` and `domain/`. `pi/` and `infrastructure/` may import `application/` and `domain/` but not each other; only `src/index.ts` wires them together. Type-only imports count.
- Only `src/infrastructure/sdk-adapter.ts` imports the ledger SDK, and only `infrastructure/` uses Node built-ins such as `node:fs` and `node:path`. Infrastructure imports no Pi or TypeBox packages.
- `pi/board/view.ts` only renders: `pi/board/controller.ts` loads the data and `pi/board/state.ts` handles keys, selection and scrolling. Section styles and task rows shared by the board and overlay live in `pi/shared/task-row.ts`.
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

Behavior specifications live in `features/`; follow the [Gherkin guidelines](gherkin-guidelines.md) when changing behavior.

Generate Markdown release notes from commits since the last tag:

```sh
npm run release-notes                 # print to stdout
npm run release-notes -- -o NOTES.md  # write to a file
```

See [Release workflow](release-workflow.md) for versioning and publishing.

Pi loads TypeScript extensions directly, so no build step is required. Restart your local test session after changing the extension.
