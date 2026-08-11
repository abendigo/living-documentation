import { defineConfig } from 'vitest/config'
import CtrfReporter from '@d2t/vitest-ctrf-json-reporter'
import { LivingDocsReporter } from './src/reporter.ts'

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    passWithNoTests: true,
    reporters: process.env.CI
      ? ['verbose', new CtrfReporter({ outputFile: '../../ctrf/ctrf-vitest.json' }), new LivingDocsReporter({ outputFile: '../../living-docs/results.json' })]
      : ['verbose', new LivingDocsReporter({ outputFile: '../../living-docs/results.json' })],
  },
})
