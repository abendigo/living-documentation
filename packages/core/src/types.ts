// The structured-results format. This is the load-bearing contract of the
// whole project: every adapter's reporter emits this shape, and the
// generator below reads only this shape. Neither side needs to know anything
// about Vitest, Jest, or node:test.

export type ScenarioStatus = 'passed' | 'failed'

export interface Feature {
  name: string
  description?: string[]
}

export interface Scenario {
  feature: Feature | null
  given: string[]
  when: string[]
  then: string[]
  status: ScenarioStatus
  failureMessages: string[]
}

export interface UnstructuredTest {
  title: string
  status: ScenarioStatus
}

export interface Suite {
  /** Suite identity — an adapter typically uses the test file's path. */
  name: string
  scenarios: Scenario[]
  /** Tests in the same suite that weren't written with given/when/then. */
  unstructured: UnstructuredTest[]
}

export interface Results {
  generatedAt: string
  suites: Suite[]
}
