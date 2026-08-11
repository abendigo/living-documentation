import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

// Jest runs each test file in its own worker process, and only the plain
// fields Jest itself defines on a TestResult (title, ancestorTitles, status,
// failureMessages, ...) survive back to a reporter in the main process —
// there's no field for arbitrary adapter data. So the structure meta crosses
// that boundary as an actual file: registrar.ts writes one small JSON
// scratch file per test file (built synchronously, at module-evaluation
// time, before Jest runs anything — see registrar.ts), keyed by that file's
// own path. `LivingDocsReporter` reads the matching one back once that
// file's results arrive in the main process, and deletes it. A real,
// visible, on-disk channel — not something hidden inside a field, like the
// test name, that's supposed to mean something else.
const SCRATCH_DIR = join(process.cwd(), 'node_modules', '.cache', 'living-docs-jest')

function scratchPath(sourceFile: string): string {
  const hash = createHash('sha1').update(sourceFile).digest('hex')
  return join(SCRATCH_DIR, `${hash}.json`)
}

export function writeMeta(sourceFile: string, entries: Record<string, Record<string, unknown>>): void {
  mkdirSync(SCRATCH_DIR, { recursive: true })
  writeFileSync(scratchPath(sourceFile), JSON.stringify(entries))
}

export function readAndClearMeta(sourceFile: string): Record<string, Record<string, unknown>> {
  const path = scratchPath(sourceFile)
  if (!existsSync(path)) return {}
  try {
    const data = JSON.parse(readFileSync(path, 'utf-8')) as Record<string, Record<string, unknown>>
    return data
  } finally {
    rmSync(path)
  }
}
