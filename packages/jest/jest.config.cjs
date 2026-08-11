module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/src/**/*.test.ts'],
  // Real ESM, not babel-to-CJS: this package's own source uses
  // `import.meta.url`/`import.meta.resolve` (registrar.ts), which only mean
  // anything under real ESM — and it's how the built package actually ships
  // anyway (tsup, ESM-only). babel here only strips TypeScript syntax (see
  // babel.config.cjs); Jest's native ESM support (run with
  // `--experimental-vm-modules`, see package.json) does the rest, including
  // loading `@abendigo/living-docs` — real ESM itself — with no special
  // handling needed.
  extensionsToTreatAsEsm: ['.ts'],
  transform: { '^.+\\.tsx?$': 'babel-jest' },
  // Source imports use `.js` extensions (correct for real ESM/NodeNext
  // resolution — see index.ts/reporter.ts) but the files on disk here are
  // `.ts`; map one back to the other for the test run only.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
}
