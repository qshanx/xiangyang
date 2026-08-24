import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { StudentService } from '../src/student/student.service'

test('wrong-question list derives canonical resolved from correction state, not legacy mastery', async () => {
  const prisma: any = {
    wrongQuestion: {
      findMany: async () => [
        {
          id: 1,
          questionId: 11,
          userAnswer: 'A',
          correctAnswer: 'B',
          errorReason: null,
          wrongCount: 0,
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
          isMastered: 1,
          createdAt: new Date('2026-08-24T00:00:00.000Z'),
        },
      ],
    },
    question: { findMany: async () => [] },
    subject: { findMany: async () => [] },
  }
  const service = new StudentService(
    prisma,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  )

  const result = await service.getWrongQuestions(8)

  assert.deepEqual(
    result.map(item => ({ id: item.id, resolved: item.resolved, isMastered: item.isMastered })),
    [
      { id: 1, resolved: true, isMastered: 0 },
      { id: 2, resolved: false, isMastered: 1 },
    ],
  )
})
