# living-documentation — design notes & open threads

Working notes from a design discussion (Aug 2026), carried over from the
predecessor repo (`vitest-living-docs`) when it was split into this monorepo.
Not user docs — this is a scratchpad for the project's direction.

## Where things stand

- This repo is the canonical source. The predecessor repo
  (`github.com/abendigo/vitest-living-docs`) now points here and is legacy —
  its published npm package (`@abendigo/vitest-living-docs` up to `0.3.0`)
  still works, but future development happens here, in `packages/vitest`.
- Blog post "Living Documentation" (frustrated.blog) references the package
  name, the `given/when/then` API, and the live demo — all preserved by this
  split, so nothing it links to broke.

## The core + adapters split (done)

**Problem it solved.** The library was welded to Vitest. The scenario
*structure* travelled a Vitest-specific road:

```
given/when/then → ctx.task.meta.structure → Vitest JSON reporter → test-results.json → generator
```

`ctx.task.meta` is Vitest's mechanism, and the generator parsed Vitest's
reporter output directly. Jest / `node:test` have no equivalent channel.

**What exists now:**

- **`packages/core`** (`@abendigo/living-docs`) — the scenario builders
  (`given`/`when`/`then`/`feature`), scenario execution (setup chaining,
  deep-freeze, assertion aggregation), the **structured-results format**
  (`Results`), the HTML generator + CLI (reads only that format), and the
  `Runner` port interface.
- **`packages/vitest`** (`@abendigo/vitest-living-docs`) — binds core to
  Vitest's `it`/`describe` via `createScenarioBuilders(runner)`, re-exports
  `given`/`when`/`feature` unchanged for consumers, and ships
  `LivingDocsReporter` — a Vitest reporter that aggregates `task.meta`
  across the whole run (main process, so it sees across worker processes)
  and emits that format.
- Later: `packages/jest`, `packages/node` — each = a `Runner` binding + a
  reporter/collector that emits the same format. They plug into
  the same generator for free.

**Key insight that made the split land:** the load-bearing piece was the
**results format**, not the bindings. Getting
`{ given[], when[], then[], status }` + feature grouping right meant the
generator depends only on it; the Vitest adapter's job shrank to "produce
this shape"; future adapters just have to do the same.

**Naming:** avoided coining a "BDD" abstraction in the code itself (the
factory is `createScenarioBuilders`, the port is `Runner`) — the prose can
say "BDD-style" as a description, but the identifiers describe what the
thing actually is: given/when/then scenario builders bound to a runner. This
also isn't full BDD in the Cucumber sense (no Gherkin files, no step
matching), so the code shouldn't claim it is.

## How we got there: the injectable-runner thread

Explored how to test the library with itself. Path:
- Rejected **mocking `it`** (`vi.mock`): the harness and the code-under-test
  share the same `it` import, so mocking it globally breaks the outer
  harness. Also dishonest/drift-prone (asserting against a fake `it`
  contract, not real Vitest).
- **Injecting `it`/`describe`** (a `Runner` bound via `createScenarioBuilders`,
  with each adapter's default binding to its own runner) is cleaner: no
  shared-`it` collision, and it drives the **real** code path.
- The payoff: an injectable runner isn't test-only cruft — it's exactly what
  a **Jest / `node:test` user** needs. That's what makes the seam a
  legitimate feature and *is* the multi-runner split above.

## Testing philosophy (decisions)

- The ESLint rules encode the style: **`given`/`then` = named
  factories/references (no inline arrows); `when` = inline real code** (the
  one bespoke thing, visible at the call site).
- **Test behaviour, not implementation.** The user-facing behaviour of
  `given`: *after it runs there's a fixture, and it holds what the user put
  there.* Don't expose internals just so tests can peek at them.
- Guarantees like deep-freeze and failure-aggregation-message-formatting are
  implementation details the user never observes as such — testing them
  directly would be the same mistake in a different spot. What *is*
  observable: a failing `then` produces a runner test that fails, with a
  message naming which assertion failed.
- **Resolved:** `packages/core/src/builders.test.ts` dogfoods the
  engine honestly — it drives `createScenarioBuilders` with a hand-rolled
  fake `Runner` (exactly what a real Jest/`node:test` adapter would inject)
  and asserts on the real execution path's observable behaviour. This is the
  "Open question" from the predecessor repo's notes, resolved: the injectable
  runner stopped being a test-only backdoor the moment it became a supported
  input.

## Open work

1. **Publish `@abendigo/living-docs` and the new `@abendigo/vitest-living-docs`
   (0.4.0)** from this repo. Not yet published — see each package's
   `package.json` for current version.
2. **Jest / `node:test` adapters** — not started. Each is: implement `Runner`
   against that runner's `it`/`describe` equivalent, write a reporter/collector
   that aggregates structure across the run and emits `Results`,
   done.
3. **CI** (`.github/workflows/test-and-deploy.yml`) builds every package,
   runs every package's tests, then generates the living-docs HTML from
   `packages/vitest`'s own self-tests and deploys it to GitHub Pages —
   unchanged destination, new source repo.

## Repo history note

This repo replaces `github.com/abendigo/vitest-living-docs` as the canonical
source, per the design above. That repo's `DESIGN-NOTES.md` (now historical)
has the original single-package discussion this file was distilled from.
