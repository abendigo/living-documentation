import type { Registrar } from './registrar.js'

export interface ScenarioBuilders {
  feature(name: string, fn: () => void): void
  feature(name: string, description: string[], fn: () => void): void
  given<F>(...scenarios: ScenarioBuilder<F>[]): void
  given<F>(setup: SetupArg<F>, ...scenarios: ScenarioBuilder<F>[]): void
  given<F>(setups: SetupArg<F>[], ...scenarios: ScenarioBuilder<F>[]): void
  when: WhenFn
}

// --- types ---

type SetupFn<F> = (fixture: F) => F | Promise<F>
type SetupArg<F> = [description: string, setup: SetupFn<F> | SetupFn<F>[]]
type ActionTuple<F, R> = [description: string, action: (fixture: F, results: unknown[]) => R]
type AssertionTuple<F, R extends unknown[]> = [description: string, assertion: (results: R, fixture: F) => void | Promise<void>]

export interface WhenFn {
  <F, R1>(a1: ActionTuple<F, R1>): WhenBuilder<F, [Awaited<R1>]>
  <F, R1, R2>(a1: ActionTuple<F, R1>, a2: ActionTuple<F, R2>): WhenBuilder<F, [Awaited<R1>, Awaited<R2>]>
  <F, R1, R2, R3>(a1: ActionTuple<F, R1>, a2: ActionTuple<F, R2>, a3: ActionTuple<F, R3>): WhenBuilder<F, [Awaited<R1>, Awaited<R2>, Awaited<R3>]>
  <F, R1, R2, R3, R4>(a1: ActionTuple<F, R1>, a2: ActionTuple<F, R2>, a3: ActionTuple<F, R3>, a4: ActionTuple<F, R4>): WhenBuilder<F, [Awaited<R1>, Awaited<R2>, Awaited<R3>, Awaited<R4>]>
  <F>(...actions: ActionTuple<F, unknown>[]): WhenBuilder<F, unknown[]>
}

// --- builders ---

// Plain field + assignment, not constructor-parameter-property shorthand:
// the latter isn't erasable syntax (it has runtime behavior beyond a type
// annotation), so Node's own type-stripping rejects it outright — and this
// package's whole point is to run as plain TypeScript source, no build step
// required, under any runner that can do the same.
class WhenBuilder<F, R extends unknown[]> {
  private readonly actions: ActionTuple<F, unknown>[]

  constructor(actions: ActionTuple<F, unknown>[]) {
    this.actions = actions
  }

  then(...assertions: AssertionTuple<F, R>[]): ScenarioBuilder<F> {
    return new ScenarioBuilder(this.actions, assertions as AssertionTuple<F, unknown[]>[])
  }
}

class ScenarioBuilder<F> {
  readonly actions: ActionTuple<F, unknown>[]
  readonly assertions: AssertionTuple<F, unknown[]>[]

  constructor(actions: ActionTuple<F, unknown>[], assertions: AssertionTuple<F, unknown[]>[]) {
    this.actions = actions
    this.assertions = assertions
  }
}

/**
 * Bind the given/when/then/feature builders to a registrar. An adapter calls
 * this once with its own `Registrar` binding and re-exports the result —
 * that's the entire seam. Not exposed as public API of an adapter; the
 * adapter's `given/when/then/feature` exports ARE this, pre-bound.
 */
export function createScenarioBuilders(registrar: Registrar): ScenarioBuilders {
  function feature(name: string, fn: () => void): void
  function feature(name: string, description: string[], fn: () => void): void
  function feature(
    name: string,
    descriptionOrFn: string[] | (() => void),
    fn?: () => void
  ): void {
    const description = Array.isArray(descriptionOrFn) ? descriptionOrFn : undefined
    const callback = typeof descriptionOrFn === 'function' ? descriptionOrFn : fn!
    registrar.registerGroup(name, () => {
      if (description) {
        registrar.registerTest('__feature_meta__', { featureDescription: description }, () => {})
      }
      callback()
    })
  }

  const when = ((...actions: ActionTuple<unknown, unknown>[]) => new WhenBuilder(actions)) as WhenFn

  function given(first: any, ...rest: any[]): void {
    let steps: SetupArg<unknown>[]
    let scenarios: ScenarioBuilder<unknown>[]

    if (Array.isArray(first[0])) {
      // New form: outer array wraps setup tuples — [[desc, fn], [desc, fn]], ...scenarios
      steps = first
      scenarios = rest
    } else {
      // Old form: setup tuples and scenarios mixed as flat args — [desc, fn], [desc, fn], ...scenarios
      const allArgs = [first, ...rest]
      steps = allArgs.filter((a): a is SetupArg<unknown> => Array.isArray(a) && !(a instanceof ScenarioBuilder))
      scenarios = allArgs.filter((a): a is ScenarioBuilder<unknown> => a instanceof ScenarioBuilder)
    }

    runScenarios(steps, scenarios)
  }

  function runScenarios<F>(steps: SetupArg<F>[], scenarios: ScenarioBuilder<F>[]): void {
    for (const scenario of scenarios) {
      const givenDescs = steps.map(([d]) => d)
      const whenDescs = scenario.actions.map(([d]) => d)
      const thenDescs = scenario.assertions.map(([d]) => d)
      const description = [...givenDescs, ...whenDescs, ...thenDescs].join(' / ')

      registrar.registerTest(description, { structure: { given: givenDescs, when: whenDescs, then: thenDescs } }, async () => {
        let fixture = {} as F
        for (const [, setup] of steps) {
          if (Array.isArray(setup)) {
            for (const fn of setup) fixture = await fn(fixture)
          } else {
            fixture = await setup(fixture)
          }
        }
        const frozenFixture = deepFreeze(fixture)

        const results: unknown[] = []
        for (const [, action] of scenario.actions) {
          results.push(await action(frozenFixture, results))
        }
        const frozenResults = deepFreeze(results)

        const failures: Error[] = []
        for (const [desc, assertion] of scenario.assertions) {
          try {
            await assertion(frozenResults as unknown[], frozenFixture)
          } catch (e) {
            failures.push(new Error(`"${desc}" failed: ${(e as Error).message}`))
          }
        }
        if (failures.length > 0) {
          throw new Error(failures.map(f => f.message).join('\n'))
        }
      })
    }
  }

  return { feature, given: given as ScenarioBuilders['given'], when }
}

function deepFreeze<T>(obj: T): T {
  if (obj === null || typeof obj !== 'object') return obj
  Object.freeze(obj)
  for (const key of Object.keys(obj)) {
    deepFreeze((obj as Record<string, unknown>)[key])
  }
  return obj
}
