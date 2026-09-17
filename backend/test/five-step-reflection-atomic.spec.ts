import test from 'node:test'
import assert from 'node:assert/strict'
import { StudentLessonFiveStepGuidedService } from '../src/student/student-lesson-five-step-guided.service'
import { PrismaLessonFiveStepStore } from '../src/learning-core/five-step/adapters/prisma-lesson-five-step-store'

// Real service and adapter, with rollback/serialization modeled in memory.
// PostgreSQL lock behavior and real concurrent transactions need separate CI.
const input = { learnerId: 7, lessonId: 11, stuckPoints: ' 条件 ', errorPatterns: ' 符号 ', nextAction: ' 核对 ' }
const title = '课时五步反思·lesson:11'
function fixture() {
  let cards: any[] = []; let records: any[] = []; let failWrite = false; let beforeTransaction: (() => void) | undefined
  const learning: any = { id: 5, learnerId: 7, lessonId: 11, currentStep: 5, revision: 9, state: 'active' }
  let serial = Promise.resolve()
  const match = (row: any, where: any) => Object.entries(where).every(([key, value]) => row[key] === value)
  const prisma: any = {
    chapter: { findFirst: async () => ({ id: 11, title: 'Lesson', course: { id: 1 } }) },
    lessonFiveStepLearning: {
      findFirst: async () => ({ ...learning }),
      updateMany: async ({ where, data }: any) => {
        if (!match(learning, where)) return { count: 0 }
        assert.equal(data.revision.increment, 0, 'save must preserve the revision used by the following completion request')
        return { count: 1 }
      },
    },
    lessonFiveStepLearningEvent: { findMany: async () => [] },
    knowledgePoint: { findMany: async () => [] },
    learningRound: { findFirst: async () => null },
    reflectionCard: {
      findFirst: async ({ where }: any) => cards.find(row => match(row, where)) ?? null,
      create: async ({ data }: any) => { const row = { id: cards.length + 1, ...data }; cards.push(row); return row },
    },
    reflectionRecord: {
      findFirst: async ({ where }: any) => [...records].reverse().find(row => match(row, where)) ?? null,
      create: async ({ data }: any) => {
        if (failWrite) throw new Error('injected record failure')
        const row = { id: records.length + 1, ...data }; records.push(row); return row
      },
    },
    $transaction: (work: any) => {
      const operation = serial.then(async () => {
        beforeTransaction?.()
        const savedCards = structuredClone(cards); const savedRecords = structuredClone(records)
        try { return await work(prisma) } catch (error) { cards = savedCards; records = savedRecords; throw error }
      })
      serial = operation.then(() => undefined, () => undefined)
      return operation
    },
  }
  const service = new StudentLessonFiveStepGuidedService(prisma, {} as any, {} as any)
  const store = new PrismaLessonFiveStepStore(prisma)
  const evidence = () => store.transaction(tx => tx.hasLessonReflection({ learnerId: 7, lessonId: 11 }))
  return {
    service, prisma, evidence, learning,
    get cards() { return cards }, get records() { return records },
    fail: (value: boolean) => { failWrite = value },
    before: (fn: () => void) => { beforeTransaction = fn },
  }
}

test('record write failure rolls back the new card and leaves no completion evidence', async () => {
  const f = fixture(); f.fail(true)
  await assert.rejects(f.service.saveReflection(input), /injected record failure/)
  assert.equal(f.cards.length, 0); assert.equal(f.records.length, 0)
  assert.equal(await f.evidence(), false)
  f.fail(false); await f.service.saveReflection(input)
  assert.equal(await f.evidence(), true)
})
test('legacy empty card does not count as complete and can be repaired on retry', async () => {
  const f = fixture(); f.cards.push({ id: 1, userId: 7, title, status: 1 })
  assert.equal(await f.evidence(), false)
  const result = await f.service.saveReflection(input)
  assert.equal(result.reflectionRef, 'reflection-card:1')
  assert.equal(f.cards.length, 1); assert.equal(f.records.length, 1)
  assert.equal(await f.evidence(), true)
})
test('failed repair preserves the legacy card but does not claim completion', async () => {
  const f = fixture(); f.cards.push({ id: 1, userId: 7, title, status: 1 }); f.fail(true)
  await assert.rejects(f.service.saveReflection(input), /injected record failure/)
  assert.equal(f.cards.length, 1); assert.equal(f.records.length, 0)
  assert.equal(await f.evidence(), false)
})
test('blank or incomplete saved answers do not unlock step 5', async () => {
  for (const answers of [null, {}, [], { stuckPoints: 'a', errorPatterns: 'b' }, { stuckPoints: 'a', errorPatterns: 'b', nextAction: ' ' }]) {
    const f = fixture(); f.cards.push({ id: 1, userId: 7, title, status: 1 }); f.records.push({ id: 1, reflectionCardId: 1, answers })
    assert.equal(await f.evidence(), false)
    await f.service.saveReflection(input)
    assert.equal(await f.evidence(), true)
  }
})
test('a successful retry keeps the first valid answers and creates no duplicate', async () => {
  const f = fixture(); await f.service.saveReflection(input)
  const first = structuredClone(f.records[0].answers)
  await f.service.saveReflection({ ...input, nextAction: 'different retry text' })
  assert.equal(f.cards.length, 1); assert.equal(f.records.length, 1)
  assert.deepEqual(f.records[0].answers, first)
  assert.equal(f.learning.revision, 9)
})
test('serialized saves return the same card and one response', async () => {
  const f = fixture()
  const results = await Promise.all([f.service.saveReflection(input), f.service.saveReflection(input)])
  assert.equal(results[0].reflectionRef, results[1].reflectionRef)
  assert.equal(f.cards.length, 1); assert.equal(f.records.length, 1)
})
test('a stage change before acquiring the save lock rejects stale work', async () => {
  const f = fixture(); f.before(() => { f.learning.currentStep = 4 })
  await assert.rejects(f.service.saveReflection(input), (error: any) => error.code === 'source_version_changed')
  assert.equal(f.cards.length, 0)
})
test('legacy completed-round template still needs a persisted response', async () => {
  const f = fixture()
  f.prisma.learningRound.findFirst = async () => ({ id: 30 })
  f.cards.push({ id: 1, userId: 7, title: 'Legacy round reflection', sourceRoundId: 30, status: 1 })
  assert.equal(await f.evidence(), false)
  f.records.push({ id: 1, reflectionCardId: 1, answers: { legacy: 'saved using the round schema' } })
  assert.equal(await f.evidence(), true)
})
