#!/usr/bin/env node
// The generator lives in @abendigo/living-docs — it reads only the
// structured-results format and knows nothing about Vitest. This is a thin
// re-export so `vitest-living-docs` keeps working as a command name for
// existing consumers.
import '@abendigo/living-docs/generate'
