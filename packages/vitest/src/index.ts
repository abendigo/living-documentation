import { it, describe } from 'vitest'
import { createScenarioBuilders, type Registrar } from '@abendigo/living-docs'

// The entire binding: Vitest's per-test metadata channel is `ctx.task.meta`,
// so registering a test just writes `meta` straight into it before running
// the test body. Everything else — building the fixture, running actions,
// aggregating assertion failures — lives in core and knows nothing about
// Vitest.
const vitestRegistrar: Registrar = {
  registerTest(name, meta, fn) {
    it(name, async (ctx) => {
      if (meta) Object.assign(ctx.task.meta as Record<string, unknown>, meta)
      await fn()
    })
  },
  registerGroup(name, fn) {
    describe(name, fn)
  },
}

export const { given, when, feature } = createScenarioBuilders(vitestRegistrar)
