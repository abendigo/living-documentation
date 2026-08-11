# living-documentation

**Living documentation, generated from tests that actually ran.**

Write tests as `given / when / then` scenarios. Get a static HTML report that
reads like a specification — and can't go stale, because every scenario in
it is exactly what your test suite just did, pass or fail.

This is a monorepo: a runner-agnostic core plus one adapter per test runner.

| Package | What it is |
|---|---|
| [`@abendigo/living-docs`](packages/core) | Core: the `given`/`when`/`then`/`feature` builders, the structured-results format, the HTML generator. Runner-agnostic — you don't install this directly. |
| [`@abendigo/vitest-living-docs`](packages/vitest) | The [Vitest](https://vitest.dev/) adapter. Install this if you use Vitest. |

Each adapter binds the same core to a different runner and emits the same
format — so they all render through the same generator and the same HTML
report.

## Why a core + adapters split

The scenario *structure* — what was given, what happened, what was asserted —
doesn't depend on which test runner executes it. Only two things do: how a
runner registers a test/group, and how metadata gets from a finished test run
into a JSON file (which has to happen in the runner's own reporter, since
tests run across worker processes and no single test can see the others).
Everything else — building the fixture, aggregating assertion failures,
grouping by feature, rendering the report — lives once, in `packages/core`.

See [`packages/core`](packages/core/README.md) for the adapter contract if
you're writing one, and [`DESIGN-NOTES.md`](DESIGN-NOTES.md) for the history
of how this repo got this shape.

## Live example

[frustrated.blog/vitest-living-docs](https://frustrated.blog/vitest-living-docs/) —
generated from this repo's own self-tests on every push to `main`.

## Development

```sh
npm install
npm run build   # builds every package
npm test        # tests every package
```

Each package can also be built/tested individually from its own directory.

## License

MIT © Mark Oosterveld
