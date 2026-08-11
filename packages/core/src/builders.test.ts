import { describe, test, expect } from 'vitest'
import { createScenarioBuilders } from './builders.js'
import type { Registrar } from './registrar.js'

// A fake registrar — exactly the seam a real Jest/node:test adapter would
// use. `registerTest()` just records the test instead of scheduling it with
// a framework, so we can drive the real given/when/then execution path
// directly and observe its actual, user-facing behaviour (not implementation
// internals).
function createFakeRegistrar() {
  const tests: { name: string; meta: Record<string, unknown>; run: () => Promise<void> }[] = []
  const registrar: Registrar = {
    registerTest(name, meta, fn) {
      tests.push({ name, meta: meta ?? {}, run: () => Promise.resolve(fn()) })
    },
    registerGroup(_name, fn) {
      fn()
    },
  }
  return { registrar, tests }
}

describe('given / when / then', () => {
  test('the fixture given() builds is what when()/then() observe', async () => {
    const { registrar, tests } = createFakeRegistrar()
    const { given, when } = createScenarioBuilders(registrar)

    given(
      ['the value is 3', (fixture: any) => ({ ...fixture, value: 3 })],
      when(
        ['it is doubled', ({ value }: any) => value * 2],
      ).then(
        ['the result is 6', ([result]: any) => {
          if (result !== 6) throw new Error(`expected 6, got ${result}`)
        }],
      ),
    )

    expect(tests).toHaveLength(1)
    expect(tests[0].name).toBe('the value is 3 / it is doubled / the result is 6')
    await expect(tests[0].run()).resolves.toBeUndefined()
  })

  test('the test description joins given / when / then labels in order', async () => {
    const { registrar, tests } = createFakeRegistrar()
    const { given, when } = createScenarioBuilders(registrar)

    given(
      [
        ['the value starts at 0', (f: any) => ({ ...f, value: 0 })],
        ['it is set to 5', (f: any) => ({ ...f, value: 5 })],
      ],
      when(
        ['it is doubled', ({ value }: any) => value * 2],
      ).then(
        ['the result is 10', ([r]: any) => { if (r !== 10) throw new Error('nope') }],
      ),
    )

    expect(tests[0].name).toBe('the value starts at 0 / it is set to 5 / it is doubled / the result is 10')
  })

  test('a failing assertion rejects with the assertion label in the message', async () => {
    const { registrar, tests } = createFakeRegistrar()
    const { given, when } = createScenarioBuilders(registrar)

    given(
      ['the value is 3', (f: any) => ({ ...f, value: 3 })],
      when(
        ['it is doubled', ({ value }: any) => value * 2],
      ).then(
        ['the result is 7', ([result]: any) => {
          if (result !== 7) throw new Error(`expected 7, got ${result}`)
        }],
      ),
    )

    await expect(tests[0].run()).rejects.toThrow('"the result is 7" failed: expected 7, got 6')
  })

  test('multiple then() assertions on one when() all run, and failures aggregate', async () => {
    const { registrar, tests } = createFakeRegistrar()
    const { given, when } = createScenarioBuilders(registrar)

    given(
      ['the value is 3', (f: any) => ({ ...f, value: 3 })],
      when(
        ['it is doubled', ({ value }: any) => value * 2],
      ).then(
        ['the result is 6', ([r]: any) => { if (r !== 6) throw new Error('a') }],
        ['the result is also 7', ([r]: any) => { if (r !== 7) throw new Error('b') }],
      ),
    )

    const failure = await tests[0].run().catch((e: Error) => e)
    expect(failure).toBeInstanceOf(Error)
    expect((failure as Error).message).toContain('"the result is also 7" failed: b')
    expect((failure as Error).message).not.toContain('"the result is 6"')
  })

  test('one given() can drive multiple independent when/then scenarios', async () => {
    const { registrar, tests } = createFakeRegistrar()
    const { given, when } = createScenarioBuilders(registrar)

    given(
      ['the value is 3', (f: any) => ({ ...f, value: 3 })],
      when(['it is doubled', ({ value }: any) => value * 2]).then(
        ['the result is 6', ([r]: any) => { if (r !== 6) throw new Error('nope') }],
      ),
      when(['it is negated', ({ value }: any) => -value]).then(
        ['the result is -3', ([r]: any) => { if (r !== -3) throw new Error('nope') }],
      ),
    )

    expect(tests).toHaveLength(2)
    await expect(tests[0].run()).resolves.toBeUndefined()
    await expect(tests[1].run()).resolves.toBeUndefined()
  })
})

describe('feature()', () => {
  test('records the description on a hidden meta test inside the named group', async () => {
    const { registrar, tests } = createFakeRegistrar()
    const { feature, given, when } = createScenarioBuilders(registrar)

    feature('Doubling', ['Numbers can be doubled.'], () => {
      given(
        ['the value is 3', (f: any) => ({ ...f, value: 3 })],
        when(['it is doubled', ({ value }: any) => value * 2]).then(
          ['the result is 6', ([r]: any) => { if (r !== 6) throw new Error('nope') }],
        ),
      )
    })

    const metaTest = tests.find(t => t.name === '__feature_meta__')
    expect(metaTest).toBeDefined()
    await metaTest!.run()
    expect(metaTest!.meta.featureDescription).toEqual(['Numbers can be doubled.'])
  })

  test('without a description, no hidden meta test is registered', () => {
    const { registrar, tests } = createFakeRegistrar()
    const { feature, given, when } = createScenarioBuilders(registrar)

    feature('Doubling', () => {
      given(
        ['the value is 3', (f: any) => ({ ...f, value: 3 })],
        when(['it is doubled', ({ value }: any) => value * 2]).then(
          ['the result is 6', ([r]: any) => { if (r !== 6) throw new Error('nope') }],
        ),
      )
    })

    expect(tests.find(t => t.name === '__feature_meta__')).toBeUndefined()
  })
})
