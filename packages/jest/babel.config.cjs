// Only for running this package's own self-test under real Jest (babel-jest
// transpiles the TS/ESM test file to CJS at test time — independent of how
// this package is actually built and published, which is tsup, straight to
// ESM; see tsup.config.ts).
module.exports = {
  presets: [
    // `modules: false` keeps import/export (and import.meta) as real ESM —
    // this package uses `import.meta.url`/`import.meta.resolve` (see
    // registrar.ts), which babel's CJS conversion can't represent, and which
    // only matter to real ESM anyway (that's how the built package actually
    // ships — see tsup.config.ts). Only strip TypeScript here.
    ['@babel/preset-env', { targets: { node: 'current' }, modules: false }],
    '@babel/preset-typescript',
  ],
}
