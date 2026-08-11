# @abendigo/living-docs

The runner-agnostic core of [living-documentation](https://github.com/abendigo/living-documentation):
the `given` / `when` / `then` / `feature` scenario builders, the
structured-results format, and the HTML generator. It knows nothing about
Vitest, Jest, or `node:test` — an **adapter** binds it to a real runner.

You probably don't want to depend on this package directly. Install an
adapter instead:

- [`@abendigo/vitest-living-docs`](https://www.npmjs.com/package/@abendigo/vitest-living-docs) — Vitest

## Why a separate core

The scenario *structure* — what was given, what happened, what was asserted —
has nothing to do with which test runner executes it. Only two things do:

1. Registering a test and a named group (`it`/`describe`, `test`/`describe`, or whatever a given runner calls them).
2. Getting structure metadata out of a finished test run and into a JSON file,
   which every runner does differently and which usually has to happen in the
   runner's own reporter (tests run across worker processes; only the
   reporter, in the main process, sees all of them).

Everything else — building the fixture, running actions, aggregating
assertion failures, grouping scenarios by feature — is runner-agnostic. This
package is that "everything else."

## `createScenarioBuilders(registrar)`

An adapter's entire job is implementing `Registrar` — named for what it does
(register tests with the real runner), not for the runner itself, and not
using any one runner's vocabulary (`it`/`describe` is Vitest/Jasmine's; Jest
and node:test both spell their two primitives `test`/`describe`):

```ts
interface Registrar {
  registerTest(name: string, meta: Record<string, unknown> | undefined, fn: () => void | Promise<void>): void
  registerGroup(name: string, fn: () => void): void
}
```

and calling `createScenarioBuilders(registrar)` once to get back
`{ given, when, feature }`, which it re-exports as its public API. `meta` is
the `{ given, when, then }` structure (or a feature's description) —
always known before the test runs, since it's assembled from labels supplied
at `given`/`when`/`then`/`feature` call time, never computed during the test
itself. Getting it from there into a reporter is the adapter's problem, not
this package's: Vitest has a real runtime channel to write it into
(`ctx.task.meta`); Jest and node:test don't, so their adapters carry it across
some other explicit, documented way — never smuggled into a field, like the
test name, that's supposed to just be the test name.

## The results format

```ts
interface Results {
  generatedAt: string
  suites: {
    name: string
    scenarios: {
      feature: { name: string; description?: string[] } | null
      given: string[]
      when: string[]
      then: string[]
      status: 'passed' | 'failed'
      failureMessages: string[]
    }[]
    unstructured: { title: string; status: 'passed' | 'failed' }[]
  }[]
}
```

An adapter's reporter emits this; the generator below reads only this. Get
this shape right and every future adapter — Jest, `node:test`, whatever else —
plugs into the same HTML report for free.

## Generating the HTML report

```sh
npx living-docs [output-path] [--input path/to/results.json] [--title "My Project"]
# Defaults: input living-docs/results.json, output living-docs/index.html,
# title from the consuming project's package.json "name".
```

Adapters ship their own `bin` under their own name (e.g. `vitest-living-docs`)
that wraps this same script, so existing consumers don't need to change
anything.

## ESLint plugin

```js
// eslint.config.js
import { recommended } from '@abendigo/living-docs/eslint'

export default [recommended]
```

| Rule | Default | Description |
|---|---|---|
| `living-docs/no-inline-given` | error | Setup functions in `given()` must be named references or factory calls, not inline arrow functions |
| `living-docs/no-inline-then` | error | Assertion functions in `.then()` must be named references or factory calls |
| `living-docs/require-inline-when` | error | Action functions in `when()` must be inline arrow functions so the call is visible at the test site |

Use `relaxed` instead of `recommended` to downgrade all rules to warnings.

## License

MIT © Mark Oosterveld
