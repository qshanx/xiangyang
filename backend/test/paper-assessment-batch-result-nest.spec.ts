import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { PaperAssessmentBatchResultNestModule } from '../src/learning-core/paper-assessment-batch-result.nest-module'

test('PaperAssessmentBatchResultNestModule composes only private batch result dependencies', () => {
  const source = readFileSync(join(process.cwd(), 'src/learning-core/paper-assessment-batch-result.nest-module.ts'), 'utf8')
  assert.ok(PaperAssessmentBatchResultNestModule)
  assert.match(source, /imports: \[PaperAssessmentBatchNestModule, LearningAccessNestModule, ContentSupplyNestModule\]/)
  assert.match(source, /PrismaPaperAssessmentBatchFinalizedOutcomeSource/)
  assert.match(source, /inject: \[LEARNING_ACCESS, CONTENT_CATALOG\]/)
  assert.match(source, /new PaperAssessmentBatchResultAccess\(access, content\)/)
  assert.match(source, /new ReviewedWholePaperBatchResultAccess\(learningAccess, content\)/)
  assert.match(source, /PrismaPaperAssessmentBatchResultSnapshotSource/)
  assert.match(source, /exports: \[PaperAssessmentBatchResultReader, PrismaPaperAssessmentBatchResultSnapshotSource\]/)
  assert.doesNotMatch(source, /@Controller/)
})

test('LearningCoreNestModule imports but does not re-export the private batch result runtime module', () => {
  const source = readFileSync(join(process.cwd(), 'src/learning-core/learning-core.nest-module.ts'), 'utf8')
  assert.match(source, /import \{ PaperAssessmentBatchResultNestModule \} from '.\/paper-assessment-batch-result\.nest-module'/)
  assert.match(source, /imports: \[[\s\S]*PaperAssessmentBatchResultNestModule/)
  assert.doesNotMatch(source, /exports: \[[\s\S]*PaperAssessmentBatchResultNestModule/)
})
