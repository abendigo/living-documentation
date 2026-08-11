import { test, describe } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createScenarioBuilders, type Registrar } from '@abendigo/living-docs'

// node:test has no runtime metadata channel a reporter can read off a
// finished test — no equivalent of Vitest's `ctx.task.meta`. What it does
// have is `TestContext.diagnostic()`: a real, documented API for attaching
// an informational message to whichever test is currently running. This uses
// it exactly as intended — the meta goes out as plain JSON, in the open (any
// reporter, including the default one, prints it as a diagnostic line under
// the test). Nothing is hidden inside a field, like the test name, that's
// supposed to mean something else. `LivingDocsReporter` (see reporter.ts)
// reads it back out.
//
// One wrinkle: node:test's own `file` on every event is the location where
// `test()`/`describe()` was actually *called* — which, once you're behind
// this registrar (and behind `given`/`when`/`feature` in core before that),
// is always a file inside this package or core, never the consuming
// project's test file. So the real file is captured here, from the caller's
// own stack, and sent across explicitly alongside the structure meta — the
// reporter has no other way to learn it.
//
// It has to be the first stack frame outside this package and core, not
// just "the outermost one": node:test's own `describe()` doesn't run its
// callback inline — it re-enters through the test runner's own scheduler
// (`SuiteContext`/`Suite.runInAsyncScope`), so anything registered inside a
// `feature()` block sees a stack that passes back through *this* package a
// second time further out. Taking the outermost frame blindly would land
// back on our own `registerGroup` wrapper instead of the caller's file.
const nodeRegistrar: Registrar = {
  registerTest(name, meta, fn) {
    const sourceFile = callerFile()
    test(name, async (t) => {
      if (meta) t.diagnostic(JSON.stringify({ sourceFile, meta }))
      await fn()
    })
  },
  registerGroup(name, fn) {
    describe(name, fn)
  },
}

export const { given, when, feature } = createScenarioBuilders(nodeRegistrar)

// Exact files, not directories — a consuming project's test file will never
// collide with these, but a sibling test file *within* this monorepo (e.g.
// this package's own self-test, living right next to index.ts) would, if we
// excluded by directory instead.
const ownFile = fileURLToPath(import.meta.url)
const coreFile = fileURLToPath(import.meta.resolve('@abendigo/living-docs'))

/** The nearest stack frame that isn't this package or core — see note above. */
function callerFile(): string | undefined {
  const stack = new Error().stack ?? ''
  for (const match of stack.matchAll(/file:\/\/\S+/g)) {
    const path = toPath(match[0])
    if (path && path !== ownFile && path !== coreFile) return path
  }
  return undefined
}

function toPath(fileUrl: string): string | undefined {
  const withoutTrailingParen = fileUrl.endsWith(')') ? fileUrl.slice(0, -1) : fileUrl
  try {
    return fileURLToPath(withoutTrailingParen.replace(/:\d+:\d+$/, ''))
  } catch {
    return undefined
  }
}
