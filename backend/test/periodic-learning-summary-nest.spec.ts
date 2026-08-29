import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { PERIODIC_LEARNING_SUMMARY, type PeriodicLearningSummary } from '../src/learning-core/public/v1'
import { PeriodicLearningSummaryNestModule } from '../src/learning-core/periodic-summary/periodic-learning-summary.nest-module'

test('future modules receive the narrow PeriodicLearningSummary public token from the root entrypoint', () => {
  const token: symbol = PERIODIC_LEARNING_SUMMARY
  const dependency: PeriodicLearningSummary | null = null
  assert.equal(typeof token, 'symbol')
  assert.equal(dependency, null)
})

test('LearningCoreNestModule imports and re-exports the periodic summary production module', () => {
  const source = readFileSync(join(process.cwd(), 'src/learning-core/learning-core.nest-module.ts'), 'utf8')
  assert.ok(PeriodicLearningSummaryNestModule)
  assert.match(source, /import \{ PeriodicLearningSummaryNestModule \} from '.\/periodic-summary\/periodic-learning-summary\.nest-module'/)
  assert.match(source, /imports: \[[\s\S]*PeriodicLearningSummaryNestModule/)
  assert.match(source, /exports: \[[\s\S]*PeriodicLearningSummaryNestModule/)
})

test('periodic summary Nest assembly consumes the root closed calendar capability', () => {
  const moduleSource = readFileSync(join(process.cwd(), 'src/learning-core/periodic-summary/periodic-learning-summary.nest-module.ts'), 'utf8')
  const portSource = readFileSync(join(process.cwd(), 'src/learning-core/periodic-summary/implementation/periodic-summary-ports.ts'), 'utf8')
  assert.match(moduleSource, /LearningCalendarPolicy/)
  assert.match(portSource, /Pick<LearningCalendarPolicy, 'normalizeClosedPeriod'>/)
  assert.doesNotMatch(portSource, /range\(input/)
})
