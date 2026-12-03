import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import { HEADERS_METADATA } from '@nestjs/common/constants'
import type { WrongQuestionBookHandler } from '../src/learning-core/correction/implementation/wrong-question-book-handler'
import { StudentWrongQuestionBookController } from '../src/student/student-wrong-question-book.controller'

test('the student HTTP Adapter preserves the wrong-question list while calling the reusable book', async () => {
  const actorRefs: string[] = []
  const book: Pick<WrongQuestionBookHandler, 'listLegacy' | 'summaryLegacy'> = {
    listLegacy: async actorRef => {
      actorRefs.push(actorRef)
      return {
        items: [{
          wrongQuestionRef: 'wrong-question:9',
          notebookId: 3,
          questionRef: 'question:12',
          subject: '数学',
          title: '2 + 2 = ?',
          questionType: 'choice',
          sourceCourseName: '七年级数学',
          sourceLessonTitle: '有理数',
          knowledgePoints: ['有理数加法'],
          knowledgePointStatus: 'matched',
          catalogKnowledgePoints: [{ ref: 'knowledge-point:8', name: '有理数加法', chapterTitle: '有理数' }],
          options: [{ label: 'B', content: '4' }],
          learnerAnswer: 'A',
          correctAnswer: 'B',
          analysis: '两个 2 相加等于 4。',
          errorReason: '概念混淆',
          wrongCount: 1,
          errorOccurrenceCount: 2,
          resolved: false,
          createdAt: '2026-08-25T00:00:00.000Z',
        }],
      }
    },
    summaryLegacy: async () => ({ pendingCount: 0, resolvedCount: 0, nextWrongRef: null, nextWrongCoachingStarted: false }),
  }
  const controller = new StudentWrongQuestionBookController(book, {
    list: async () => new Map([[9, 1]]),
  })

  const result = await controller.getWrongQuestions({
    user: { id: 8, roles: ['student'] },
  })

  assert.deepEqual(actorRefs, ['student:8'])
  assert.deepEqual(result, [{
    id: 9,
    notebookId: 3,
    questionId: 12,
    subject: '数学',
    title: '2 + 2 = ?',
    questionType: 'choice',
    sourceCourseName: '七年级数学',
    sourceLessonTitle: '有理数',
    knowledgePoints: ['有理数加法'],
    knowledgePointStatus: 'matched',
    catalogKnowledgePoints: [{ ref: 'knowledge-point:8', name: '有理数加法', chapterTitle: '有理数' }],
    coachingStarted: false,
    hasSourceImage: false,
    options: [{ label: 'B', content: '4' }],
    userAnswer: 'A',
    correctAnswer: 'B',
    analysis: '两个 2 相加等于 4。',
    errorReason: '概念混淆',
    wrongCount: 1,
    errorOccurrenceCount: 2,
    resolved: false,
    isMastered: 1,
    createdAt: '2026-08-25T00:00:00.000Z',
  }])
  assert.deepEqual(
    Reflect.getMetadata(HEADERS_METADATA, controller.getWrongQuestions),
    [{ name: 'Cache-Control', value: 'private, no-store' }],
  )
})

test('the student HTTP Adapter serves the count-only summary without touching answer rows', async () => {
  const actorRefs: string[] = []
  const book: Pick<WrongQuestionBookHandler, 'listLegacy' | 'summaryLegacy'> = {
    listLegacy: async () => ({ items: [] }),
    summaryLegacy: async actorRef => {
      actorRefs.push(actorRef)
      return { pendingCount: 2, resolvedCount: 1, nextWrongRef: 'wrong-question:7', nextWrongCoachingStarted: true }
    },
  }
  const controller = new StudentWrongQuestionBookController(book, { list: async () => new Map() })

  const result = await controller.getWrongQuestionSummary({
    user: { id: 8, roles: ['student'] },
  })

  assert.deepEqual(actorRefs, ['student:8'])
  assert.deepEqual(result, {
    pendingCount: 2,
    resolvedCount: 1,
    nextWrongRef: 'wrong-question:7',
    nextWrongCoachingStarted: true,
  })
  assert.deepEqual(
    Reflect.getMetadata(HEADERS_METADATA, controller.getWrongQuestionSummary),
    [{ name: 'Cache-Control', value: 'private, no-store' }],
  )
})

test('the student wrong-question Adapter rejects a non-student before reading the book', async () => {
  let reads = 0
  const controller = new StudentWrongQuestionBookController(
    {
      listLegacy: async () => {
        reads += 1
        return { items: [] }
      },
      summaryLegacy: async () => ({ pendingCount: 0, resolvedCount: 0, nextWrongRef: null, nextWrongCoachingStarted: false }),
    },
    { list: async () => new Map() },
  )

  await assert.rejects(
    () => controller.getWrongQuestions({ user: { id: 8, roles: ['parent'] } }),
    (error: unknown) => {
      if (!(error instanceof HttpException)) return false
      assert.equal(error.getStatus(), 403)
      assert.deepEqual(error.getResponse(), {
        code: 'forbidden',
        message: '仅学生可读取本人错题本',
      })
      return true
    },
  )
  assert.equal(reads, 0)
})
