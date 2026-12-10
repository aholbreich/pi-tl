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
      from: { path: '^extensions/tl/(args|keys|tasks)\\.ts$' },
      to: { pathNot: '^extensions/tl/(args|keys|tasks)\\.ts$' },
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
