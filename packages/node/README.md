# @abendigo/node-living-docs

Living documentation for [`node:test`](https://nodejs.org/api/test.html): write tests as `given / when / then` scenarios, get a report generated from tests that actually ran — so it can't go stale.

Tests read like specifications. The living docs output makes that structure visible to anyone — not just the people who wrote the tests.

This package is the node:test binding of [`@abendigo/living-docs`](https://www.npmjs.com/package/@abendigo/living-docs) — the runner-agnostic core. If you're on Vitest or Jest, look for the equivalent adapter there instead; the scenario syntax and generated report are the same either way.

## Installation

```sh
npm install --save-dev @abendigo/node-living-docs
```

Requires Node 20 or later.

## Usage

Tests are written using three functions: `given`, `when`, and `then`.

- **`given`** — sets up the world (database state, users, fixtures). Uses named factory functions so the setup is reusable and readable.
- **`when`** — performs the action being tested. Uses an inline arrow function so the call is visible at the test site.
- **`then`** — asserts the outcome. Uses named assertion factories so labels match exactly what is being checked.

```ts
import { given, when } from '@abendigo/node-living-docs'

// Setup factories — named, reusable
const withDatabase = async (fixture) => {
  const db = await createTestDb()
  return { ...fixture, db }
}

const withUser = (key, { email }) => async (fixture) => {
  const user = await createUser(fixture.db, email, 'password')
  return { ...fixture, users: { ...fixture.users, [key]: user } }
}

// Assertion factories — named, specific
const returnsTrip = (title) => ([trip]) => {
  if (trip.title !== title) throw new Error(`Expected '${title}', got '${trip.title}'`)
}

const tripIsOpen = ([trip]) => {
  if (trip.status !== 'open') throw new Error(`Expected status 'open', got '${trip.status}'`)
}

// The test
given(
  ['an owner exists', [withDatabase, withUser('owner', { email: 'owner@example.com' })]],

  when(
    ['they create a trip', ({ db, users }) => createTrip(db, { owner_id: users.owner.id, title: 'Sunset Cruise' })],
  ).then(
    ['the trip title is Sunset Cruise', returnsTrip('Sunset Cruise')],
    ['the trip status is open',         tripIsOpen],
  ),
)
```

This produces a single node:test test named:

```
an owner exists / they create a trip / the trip title is Sunset Cruise / the trip status is open
```

Every assertion runs even if an earlier one fails, and the failures are reported together.

Assertions are called with `(results, fixture)`. `results` is an array with one entry per `when` action. It comes first because most assertions don't need the fixture.

### Multiple scenarios from one setup, multiple setup steps, and `feature()`

Identical to every other adapter — see [`@abendigo/vitest-living-docs`](https://www.npmjs.com/package/@abendigo/vitest-living-docs)'s README for the full set of examples; only the import changes.

## Generating living docs

Add the reporter as a `--test-reporter` — it aggregates every test's structure across the whole run and writes the results JSON:

```sh
node --test --test-reporter=spec --test-reporter-destination=stdout \
            --test-reporter=@abendigo/node-living-docs/reporter --test-reporter-destination=stdout
npx node-living-docs
# Default input: living-docs/results.json
# Default output: living-docs/index.html
```

To change the output path, write a tiny wrapper reporter that calls the factory with options, and point `--test-reporter` at that instead:

```js
// living-docs-reporter.mjs
import { createReporter } from '@abendigo/node-living-docs/reporter'
export default createReporter({ outputFile: 'reports/results.json' })
```

Or add a script to `package.json`:

```json
{
  "scripts": {
    "test:report": "node --test --test-reporter=@abendigo/node-living-docs/reporter --test-reporter-destination=stdout && node-living-docs"
  }
}
```

### How it gets structure out of node:test

node:test has no metadata channel a reporter can read off a finished test — no
equivalent of Vitest's `ctx.task.meta`. What it does have is
[`TestContext.diagnostic()`](https://nodejs.org/api/test.html#contextdiagnosticmessage),
a real, documented API for attaching an informational message to whichever
test is running. This adapter uses it exactly as intended: the `given / when
/ then` structure goes out as one JSON diagnostic per test, in the open —
running with `--test-reporter=spec` shows it as a plain `ℹ` line under each
test, nothing hidden inside a field (like the test name) that's supposed to
mean something else. `LivingDocsReporter` reads those diagnostics back out of
the event stream and reassembles them into the results format.

Two things follow from this that are worth knowing:

- Diagnostics are matched to the test *most recently completed* on that
  file's event stream — reliable because node:test runs one file's tests
  serially by default. Turning on `concurrency` for a `describe` block (or
  writing `given`/`when`/`then` scenarios inside one) will scramble that
  matching.
- Skipped/`todo` tests aren't specifically handled in v0 and can desync
  grouping for the remainder of that file.

Neither is silent: get unexpected grouping in the output and these are the
first two things to check.

## Living docs output

The generated HTML shows each test suite as a collapsible panel, with scenarios grouped by their `given` context and nested `when / then` rows. The structure is sticky-scrollable so the context stays visible as you read down a long suite. Failing tests surface at the top of the report with a summary and inline failure messages.

See a live example: [frustrated.blog/vitest-living-docs](https://frustrated.blog/vitest-living-docs/)

## ESLint plugin

An optional ESLint plugin enforces consistent style in `given / when / then` calls:

```js
// eslint.config.js
import { recommended } from '@abendigo/node-living-docs/eslint'

export default [
  recommended,
]
```

Rules:

| Rule | Default | Description |
|---|---|---|
| `living-docs/no-inline-given` | error | Setup functions in `given()` must be named references or factory calls, not inline arrow functions |
| `living-docs/no-inline-then` | error | Assertion functions in `.then()` must be named references or factory calls |
| `living-docs/require-inline-when` | error | Action functions in `when()` must be inline arrow functions so the call is visible at the test site |

Use `relaxed` instead of `recommended` to downgrade all rules to warnings.

## License

MIT © Mark Oosterveld
