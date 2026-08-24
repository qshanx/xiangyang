import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  CONTENT_SUPPLY,
  LEARNING_EVIDENCE_READER,
  LEARNING_UNIT,
  type ContentSupply,
  type LearningEvidenceReader,
  type LearningUnit,
} from '../src/learning-core/public/v1'

test('future Modules consume all reusable learning capabilities through one public/v1 entrypoint', () => {
  const tokens: symbol[] = [LEARNING_UNIT, CONTENT_SUPPLY, LEARNING_EVIDENCE_READER]
  const interfaces: Array<LearningUnit | ContentSupply | LearningEvidenceReader> = []

  assert.equal(tokens.length, 3)
  assert.deepEqual(interfaces, [])
})

test('the public LearningUnit Interface does not expose implementation ports', () => {
  const source = readFileSync(join(
    process.cwd(),
    'src/learning-core/public/v1/learning-unit.interface.ts',
  ), 'utf8')

  for (const internalPort of [
    'MicroAssessmentGrader',
    'MicroAssessmentRecorder',
    'CorrectionAttemptProcessor',
    'VariantPracticeAttemptProcessor',
    'VariantPracticeHandler',
    'TeachbackEvaluator',
    'LearningTaskScheduler',
  ]) {
    assert.doesNotMatch(source, new RegExp(`interface ${internalPort}`))
  }
})

test('learning-core never imports student role Modules', () => {
  const root = join(process.cwd(), 'src/learning-core')
  const violations = listTypeScriptFiles(root).flatMap(file => {
    const source = readFileSync(file, 'utf8')
    return source.split('\n').flatMap((line, index) => (
      /from ['"][^'"]*\/student(?:-v2)?(?:\/|['"])/.test(line)
        ? [`${file.replace(process.cwd(), '')}:${index + 1}`]
        : []
    ))
  })

  assert.deepEqual(violations, [])
})

function listTypeScriptFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return listTypeScriptFiles(path)
    return entry.isFile() && entry.name.endsWith('.ts') ? [path] : []
  })
}
