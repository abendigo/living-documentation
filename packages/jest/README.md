# @abendigo/jest-living-docs

Living documentation for [Jest](https://jestjs.io/): write tests as `given / when / then` scenarios, get a report generated from tests that actually ran — so it can't go stale.

Tests read like specifications. The living docs output makes that structure visible to anyone — not just the people who wrote the tests.

This package is the Jest binding of [`@abendigo/living-docs`](https://www.npmjs.com/package/@abendigo/living-docs) — the runner-agnostic core. If you're on Vitest or `node:test`, look for the equivalent adapter there instead; the scenario syntax and generated report are the same either way.

## Installation

```sh
npm install --save-dev @abendigo/jest-living-docs
```

Requires `jest >= 28.0.0` as a peer dependency.

## Usage

Tests are written using three functions: `given`, `when`, and `then`.

- **`given`** — sets up the world (database state, users, fixtures). Uses named factory functions so the setup is reusable and readable.
- **`when`** — performs the action being tested. Uses an inline arrow function so the call is visible at the test site.
- **`then`** — asserts the outcome. Uses named assertion factories so labels match exactly what is being checked.

```ts
import { given, when } from '@abendigo/jest-living-docs'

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

This produces a single Jest test named:

```
an owner exists / they create a trip / the trip title is Sunset Cruise / the trip status is open
```

Every assertion runs even if an earlier one fails, and the failures are reported together.

Assertions are called with `(results, fixture)`. `results` is an array with one entry per `when` action. It comes first because most assertions don't need the fixture.

### Multiple scenarios from one setup, multiple setup steps, and `feature()`

Identical to every other adapter — see [`@abendigo/vitest-living-docs`](https://www.npmjs.com/package/@abendigo/vitest-living-docs)'s README for the full set of examples; only the import changes.

## Generating living docs

Add the reporter to your Jest config — it joins each file's Jest results back up with the structure meta (see below) and writes the results JSON:

```js
// jest.config.js
export default {
  reporters: ['default', '@abendigo/jest-living-docs/reporter'],
  // writes living-docs/results.json by default
}
```

To change the output path, pass options via the tuple form:

```js
reporters: ['default', ['@abendigo/jest-living-docs/reporter', { outputFile: 'reports/results.json' }]],
```

Then generate the HTML report from that JSON:

```sh
npx jest
npx jest-living-docs
# Default input: living-docs/results.json
# Default output: living-docs/index.html
```

Or add a script to `package.json`:

```json
{
  "scripts": {
    "test:report": "jest && jest-living-docs"
  }
}
```

### How it gets structure out of Jest

Jest runs each test file in its own worker process, and only the plain
fields Jest itself puts on a test result — title, ancestor describe titles,
status, failure messages — survive back to a reporter in the main process.
There's no field for arbitrary adapter data, and (having actually checked)
Jest's own captured-console buffer isn't a reliable way around that either.

So the `given / when / then` structure crosses that boundary as a real file:
this adapter writes one small JSON scratch file per test file — built
synchronously, before Jest runs anything, since Jest collects a whole file's
`describe`/`test` tree in one pass first — and the reporter reads the
matching one back once that file's results arrive, then deletes it. A real,
visible, on-disk channel, not something folded into a field (like the test
name) that's supposed to mean something else.

## Living docs output

The generated HTML shows each test suite as a collapsible panel, with scenarios grouped by their `given` context and nested `when / then` rows. The structure is sticky-scrollable so the context stays visible as you read down a long suite. Failing tests surface at the top of the report with a summary and inline failure messages.

See a live example: [frustrated.blog/vitest-living-docs](https://frustrated.blog/vitest-living-docs/)

## ESLint plugin

An optional ESLint plugin enforces consistent style in `given / when / then` calls:

```js
// eslint.config.js
import { recommended } from '@abendigo/jest-living-docs/eslint'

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
