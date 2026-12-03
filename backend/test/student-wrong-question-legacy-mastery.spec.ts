import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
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
  assert.deepEqual(writes[0].where, { id: 9, userId: 8, photoSupersededAt: null })
  assert.deepEqual(Object.keys(writes[0].data).sort(), ['isMastered', 'masteredAt'])
  assert.equal(writes[0].data.isMastered, 1)
  assert.ok(writes[0].data.masteredAt instanceof Date)
})

test('legacy mastery Adapter does not project superseded wrong questions', async () => {
  const mastery = new PrismaStudentWrongQuestionLegacyMastery(createPrismaLegacyMasteryStore({
    wrongQuestion: {
      findMany: async (query: any) => {
        assert.deepEqual(query.where, { userId: 8, photoSupersededAt: null })
        return [{ id: 9, isMastered: 0 }]
      },
    },
  } as any))

  assert.deepEqual(await mastery.list(8), new Map([[9, 0]]))
})

test('legacy mastery Adapter treats another learner or a superseded question as missing at write time', async () => {
  for (const row of [
    { id: 9, userId: 7, photoSupersededAt: null },
    { id: 9, userId: 8, photoSupersededAt: new Date('2026-01-01T00:00:00Z') },
  ]) {
    let written = false
    const mastery = new PrismaStudentWrongQuestionLegacyMastery(createPrismaLegacyMasteryStore({
      wrongQuestion: {
        update: async (query: any) => {
          const fields = Object.entries(row)
          if (fields.some(([key, value]) => Object.prototype.hasOwnProperty.call(query.where, key) && query.where[key] !== value)) {
            throw new Prisma.PrismaClientKnownRequestError('Record to update not found.', {
              code: 'P2025',
              clientVersion: Prisma.prismaVersion.client,
            })
          }
          written = true
          return { id: row.id, isMastered: 0, wrongCount: 2 }
        },
      },
    } as any))
    const controller = new StudentWrongQuestionLegacyMasteryController(mastery)

    await assert.rejects(
      () => controller.setMastered(9, { isMastered: false }, { user: { id: 8 } }),
      error => error instanceof NotFoundException,
    )
    assert.equal(written, false)
  }
})

test('legacy mastery Adapter propagates unexpected store errors', async () => {
  const failure = new Error('store unavailable')
  const mastery = new PrismaStudentWrongQuestionLegacyMastery(createPrismaLegacyMasteryStore({
    wrongQuestion: {
      update: async () => { throw failure },
    },
  } as any))

  await assert.rejects(
    () => mastery.set({ wrongQuestionId: 9, userId: 8, isMastered: false }),
    error => error === failure,
  )
})
