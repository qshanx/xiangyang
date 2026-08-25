import * as assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import { test } from 'node:test'

const projectRoot = resolve(__dirname, '../..')
const sourceRoot = resolve(projectRoot, 'backend/src')

const sharedLearningStateModels = [
  'studyRecord',
  'wrongQuestion',
  'studyTasksDaily',
  'learningEvidenceRecord',
  'learningEventOutbox',
  'learnerInsightSnapshot',
  'parentChild',
  'guardianRelationState',
  'teacherTaskPublication',
  'teacherTaskFeedback',
] as const

const writeMethodPattern = '(?:create|createMany|update|updateMany|upsert|delete|deleteMany)'

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = resolve(directory, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return entry.isFile() && entry.name.endsWith('.ts') ? [path] : []
  })
}

function sharedLearningStateWriters(): string[] {
  return sourceFiles(sourceRoot).flatMap(file => {
    const source = readFileSync(file, 'utf8')
    const writesSharedState = sharedLearningStateModels.some(model => (
      new RegExp(`\\.${model}\\.${writeMethodPattern}\\(`).test(source)
    ))
    return writesSharedState ? [relative(projectRoot, file)] : []
  }).sort()
}

test('TEST-STATE-OWNERSHIP-001: shared learning state has no role-Module writer outside its owner', () => {
  const writers = sharedLearningStateWriters()
  const unexpected = writers.filter(path => (
    !path.startsWith('backend/src/learning-core/')
    && path !== 'backend/src/student/student-wrong-question-legacy-mastery.ts'
  ))

  assert.deepEqual(unexpected, [])
  assert.ok(writers.includes('backend/src/student/student-wrong-question-legacy-mastery.ts'))
})

test('the sole role-private legacy writer cannot mutate canonical wrong-question state', () => {
  const source = readFileSync(resolve(
    sourceRoot,
    'student/student-wrong-question-legacy-mastery.ts',
  ), 'utf8')
  const updateData = /wrongQuestion\.update\(\{[\s\S]*?data:\s*\{([\s\S]*?)\},\s*select:/.exec(source)

  assert.ok(updateData)
  assert.match(updateData[1], /isMastered:/)
  assert.match(updateData[1], /masteredAt:/)
  assert.doesNotMatch(updateData[1], /wrongCount:/)
})
