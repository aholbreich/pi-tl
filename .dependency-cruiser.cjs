// Plain logic: no Pi, Node, tl or rendering. Type-only imports count as well.
const PURE = '^extensions/tl/(args|board-sections|board-state|keys|prompts|tasks|text)\\.ts$';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-extension-cycles', severity: 'error',
      from: { path: '^extensions/' },
      to: { path: '^extensions/', circular: true },
    },
    {
      name: 'pure-helpers-stay-independent', severity: 'error',
      from: { path: PURE },
      to: { pathNot: PURE },
    },
    {
      name: 'ledger-access-does-not-know-ui', severity: 'error',
      from: { path: '^extensions/tl/(cli|ledger|ledger-queries)\\.ts$' },
      to: { path: '^extensions/tl/(agent-tools|board.*|commands|index|task-summary-overlay)\\.ts$' },
    },
    {
      name: 'board-view-only-renders', severity: 'error',
      comment: 'Load data in board.ts and keep state changes in board-state.ts.',
      from: { path: '^extensions/tl/board-view\\.ts$' },
      to: { path: '^extensions/tl/(board|cli|commands|index|ledger|ledger-queries)\\.ts$' },
    },
    {
      name: 'no-direct-child-process', severity: 'error',
      comment: 'Use the Pi process adapter in cli.ts for cancellation and timeouts.',
      from: { path: '^extensions/' },
      to: { path: '^(node:)?child_process$' },
    },
    {
      name: 'no-unresolved-imports', severity: 'error',
      from: { path: '^extensions/' }, to: { couldNotResolve: true },
    },
  ],
  options: {
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
    doNotFollow: { path: 'node_modules' },
    enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['types', 'import', 'node', 'default'] },
  },
};
