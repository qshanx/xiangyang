import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const root = join(__dirname, '..')

test('RED: the root public seam exposes only the periodic summary command token and interface', async () => {
  const source = await readFile(join(root, 'src/learning-core/public/v1/index.ts'), 'utf8')
  assert.match(source, /PeriodicLearningSummary/)
  assert.match(source, /PERIODIC_LEARNING_SUMMARY/)
  assert.doesNotMatch(source, /PeriodicSummaryStore|PeriodicSummaryReducer|PeriodicSummaryOutbox/)
})

test('RED: student summary HTTP routes are a separate role Adapter and never reuse the legacy report route', async () => {
  const moduleSource = await readFile(join(root, 'src/student/student.module.ts'), 'utf8')
  const controllerSource = await readFile(join(root, 'src/student/student-periodic-learning-summary.controller.ts'), 'utf8')
  assert.match(moduleSource, /StudentPeriodicLearningSummaryController/)
  assert.match(controllerSource, /@Post\('learning-summaries\/stage'\)/)
  assert.match(controllerSource, /@Get\('learning-summaries\/jobs\/:jobId'\)/)
  assert.match(controllerSource, /@Get\('learning-summaries'\)/)
  assert.match(controllerSource, /@Get\('learning-summaries\/:summaryRef'\)/)
  assert.match(controllerSource, /@Get\('learning-summaries\/:summaryRef\/revisions'\)/)
  assert.match(controllerSource, /仅学生可/)
  assert.doesNotMatch(controllerSource, /lastError|PeriodicSummaryStore|PrismaClient/)
})

test('RED: legacy StudyReport audit stays aggregate and never selects rawData or user identity', async () => {
  const source = await readFile(join(root, 'scripts/audit-study-reports.ts'), 'utf8')
  assert.match(source, /studyReport/)
  assert.match(source, /totalRows/)
  assert.match(source, /typeDistribution/)
  assert.doesNotMatch(source, /rawData/)
  assert.doesNotMatch(source, /userId/)
})
