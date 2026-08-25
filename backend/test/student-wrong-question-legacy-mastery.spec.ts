import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { NotFoundException } from '@nestjs/common'
import {
  createPrismaLegacyMasteryStore,
  PrismaStudentWrongQuestionLegacyMastery,
} from '../src/student/student-wrong-question-legacy-mastery'
import { StudentWrongQuestionLegacyMasteryController } from '../src/student/student-wrong-question-legacy-mastery.controller'

test('legacy mastery Adapter owns only the deprecated isMastered field and preserves the HTTP response', async () => {
  const writes: any[] = []
  const mastery = new PrismaStudentWrongQuestionLegacyMastery(createPrismaLegacyMasteryStore({
    wrongQuestion: {
      findMany: async () => [],
      findFirst: async () => ({ id: 9 }),
      update: async (query: any) => {
        writes.push(query)
        return { id: 9, isMastered: 1, wrongCount: 2 }
      },
    },
  } as any))
  const controller = new StudentWrongQuestionLegacyMasteryController(mastery)

  const result = await controller.setMastered(9, { isMastered: true }, { user: { id: 8 } })

  assert.deepEqual(result, { id: 9, isMastered: true, wrongCount: 2 })
  assert.equal(writes.length, 1)
  assert.equal(writes[0].where.id, 9)
  assert.deepEqual(Object.keys(writes[0].data).sort(), ['isMastered', 'masteredAt'])
  assert.equal(writes[0].data.isMastered, 1)
  assert.ok(writes[0].data.masteredAt instanceof Date)
})

test('legacy mastery Adapter does not write another learner\'s wrong question', async () => {
  let writes = 0
  const mastery = new PrismaStudentWrongQuestionLegacyMastery(createPrismaLegacyMasteryStore({
    wrongQuestion: {
      findMany: async () => [],
      findFirst: async () => null,
      update: async () => {
        writes += 1
        throw new Error('must not write')
      },
    },
  } as any))
  const controller = new StudentWrongQuestionLegacyMasteryController(mastery)

  await assert.rejects(
    () => controller.setMastered(9, { isMastered: false }, { user: { id: 8 } }),
    error => error instanceof NotFoundException,
  )
  assert.equal(writes, 0)
})
