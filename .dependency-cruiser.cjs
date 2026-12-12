// Plain logic: no Pi, Node, tl or rendering. Type-only imports count as well.
const PURE = '^src/(args|board-sections|board-state|keys|prompts|tasks|text)\\.ts$';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-extension-cycles', severity: 'error',
      from: { path: '^src/' },
      to: { path: '^src/', circular: true },
    },
    {
      name: 'pure-helpers-stay-independent', severity: 'error',
      from: { path: PURE },
      to: { pathNot: PURE },
    },
    {
      name: 'ledger-access-does-not-know-ui', severity: 'error',
      from: { path: '^src/(cli|ledger-[a-z]+)\\.ts$' },
      to: { path: '^src/(agent-tools|board.*|commands|index|task-summary-overlay)\\.ts$' },
    },
    {
      name: 'ledger-only-through-service', severity: 'error',
      comment: 'Board, summary, commands and agent tools reach the ledger through ledger-service.ts.',
      from: { path: '^src/', pathNot: '^src/ledger-(service|feedback)\\.ts$' },
      to: { path: '@aholbreich/tl-sdk' },
    },
    {
      name: 'board-view-only-renders', severity: 'error',
      comment: 'Load data in board.ts and keep state changes in board-state.ts.',
      from: { path: '^src/board-view\\.ts$' },
      to: { path: '^src/(board|cli|commands|index|ledger-[a-z]+)\\.ts$' },
    },
    {
      name: 'no-direct-child-process', severity: 'error',
      comment: 'Use the Pi process adapter in cli.ts for cancellation and timeouts.',
      from: { path: '^src/' },
      to: { path: '^(node:)?child_process$' },
    },
    {
      name: 'no-unresolved-imports', severity: 'error',
      from: { path: '^src/' }, to: { couldNotResolve: true },
    },
  ],
  options: {
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
    doNotFollow: { path: 'node_modules' },
    enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['types', 'import', 'node', 'default'] },
  },
};
