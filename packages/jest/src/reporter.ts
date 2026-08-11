import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import type {
  Results,
  Scenario,
  Suite,
  UnstructuredTest,
  ScenarioStatus,
} from '@abendigo/living-docs'
import { readAndClearMeta } from './meta-store.js'

export interface LivingDocsReporterOptions {
  /** Where to write the results JSON. Default: 'living-docs/results.json' */
  outputFile?: string
}

// The slice of Jest's reporter API this reporter actually reads — typed
// locally rather than depending on @jest/reporters' (and @jest/test-result's)
// full internal type packages just for this.
interface JestTest {
  path: string
}

interface AssertionResult {
  title: string
  fullName: string
  ancestorTitles: string[]
  status: 'passed' | 'failed' | 'pending' | 'skipped' | 'todo' | 'disabled'
  failureMessages: string[]
}

interface JestTestResult {
  testFilePath: string
  testResults: AssertionResult[]
}

/**
 * Jest has no aggregation problem the way node:test does — `onTestResult`
 * already hands over one file's full results at a time, and `onRunComplete`
 * sees every file. The real work here is joining those results back up with
 * the structure meta that had to travel via a scratch file instead of
 * through Jest itself (see meta-store.ts and index.ts).
 */
export default class LivingDocsReporter {
  private readonly options: LivingDocsReporterOptions
  private readonly suites: Suite[] = []

  constructor(_globalConfig: unknown, options: LivingDocsReporterOptions = {}) {
    this.options = options
  }

  onTestResult(_test: JestTest, testResult: JestTestResult): void {
    this.suites.push(this.buildSuite(testResult))
  }

  onRunComplete(): void {
    const results: Results = {
      generatedAt: new Date().toISOString(),
      suites: this.suites.filter((s) => s.scenarios.length > 0 || s.unstructured.length > 0),
    }

    const outputFile = this.options.outputFile ?? 'living-docs/results.json'
    mkdirSync(dirname(outputFile), { recursive: true })
    writeFileSync(outputFile, JSON.stringify(results, null, 2))
  }

  private buildSuite(fileResult: JestTestResult): Suite {
    const meta = readAndClearMeta(fileResult.testFilePath)
    const scenarios: Scenario[] = []
    const unstructured: UnstructuredTest[] = []

    const featureDescriptions = new Map<string, string[]>()
    for (const assertion of fileResult.testResults) {
      if (assertion.title !== '__feature_meta__') continue
      const description = meta[assertion.fullName]?.featureDescription as string[] | undefined
      const featureName = assertion.ancestorTitles[0]
      if (featureName && description) featureDescriptions.set(featureName, description)
    }

    for (const assertion of fileResult.testResults) {
      if (assertion.title === '__feature_meta__') continue
      const status: ScenarioStatus = assertion.status === 'failed' ? 'failed' : 'passed'
      const structure = meta[assertion.fullName]?.structure as
        | { given: string[]; when: string[]; then: string[] }
        | undefined

      if (structure) {
        const featureName = assertion.ancestorTitles[0] ?? null
        scenarios.push({
          feature: featureName ? { name: featureName, description: featureDescriptions.get(featureName) } : null,
          given: structure.given,
          when: structure.when,
          then: structure.then,
          status,
          failureMessages: assertion.failureMessages,
        })
      } else {
        unstructured.push({ title: assertion.title, status })
      }
    }

    return { name: fileResult.testFilePath, scenarios, unstructured }
  }
}
