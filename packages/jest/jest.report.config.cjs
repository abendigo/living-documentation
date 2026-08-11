// Runs against the *built* reporter (dist/reporter.js), unlike jest.config.cjs
// (which runs the self-test against source) — this is what `npm run
// test:report` uses to demonstrate the real, published shape end to end.
// Default output: living-docs/results.json.
const base = require('./jest.config.cjs')

module.exports = {
  ...base,
  reporters: ['default', '<rootDir>/dist/reporter.js'],
}
