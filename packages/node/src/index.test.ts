// Focused on this adapter's own wiring, not the engine's general behavior
// (see core.test.ts for that): specifically, that async given/when/then
// steps actually work when run through this registrar's real node:test
// binding, not just simulated. Real scenarios, real async work, real
// node:test execution.
import { given, when } from './index.ts'

// --- setup factories ---

const withAsyncValue = (n: number) => async (fixture: { value: number }) => {
  await new Promise((resolve) => setTimeout(resolve, 0))
  return { ...fixture, value: n }
}

// --- assertion factories ---

const resultIsAsync = (expected: number) => async ([result]: [number]) => {
  await new Promise((resolve) => setTimeout(resolve, 0))
  if (result !== expected) throw new Error(`expected ${expected}, got ${result}`)
}

// --- scenarios ---

given(
  ['the value is 3, set asynchronously', withAsyncValue(3)],

  when(
    ['it is doubled asynchronously', async ({ value }: { value: number }) => {
      await new Promise((resolve) => setTimeout(resolve, 0))
      return value * 2
    }],
  ).then(
    ['the result is 6', resultIsAsync(6)],
  ),
)

given(
  [
    ['the value starts at 0, asynchronously', withAsyncValue(0)],
    ['it is set to 5, asynchronously',        withAsyncValue(5)],
  ],

  when(
    ['it is doubled asynchronously', async ({ value }: { value: number }) => {
      await new Promise((resolve) => setTimeout(resolve, 0))
      return value * 2
    }],
  ).then(
    ['the result is 10', resultIsAsync(10)],
  ),
)
