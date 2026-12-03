import { createHash } from 'node:crypto'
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
          errorOccurrenceCount: 4,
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
          errorOccurrenceCount: null,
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
        {
          id: 3,
          questionId: 13,
          userAnswer: '3',
          correctAnswer: '2',
          errorReason: null,
          wrongCount: 1,
          uploadCoachCard: { title: '计算 1+1', type: 'fill_blank', options: [], knowledgePoints: [] },
          sourceImage: null,
          photoStudyCandidate: { regions: [], source: { kind: 'whole_page', pageId: '00000000-0000-4000-8000-000000000001', questionKey: 'q1', questionNo: '1' }, session: null },
          createdAt: new Date('2026-08-23T00:00:00.000Z'),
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
    where: { userId: 8, photoSupersededAt: null },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      notebookId: true,
      questionId: true,
      sourceType: true,
      sourceContextRef: true,
      sourceContentVersion: true,
      correctionStatus: true,
      stateVersion: true,
      errorOccurrenceCount: true,
      sourceVersion: true,
      userAnswer: true,
      correctAnswer: true,
      errorReason: true,
      wrongCount: true,
      reviewAnchorDate: true,
      reviewCycleId: true,
      reviewCompletedThrough: true,
      uploadCoachCard: true,
      sourceImage: { select: { id: true } },
      coachingState: true,
      photoStudyCandidate: { select: { regions: true, source: true, session: { select: { coachingState: true } } } },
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
      {
        wrongQuestionRef: 'wrong-question:3',
        questionRef: 'question:13',
        subject: undefined,
        sourceCourseName: undefined,
        sourceLessonTitle: undefined,
        knowledgePoints: [],
        knowledgePointStatus: 'missing',
        title: '计算 1+1',
        questionType: 'fill_blank',
        options: [],
        hasSourceImage: true,
        resolved: false,
      },
    ],
  )
  assert.equal('isMastered' in result.items[0], false)
  assert.deepEqual(result.items.map(item => [item.wrongCount, item.errorOccurrenceCount]), [
    [0, 4], [2, undefined], [1, undefined],
  ])
  assert.equal(result.items[0].notebookId, 7)
  assert.equal(result.items[1].notebookId, null)
  assert.equal('legacyMastered' in result.items[0], false)
  assert.equal('photoStudyCandidate' in result.items[2], false, 'whole-page source joins remain private to the adapter')
  assert.ok(result.items.every(item => !('canCorrectOriginal' in item) && !('sourceVersion' in item)))
})

test('only a verified private pending original becomes actionable on the student list', async () => {
  const ref = 'coach-card:8:19'
  const title = '计算 1 + 1。'
  const options = [{ label: 'A', content: '1' }, { label: 'B', content: '2' }]
  const contentHash = createHash('sha256').update(JSON.stringify({
    ref, type: 'single_choice', title, correctAnswer: 'B', options,
  })).digest('hex')
  const question = {
    id: 11, type: 'single_choice', title, options, correctAnswer: 'B', subjectId: null, createdById: 8,
    origin: 'private_coach_card', status: 0, reviewStatus: 'pending_review', reviewVersion: 0,
    chapterId: null, knowledgePointId: null, knowledgePoints: [], authoringState: null, sourceRef: ref, contentHash,
  }
  const wrong = {
    id: 1, questionId: 11, sourceType: 'private_coach_card', sourceContextRef: ref, sourceContentVersion: contentHash,
    stateVersion: 1, sourceVersion: 'a'.repeat(64), errorOccurrenceCount: 1, correctionStatus: 'pending',
    userAnswer: 'A', correctAnswer: 'B', wrongCount: 1, createdAt: new Date('2026-08-25T00:00:00.000Z'),
  }
  const book = new WrongQuestionBookHandler(new PrismaWrongQuestionBookReader({
    wrongQuestion: { findMany: async () => [wrong] }, question: { findMany: async () => [question] },
  } as any))
  const row = async () => (await book.listLegacy('student:8')).items[0]
  assert.equal((await row()).canCorrectOriginal, true)
  assert.equal('sourceContentVersion' in (await row()), false)
  question.title = '内容已改变。'
  assert.equal((await row()).canCorrectOriginal, undefined)
  question.title = title
  wrong.correctionStatus = 'resolved'
  wrong.wrongCount = 0
  assert.equal((await row()).canCorrectOriginal, undefined)
})

test('the Prisma correction-book summary keeps the legacy list precedence in one ranked started read', async () => {
  // Regression from #886 review round 4: a newer self-started row must win over
  // an older photo-session-started row, so the started read is one OR query
  // ranked by createdAt instead of session-first sequential reads.
  const calls: Array<{ op: string; where: any; select?: any }> = []
  const prisma: any = {
    wrongQuestion: {
      countSummary: async ({ where }: any) => {
        calls.push({ op: 'count', where })
        return where.wrongCount && 'gt' in where.wrongCount ? 3 : 1
      },
      findNextSummary: async ({ where, select }: any) => {
        calls.push({ op: 'findFirst', where, select })
        // The database ranks by createdAt desc: the newer self-started row (5)
        // wins over the older photo-session-started row (7) in the same read.
        return { id: 5 }
      },
    },
  }
  const book = new WrongQuestionBookHandler(new PrismaWrongQuestionBookReader(prisma))

  const summary = await book.summaryLegacy('student:8')

  assert.deepEqual(summary, {
    pendingCount: 3,
    resolvedCount: 1,
    nextWrongRef: 'wrong-question:5',
    nextWrongCoachingStarted: true,
  })
  const findFirstCalls = calls.filter(call => call.op === 'findFirst')
  assert.equal(findFirstCalls.length, 1, 'started candidates are read in one ranked query')
  // Historical photo enrollments leave only the current effective book projection.
  assert.deepEqual(findFirstCalls[0].where, {
    userId: 8,
    photoSupersededAt: null,
    wrongCount: { gt: 0 },
    OR: [
      { photoStudyCandidate: { session: { coachingState: { path: ['version'], not: 0 } } } },
      { photoStudyCandidate: { session: null }, coachingState: { path: ['version'], not: 0 } },
    ],
  })
  assert.deepEqual(findFirstCalls[0].select, { id: true }, 'summary reads never load coachingState JSON')
  assert.deepEqual(calls.filter(call => call.op === 'count').map(call => call.where), [
    { userId: 8, photoSupersededAt: null, wrongCount: { gt: 0 } },
    { userId: 8, photoSupersededAt: null, wrongCount: { equals: 0 } },
  ])
})

test('the Prisma correction-book summary falls back to the newest pending row when nothing started', async () => {
  const findFirstCalls: any[] = []
  const prisma: any = {
    wrongQuestion: {
      countSummary: async () => 0,
      findNextSummary: async ({ where, select }: any) => {
        findFirstCalls.push({ where, select })
        return findFirstCalls.length === 2 ? { id: 4 } : null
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
    {
      userId: 8,
      photoSupersededAt: null,
      wrongCount: { gt: 0 },
      OR: [
        { photoStudyCandidate: { session: { coachingState: { path: ['version'], not: 0 } } } },
        { photoStudyCandidate: { session: null }, coachingState: { path: ['version'], not: 0 } },
      ],
    },
    { userId: 8, photoSupersededAt: null, wrongCount: { gt: 0 } },
  ])
  assert.ok(findFirstCalls.every(call => JSON.stringify(call.select) === JSON.stringify({ id: true })))
})
