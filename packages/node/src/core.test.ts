// Behavioral coverage of the given/when/then engine (@abendigo/living-docs).
// Every scenario below is built so a *specific* engine guarantee has to hold
// for it to pass — not generic arithmetic that happens to be routed through
// given/when/then. A broken engine (wrong setup order, results not threaded
// between actions, a cached/shared fixture) makes one of these fail on its
// own, the ordinary way.
//
// Failure capture (aggregation, message content) is the one guarantee that
// can't be proven by a passing scenario — it inherently requires inspecting
// an actual failure. That part uses a fake registrar and node:test's own
// assertions directly, same tool the engine's own predecessor test used and
// for the same reason: this is checking the mechanism, not demonstrating
// usage.
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { given, when, feature } from './index.ts'
import { createScenarioBuilders, type Registrar } from '@abendigo/living-docs'

// --- setup factories ---

const emptyLog = (fixture: object) => ({ ...fixture, log: '' })
const append = (letter: string) => (fixture: { log: string }) => ({ ...fixture, log: fixture.log + letter })
const withValue = (n: number) => (fixture: object) => ({ ...fixture, value: n })

let independentRuns = 0
const countedSetup = (fixture: object) => {
  independentRuns += 1
  return { ...fixture, run: independentRuns }
}

// --- assertion factories ---

const logIs = (expected: string) => ([log]: [string]) => {
  if (log !== expected) throw new Error(`expected log "${expected}", got "${log}"`)
}

const resultsAre = (expected: number[]) => (results: number[]) => {
  for (let i = 0; i < expected.length; i++) {
    if (results[i] !== expected[i]) throw new Error(`result ${i}: expected ${expected[i]}, got ${results[i]}`)
  }
}

const runCountIs = (expected: number) => ([run]: [number]) => {
  if (run !== expected) {
    throw new Error(`expected setup to have run for the ${expected}${expected === 1 ? 'st' : 'nd'} time (saw run #${run}) — is the fixture being cached/shared across scenarios instead of rebuilt?`)
  }
}

// --- scenarios ---

feature('given/when/then engine guarantees', [
  "These aren't examples of how to use the library — each scenario only passes if a specific engine guarantee actually holds.",
], () => {
  given(
    [
      ['the log starts empty', emptyLog],
      ['"a" is appended',      append('a')],
      ['"b" is appended',      append('b')],
    ],
    when(
      ['the log is read', ({ log }: { log: string }) => log],
    ).then(
      ['setup steps ran in the order given — "ab", not "ba" or just "b"', logIs('ab')],
    ),
  )

  given(
    ['the value is 3', withValue(3)],
    when(
      ['it is doubled',                      ({ value }: { value: number }) => value * 2],
      ['the previous result is incremented', (_fixture: unknown, results: number[]) => results[0] + 1],
    ).then(
      ["the second action saw the first action's result — 6, then 7", resultsAre([6, 7])],
    ),
  )

  given(
    ['the setup runs independently per scenario', countedSetup],
    when(
      ['the run count is read', ({ run }: { run: number }) => run],
    ).then(
      ['this scenario saw run 1', runCountIs(1)],
    ),
    when(
      ['the run count is read again', ({ run }: { run: number }) => run],
    ).then(
      ['this scenario saw run 2, not a cached run 1', runCountIs(2)],
    ),
  )
})

// --- failure capture ---

function createFakeRegistrar() {
  const tests: { name: string; run: () => Promise<void> }[] = []
  const registrar: Registrar = {
    registerTest(name, _meta, fn) {
      tests.push({ name, run: () => Promise.resolve(fn()) })
    },
    registerGroup(_name, fn) {
      fn()
    },
  }
  return { registrar, tests }
}

describe('failure capture', () => {
  test('a failing assertion rejects with its own label and the underlying error', async () => {
    const { registrar, tests } = createFakeRegistrar()
    const { given, when } = createScenarioBuilders(registrar)

    given(
      ['the value is 3', (f: any) => ({ ...f, value: 3 })],
      when(
        ['it is doubled', ({ value }: any) => value * 2],
      ).then(
        ['the result is 7', ([r]: any) => { if (r !== 7) throw new Error(`expected 7, got ${r}`) }],
      ),
    )

    await assert.rejects(tests[0].run(), /"the result is 7" failed: expected 7, got 6$/)
  })

  test('multiple then() assertions all run, and only the failing ones surface', async () => {
    const { registrar, tests } = createFakeRegistrar()
    const { given, when } = createScenarioBuilders(registrar)

    given(
      ['the value is 3', (f: any) => ({ ...f, value: 3 })],
      when(
        ['it is doubled', ({ value }: any) => value * 2],
      ).then(
        ['the result is 6', ([r]: any) => { if (r !== 6) throw new Error('should not appear') }],
        ['the result is also 7', ([r]: any) => { if (r !== 7) throw new Error('should appear') }],
      ),
    )

    const failure: Error = await tests[0].run().catch((e: Error) => e)
    assert.ok(failure instanceof Error)
    assert.match(failure.message, /"the result is also 7" failed: should appear/)
    assert.doesNotMatch(failure.message, /"the result is 6"/)
  })
})
