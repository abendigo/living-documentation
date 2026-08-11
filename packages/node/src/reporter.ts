import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import type {
  Results,
  Scenario,
  Suite,
  UnstructuredTest,
  ScenarioStatus,
} from '@abendigo/living-docs'

export interface LivingDocsReporterOptions {
  /** Where to write the results JSON. Default: 'living-docs/results.json' */
  outputFile?: string
}

// node:test's reporter event stream (the same shape whether consumed via
// `--test-reporter` or the programmatic `run()` API) — typed to only the
// fields this reporter actually reads.
interface RawEvent {
  type: string
  data: {
    name: string
    nesting: number
    file?: string
    message?: string
    details?: { type?: 'test' | 'suite'; error?: { message?: string } }
  }
}

interface PendingLeaf {
  name: string
  /** Ancestor suite names, root-first — this leaf's own name is not in it. */
  path: string[]
  status: ScenarioStatus
  failureMessages: string[]
}

// Tree-tracking state, keyed by node:test's own (unreliable — see below)
// `data.file`. Deliberately holds no suite/results data itself.
interface TrackingState {
  stack: string[]
  pending: PendingLeaf | null
}

/**
 * node:test has no built-in aggregation step — no equivalent of Vitest's
 * `onTestRunEnd` seeing every worker's results in one place. This function
 * *is* the aggregation, working directly off the raw event stream:
 *
 * - node:test gives no parent reference on any event, only a `nesting`
 *   depth — the describe/feature a test belongs to is recovered by tracking
 *   a stack of enclosing suite names as `test:start`/`test:pass`/`test:fail`
 *   events arrive, in order. That tracking is keyed by node:test's own
 *   `data.file` field, which is fine for *this* purpose even though it's
 *   the wrong file (see below) — it's still one consistent value per test
 *   tree, which is all a nesting stack needs.
 * - `data.file` is wrong for anything user-facing, though: it's the location
 *   where `test()`/`describe()` was actually called, which is always inside
 *   this package (registrar.ts calls the real node:test `test`/`describe`),
 *   never the consuming project's test file. The *real* file is recovered
 *   from the structure meta's diagnostic envelope (see index.ts), which
 *   carries it explicitly — that's what suites are actually keyed and named
 *   by below.
 * - Structure meta arrives as a separate `test:diagnostic` event straight
 *   after the test it belongs to — reliable because, within one file,
 *   node:test runs tests serially by default and emits each test's
 *   diagnostic before the next test's events begin. (Turning on
 *   `concurrency` for a describe block would break that ordering — a real,
 *   documented limitation of this approach, not a silently-wrong one.)
 * - Likewise not handled: skipped/`todo` tests within a structured file,
 *   which don't emit a `test:pass`/`test:fail` to pop the stack with. A
 *   skip partway through a file can desync grouping for the remainder of
 *   that file. Fine for v0; flagged here rather than silently wrong.
 * - A plain node:test `test()` written directly by the user (not through
 *   given/when/then) never sends a diagnostic envelope, so its real source
 *   file is genuinely unknown here; it falls back to node:test's `data.file`
 *   (i.e. this package's own path) so it isn't dropped, at the cost of
 *   possibly landing in the wrong suite.
 */
export function createReporter(options: LivingDocsReporterOptions = {}) {
  return async function* livingDocsReporter(source: AsyncIterable<RawEvent>): AsyncGenerator<never, void, unknown> {
    const tracking = new Map<string, TrackingState>()
    const suites = new Map<string, Suite>()
    const featureDescriptions = new Map<string, string[]>() // key: `${sourceFile}:${featureName}`

    const trackingStateFor = (file: string): TrackingState => {
      let state = tracking.get(file)
      if (!state) {
        state = { stack: [], pending: null }
        tracking.set(file, state)
      }
      return state
    }

    const suiteFor = (sourceFile: string): Suite => {
      let suite = suites.get(sourceFile)
      if (!suite) {
        suite = { name: sourceFile, scenarios: [], unstructured: [] }
        suites.set(sourceFile, suite)
      }
      return suite
    }

    // Finalize whatever leaf test is pending, attaching the diagnostic
    // envelope if one showed up for it (undefined if none did — an
    // unstructured node:test written directly by the user).
    const flush = (
      trackingFile: string,
      state: TrackingState,
      envelope: { sourceFile?: string; meta?: Record<string, unknown> } | undefined
    ): void => {
      const leaf = state.pending
      if (!leaf) return
      state.pending = null
      const sourceFile = envelope?.sourceFile ?? trackingFile
      const meta = envelope?.meta

      if (leaf.name === '__feature_meta__') {
        const featureName = leaf.path[0]
        const description = meta?.featureDescription as string[] | undefined
        // Keyed by `trackingFile`, not `sourceFile`: this test is registered
        // from inside core's own `feature()` wrapper, with no user-code
        // frame in between it and this registrar — so it never finds a real
        // caller file (see the note on callerFile() in index.ts) and
        // `sourceFile` here is always undefined. `trackingFile` doesn't have
        // that problem — it's node:test's own (semantically wrong, but
        // consistently so) location, identical for this test and every
        // scenario test right below it in the same `feature()` block, since
        // they're all registered through this same registrar. Good enough
        // to correlate the two; not good enough to name a suite after.
        if (featureName && description) featureDescriptions.set(`${trackingFile}:${featureName}`, description)
        return
      }

      const structure = meta?.structure as { given: string[]; when: string[]; then: string[] } | undefined
      const suite = suiteFor(sourceFile)
      if (structure) {
        const featureName = leaf.path[0] ?? null
        const scenario: Scenario = {
          feature: featureName
            ? { name: featureName, description: featureDescriptions.get(`${trackingFile}:${featureName}`) }
            : null,
          given: structure.given,
          when: structure.when,
          then: structure.then,
          status: leaf.status,
          failureMessages: leaf.failureMessages,
        }
        suite.scenarios.push(scenario)
      } else {
        const unstructured: UnstructuredTest = { title: leaf.name, status: leaf.status }
        suite.unstructured.push(unstructured)
      }
    }

    for await (const { type, data } of source) {
      const file = data.file
      if (file === undefined) continue // the run-level file-wrapper "test" and global summary lines
      const state = trackingStateFor(file)

      if (type === 'test:start') {
        flush(file, state, undefined)
        state.stack.push(data.name)
      } else if (type === 'test:pass' || type === 'test:fail') {
        state.stack.pop()
        const path = [...state.stack]
        flush(file, state, undefined) // finalize whatever leaf test came before this one, undiagnosed
        if (data.details?.type === 'suite') continue
        state.pending = {
          name: data.name,
          path,
          status: type === 'test:fail' ? 'failed' : 'passed',
          failureMessages: type === 'test:fail' ? [errorMessage(data)] : [],
        }
      } else if (type === 'test:diagnostic') {
        const envelope = parseEnvelope(data.message)
        if (envelope) flush(file, state, envelope)
      }
    }
    for (const [file, state] of tracking) flush(file, state, undefined)

    const results: Results = {
      generatedAt: new Date().toISOString(),
      suites: [...suites.values()].filter((s) => s.scenarios.length > 0 || s.unstructured.length > 0),
    }

    const outputFile = options.outputFile ?? 'living-docs/results.json'
    mkdirSync(dirname(outputFile), { recursive: true })
    writeFileSync(outputFile, JSON.stringify(results, null, 2))
  }
}

function parseEnvelope(message: string | undefined): { sourceFile?: string; meta?: Record<string, unknown> } | undefined {
  if (!message) return undefined
  try {
    const parsed = JSON.parse(message)
    return parsed && typeof parsed === 'object' ? parsed : undefined
  } catch {
    return undefined // a real diagnostic message a user wrote — not ours, leave it alone
  }
}

function errorMessage(data: RawEvent['data']): string {
  return data.details?.error?.message ?? 'test failed'
}

/** Ready to use as-is: `--test-reporter=@abendigo/node-living-docs/reporter`. */
export default createReporter()
