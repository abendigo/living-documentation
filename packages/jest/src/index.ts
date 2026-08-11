import { test, describe } from '@jest/globals'
import { fileURLToPath } from 'node:url'
import { createScenarioBuilders, type Registrar } from '@abendigo/living-docs'
import { writeMeta } from './meta-store.js'

// Jest gives reporters no channel at all for arbitrary per-test data (see
// meta-store.ts for the full reasoning) — so this writes an explicit scratch
// file instead. It can do that synchronously, at registration time, because
// Jest's `describe()` runs its callback inline (unlike node:test's, which
// re-enters through its own scheduler): a test file's entire given/when/then
// tree is registered, top to bottom, in one synchronous pass before Jest
// runs anything. `queueMicrotask` below fires right after that pass
// completes, so by the time it runs, every test in the file has already
// been recorded.
const ownFile = fileURLToPath(import.meta.url)
const coreFile = fileURLToPath(import.meta.resolve('@abendigo/living-docs'))

/**
 * The nearest stack frame that isn't this package, core, or Jest's own
 * internals. Two things had to be discovered the hard way to get here:
 *
 * - Plain Node ESM reports frames as `file:///abs/path:12:34`, but Jest's
 *   own `--experimental-vm-modules` execution reports the *same* frame as a
 *   bare `/abs/path:12:34` — observed directly (a `file://`-only regex
 *   silently finds nothing under Jest, and `sourceFile` comes back undefined
 *   for every test).
 * - `describe()` doesn't call its callback as a direct nested call — jest-
 *   circus dispatches it through its own internal frame
 *   (`jestAdapterInit.js`), which is neither this package nor core, so it
 *   slips through an exclusion list of just those two — observed directly
 *   too (`sourceFile` resolved to a path inside `jest-circus/build/`). Any
 *   `node_modules` frame is excluded for that reason, which also covers this
 *   package's and core's *real* installed locations once this isn't running
 *   inside its own monorepo (where they resolve outside node_modules, to
 *   their real, symlinked-through source paths — hence still also
 *   special-casing the exact dev paths below).
 */
function callerFile(): string | undefined {
  const lines = (new Error().stack ?? '').split('\n')
  for (const line of lines) {
    const path = extractLocation(line)
    if (path && path !== ownFile && path !== coreFile && !path.includes('/node_modules/')) return path
  }
  return undefined
}

function extractLocation(stackLine: string): string | undefined {
  const trimmed = stackLine.trim()
  if (!trimmed.startsWith('at ')) return undefined
  const parenMatch = trimmed.match(/\(([^)]+)\)$/)
  const raw = (parenMatch ? parenMatch[1] : trimmed.slice(3)).replace(/:\d+:\d+$/, '')
  if (raw.startsWith('node:')) return undefined
  try {
    return raw.startsWith('file://') ? fileURLToPath(raw) : raw
  } catch {
    return undefined
  }
}

let entries: Record<string, Record<string, unknown>> = {}
let sourceFile: string | undefined
let scheduled = false

// Keyed the same way Jest computes `AssertionResult.fullName` — ancestor
// describe titles and the test's own title, space-joined — so the reporter
// can look an entry up with the field Jest already gives it, no extra
// bookkeeping required on that side.
function record(fullName: string, meta: Record<string, unknown>): void {
  sourceFile ??= callerFile()
  entries[fullName] = meta
  if (scheduled) return
  scheduled = true
  queueMicrotask(() => {
    if (sourceFile) writeMeta(sourceFile, entries)
  })
}

const groupStack: string[] = []

const jestRegistrar: Registrar = {
  registerTest(name, meta, fn) {
    if (meta) record([...groupStack, name].join(' '), meta)
    test(name, fn)
  },
  registerGroup(name, fn) {
    groupStack.push(name)
    describe(name, fn)
    groupStack.pop()
  },
}

export const { given, when, feature } = createScenarioBuilders(jestRegistrar)
