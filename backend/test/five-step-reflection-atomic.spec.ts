import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { StudentLessonFiveStepGuidedService } from '../src/student/student-lesson-five-step-guided.service'
import { PrismaLessonFiveStepStore } from '../src/learning-core/five-step/adapters/prisma-lesson-five-step-store'

const input = { learnerId: 11, lessonId: 21, stuckPoints: ' 比例关系 ', errorPatterns: ' 单位遗漏 ', nextAction: ' 先核对单位 ' }
const title = '课时五步反思·lesson:21:attempt:1'
const legacyTitle = '课时五步反思·lesson:21'
const answers = { stuckPoints: '比例关系', errorPatterns: '单位遗漏', nextAction: '先核对单位' }

// The transaction fixture isolates writes and rolls them back on failure.
// It validates use of the transactional client, NOT PostgreSQL locking itself.
function fixture() {
  let state: any = { cards: [], records: [], learning: { id: 7, learnerId: 11, lessonId: 21, revision: 5, currentStep: 5, state: 'active', attempt: 1, createdAt: new Date('2026-09-17T00:00:00.000Z') }, round: null }
  let failRecord = false
  let beforeTransaction: (() => void) | undefined
  const claims: any[] = []
  let queue: Promise<unknown> = Promise.resolve()
  const client = (get: () => any) => ({
    chapter: { findFirst: async () => ({ id: 21, title: '合成课时', course: { id: 31 } }) },
    knowledgePoint: { findMany: async () => [] },
    lessonFiveStepLearningEvent: { findMany: async () => [] },
    lessonFiveStepLearning: {
      findFirst: async () => ({ ...get().learning }),
      updateMany: async ({ where, data }: any) => {
        claims.push({ where, data })
        if (Object.entries(where).some(([key, value]) => get().learning[key] !== value)) return { count: 0 }
        Object.assign(get().learning, data); return { count: 1 }
      },
    },
    learningRound: { findFirst: async () => get().round },
    reflectionCard: {
      findFirst: async ({ where }: any) => get().cards.find((card: any) => Object.entries(where).every(([key, value]: any) =>
        key === 'createdAt' ? card.createdAt >= value.gte
          : key === 'OR' ? value.some((condition: any) => Object.entries(condition).every(([nestedKey, nestedValue]: any) =>
            nestedKey === 'createdAt' ? card.createdAt >= nestedValue.gte : card[nestedKey] === nestedValue,
          ))
            : value === null ? card[key] == null : card[key] === value,
      )) ?? null,
      create: async ({ data }: any) => { const card = { id: get().cards.length + 1, ...data }; get().cards.push(card); return card },
      update: async ({ where, data }: any) => {
        const card = get().cards.find((item: any) => item.id === where.id)
        if (!card) throw new Error('reflection card missing')
        Object.assign(card, data)
        return card
      },
    },
    reflectionRecord: {
      findMany: async ({ where }: any) => get().records.filter((record: any) => record.reflectionCardId === where.reflectionCardId),
      create: async ({ data }: any) => {
        if (failRecord) throw new Error('injected record write failure')
        const record = { id: get().records.length + 1, ...data }; get().records.push(record); return record
      },
    },
  })
  const prisma: any = { ...client(() => state), $transaction: (work: any) => {
    const result = queue.then(async () => {
      beforeTransaction?.()
      const pending = structuredClone(state)
      const result = await work(client(() => pending))
      state = pending; return result
    })
    queue = result.catch(() => undefined)
    return result
  } }
  const service = new StudentLessonFiveStepGuidedService(prisma, {} as any, {} as any)
  const store = new PrismaLessonFiveStepStore(prisma)
  return {
    state: () => state, claims,
    fail: (value: boolean) => { failRecord = value },
    before: (fn: () => void) => { beforeTransaction = fn },
    save: (value = input) => service.saveReflection(value),
    completeEvidence: () => store.transaction(tx => tx.hasLessonReflection({ learnerId: 11, lessonId: 21, learningId: state.learning.id })),
  }
}

test('reflection: both writes succeed, trimmed answers persist and revision is unchanged', async () => {
  const f = fixture(); assert.equal((await f.save()).status, 'completed')
  assert.equal(f.state().cards.length, 1); assert.equal(f.state().records.length, 1)
  assert.deepEqual(f.state().records[0].answers, answers)
  assert.equal(f.state().cards[0].lessonFiveStepLearningId, 7)
  assert.equal(f.state().learning.revision, 5)
  assert.equal(f.claims[0].where.learnerId, 11)
  assert.equal(await f.completeEvidence(), true)
})

test('reflection: failed answer write rolls back the newly created card and retry can save', async () => {
  const f = fixture(); f.fail(true)
  await assert.rejects(f.save, /injected record write failure/)
  assert.equal(f.state().cards.length, 0); assert.equal(f.state().records.length, 0)
  assert.equal(await f.completeEvidence(), false)
  f.fail(false); await f.save()
  assert.equal(f.state().cards.length, 1); assert.equal(f.state().records.length, 1)
})

test('reflection: old empty card is incomplete and retry repairs it', async () => {
  const f = fixture(); f.state().cards.push({ id: 1, userId: 11, title, status: 1 })
  assert.equal(await f.completeEvidence(), false)
  await f.save()
  assert.equal(f.state().cards.length, 1); assert.equal(f.state().records.length, 1)
  assert.equal(f.state().cards[0].lessonFiveStepLearningId, 7)
  assert.equal(await f.completeEvidence(), true)
})

test('reflection: an exact attempt card wins when both unbound title formats exist', async () => {
  const f = fixture()
  f.state().cards.push(
    { id: 1, userId: 11, title: legacyTitle, status: 1, createdAt: new Date('2026-09-17T00:01:00.000Z') },
    { id: 2, userId: 11, title, status: 1, createdAt: new Date('2026-09-17T00:02:00.000Z') },
  )
  f.state().records.push({ id: 1, reflectionCardId: 1, answers: { ...answers, nextAction: '旧卡内容' } })

  const saved = await f.save()

  assert.equal(saved.reflectionRef, 'reflection-card:2')
  assert.equal(f.state().cards[0].lessonFiveStepLearningId, undefined)
  assert.equal(f.state().cards[1].lessonFiveStepLearningId, 7)
  assert.equal(f.state().records.at(-1).reflectionCardId, 2)
})

test('reflection: a malformed existing answer record is not completion evidence', async () => {
  const f = fixture(); f.state().cards.push({ id: 1, userId: 11, title, status: 1 })
  f.state().records.push({ id: 1, reflectionCardId: 1, answers: { stuckPoints: ' ', errorPatterns: '遗漏' } })
  assert.equal(await f.completeEvidence(), false)
  await f.save(); assert.equal(await f.completeEvidence(), true)
  assert.equal(f.state().records.length, 2, 'do not destroy the historical malformed record')
})

test('reflection: identical retry replays the saved card without a second answer record', async () => {
  const f = fixture(); const first = await f.save(); const second = await f.save()
  assert.equal(first.reflectionRef, second.reflectionRef)
  assert.equal(f.state().cards.length, 1); assert.equal(f.state().records.length, 1)
})

test('reflection: different retry is a conflict, not a false success or overwrite', async () => {
  const f = fixture(); await f.save()
  await assert.rejects(() => f.save({ ...input, nextAction: '不同内容' }), (error: any) => error.code === 'source_version_changed')
  assert.deepEqual(f.state().records[0].answers, answers)
})

test('reflection: concurrent identical requests share one persisted result under serialized transactions', async () => {
  const f = fixture(); const [a, b] = await Promise.all([f.save(), f.save()])
  assert.equal(a.reflectionRef, b.reflectionRef)
  assert.equal(f.state().cards.length, 1); assert.equal(f.state().records.length, 1)
  assert.equal(f.claims.length, 2)
})

test('reflection: stale learning state is rejected inside the write transaction', async () => {
  const f = fixture(); f.before(() => { f.state().learning.revision = 6 })
  await assert.rejects(f.save, (error: any) => error.code === 'source_version_changed')
  assert.equal(f.state().cards.length, 0)
})

test('reflection: a different round cannot satisfy this five-step attempt', async () => {
  const f = fixture(); f.state().round = { id: 31 }
  f.state().cards.push({ id: 1, userId: 11, title: '轮次反思', sourceRoundId: 31, status: 1 })
  f.state().records.push({ reflectionCardId: 1, answers: { learned: '比例关系', uncertain: '单位' } })
  assert.equal(await f.completeEvidence(), false, 'a different learning round has no proof it belongs to this five-step attempt')
})

test('reflection: a new five-step card does not claim the coach reflection source round', async () => {
  const f = fixture(); f.state().round = { id: 31 }
  await f.save()
  assert.equal(f.state().cards[0].sourceRoundId, undefined)
  assert.equal(f.state().cards[0].lessonFiveStepLearningId, 7)
})

test('reflection: a legacy five-step card from this attempt remains valid after upgrade', async () => {
  const f = fixture()
  f.state().cards.push({ id: 1, userId: 11, title: legacyTitle, status: 1, createdAt: new Date('2026-09-17T00:01:00.000Z') })
  f.state().records.push({ reflectionCardId: 1, answers })
  assert.equal(await f.completeEvidence(), true)
})

test('reflection: a legacy five-step card from an earlier attempt cannot complete this attempt', async () => {
  const f = fixture(); f.state().learning.attempt = 2; f.state().learning.createdAt = new Date('2026-09-18T00:00:00.000Z')
  f.state().cards.push({ id: 1, userId: 11, title: legacyTitle, status: 1, createdAt: new Date('2026-09-17T00:01:00.000Z') })
  f.state().records.push({ reflectionCardId: 1, answers })
  assert.equal(await f.completeEvidence(), false)
})
