#!/usr/bin/env node
// The generator lives in @abendigo/living-docs — it reads only the
// structured-results format and knows nothing about Jest. Thin re-export so
// `jest-living-docs` is a command name of its own.
import '@abendigo/living-docs/generate'
