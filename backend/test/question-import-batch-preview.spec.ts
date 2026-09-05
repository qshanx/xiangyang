import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryQuestionSupply } from '../src/learning-core/content/adapters/in-memory-question-supply'
import { PrismaQuestionImportBatchPreviewReader } from '../src/learning-core/content/adapters/prisma-question-import-batch-preview-reader'
import { QuestionAuthoringOwner } from '../src/learning-core/content/implementation/question-authoring-owner'
import { LearningCoreError } from '../src/learning-core/public/v1/errors'

const batchRef = 'question-import-batch:11111111-1111-4111-8111-111111111111'
const rows = Array.from({ length: 5 }, (_, index) => ({
  ordinal: index + 1,
  questionContentVersion: 1,
  questionContentHash: `${index + 1}`.repeat(64),
  question: { id: index + 1, contentVersion: 1, contentHash: `${index + 1}`.repeat(64) },
}))

test('confirmed import batch returns its exact frozen five-question order', async () => {
  const reader = new PrismaQuestionImportBatchPreviewReader({
    questionImportBatch: { findUnique: async () => ({ lessonId: 7, primaryKnowledgePointId: 8, classificationStatus: 'confirmed', items: rows }) },
  } as never)
  assert.deepEqual(await reader.read({ importBatchRef: batchRef, lessonRef: 'lesson:7', knowledgePointRef: 'knowledge-point:8' }), [
    'question:1', 'question:2', 'question:3', 'question:4', 'question:5',
  ])
})

test('import batch preview fails closed if its scope or frozen content changes', async () => {
  const scopeMismatch = new PrismaQuestionImportBatchPreviewReader({
    questionImportBatch: { findUnique: async () => ({ lessonId: 9, primaryKnowledgePointId: 8, classificationStatus: 'confirmed', items: rows }) },
  } as never)
  await assert.rejects(() => scopeMismatch.read({ importBatchRef: batchRef, lessonRef: 'lesson:7', knowledgePointRef: 'knowledge-point:8' }), (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found')

  const staleContent = new PrismaQuestionImportBatchPreviewReader({
    questionImportBatch: { findUnique: async () => ({ lessonId: 7, primaryKnowledgePointId: 8, classificationStatus: 'confirmed', items: [{ ...rows[0], question: { ...rows[0].question, contentHash: 'x'.repeat(64) } }, ...rows.slice(1)] }) },
  } as never)
  await assert.rejects(() => staleContent.read({ importBatchRef: batchRef, lessonRef: 'lesson:7', knowledgePointRef: 'knowledge-point:8' }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state')
})

test('teacher task selection preserves the import receipt order instead of re-sorting the catalogue', async () => {
  const question = (id: number, difficulty: 1 | 2 | 3) => ({
    questionRef: `question:${id}`, chapterRef: 'chapter:7', primaryKnowledgePointRef: 'knowledge-point:8', sourceLabel: '教师上传', origin: 'manual', analysis: '解析',
    type: 'choice', difficulty, stem: `题目 ${id}`, options: [{ label: 'A', content: '答案' }, { label: 'B', content: '干扰项' }], correctAnswer: 'A', reviewStatus: 'approved' as const, reviewVersion: 1,
  })
  const supply = new InMemoryQuestionSupply([question(1, 1), question(2, 3), question(3, 2), question(4, 1), question(5, 3)])
  const selected = await supply.selectForTeacherTask({
    anchorLearnerRef: 'student:1', lessonRef: 'lesson:7', knowledgePointRef: 'knowledge-point:8', count: 5,
    selectionBusinessKey: 'teacher-task-preview:import-batch', questionRefs: ['question:5', 'question:3', 'question:1', 'question:4', 'question:2'],
  })
  assert.equal(selected.status, 'ready')
  if (selected.status === 'ready') assert.deepEqual(selected.items.map(item => item.questionRef), ['question:5', 'question:3', 'question:1', 'question:4', 'question:2'])
})

test('named Markdown import rejects a non-five-question test before writing', async () => {
  const writes: unknown[] = []
  const owner = new QuestionAuthoringOwner({ review: async () => assert.fail('not used') } as never, {} as never, {
    importMarkdown: async input => { writes.push(input); return { imported: 5, replayed: 0, importBatchRef: batchRef, questionSetRef: 'question-set:11111111-1111-4111-8111-111111111111', questionSetVersion: 1 } },
  } as never)
  const question = (ordinal: number) => ['## Q' + String(ordinal).padStart(3, '0'), 'type: single_choice', 'difficulty: 2', `stem: 题目 ${ordinal}`, 'options:', 'A: 正确', 'B: 干扰', 'answer: A', 'analysis: 解析'].join('\n')
  const command = {
    actor: { actorId: 'teacher:1' as const, role: 'teacher' as const }, classRef: 'class:1',
    bindingRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', courseRef: 'course:1', lessonRef: 'lesson:7', primaryKnowledgePointRef: 'knowledge-point:8',
    sourceLabel: '第一单元.md', test: { title: ' 第一单元测试 ', kind: 'unit_test' as const },
    context: { idempotencyKey: 'import-five', requestId: 'request-five', correlationId: 'correlation-five', occurredAt: '2026-09-05T00:00:00.000Z' },
  }
  const header = '---\nformat: xiangyang-question-bank/v1\n---\n'
  await owner.importMarkdown({ ...command, markdown: header + [1, 2, 3, 4, 5].map(question).join('\n\n') })
  assert.equal(writes.length, 1)
  await assert.rejects(() => owner.importMarkdown({ ...command, markdown: header + [1, 2, 3, 4].map(question).join('\n\n') }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command')
  assert.equal(writes.length, 1)
})
