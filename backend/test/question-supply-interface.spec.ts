import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { InMemoryQuestionReviewOwner, InMemoryQuestionSupply } from '../src/learning-core/content/adapters/in-memory-question-supply'
import type { TeacherTaskQuestionSelectionOwner } from '../src/learning-core/content/implementation/teacher-task-question-selection-owner'
import { PrismaQuestionSupply } from '../src/learning-core/content/adapters/prisma-question-supply'
import { PRIVATE_COACH_CARD_ORIGIN } from '../src/learning-core/correction/public/v1'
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

test('teacher task selection freezes one approved question set with its internal grading snapshot', async () => {
  const supply: TeacherTaskQuestionSelectionOwner = new InMemoryQuestionSupply([
    question(1, 2), question(2, 2), question(3, 1), question(4, 3), question(5, 2), question(6, 2, 'pending_review'),
  ])

  const selection = await supply.selectForTeacherTask({
    anchorLearnerRef: 'student:5',
    lessonRef: 'lesson:7',
    knowledgePointRef: 'knowledge-point:8',
    count: 5,
    selectionBusinessKey: 'teacher-task-preview:1',
  })

  assert.equal(selection.status, 'ready')
  if (selection.status !== 'ready') return
  assert.deepEqual(selection.items.map(item => item.questionRef), ['question:1', 'question:2', 'question:5', 'question:3', 'question:4'])
  assert.deepEqual(selection.gradingSnapshot, [
    { questionRef: 'question:1', correctAnswer: 'A' },
    { questionRef: 'question:2', correctAnswer: 'A' },
    { questionRef: 'question:5', correctAnswer: 'A' },
    { questionRef: 'question:3', correctAnswer: 'A' },
    { questionRef: 'question:4', correctAnswer: 'A' },
  ])
  assert.equal('correctAnswer' in selection.items[0], false)
})

test('QuestionSupply fails closed for insufficient inventory and invalid replay', async () => {
  const supply = new InMemoryQuestionSupply([question(1, 2), question(2, 2, 'pending_review')])
  const request = { requesterRef: 'student:5', learnerRef: 'student:5', chapterRef: 'chapter:7', knowledgePointRef: 'knowledge-point:8', targetDifficulty: 2 as const, count: 2, purpose: 'targeted_practice' as const, selectionBusinessKey: 'candidate:11' }
  assert.deepEqual(await supply.select(request), { status: 'insufficient', required: 2, available: 1 })
  await assert.rejects(() => supply.select({ ...request, count: 9 }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command')
  await assert.rejects(() => supply.select({ ...request, requesterRef: 'teacher:2' }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command')
  await assert.rejects(() => supply.select({ ...request, selectionBusinessKey: 'x'.repeat(161) }), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command')
})

test('QuestionSupply resolves an OCR candidate only against reviewed questions in the same lesson', async () => {
  const reviewed = question(1, 2)
  reviewed.chapterRef = 'chapter:41'
  reviewed.stem = '  计算　1 + 1  '
  const otherLesson = question(2, 2)
  otherLesson.chapterRef = 'chapter:42'
  otherLesson.stem = '计算 1 + 1'
  const supply = new InMemoryQuestionSupply([reviewed, otherLesson])

  const suggestions = await supply.suggestForPaperCandidate({
    requesterRef: 'student:5', learnerRef: 'student:5', lessonRef: 'lesson:41',
    candidateRef: 'ocr-candidate:9', recognizedText: '计算 1 + 1', limit: 5,
  })

  assert.equal(suggestions.length, 1)
  assert.match(suggestions[0].suggestionRef, /^paper-question-suggestion:[a-f0-9]{40}$/)
  assert.equal(suggestions[0].stem, reviewed.stem)
  assert.equal('questionRef' in suggestions[0], false)
  assert.equal('correctAnswer' in suggestions[0], false)
  assert.equal('analysis' in suggestions[0], false)
  await assert.rejects(
    () => supply.suggestForPaperCandidate({ requesterRef: 'student:6', learnerRef: 'student:5', lessonRef: 'lesson:41', candidateRef: 'ocr-candidate:9', recognizedText: '计算 1 + 1', limit: 5 }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
})

test('Prisma QuestionSupply projects only a safe exact OCR match from the requested lesson', async () => {
  const row = {
    id: 9, type: 'choice', title: '计算 1 + 1', correctAnswer: 'A', analysis: '解析', difficulty: 1,
    chapterId: 41, knowledgePointId: 3, origin: 'manual', sourceLabel: '已审核校本题库', reviewStatus: 'approved', reviewVersion: 2,
    contentHash: '', authoringState: null, status: 1,
    options: [{ label: 'A', content: '2', isCorrect: 1 }, { label: 'B', content: '3', isCorrect: 0 }],
    knowledgePoints: [{ knowledgePointId: 3 }],
  }
  row.contentHash = createHash('sha256').update(JSON.stringify({
    type: row.type, title: row.title, correctAnswer: row.correctAnswer, analysis: row.analysis, difficulty: row.difficulty,
    chapterId: row.chapterId, knowledgePointId: row.knowledgePointId, origin: row.origin, sourceLabel: row.sourceLabel, options: row.options,
  })).digest('hex')
  const store = { question: { findMany: async () => [row] } }
  const supply = new PrismaQuestionSupply(store as never)

  const suggestions = await supply.suggestForPaperCandidate({
    requesterRef: 'student:5', learnerRef: 'student:5', lessonRef: 'lesson:41',
    candidateRef: 'ocr-candidate:4', recognizedText: '计算　1 + 1', limit: 5,
  })

  assert.deepEqual(suggestions.map(item => ({ ...item, suggestionRef: 'opaque' })), [{
    suggestionRef: 'opaque', sourceLabel: '已审核校本题库', type: 'choice', stem: '计算 1 + 1',
    options: [{ label: 'A', content: '2' }, { label: 'B', content: '3' }],
  }])
  assert.equal('correctAnswer' in suggestions[0], false)
  assert.equal('questionRef' in suggestions[0], false)
})

test('Prisma QuestionSupply keeps legacy rows selectable but fences published_unbound authoring rows', async () => {
  const row = {
    id: 9, type: 'fill_blank', title: '填空', correctAnswer: '答案', analysis: '解析', difficulty: 1,
    chapterId: 41, knowledgePointId: 3, origin: 'manual', sourceLabel: '手工题', reviewStatus: 'approved', reviewVersion: 2,
    authoringState: 'published_unbound' as string | null, status: 1, options: [], knowledgePoints: [{ knowledgePointId: 3 }], contentHash: '',
  }
  row.contentHash = createHash('sha256').update(JSON.stringify({
    type: row.type, title: row.title, correctAnswer: row.correctAnswer, analysis: row.analysis, difficulty: row.difficulty,
    chapterId: row.chapterId, knowledgePointId: row.knowledgePointId, origin: row.origin, sourceLabel: row.sourceLabel, options: row.options,
  })).digest('hex')
  const request = { requesterRef: 'student:5', learnerRef: 'student:5', lessonRef: 'lesson:41', candidateRef: 'ocr-candidate:4', recognizedText: '填空', limit: 5 }
  let where: any
  const supply = new PrismaQuestionSupply({ question: { findMany: async (input: any) => { where = input.where; return [row] } } } as never)
  assert.deepEqual(await supply.suggestForPaperCandidate(request), [])
  assert.deepEqual(where.OR, [{ authoringState: null }, { authoringState: 'published_ready' }])
  row.authoringState = 'published_ready'
  assert.equal((await supply.suggestForPaperCandidate(request)).length, 1)
  row.authoringState = null
  assert.equal((await supply.suggestForPaperCandidate(request)).length, 1)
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

test('QuestionSupply can approve an import-ready written response but never sends it to objective practice', async () => {
  const written = {
    ...question(19, 2, 'pending_review'),
    type: 'written_response',
    stem: '说明如何使用勾股定理求斜边。',
    correctAnswer: '写出 a²+b²=c²，代入计算后取正平方根。',
    analysis: '先识别两条直角边和斜边。',
    options: [],
    content: {
      scoringRubric: [
        { criterion: '写出勾股定理', points: 2 },
        { criterion: '代入并求出结论', points: 3 },
      ],
    },
  }
  const review = new InMemoryQuestionReviewOwner([written])
  const approved = await review.review({ actorRef: 'admin:3', questionRef: 'question:19', decision: 'approve', expectedReviewVersion: 1, idempotencyKey: 'review-written-19' })
  assert.equal(approved.reviewStatus, 'approved')

  const selected = await new InMemoryQuestionSupply([written]).select({
    requesterRef: 'student:5', learnerRef: 'student:5', chapterRef: 'chapter:7', knowledgePointRef: 'knowledge-point:8',
    targetDifficulty: 2, count: 1, purpose: 'targeted_practice', selectionBusinessKey: 'written-is-not-objective',
  })
  assert.deepEqual(selected, { status: 'insufficient', required: 1, available: 0 })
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


test('ordinary coach private question cannot enter formal supply or review; an old uploaded origin keeps its review path', async () => {
  const row = {
    id: 9, type: 'single_choice', title: '计算 1 + 1', correctAnswer: 'A', analysis: '解析', difficulty: 1,
    chapterId: 41, knowledgePointId: 3, origin: PRIVATE_COACH_CARD_ORIGIN, sourceLabel: '测试题', reviewStatus: 'approved', reviewVersion: 2,
    contentHash: '', authoringState: null, status: 1,
    options: [{ label: 'A', content: '2', isCorrect: 1 }, { label: 'B', content: '3', isCorrect: 0 }],
    knowledgePoints: [{ knowledgePointId: 3 }],
  }
  row.contentHash = createHash('sha256').update(JSON.stringify({
    type: row.type, title: row.title, correctAnswer: row.correctAnswer, analysis: row.analysis, difficulty: row.difficulty,
    chapterId: row.chapterId, knowledgePointId: row.knowledgePointId, origin: row.origin, sourceLabel: row.sourceLabel, options: row.options,
  })).digest('hex')
  const writes: unknown[] = []
  const store = {
    $transaction: async (work: any) => work(store),
    user: { findUnique: async () => ({ id: 3, status: 1, roles: [{ role: { name: 'admin_super' } }] }) },
    question: { findMany: async () => [row], findUnique: async () => row, updateMany: async (args: unknown) => { writes.push(args); return { count: 1 } } },
    questionReviewEvent: { findUnique: async () => null, create: async (args: unknown) => { writes.push(args) } },
  }
  const supply = new PrismaQuestionSupply(store as never)
  assert.deepEqual(await supply.suggestForPaperCandidate({
    requesterRef: 'student:5', learnerRef: 'student:5', lessonRef: 'lesson:41', candidateRef: 'ocr-candidate:4', recognizedText: row.title, limit: 5,
  }), [])
  const command = { actorRef: 'admin:3', questionRef: 'question:9', expectedReviewVersion: 2, idempotencyKey: 'review-private-origin' }
  for (const decision of ['approve', 'reject', 'retire'] as const) {
    await assert.rejects(() => supply.reviewInternal({ ...command, decision }), (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found')
  }
  assert.equal(writes.length, 0)
  row.origin = 'student_uploaded'
  row.status = 0
  row.reviewStatus = 'pending_review'
  assert.equal((await supply.reviewInternal({ ...command, decision: 'reject' })).reviewStatus, 'rejected')
  assert.equal(writes.length, 2)
})
