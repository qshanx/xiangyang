import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryWrongQuestionBookReader } from '../src/learning-core/correction/adapters/in-memory-wrong-question-book-reader'
import { WrongQuestionBookHandler } from '../src/learning-core/correction/implementation/wrong-question-book-handler'
import { LearningCoreError } from '../src/learning-core/public/v1'

test('a future Module reads the learner correction book through stable references', async () => {
  const book = new WrongQuestionBookHandler(new InMemoryWrongQuestionBookReader({
    'student:8': [{
      wrongQuestionRef: 'wrong-question:9',
      questionRef: 'question:12',
      subject: '数学',
      title: '2 + 2 = ?',
      questionType: 'choice',
      sourceCourseName: '七年级数学',
      sourceLessonTitle: '有理数',
      knowledgePoints: ['有理数加法'],
      options: [
        { label: 'A', content: '3' },
        { label: 'B', content: '4' },
      ],
      learnerAnswer: 'A',
      correctAnswer: 'B',
      analysis: '两个 2 相加等于 4。',
      errorReason: '概念混淆',
      wrongCount: 1,
      resolved: false,
      createdAt: '2026-08-25T00:00:00.000Z',
    }],
  }))

  const result = await book.listLegacy('student:8')

  assert.equal(result.items.length, 1)
  assert.equal(result.items[0].wrongQuestionRef, 'wrong-question:9')
  assert.equal(result.items[0].questionRef, 'question:12')
  assert.equal(result.items[0].resolved, false)
  assert.equal('userId' in result.items[0], false)
  assert.equal('questionId' in result.items[0], false)
  assert.equal('isMastered' in result.items[0], false)
})

test('the correction book summary exposes counts and the next pending ref without answer data', async () => {
  const item = (overrides: Record<string, unknown>) => ({
    wrongQuestionRef: 'wrong-question:0',
    questionRef: 'question:12',
    title: '2 + 2 = ?',
    knowledgePoints: [],
    options: [],
    learnerAnswer: 'A',
    correctAnswer: 'B',
    errorReason: '概念混淆',
    wrongCount: 1,
    resolved: false,
    createdAt: '2026-08-25T00:00:00.000Z',
    ...overrides,
  })
  const book = new WrongQuestionBookHandler(new InMemoryWrongQuestionBookReader({
    'student:8': [
      item({ wrongQuestionRef: 'wrong-question:5', resolved: true, wrongCount: 0 }),
      item({ wrongQuestionRef: 'wrong-question:9', coachingStarted: false }),
      item({ wrongQuestionRef: 'wrong-question:7', coachingStarted: true }),
    ],
    'student:9': [],
  }))

  assert.deepEqual(await book.summaryLegacy('student:8'), {
    pendingCount: 2,
    resolvedCount: 1,
    nextWrongRef: 'wrong-question:7',
    nextWrongCoachingStarted: true,
  })
  assert.deepEqual(await book.summaryLegacy('student:9'), {
    pendingCount: 0,
    resolvedCount: 0,
    nextWrongRef: null,
    nextWrongCoachingStarted: false,
  })
})

test('the correction book summary rejects non-student and malformed actor references', async () => {
  let reads = 0
  const book = new WrongQuestionBookHandler({
    list: async () => [],
    summary: async () => {
      reads += 1
      return { pendingCount: 0, resolvedCount: 0, nextWrongRef: null, nextWrongCoachingStarted: false }
    },
  })

  for (const actorRef of ['parent:8', 'student:0', 'student:not-a-number']) {
    await assert.rejects(
      () => book.summaryLegacy(actorRef),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden',
    )
  }
  assert.equal(reads, 0)
})

test('the correction book rejects non-student and malformed actor references', async () => {
  let reads = 0
  const book = new WrongQuestionBookHandler({
    list: async () => {
      reads += 1
      return []
    },
    summary: async () => ({ pendingCount: 0, resolvedCount: 0, nextWrongRef: null, nextWrongCoachingStarted: false }),
  })

  for (const actorRef of [
    'parent:8',
    'student:0',
    'student:not-a-number',
    'student:9007199254740992',
  ]) {
    await assert.rejects(
      () => book.listLegacy(actorRef),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden',
    )
  }
  assert.equal(reads, 0)
})

test('the correction book closes dependency failures behind one stable error', async () => {
  const book = new WrongQuestionBookHandler({
    list: async () => {
      throw new Error('database password leaked')
    },
    summary: async () => ({ pendingCount: 0, resolvedCount: 0, nextWrongRef: null, nextWrongCoachingStarted: false }),
  })

  await assert.rejects(
    () => book.listLegacy('student:8'),
    (error: unknown) => {
      assert.equal(error instanceof LearningCoreError, true)
      assert.equal((error as LearningCoreError).code, 'dependency_unavailable')
      assert.equal((error as Error).message.includes('password'), false)
      return true
    },
  )
})

test('the correction book rejects malformed dependency output', async () => {
  const validItem = {
    wrongQuestionRef: 'wrong-question:9',
    questionRef: 'question:12',
    title: '2 + 2 = ?',
    knowledgePoints: [],
    options: [],
    learnerAnswer: 'A',
    correctAnswer: 'B',
    errorReason: '练习错误',
    wrongCount: 1,
    resolved: false,
    createdAt: '2026-08-25T00:00:00.000Z',
  }

  for (const malformed of [
    { ...validItem, wrongQuestionRef: 'wrong-question:not-a-number' },
    { ...validItem, questionRef: 'question:9007199254740992' },
    { ...validItem, createdAt: '25/08/2026' },
    { ...validItem, wrongCount: -1 },
    { ...validItem, wrongCount: 1.5 },
    { ...validItem, resolved: true },
  ]) {
    const book = new WrongQuestionBookHandler({
      list: async () => [malformed],
      summary: async () => ({ pendingCount: 0, resolvedCount: 0, nextWrongRef: null, nextWrongCoachingStarted: false }),
    })
    await assert.rejects(
      () => book.listLegacy('student:8'),
      (error: unknown) => (
        error instanceof LearningCoreError && error.code === 'dependency_unavailable'
      ),
    )
  }
})
