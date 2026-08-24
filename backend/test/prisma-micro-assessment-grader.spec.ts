import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaMicroAssessmentGrader } from '../src/learning-core/adapters/prisma/prisma-micro-assessment-grader'
import { LearningCoreError } from '../src/learning-core/public/v1'

test('the Prisma micro-assessment grader checks answers inside the selected lesson', async () => {
  const store: any = {
    question: {
      findMany: async ({ where }: any) => {
        assert.deepEqual(where, {
          id: { in: [1, 2, 3] },
          chapterId: 41,
          status: 1,
        })
        return [
          { id: 1, title: '第一题', type: 'choice', correctAnswer: 'A', analysis: '解析一', knowledgePointId: 12, knowledgePoints: [] },
          { id: 2, title: '第二题', type: 'choice', correctAnswer: 'B', analysis: '解析二', knowledgePointId: 12, knowledgePoints: [] },
          { id: 3, title: '第三题', type: 'choice', correctAnswer: 'C', analysis: null, knowledgePointId: null, knowledgePoints: [{ knowledgePointId: 13 }] },
        ]
      },
    },
  }
  const grader = new PrismaMicroAssessmentGrader(store)

  const grade = await grader.grade({
    learnerRef: 'student:8',
    unitRef: 'lesson:41',
    assessmentRef: 'micro-assessment:41-1',
    responses: [
      { questionRef: 'question:1', answer: ' a ' },
      { questionRef: 'question:2', answer: 'D' },
      { questionRef: 'question:3', answer: 'c' },
    ],
  })

  assert.deepEqual(grade, {
    items: [
      {
        questionRef: 'question:1',
        correct: true,
        userAnswer: ' a ',
        title: '第一题',
        type: 'choice',
        analysis: '解析一',
      },
      {
        questionRef: 'question:2',
        correct: false,
        userAnswer: 'D',
        title: '第二题',
        type: 'choice',
        correctAnswer: 'B',
        analysis: '解析二',
      },
      {
        questionRef: 'question:3',
        correct: true,
        userAnswer: 'c',
        title: '第三题',
        type: 'choice',
        analysis: null,
      },
    ],
    knowledgePointRefs: ['knowledge-point:12', 'knowledge-point:13'],
  })
})

test('the grader rejects questions that are absent from the selected lesson', async () => {
  const grader = new PrismaMicroAssessmentGrader({
    question: { findMany: async () => [{ id: 1, correctAnswer: 'A' }] },
  } as any)

  await assert.rejects(
    () => grader.grade({
      learnerRef: 'student:8',
      unitRef: 'lesson:41',
      assessmentRef: 'micro-assessment:41-1',
      responses: [
        { questionRef: 'question:1', answer: 'A' },
        { questionRef: 'question:2', answer: 'B' },
        { questionRef: 'question:3', answer: 'C' },
      ],
    }),
    (error: unknown) => (
      error instanceof LearningCoreError
      && error.code === 'not_found'
      && error.message === '微测题目不存在或不属于当前课时'
    ),
  )
})
