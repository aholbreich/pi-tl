// Plain logic: no Pi, Node, tl or rendering. Type-only imports count as well.
const PURE = '^src/(board-sections|board-state|keys|prompts|tasks|text)\\.ts$';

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
      name: 'domain-is-independent', severity: 'error',
      from: { path: '^src/domain/' }, to: { pathNot: '^src/domain/' },
    },
    {
      name: 'application-only-knows-domain-and-ports', severity: 'error',
      from: { path: '^src/application/' }, to: { pathNot: '^src/(application|domain)/' },
    },
    {
      name: 'infrastructure-does-not-know-presentation', severity: 'error',
      from: { path: '^src/infrastructure/' }, to: { path: '^src/', pathNot: '^src/(application|domain|infrastructure)/' },
    },
    {
      name: 'construct-adapters-at-the-entry-point', severity: 'error',
      from: { path: '^src/', pathNot: '^src/(infrastructure/|index\\.ts$)' }, to: { path: '^src/infrastructure/' },
    },
    {
      name: 'sdk-only-in-adapter', severity: 'error',
      from: { path: '^src/', pathNot: '^src/infrastructure/sdk-adapter\\.ts$' },
      to: { path: '@aholbreich/tl-sdk' },
    },
    {
      name: 'board-view-only-renders', severity: 'error',
      comment: 'Load data in board.ts and keep state changes in board-state.ts.',
      from: { path: '^src/board-view\\.ts$' },
      to: { path: '^src/((application|infrastructure)/|(board|commands|index)\\.ts$)' },
    },
    {
      name: 'no-direct-child-process', severity: 'error',
      comment: 'The extension works through the ledger SDK and runs no processes.',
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
