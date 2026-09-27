import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaWrongQuestionBookReader } from '../src/learning-core/correction/adapters/prisma-wrong-question-book-reader'
import { WrongQuestionBookHandler } from '../src/learning-core/correction/implementation/wrong-question-book-handler'

test('the Prisma correction-book Adapter hides joins and derives canonical resolved status', async () => {
  const wrongQuestionQueries: any[] = []
  const prisma: any = {
    wrongQuestion: {
      findMany: async (query: any) => {
        wrongQuestionQueries.push(query)
        return [
        {
          id: 1,
          notebookId: 7,
          questionId: 11,
          userAnswer: 'A',
          correctAnswer: 'B',
          errorReason: null,
          wrongCount: 0,
          uploadCoachCard: null,
          sourceImage: null,
          isMastered: 0,
          createdAt: new Date('2026-08-25T00:00:00.000Z'),
        },
        {
          id: 2,
          questionId: 12,
          userAnswer: 'A',
          correctAnswer: 'B',
          errorReason: null,
          wrongCount: 2,
          uploadCoachCard: {
            title: 'x² - 6x + 9 = （ ）',
            type: 'multiple_choice',
            options: [
              { label: 'A', content: '(x - 3)²' },
              { label: 'B', content: '(x + 3)²' },
            ],
            knowledgePoints: ['因式分解', '完全平方公式'],
          },
          sourceImage: { id: 31 },
          isMastered: 1,
          createdAt: new Date('2026-08-24T00:00:00.000Z'),
        },
        ]
      },
    },
    question: {
      findMany: async () => [{
        id: 11,
        type: 'choice',
        subjectId: 5,
        title: '2 + 2 = ?',
        analysis: '两个 2 相加等于 4。',
        chapter: {
          title: '有理数',
          courseId: 3,
          course: { name: '七年级数学' },
        },
        knowledgePoints: [{ knowledgePoint: { name: '有理数加法' } }],
        options: [
          { label: 'A', content: '3' },
          { label: 'B', content: '4' },
        ],
      }],
    },
    subject: { findMany: async () => [{ id: 5, name: '数学' }] },
  }
  const book = new WrongQuestionBookHandler(new PrismaWrongQuestionBookReader(prisma))

  const result = await book.listLegacy('student:8')

  assert.deepEqual(wrongQuestionQueries, [{
    where: { userId: 8 },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      notebookId: true,
      questionId: true,
      userAnswer: true,
      correctAnswer: true,
      errorReason: true,
      wrongCount: true,
      uploadCoachCard: true,
      sourceImage: { select: { id: true } },
      coachingState: true,
      photoStudyCandidate: { select: { regions: true, session: { select: { coachingState: true } } } },
      createdAt: true,
    },
  }])
  assert.deepEqual(
    result.items.map(item => ({
      wrongQuestionRef: item.wrongQuestionRef,
      questionRef: item.questionRef,
      subject: item.subject,
      sourceCourseName: item.sourceCourseName,
      sourceLessonTitle: item.sourceLessonTitle,
      knowledgePoints: item.knowledgePoints,
      knowledgePointStatus: item.knowledgePointStatus,
      title: item.title,
      questionType: item.questionType,
      options: item.options,
      hasSourceImage: item.hasSourceImage,
      resolved: item.resolved,
    })),
    [
      {
        wrongQuestionRef: 'wrong-question:1',
        questionRef: 'question:11',
        subject: '数学',
        sourceCourseName: '七年级数学',
        sourceLessonTitle: '有理数',
        knowledgePoints: ['有理数加法'],
        knowledgePointStatus: 'matched',
        title: '2 + 2 = ?',
        questionType: 'choice',
        options: [{ label: 'A', content: '3' }, { label: 'B', content: '4' }],
        hasSourceImage: false,
        resolved: true,
      },
      {
        wrongQuestionRef: 'wrong-question:2',
        questionRef: 'question:12',
        subject: undefined,
        sourceCourseName: undefined,
        sourceLessonTitle: undefined,
        knowledgePoints: ['因式分解', '完全平方公式'],
        knowledgePointStatus: 'pending',
        title: 'x² - 6x + 9 = （ ）',
        questionType: 'multiple_choice',
        options: [{ label: 'A', content: '(x - 3)²' }, { label: 'B', content: '(x + 3)²' }],
        hasSourceImage: true,
        resolved: false,
      },
    ],
  )
  assert.equal('isMastered' in result.items[0], false)
  assert.equal(result.items[0].notebookId, 7)
  assert.equal(result.items[1].notebookId, null)
  assert.equal('legacyMastered' in result.items[0], false)
})

test('the Prisma correction-book summary aggregates in the database and keeps photo-study precedence', async () => {
  const calls: Array<{ op: string; where: any; select?: any }> = []
  const prisma: any = {
    wrongQuestion: {
      countSummary: async ({ where }: any) => {
        calls.push({ op: 'count', where })
        return where.wrongCount && 'gt' in where.wrongCount ? 3 : 1
      },
      findNextSummary: async ({ where, select }: any) => {
        calls.push({ op: 'findFirst', where, select })
        return where.photoStudyCandidate && where.photoStudyCandidate.session ? { id: 7 } : { id: 2 }
      },
    },
  }
  const book = new WrongQuestionBookHandler(new PrismaWrongQuestionBookReader(prisma))

  const summary = await book.summaryLegacy('student:8')

  assert.deepEqual(summary, {
    pendingCount: 3,
    resolvedCount: 1,
    nextWrongRef: 'wrong-question:7',
    nextWrongCoachingStarted: true,
  })
  const findFirstCalls = calls.filter(call => call.op === 'findFirst')
  assert.equal(findFirstCalls.length, 1, 'a started candidate short-circuits the fallback reads')
  assert.deepEqual(findFirstCalls[0].where, {
    userId: 8,
    wrongCount: { gt: 0 },
    photoStudyCandidate: { session: { coachingState: { path: ['version'], not: 0 } } },
  })
  assert.deepEqual(findFirstCalls[0].select, { id: true }, 'summary reads never load coachingState JSON')
  assert.deepEqual(calls.filter(call => call.op === 'count').map(call => call.where), [
    { userId: 8, wrongCount: { gt: 0 } },
    { userId: 8, wrongCount: { equals: 0 } },
  ])
})

test('the Prisma correction-book summary falls back to the newest pending row when nothing started', async () => {
  const findFirstCalls: any[] = []
  const prisma: any = {
    wrongQuestion: {
      countSummary: async () => 0,
      findNextSummary: async ({ where, select }: any) => {
        findFirstCalls.push({ where, select })
        return findFirstCalls.length === 3 ? { id: 4 } : null
      },
    },
  }
  const book = new WrongQuestionBookHandler(new PrismaWrongQuestionBookReader(prisma))

  const summary = await book.summaryLegacy('student:8')

  assert.deepEqual(summary, {
    pendingCount: 0,
    resolvedCount: 0,
    nextWrongRef: 'wrong-question:4',
    nextWrongCoachingStarted: false,
  })
  assert.deepEqual(findFirstCalls.map(call => call.where), [
    { userId: 8, wrongCount: { gt: 0 }, photoStudyCandidate: { session: { coachingState: { path: ['version'], not: 0 } } } },
    { userId: 8, wrongCount: { gt: 0 }, photoStudyCandidate: { session: null }, coachingState: { path: ['version'], not: 0 } },
    { userId: 8, wrongCount: { gt: 0 } },
  ])
  assert.ok(findFirstCalls.every(call => JSON.stringify(call.select) === JSON.stringify({ id: true })))
})

test('the Prisma correction-book summary prefers self-started rows only when no session exists', async () => {
  const findFirstCalls: any[] = []
  const prisma: any = {
    wrongQuestion: {
      countSummary: async () => 1,
      findNextSummary: async ({ where, select }: any) => {
        findFirstCalls.push({ where, select })
        return findFirstCalls.length === 2 ? { id: 9 } : null
      },
    },
  }
  const book = new WrongQuestionBookHandler(new PrismaWrongQuestionBookReader(prisma))

  const summary = await book.summaryLegacy('student:8')

  assert.deepEqual(summary, {
    pendingCount: 1,
    resolvedCount: 1,
    nextWrongRef: 'wrong-question:9',
    nextWrongCoachingStarted: true,
  })
  assert.equal(findFirstCalls.length, 2)
  assert.deepEqual(findFirstCalls[1].where, {
    userId: 8,
    wrongCount: { gt: 0 },
    photoStudyCandidate: { session: null },
    coachingState: { path: ['version'], not: 0 },
  })
})
