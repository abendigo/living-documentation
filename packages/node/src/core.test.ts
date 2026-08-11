// Behavioral coverage of the given/when/then engine (@abendigo/living-docs),
// run for real through this adapter's real registrar and real node:test —
// not a fake registrar, not introspection of internals. Every scenario here
// is written the way a real consumer would write one; if the engine's
// fixture-building, results-threading, or assertion-aggregation logic ever
// breaks, these fail on their own, the ordinary way, with no special
// machinery required to notice.
import { given, when, feature } from './index.ts'

// --- setup factories ---

const withValue = (n: number) => (fixture: { value: number }) => ({ ...fixture, value: n })

// --- assertion factories ---

const resultIs = (expected: number) => ([result]: [number]) => {
  if (result !== expected) throw new Error(`expected ${expected}, got ${result}`)
}

const resultsAre = (expected: number[]) => (results: number[]) => {
  for (let i = 0; i < expected.length; i++) {
    if (results[i] !== expected[i]) throw new Error(`result ${i}: expected ${expected[i]}, got ${results[i]}`)
  }
}

// --- scenarios ---

given(
  ['the value is 3', withValue(3)],

  when(
    ['it is doubled', ({ value }: { value: number }) => value * 2],
  ).then(
    ['the result is 6', resultIs(6)],
  ),

  when(
    ['it is negated', ({ value }: { value: number }) => -value],
  ).then(
    ['the result is -3', resultIs(-3)],
  ),
)

given(
  [
    ['the value starts at 0', withValue(0)],
    ['it is set to 5',        withValue(5)],
  ],

  when(
    ['it is doubled', ({ value }: { value: number }) => value * 2],
  ).then(
    ['the result is 10', resultIs(10)],
  ),
)

given(
  ['the value is 3', withValue(3)],

  when(
    ['it is doubled', ({ value }: { value: number }) => value * 2],
    ['it is negated', ({ value }: { value: number }) => -value],
  ).then(
    ['the results are 6 and -3', resultsAre([6, -3])],
  ),
)

feature('checkout total', [
  'The total is the sum of item prices, before any discount is applied.',
], () => {
  given(
    ['the cart has one item at 10', withValue(10)],
    when(
      ['the total is computed', ({ value }: { value: number }) => value],
    ).then(
      ['the total is 10', resultIs(10)],
    ),
  )

  given(
    ['the cart has one item at 25', withValue(25)],
    when(
      ['the total is computed', ({ value }: { value: number }) => value],
    ).then(
      ['the total is 25', resultIs(25)],
    ),
  )
})
