// Layer rules described in docs/architecture.md. Imports point inward; type-only imports count as well.
// domain <- application <- (pi | infrastructure); only src/index.ts wires pi and infrastructure together.
const NODE_BUILTIN = '^(node:)?(fs|fs/promises|path|os|child_process|process|stream|events|url|util|crypto|worker_threads|net|http|https)$';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-extension-cycles', severity: 'error',
      from: { path: '^src/' },
      to: { path: '^src/', circular: true },
    },
    {
      name: 'every-module-lives-in-a-layer', severity: 'error',
      comment: 'Only the entry point sits at the root of src/.',
      from: { path: '^src/[^/]+\\.ts$', pathNot: '^src/index\\.ts$' },
      to: {},
    },
    {
      name: 'domain-imports-only-domain', severity: 'error',
      comment: 'No Pi, Node, TypeBox, SDK or outer-layer code in the domain.',
      from: { path: '^src/domain/' }, to: { pathNot: '^src/domain/' },
    },
    {
      name: 'application-imports-only-application-and-domain', severity: 'error',
      from: { path: '^src/application/' }, to: { pathNot: '^src/(application|domain)/' },
    },
    {
      name: 'pi-does-not-import-infrastructure', severity: 'error',
      from: { path: '^src/pi/' }, to: { path: '^src/(infrastructure/|index\\.ts$)' },
    },
    {
      name: 'infrastructure-does-not-import-pi', severity: 'error',
      from: { path: '^src/infrastructure/' }, to: { path: '^src/(pi/|index\\.ts$)' },
    },
    {
      name: 'infrastructure-does-not-import-pi-packages', severity: 'error',
      from: { path: '^src/infrastructure/' }, to: { path: '@earendil-works/|typebox' },
    },
    {
      name: 'sdk-only-in-adapter', severity: 'error',
      from: { path: '^src/', pathNot: '^src/infrastructure/sdk-adapter\\.ts$' },
      to: { path: '@aholbreich/tl-sdk' },
    },
    {
      name: 'node-only-in-infrastructure', severity: 'error',
      comment: 'Filesystem, path and process access belongs to infrastructure adapters.',
      from: { path: '^src/', pathNot: '^src/infrastructure/' },
      to: { path: NODE_BUILTIN },
    },
    {
      name: 'board-view-only-renders', severity: 'error',
      comment: 'Load data in pi/board/controller.ts and keep state changes in pi/board/state.ts.',
      from: { path: '^src/pi/board/view\\.ts$' },
      to: { path: '^src/(application/|pi/(board/controller|commands/|tools/))' },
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
