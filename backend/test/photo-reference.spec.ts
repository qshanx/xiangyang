import 'reflect-metadata'
import { test } from 'node:test'
import { AsyncLocalStorage } from 'node:async_hooks'
import * as assert from 'node:assert/strict'
import { PhotoReferenceService, type PhotoReferenceBudget } from '../src/student/photo-study/photo-reference.service'
import { type PhotoStudySourceRecognition } from '../src/student/student-wrong-question-ai-analysis.service'
import { WrongQuestionAnalysisUnavailableError } from '../src/student/wrong-question-ai-errors'

const clone = <T>(value: T): T => value === undefined ? value : JSON.parse(JSON.stringify(value))
const tick = () => new Promise<void>(resolve => setImmediate(resolve))
async function until(condition: () => boolean) { for (let i = 0; i < 200; i++) { if (condition()) return; await tick() } throw new Error('condition did not settle') }
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done }); return { promise, resolve } }
const reference = { correctAnswer: '6', analysis: '先减去5，再除以2。' }
const source: PhotoStudySourceRecognition = {
  rawCard: { title: '解方程2x+5=17。', type: 'short_answer', difficulty: 1, options: [], subject: '数学', userAnswer: '原作答', correctAnswer: '', analysis: '', stepHints: [], knowledgePoints: [], pitfalls: [], remediation: '', errorReason: '', variants: [], diagramDescription: '图中AB平行CD', recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } },
  displayCard: undefined as any, model: { id: 2, provider: 'deepseek', modelCode: 'deepseek-flash', apiEndpoint: null, updatedAt: '2026-10-07T00:00:00.000Z' }, requiresReference: true,
}
source.displayCard = clone(source.rawCard)
const regions = [{ pageId: 'page', rect: { x: 0, y: 0, width: 200, height: 100 }, role: 'stem' as const }]

/** Serial, rollback-capable receipt store. PostgreSQL tests separately exercise real locks. */
function fixture(response: (signal: AbortSignal, input: any) => Promise<typeof reference> = async () => reference) {
  const receipts = new Map<string, any>()
  const candidate: any = { id: 'candidate', batchId: 'batch', status: 'source_ready', card: clone(source.displayCard), rawCard: clone(source.rawCard), regions: clone(regions), revision: 2, verification: { complete: true }, batch: { id: 'batch', userId: 7, status: 'draft', revision: 3, contractVersion: 2 } }
  let queue = Promise.resolve(), id = 0, calls = 0
  const transaction = new AsyncLocalStorage<boolean>()
  const matches = (row: any, where: any): boolean => !where || Object.entries(where).every(([key, expected]: [string, any]) => {
    if (key === 'OR') return expected.some((item: any) => matches(row, item))
    if (key === 'userId_operation_requestId') return matches(row, expected)
    if (key === 'result') return expected.path.reduce((result: any, part: string) => result?.[part], row.result) === expected.equals
    if (key === 'batch') return matches(row.batch, expected)
    if (expected?.in) return expected.in.includes(row[key])
    if (typeof expected === 'object' && expected?.startsWith) return row[key].startsWith(expected.startsWith)
    return row[key] === expected
  })
  const key = (row: any) => `${row.userId}/${row.operation}/${row.requestId}`
  const read = (where: any) => [...receipts.values()].find(row => matches(row, where))
  const prisma: any = {
    $queryRaw: async () => [],
    photoStudyReceipt: {
      findUnique: async ({ where }: any) => clone(read(where) || null),
      findFirst: async ({ where }: any) => clone(read(where) || null),
      findMany: async ({ where }: any = {}) => clone([...receipts.values()].filter(row => matches(row, where))),
      create: async ({ data }: any) => { const row = clone({ id: `r${++id}`, ...data }); receipts.set(key(row), row); return clone(row) },
      update: async ({ where, data }: any) => { const row = read(where); assert.ok(row, 'existing receipt'); Object.assign(row, clone(data)); return clone(row) },
      upsert: async ({ where, create, update }: any) => read(where) ? prisma.photoStudyReceipt.update({ where, data: update }) : prisma.photoStudyReceipt.create({ data: create }),
      delete: async ({ where }: any) => { const row = read(where); if (row) receipts.delete(key(row)); return clone(row) },
    },
    photoStudyCandidate: {
      findFirst: async ({ where }: any) => matches(candidate, where) ? clone(candidate) : null,
      findMany: async ({ where }: any) => matches(candidate, where) ? [clone(candidate)] : [],
    },
    $transaction: (action: (tx: any) => any) => {
      const result = queue.then(() => transaction.run(true, async () => {
        const before = clone([...receipts.entries()])
        try { return await action(prisma) }
        catch (error) { receipts.clear(); for (const [key, value] of before) receipts.set(key, value); throw error }
      }))
      queue = result.then(() => {}, () => {})
      return result
    },
  }
  const ai: any = { reviewPhotoStudySource: async (card: any, _model: any, signal: AbortSignal) => { assert.notEqual(transaction.getStore(), true, 'provider executes outside transaction'); calls++; return response(signal, card) } }
  const owner = new PhotoReferenceService(prisma, ai)
  const task = () => [...receipts.values()].find(row => row.operation === 'candidate:reference:candidate')?.result
  const budget = () => [...receipts.values()].find(row => row.operation === 'batch:model:batch')?.result
  const stage = () => owner.withBudget(7, 'batch', 2, (_signal, lease) => prisma.$transaction((tx: any) => owner.createPending(tx, { userId: 7, batchId: 'batch', candidateId: 'candidate', source: clone(source), regions }, lease)))
  return { prisma, ai, owner, receipts, candidate, task, budget, stage, calls: () => calls }
}

test('source commits and returns while reference owns original budget; next source waits and revisions remain untouched', async () => {
  const calculation = deferred<typeof reference>()
  const f = fixture(async () => calculation.promise)
  await f.stage()
  assert.equal(f.calls(), 0)
  assert.equal(f.task().status, 'pending')
  assert.equal(f.budget().token, f.task().budget.token)
  const deadline = f.task().budget.deadlineAt
  await f.owner.recover(); await until(() => f.calls() === 1)
  let nextSourceStarted = false
  const next = f.owner.withBudget(7, 'batch', 2, async () => { nextSourceStarted = true })
  await tick()
  assert.equal(nextSourceStarted, false)
  f.candidate.card.userAnswer = '新作答'
  f.candidate.card.subject = '物理'
  calculation.resolve(reference)
  const binding = await f.owner.waitForReference(7, 'candidate')
  assert.ok(binding)
  assert.deepEqual(await f.prisma.$transaction((tx: any) => f.owner.requireReady(tx, f.candidate, binding)), reference)
  await next
  assert.equal(f.calls(), 1)
  assert.equal(f.task().budget.deadlineAt, deadline)
  assert.equal(f.candidate.revision, 2)
  assert.equal(f.candidate.batch.revision, 3)
  assert.equal(f.candidate.card.userAnswer, '新作答')
  assert.equal(f.candidate.card.diagramDescription, source.rawCard.diagramDescription)
  assert.deepEqual(f.candidate.verification, { complete: true })
  assert.equal(f.budget().startedAt, f.task().budget.startedAt)
  await f.owner.onModuleDestroy()
})

test('concurrent source HTTP requests reject before a reference is committed', async () => {
  const f = fixture(), hold = deferred<void>()
  const first = f.owner.withBudget(7, 'batch', 2, async () => hold.promise)
  await until(() => !!f.budget()?.token)
  await assert.rejects(f.owner.withBudget(7, 'batch', 2, async () => {}), /本批次正在识别/)
  hold.resolve(); await first
  assert.equal(f.budget().token, undefined)
})

test('two recovery owners submit once; an expired old lease cannot overwrite its replacement', async () => {
  const old = deferred<typeof reference>(), fresh = deferred<typeof reference>()
  let count = 0
  const f = fixture(async () => ++count === 1 ? old.promise : fresh.promise)
  const second = new PhotoReferenceService(f.prisma, f.ai)
  await f.stage()
  await Promise.all([f.owner.recover(), second.recover()]); await until(() => count === 1)
  assert.equal(f.task().attempt, 1)
  const firstLease = f.task().leaseToken
  f.task().leaseUntil = Date.now() - 1
  await second.recover(); await until(() => count === 2)
  assert.notEqual(f.task().leaseToken, firstLease)
  fresh.resolve(reference)
  await second.waitForReference(7, 'candidate')
  old.resolve({ correctAnswer: '旧错误答案', analysis: '旧结果' })
  await f.owner.onModuleDestroy(); await second.onModuleDestroy()
  assert.deepEqual(f.task().reference, reference)
  assert.equal(f.task().attempt, 2)
})

test('shutdown aborts provider and leaves the same pending source and deadline for restart', async () => {
  let firstSignal!: AbortSignal
  const f = fixture(async signal => { firstSignal = signal; return new Promise(() => {}) })
  await f.stage(); const deadline = f.task().budget.deadlineAt, epoch = f.task().sourceEpoch
  await f.owner.recover(); await until(() => f.calls() === 1)
  await f.owner.onModuleDestroy()
  assert.equal(firstSignal.aborted, true)
  assert.equal(f.task().status, 'pending')
  const restarted = new PhotoReferenceService(f.prisma, { reviewPhotoStudySource: async () => reference } as any)
  await restarted.recover()
  await restarted.waitForReference(7, 'candidate')
  assert.equal(f.task().sourceEpoch, epoch)
  assert.equal(f.task().budget.deadlineAt, deadline)
  assert.equal(f.task().attempt, 2)
  await restarted.onModuleDestroy()
})

test('cancel rolled back with an edit leaves valid work alive; committed cancellation rejects its late result', async () => {
  const calculation = deferred<typeof reference>()
  let signal!: AbortSignal
  const f = fixture(async current => { signal = current; return calculation.promise })
  await f.stage(); await f.owner.recover(); await until(() => f.calls() === 1)
  await assert.rejects(f.prisma.$transaction(async (tx: any) => { await f.owner.cancel(tx, ['candidate']); throw new Error('revision conflict') }), /revision conflict/)
  assert.equal(f.task().status, 'running')
  assert.equal(signal.aborted, false)
  await f.prisma.$transaction((tx: any) => f.owner.cancel(tx, ['candidate']))
  calculation.resolve(reference)
  await until(() => f.task().budgetReleased === true)
  assert.equal(f.task().status, 'cancelled')
  assert.equal(f.task().reference, undefined)
  await assert.rejects(f.owner.waitForReference(7, 'candidate'), /来源或内容已更新/)
  await assert.rejects(f.prisma.$transaction((tx: any) => f.owner.requireReady(tx, f.candidate)), /来源或内容已更新/)
  await f.owner.onModuleDestroy()
})

test('recovery beyond the original deadline performs no request and keeps ten-minute admission start', async () => {
  const f = fixture()
  await f.stage()
  const originalStart = f.budget().startedAt
  f.task().budget.deadlineAt = Date.now() - 1
  await f.owner.recover()
  await until(() => f.task().status === 'failed' && f.task().budgetReleased)
  assert.equal(f.calls(), 0)
  assert.match(f.task().error, /45秒/)
  assert.equal(f.budget().startedAt, originalStart)
  f.budget().startedAt = Date.now() - 600_001
  await assert.rejects(f.owner.withBudget(7, 'batch', 2, async () => {}), /10分钟/)
  await f.owner.onModuleDestroy()
})

test('unsolvable is a reference failure and leaves complete source evidence unchanged', async () => {
  const f = fixture(async () => { throw new WrongQuestionAnalysisUnavailableError('题面仍缺必要条件，请补拍或补录') })
  await f.stage(); await f.owner.recover()
  await until(() => f.task().status === 'unsolvable')
  assert.equal(f.candidate.rawCard.recognitionEvidence.complete, true)
  assert.deepEqual(f.candidate.rawCard.recognitionEvidence.missing, [])
  await assert.rejects(f.owner.waitForReference(7, 'candidate'), /无法确定/)
  await f.owner.onModuleDestroy()
})

test('source changes or changed protocol reject binding; learner answer and selection do not', async () => {
  const f = fixture()
  await f.stage(); await f.owner.recover()
  const binding = await f.owner.waitForReference(7, 'candidate')
  assert.ok(binding)
  f.candidate.selected = false
  f.candidate.card.userAnswer = '新作答'
  assert.equal((await f.owner.readCurrent(7, 'candidate'))?.status, 'ready')
  f.candidate.card.title = '另一道题'
  assert.equal((await f.owner.readCurrent(7, 'candidate'))?.status, 'cancelled')
  await assert.rejects(f.prisma.$transaction((tx: any) => f.owner.requireReady(tx, f.candidate, binding)), /来源或内容已更新/)
  await f.owner.onModuleDestroy()
  const changed = fixture()
  await changed.stage(); changed.task().fingerprint = 'changed-protocol'
  await changed.owner.recover(); await until(() => changed.task().status === 'failed')
  assert.equal(changed.calls(), 0)
  assert.match(changed.task().error, /协议已变化/)
  await changed.owner.onModuleDestroy()
})

test('incomplete source cannot stage and stale terminal cleanup cannot release a successor budget', async () => {
  const f = fixture()
  const invalid = clone(source); invalid.rawCard.recognitionEvidence!.complete = false
  const budget: PhotoReferenceBudget = { startedAt: Date.now(), deadlineAt: Date.now() + 45_000, token: 'test' }
  await assert.rejects(f.owner.createPending(f.prisma, { userId: 7, batchId: 'batch', candidateId: 'candidate', source: invalid, regions }, budget), /完整题面/)
  assert.equal(f.task(), undefined)
  await f.stage(); await f.prisma.$transaction((tx: any) => f.owner.cancel(tx, ['candidate']))
  f.budget().token = 'successor-token'
  await f.owner.recover()
  assert.equal(f.budget().token, 'successor-token')
  assert.equal(f.task().budgetReleased, true)
  await f.owner.onModuleDestroy()
})

test('synchronous replacement retires only cancelled tasks with fully saved new card and released budget', async () => {
  const f = fixture()
  await f.stage()
  await assert.rejects(f.owner.retireCancelled(f.prisma, 7, 'candidate'), /尚未取消/)
  await f.prisma.$transaction((tx: any) => f.owner.cancel(tx, ['candidate']))
  f.candidate.status = 'ready'; Object.assign(f.candidate.card, reference)
  await assert.rejects(f.owner.retireCancelled(f.prisma, 7, 'candidate'), /预算尚未释放/)
  await f.owner.recover()
  await f.prisma.$transaction((tx: any) => f.owner.retireCancelled(tx, 7, 'candidate'))
  assert.equal(await f.owner.waitForReference(7, 'candidate'), undefined)
  assert.equal(await f.owner.requireReady(f.prisma, f.candidate), undefined)
  await f.owner.onModuleDestroy()
})


test('persisted JSON object key order does not change the reference fingerprint', async () => {
  const f = fixture()
  await f.stage()
  f.task().source.model = Object.fromEntries(Object.entries(f.task().source.model).reverse())
  await f.owner.recover()
  await f.owner.waitForReference(7, 'candidate')
  assert.equal(f.calls(), 1)
  assert.deepEqual(f.task().reference, reference)
  await f.owner.onModuleDestroy()
})

test('mixed or empty-body choice sources cannot stage, resume or expose a historical ready reference', async () => {
  const invalidOptions = [['A', 'B', 'C', 'A', 'B', 'C'], ['A', 'B', ' a '], 'ABCDEFGHI'.split('')].map(labels => labels.map(label => ({ label, content: `Choice ${label}` })))
  invalidOptions.push([{ label: 'A', content: 'one' }, { label: 'B', content: '' }, { label: 'C', content: 'three' }])
  for (const options of invalidOptions) {
    const f = fixture()
    const budget: PhotoReferenceBudget = { startedAt: Date.now(), deadlineAt: Date.now() + 45_000, token: 'test' }
    for (const key of ['rawCard', 'displayCard'] as const) {
      const invalid = clone(source)
      invalid[key].options = options
      await assert.rejects(f.owner.createPending(f.prisma, { userId: 7, batchId: 'batch', candidateId: 'candidate', source: invalid, regions }, budget), /选项/)
      assert.equal(f.task(), undefined)
    }
    await f.stage()
    for (const card of [f.candidate.card, f.task().source.rawCard, f.task().source.displayCard]) {
      card.type = 'single_choice'; card.options = clone(options)
    }
    // Matching historical source and candidate must fail on options, not a stale-source mismatch.
    f.task().status = 'ready'; f.task().reference = reference
    const current = await f.owner.readCurrent(7, 'candidate')
    assert.equal(current?.status, 'failed')
    assert.equal(current?.reference, undefined)
    assert.match(current!.error!, /选项/)
    await assert.rejects(f.owner.waitForReference(7, 'candidate'), /选项/)
    await assert.rejects(f.owner.requireReady(f.prisma, f.candidate), /选项/)
    f.task().status = 'pending'; delete f.task().reference
    await f.owner.recover()
    await until(() => f.task().status === 'failed' && f.task().budgetReleased)
    assert.match(f.task().error, /选项/)
    assert.equal(f.calls(), 0)
    await f.owner.onModuleDestroy()
  }
})

test('clearing a candidate card invalidates its old reference without classifying it as damaged options', async () => {
  for (const cleared of [null, undefined]) {
    const f = fixture()
    await f.stage()
    f.candidate.card = cleared
    f.task().status = 'ready'; f.task().reference = reference
    const current = await f.owner.readCurrent(7, 'candidate')
    assert.equal(current?.status, 'cancelled')
    assert.equal(current?.reference, undefined)
    assert.match(current!.error!, /来源或内容已更新/)
    await assert.rejects(f.owner.waitForReference(7, 'candidate'), /来源或内容已更新/)
    await assert.rejects(f.owner.requireReady(f.prisma, f.candidate), /来源或内容已更新/)
    f.task().status = 'pending'; delete f.task().reference
    await f.owner.recover()
    await until(() => f.task().status === 'cancelled' && f.task().budgetReleased)
    assert.match(f.task().error, /来源或内容已更新/)
    assert.equal(f.calls(), 0)
    await f.owner.onModuleDestroy()
  }
})

test('expired batch admits only bounded selected-region work and shares the original lock', async () => {
  const f = fixture()
  const startedAt = Date.now() - 600_001
  await f.prisma.photoStudyReceipt.create({ data: { userId: 7, operation: 'batch:model:batch', requestId: 'budget', result: { startedAt } } })
  const never = async () => { assert.fail('blocked requests must not run model work') }
  await assert.rejects(f.owner.withBudget(7, 'batch', 2, never), /10分钟预算/)
  const hold = deferred<void>()
  let attempts = 0
  const first = f.owner.withBudget(7, 'batch', 2, async (_signal, budget) => {
    assert.ok(budget && budget.deadlineAt > Date.now() && budget.deadlineAt <= Date.now() + 45_000)
    attempts++
    return hold.promise
  }, 'selected-region')
  await until(() => attempts === 1)
  try {
    await assert.rejects(f.owner.withBudget(7, 'batch', 2, never, 'selected-region'), /本批次正在识别/)
  } finally { hold.resolve(); await first }
  await assert.rejects(f.owner.withBudget(7, 'batch', 2, never), /10分钟预算/)
  for (let i = 1; i < 13; i++) {
    await f.owner.withBudget(7, 'batch', 2, async () => { attempts++ }, 'selected-region')
  }
  assert.deepEqual(f.budget(), { startedAt, recoveryAttempts: 13 })
  await assert.rejects(f.owner.withBudget(7, 'batch', 2, never, 'selected-region'), /补扫次数已用完/)
  assert.equal(attempts, 13)
})
