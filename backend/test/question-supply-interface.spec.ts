import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { InMemoryQuestionReviewOwner, InMemoryQuestionSupply } from '../src/learning-core/content/adapters/in-memory-question-supply'
import { PrismaQuestionSupply } from '../src/learning-core/content/adapters/prisma-question-supply'
import { LearningCoreError } from '../src/learning-core/public/v1/errors'

const question = (id: number, difficulty: 1 | 2 | 3, status: 'pending_review' | 'approved' | 'rejected' | 'retired' = 'approved') => ({
  questionRef: `question:${id}`,
  chapterRef: 'chapter:7',
  primaryKnowledgePointRef: 'knowledge-point:8',
  sourceLabel: '已审核校本题库',
  origin: 'manual',
  analysis: '解析',
  type: 'choice',
  difficulty,
  stem: `题目 ${id}`,
  options: [{ label: 'A', content: '选项 A' }, { label: 'B', content: '选项 B' }],
  correctAnswer: 'A',
  reviewStatus: status,
  reviewVersion: 1,
})

test('QuestionSupply fixes approved, single-knowledge-point questions without leaking answers', async () => {
  const supply = new InMemoryQuestionSupply([question(3, 3), question(1, 2), question(2, 2), question(4, 1), question(5, 2), question(6, 3), question(7, 1), question(8, 2)])
  const request = { requesterRef: 'student:5', learnerRef: 'student:5', chapterRef: 'chapter:7', knowledgePointRef: 'knowledge-point:8', targetDifficulty: 2 as const, count: 8, purpose: 'targeted_practice' as const, selectionBusinessKey: 'candidate:11' }
  const first = await supply.select(request)
  const replay = await supply.select(request)
  assert.deepEqual(replay, first)
  assert.equal(first.status, 'ready')
  if (first.status !== 'ready') return
  assert.deepEqual(first.items.map(item => item.questionRef), ['question:1', 'question:2', 'question:5', 'question:8', 'question:3', 'question:4', 'question:6', 'question:7'])
  assert.equal('correctAnswer' in first.items[0], false)
  assert.equal('analysis' in first.items[0], false)
})

test('QuestionSupply fails closed for insufficient inventory and invalid replay', async () => {
  const supply = new InMemoryQuestionSupply([question(1, 2), question(2, 2, 'pending_review')])
  const request = { requesterRef: 'student:5', learnerRef: 'student:5', chapterRef: 'chapter:7', knowledgePointRef: 'knowledge-point:8', targetDifficulty: 2 as const, count: 2, purpose: 'targeted_practice' as const, selectionBusinessKey: 'candidate:11' }
  assert.deepEqual(await supply.select(request), { status: 'insufficient', required: 2, available: 1 })
  await assert.rejects(() => supply.select({ ...request, count: 9 }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command')
  await assert.rejects(() => supply.select({ ...request, requesterRef: 'teacher:2' }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command')
  await assert.rejects(() => supply.select({ ...request, selectionBusinessKey: 'x'.repeat(161) }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command')
})

test('QuestionSupply approval requires a complete objective question and advances its review version', async () => {
  const questions = [question(1, 2, 'pending_review')]
  const review = new InMemoryQuestionReviewOwner(questions)
  const approved = await review.review({ actorRef: 'admin:3', questionRef: 'question:1', decision: 'approve', expectedReviewVersion: 1, idempotencyKey: 'review-1' })
  assert.deepEqual(approved, { questionRef: 'question:1', reviewStatus: 'approved', reviewVersion: 2, contentHash: approved.contentHash })
  assert.deepEqual(await review.review({ actorRef: 'admin:3', questionRef: 'question:1', decision: 'approve', expectedReviewVersion: 1, idempotencyKey: 'review-1' }), approved)
  await assert.rejects(() => review.review({ actorRef: 'admin:3', questionRef: 'question:1', decision: 'retire', expectedReviewVersion: 1, idempotencyKey: 'review-2' }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state')
  await assert.rejects(() => review.review({ actorRef: 'admin:3', questionRef: 'question:1', decision: 'delete' as never, expectedReviewVersion: 2, idempotencyKey: 'review-3' }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command')
  await assert.rejects(() => review.review({ actorRef: 'admin:3', questionRef: 'question:1', decision: 'retire', expectedReviewVersion: 2, idempotencyKey: 'x'.repeat(161) }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command')
  await assert.rejects(() => review.review({ actorRef: 'admin:3', questionRef: 'question:1', decision: 'retire', expectedReviewVersion: 2, idempotencyKey: 'review-4', reason: 'x'.repeat(501) }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command')
  assert.equal(questions[0].reviewStatus, 'approved')
  const supply = new InMemoryQuestionSupply(questions)
  const selected = await supply.select({ requesterRef: 'student:5', learnerRef: 'student:5', chapterRef: 'chapter:7', knowledgePointRef: 'knowledge-point:8', targetDifficulty: 2, count: 1, purpose: 'targeted_practice', selectionBusinessKey: 'after-review' })
  assert.equal(selected.status, 'ready')
})

test('QuestionSupply rejects a stored snapshot that carries grading data in its public item', async () => {
  const request = { requesterRef: 'student:5', learnerRef: 'student:5', chapterRef: 'chapter:7', knowledgePointRef: 'knowledge-point:8', targetDifficulty: 2 as const, count: 1, purpose: 'targeted_practice' as const, selectionBusinessKey: 'stored-1' }
  const fingerprint = createHash('sha256').update(JSON.stringify({ ...request, excludeQuestionRefs: [] })).digest('hex')
  const stored = {
    fingerprint,
    selectionRef: `question-selection:${'a'.repeat(40)}`,
    snapshot: {
      policyVersion: 'reviewed-question-selection.v1',
      items: [{ questionRef: 'question:1', snapshotRef: 'question-snapshot:1:2', snapshotHash: 'b'.repeat(64), chapterRef: 'chapter:7', primaryKnowledgePointRef: 'knowledge-point:8', sourceLabel: '校本题库', type: 'choice', difficulty: 2, stem: '题目', options: [{ label: 'A', content: '答案' }, { label: 'B', content: '干扰项' }], correctAnswer: 'A' }],
      grades: [{ questionRef: 'question:1', answer: 'A' }],
    },
  }
  const store = {
    $transaction: async (work: (tx: unknown) => Promise<unknown>) => work(store),
    questionSelectionDecision: { findUnique: async () => stored, create: async () => stored },
  }
  const supply = new PrismaQuestionSupply(store as never)
  await assert.rejects(() => supply.select(request), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state')
})
