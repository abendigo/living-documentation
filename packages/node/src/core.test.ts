import { given, when } from './index.ts'
import { createScenarioBuilders, type Registrar } from '@abendigo/living-docs'

// --- setup factories ---

// A fresh fake registrar and a fresh given/when/then bound to it — named
// distinctly (fakeGiven/fakeWhen) so nothing inside a when() action below
// can be confused with, or accidentally fall through to, the real given/when
// this file itself is written in.
function aFakeRegistrar(fixture: object) {
  const tests: { name: string; meta: Record<string, unknown>; run: () => Promise<void> }[] = []
  const registrar: Registrar = {
    registerTest(name, meta, fn) {
      tests.push({ name, meta: meta ?? {}, run: () => Promise.resolve(fn()) })
    },
    registerGroup(_name, fn) {
      fn()
    },
  }
  const { given: fakeGiven, when: fakeWhen } = createScenarioBuilders(registrar)
  // A function, not the array itself: the fixture this sits on gets deep-frozen
  // before any when() action runs, and freezing reaches every property value —
  // including a plain array. A closure is opaque to that; freeze only touches
  // the fixture's own properties, never what a function captured internally.
  return { ...fixture, fakeGiven, fakeWhen, getTests: () => tests }
}

const withNestedValue = (n: number) => (fixture: object) => ({ ...fixture, nested: { value: n } })

// --- assertion factories ---

const exactlyOneTestRegistered = ([tests]: [unknown[]]) => {
  if (tests.length !== 1) throw new Error(`expected 1 registered test, got ${tests.length}`)
}

const neverRuns = () => {
  throw new Error('unreachable: the mutation attempt should have thrown before this assertion ever runs')
}

const rejectedWithATypeError = ([failure]: [unknown]) => {
  if (!(failure instanceof TypeError)) {
    throw new Error(`expected given()'s fixture to be deeply immutable, but mutating a nested property did not throw a TypeError (got ${failure})`)
  }
}

// --- scenarios ---

given(
  ['a fake registrar', aFakeRegistrar],

  when(
    ['given() registers a scenario whose setup builds a fixture', async ({ fakeGiven, fakeWhen, getTests }: any) => {
      fakeGiven(
        ['the value is 3', (f: any) => ({ ...f, value: 3 })],
        fakeWhen(
          ['it is doubled', ({ value }: any) => value * 2],
        ).then(
          ['the result is 6', ([r]: any) => { if (r !== 6) throw new Error(`expected 6, got ${r}`) }],
        ),
      )
      await getTests()[0].run()
      return getTests()
    }],
  ).then(
    ['exactly one test was registered, and running it did not throw', exactlyOneTestRegistered],
  ),
)

given(
  ['a fake registrar', aFakeRegistrar],

  when(
    ["given() builds a fixture with a nested object, and when() mutates a nested property directly", async ({ fakeGiven, fakeWhen, getTests }: any) => {
      fakeGiven(
        ['a fixture with a nested object', withNestedValue(3)],
        fakeWhen(
          ['a nested property is mutated directly', (fixture: any) => { fixture.nested.value = 999 }],
        ).then(
          ['(unreachable if the fixture is truly immutable)', neverRuns],
        ),
      )
      return getTests()[0].run().catch((e: unknown) => e)
    }],
  ).then(
    ["the mutation attempt threw a TypeError, proving given()'s fixture is deeply immutable — not just shallowly frozen", rejectedWithATypeError],
  ),
)
