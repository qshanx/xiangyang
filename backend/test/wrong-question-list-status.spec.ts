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
