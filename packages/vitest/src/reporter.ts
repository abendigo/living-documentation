import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Reporter, TestCase, TestModule, TestSuite } from 'vitest/node'
import type { Feature, Results, Scenario, Suite, UnstructuredTest, ScenarioStatus } from '@abendigo/living-docs'

export interface LivingDocsReporterOptions {
  /** Where to write the results JSON. Default: 'living-docs/results.json' */
  outputFile?: string
}

interface Structure {
  given: string[]
  when: string[]
  then: string[]
}

/**
 * Aggregates `given`/`when`/`then` structure across every test in the run —
 * this has to happen here, in the main-process reporter, because Vitest fans
 * tests out across worker processes and no single test can see the others.
 * Emits the structured-results format; the HTML generator (in
 * @abendigo/living-docs) never has to know it came from Vitest.
 */
export class LivingDocsReporter implements Reporter {
  private readonly options: LivingDocsReporterOptions

  constructor(options: LivingDocsReporterOptions = {}) {
    this.options = options
  }

  onTestRunEnd(testModules: readonly TestModule[]): void {
    const results: Results = {
      generatedAt: new Date().toISOString(),
      suites: testModules.map((module) => this.buildSuite(module)),
    }

    const outputFile = this.options.outputFile ?? 'living-docs/results.json'
    mkdirSync(dirname(outputFile), { recursive: true })
    writeFileSync(outputFile, JSON.stringify(results, null, 2))
  }

  private buildSuite(module: TestModule): Suite {
    const scenarios: Scenario[] = []
    const unstructured: UnstructuredTest[] = []

    for (const test of module.children.allTests()) {
      if (test.name === '__feature_meta__') continue

      const meta = test.meta() as { structure?: Structure; featureDescription?: string[] }
      const result = test.result()
      const status: ScenarioStatus = result.state === 'failed' ? 'failed' : 'passed'
      const failureMessages = (result.errors ?? []).map(e => e.message ?? String(e))

      if (meta.structure) {
        scenarios.push({
          feature: featureOf(test),
          given: meta.structure.given,
          when: meta.structure.when,
          then: meta.structure.then,
          status,
          failureMessages,
        })
      } else {
        unstructured.push({ title: test.name, status })
      }
    }

    return { name: module.moduleId, scenarios, unstructured }
  }
}

// Walk up to the top-level describe() block (feature() wraps its scenarios in
// exactly one), then look for the sibling __feature_meta__ test to recover
// the description feature() recorded, if any.
function featureOf(test: TestCase): Feature | null {
  let node: TestSuite | TestModule = test.parent
  let top: TestSuite | undefined
  while (node.type !== 'module') {
    top = node
    node = node.parent
  }
  if (!top) return null

  const metaTest = [...top.children].find(
    (child): child is TestCase => child.type === 'test' && child.name === '__feature_meta__'
  )
  const description = (metaTest?.meta() as { featureDescription?: string[] } | undefined)?.featureDescription
  return { name: top.name, description }
}
