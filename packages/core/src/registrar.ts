// The seam between the runner-agnostic scenario engine and a real test runner.
//
// An adapter (e.g. @abendigo/vitest-living-docs) implements this against its
// runner's native registration API. The engine below never touches a runner
// directly — it only calls through this interface, which is also what makes
// it honestly testable: inject a fake registrar the way a real Jest/node:test
// consumer would inject their own, and drive the *real* given/when/then
// execution path.
//
// Named for what it does, not for the tool it wraps: it registers tests, it
// doesn't run them (the actual runner does that, later, on its own schedule).
// `it`/`describe` were also considered and rejected — that's Vitest/Jasmine
// vocabulary, and this interface has to mean the same thing when the fn on
// the other end is Jest's `test`/`describe` or node:test's `test`/`describe`.

export interface Registrar {
  /**
   * Register a single test. `meta` is the structure metadata (the
   * `{ given, when, then }` shape, or a feature's description) to attach to
   * this test — always known before the test runs, since the engine only
   * ever derives it from labels supplied at `given`/`when`/`then`/`feature`
   * call time. How it reaches a reporter is the adapter's problem: Vitest has
   * a runtime meta channel to write straight into; runners that don't (Jest,
   * node:test) still get it as a plain value up front, which they're free to
   * carry across to their reporter however their API actually allows —
   * explicitly, through a real channel they document, never smuggled into a
   * field (like the test name) that's supposed to just be the test name.
   */
  registerTest(name: string, meta: Record<string, unknown> | undefined, fn: () => void | Promise<void>): void

  /** Register a named group of tests. */
  registerGroup(name: string, fn: () => void): void
}
