import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { Prisma, PrismaClient } from '@prisma/client'
import { defer, lastValueFrom } from 'rxjs'
import { PhotoTimingInterceptor } from '../src/student/photo-study/photo-timing'
import sharp = require('sharp')
import Ajv from 'ajv'
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionNotebookOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { ChatCompletionError, type ChatCompletionPort, type ChatCompletionRequest } from '../src/learning-core/ports/chat-completion.port'
import type { PhotoImageLayout } from '../src/ocr/photo-image-layout'
import type { OcrService } from '../src/ocr/ocr.service'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoReferenceService } from '../src/student/photo-study/photo-reference.service'
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import { PhotoPageAgentService } from '../src/student/photo-study/photo-page-agent.service'
import { PrismaQuestionCoachingStore } from '../src/student/question-coaching/prisma-question-coaching.store'
import { PHOTO_AGENT_VIEW_SCHEMA, type PhotoReviewCommand } from '../src/student/photo-study/photo-agent-contract'
import type { BatchView } from '../src/student/photo-study/photo-study.types'

const url = process.env.PHOTO_STUDY_TEST_DATABASE_URL
const validAgentView = new Ajv({ strict: false }).compile(PHOTO_AGENT_VIEW_SCHEMA)
function assertSerializedView(batch: BatchView) {
  const view = JSON.parse(JSON.stringify(batch))
  assert.equal(validAgentView(view), true, JSON.stringify(validAgentView.errors))
  assert.ok(view.pages.every((page: any) => Object.prototype.hasOwnProperty.call(page, 'agent')))
  assert.ok(view.candidates.every((candidate: any) => Object.prototype.hasOwnProperty.call(candidate, 'source') && Object.prototype.hasOwnProperty.call(candidate, 'review')))
  return view
}
function deferred() { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done }); return { promise, resolve } }
async function eventually(check: () => Promise<boolean>) {
  const deadline = Date.now() + 4000
  while (Date.now() < deadline) { if (await check()) return; await new Promise(resolve => setTimeout(resolve, 10)) }
  assert.fail('expected business state was not persisted')
}
function question(key: string, verdict: 'wrong' | 'correct' | 'pending' = 'wrong', answer = '3') {
  return { questionKey: key, questionNo: key.slice(1), card: { title: '计算 1+1', type: 'short_answer', subject: '数学', options: [], userAnswer: answer }, assessment: { verdict, correctAnswer: '2', analysis: '1 加 1 得 2。' }, answerStatus: answer ? 'readable' : 'blank', complete: true, missing: [] }
}

type PrintedStem = { questionKey: string; questionNo: string; title: string; options?: Array<{ label: string; content: string }> }
const printedCalculation = ['1. 计算 1+1', '2. 计算 1+1', '3. 计算 1+1', '4. 计算 1+1']

/** Real business services and PostgreSQL, with controlled model and printed-source evidence. */
async function fixture(printedLines?: string[] | Promise<string[]>) {
  assert.equal(new URL(url!).hostname, '127.0.0.1')
  assert.equal(new URL(url!).pathname, '/photo_study_test')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const user = await prisma.user.create({ data: { username: `page-agent-${randomUUID()}`, password: 'synthetic', name: 'page-agent' } })
  const other = await prisma.user.create({ data: { username: `page-foreign-${randomUUID()}`, password: 'synthetic', name: 'foreign' } })
  const model = await prisma.aiModel.create({ data: { name: `page-model-${randomUUID()}`, provider: 'synthetic', modelCode: 'synthetic-model', encryptedApiKey: 'synthetic-unused', maxTokensLimit: 8192 } })
  let payload: unknown = { questions: [question('q1')] }, toolName = 'propose_page_questions', hold: Promise<void> | undefined, holdAfterQuestion: Promise<void> | undefined, active = true
  let heldQuestionCount = 1, firstQuestionSent: (() => void) | undefined
  const calls: ChatCompletionRequest[] = []
  let printedStems: PrintedStem[] | undefined
  const port: ChatCompletionPort = {
    complete: async request => {
      assert.ok(printedStems, 'no independent transcription was configured for this fixture')
      assert.equal(request.modelAlias, 'synthetic-photo')
      assert.equal(request.expectedRouteRevision, 'synthetic-route')
      assert.equal(request.tools?.[0]?.function.name, 'confirm_page_question_stems')
      const content = request.messages.at(-1)?.content
      assert.ok(Array.isArray(content) && content[0]?.type === 'text' && content[1]?.type === 'image_url')
      const requested: { questions: Array<Pick<PrintedStem, 'questionKey' | 'questionNo'>> } = JSON.parse(content[0].text)
      const results = printedStems.filter(stem => requested.questions.some(item => item.questionKey === stem.questionKey && item.questionNo === stem.questionNo))
        .map((stem, index) => ({ options: [], ...stem, rect: { x: 100, y: 100 + index * 60, width: 600, height: 45 } }))
      return { content: '', model: 'synthetic-model', routeRevision: 'synthetic-route', finishReason: 'tool_calls',
        toolCalls: [{ id: 'source-proof', type: 'function', function: { name: 'confirm_page_question_stems', arguments: JSON.stringify({ results }) } }] }
    },
    async *stream(request) {
      calls.push(request)
      assert.equal(request.modelAlias, 'synthetic-photo'); assert.equal(request.expectedRouteRevision, 'synthetic-route')
      assert.ok(request.tools?.some(tool => tool.function.name === 'propose_page_questions'))
      assert.ok(request.messages.some(message => Array.isArray(message.content) && message.content.some(part => part.type === 'image_url')))
      const response = structuredClone(payload), name = toolName, wait = hold
      if (wait) await wait
      yield { content: '', model: 'synthetic-model', routeRevision: 'synthetic-route' }
      if (name === 'text') yield { content: '普通文字不是完成的题卡。', finishReason: 'stop' }
      else {
        const args = JSON.stringify(response)
        const firstQuestions = (response as { questions?: unknown[] } | null)?.questions?.slice(0, heldQuestionCount)
        const split = holdAfterQuestion && firstQuestions?.length === heldQuestionCount
          ? JSON.stringify({ questions: firstQuestions }).length - 2 : -1
        if (split > 0) {
          yield { content: '', toolCallDeltas: [{ index: 0, id: `call-${calls.length}`, type: 'function' as const, function: { name, arguments: args.slice(0, split) } }] }
          firstQuestionSent?.()
          await holdAfterQuestion
          yield { content: '', toolCallDeltas: [{ index: 0, function: { arguments: args.slice(split) } }], finishReason: 'tool_calls' }
        } else yield { content: '', toolCallDeltas: [{ index: 0, id: `call-${calls.length}`, type: 'function' as const, function: { name, arguments: args } }], finishReason: 'tool_calls' }
      }
    },
  }
  const verificationCalls: Array<Array<{ questionKey: string }>> = []
  let verified = new Map<string, { correctAnswer: string; analysis: string }>()
  const ai = { verifyDesktopPhotoReferences: async (items: Array<{ questionKey: string }>) => {
    verificationCalls.push(items)
    const requested = new Set(items.map(item => item.questionKey))
    return new Map([...verified].filter(([key]) => requested.has(key)))
  }, preparePhotoPageAgent: async (signal?: AbortSignal) => {
    signal?.throwIfAborted()
    if (!active) throw new Error('synthetic capability revoked')
    return { port, modelAlias: 'synthetic-photo', routeRevision: 'synthetic-route', actualModel: 'synthetic-model', binding: { modelId: model.id, syntheticProof: 'private-not-for-browser' }, assertActive: async (signal: AbortSignal) => { signal.throwIfAborted(); if (!active) throw new Error('synthetic capability revoked') } }
  } } as any
  const owner = createPrismaPhotoCollectionOwner(prisma)
  const notebooks = new StudentNotebooksService(prisma, createPrismaWrongQuestionNotebookOwner(prisma))
  const refs = new PhotoReferenceService(prisma, ai)
  const photos = new PhotoStudyService(prisma, notebooks, owner, undefined, refs)
  const ocr = printedLines ? {
    recognizeImageLayout: async (): Promise<PhotoImageLayout> => ({
      version: 1, coordinateSpace: 'normalized_1000',
      lines: (await printedLines).map((text, index) => ({ id: index + 1, text, confidence: 0.99, rect: { x: 100, y: 50 + index * 25, width: 800, height: 18 } })),
    }),
    recognizeAngleChoiceLayouts: async () => [],
  } : undefined
  if (ocr) ai.locateUploadedQuestionImage = async () => []
  const agent = new PhotoPageAgentService(prisma, ai, photos, refs, ocr as OcrService | undefined)
  const collection = new PhotoCollectionService(prisma, ai, owner, refs)
  const image = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#fff' } }).png().toBuffer()
  async function stage(userId = user.id, incremental = false, mode: 'collect' | 'teacher' = 'collect') {
    let batch = await photos.createBatch(userId, mode, randomUUID(), null, 'batch', incremental)
    batch = await photos.savePage(userId, batch.id, { mimetype: 'image/png', buffer: image } as Express.Multer.File, randomUUID())
    return photos.acquisition(userId, batch.id, 'end', batch.revision, randomUUID())
  }
  const transcribe = (batch: BatchView, requestId = randomUUID()) => agent.transcribe(user.id, batch.pages[0].id, { expectedBatchRevision: batch.revision, requestId })
  const reviewCommand = (batch: BatchView, index: number, decision: PhotoReviewCommand['decision']): PhotoReviewCommand => ({ expectedRevision: batch.candidates[index].revision, expectedBatchRevision: batch.revision, requestId: randomUUID(), card: batch.candidates[index].card!, assessment: { ...batch.candidates[index].review!.current, ...(decision === 'correct' ? { verdict: 'correct' as const } : {}) }, decision })
  const collectCommand = (batch: BatchView, index = 0) => ({ expectedBatchRevision: batch.revision, targetNotebookId: batch.targetNotebookId, candidates: [{ id: batch.candidates[index].id, expectedRevision: batch.candidates[index].revision }] })
  return { prisma, user, other, photos, agent, refs, collection, image, calls, ai, owner, notebooks, stage, transcribe, reviewCommand, collectCommand, verificationCalls,
    setVerified(value: typeof verified) { verified = value },
    setPrintedStems(value: PrintedStem[]) { printedStems = value },
    setResponse(value: unknown, name = 'propose_page_questions') { payload = value; toolName = name }, setHold(value?: Promise<void>) { hold = value }, setHoldAfterQuestion(value?: Promise<void>, sent?: () => void, count = 1) { holdAfterQuestion = value; firstQuestionSent = sent; heldQuestionCount = count }, revoke() { active = false },
    async close() { await refs.onModuleDestroy(); await prisma.aiModel.delete({ where: { id: model.id } }); await prisma.$disconnect() },
  }
}

test('separate acquisition streams previews before atomic persistence', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture(), gate = deferred()
  try {
    let batch = await f.photos.createBatch(f.user.id, 'collect', randomUUID(), null, 'batch')
    batch = await f.photos.savePage(f.user.id, batch.id, { mimetype: 'image/png', buffer: f.image } as Express.Multer.File, randomUUID())
    const pageId = batch.pages[0].id, before = await f.photos.readBatch(f.user.id, batch.id)
    await assert.rejects(f.agent.transcribeStream(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, true, () => {}), /组合采集已停用/)
    assert.deepEqual(await f.photos.readBatch(f.user.id, batch.id), before)
    batch = await f.photos.acquisition(f.user.id, batch.id, 'end', batch.revision, randomUUID())
    const command = { expectedBatchRevision: batch.revision, requestId: randomUUID() }, previews: string[] = []
    await assert.rejects(f.agent.transcribeStream(f.other.id, pageId, command, false, () => {}), /图片不存在/)
    f.setHoldAfterQuestion(gate.promise)
    const pending = f.agent.transcribeStream(f.user.id, pageId, command, false, content => previews.push(content))
    await eventually(async () => previews.some(content => content.includes('计算 1+1')))
    const running = await f.photos.readBatch(f.user.id, batch.id)
    assert.equal(running.pages[0].agent?.status, 'running'); assert.equal(running.candidates.length, 0)
    gate.resolve()
    const ready = await pending
    assert.equal(ready.pages[0].agent?.status, 'ready'); assert.equal(ready.candidates.length, 1)
    const replay = await f.agent.transcribeStream(f.user.id, pageId, command, false, () => {})
    assert.equal(replay.revision, ready.revision); assert.equal(replay.candidates[0].id, ready.candidates[0].id)
    assert.equal(f.calls.length, 1, 'retry does not call the model again')
    const prompt = f.calls[0].messages.find(message => message.role === 'system')?.content
    assert.ok(typeof prompt === 'string')
    assert.match(prompt, /第 1 题必须最先完整闭合.*assessment:\{"verdict":"pending".*全部题面都闭合后/s)
  } finally { gate.resolve(); await f.close() }
})

test('desktop page startup recovers a confirmed transient failure only before the model starts', { skip: !url, timeout: 25_000 }, async t => {
  const f = await fixture()
  try {
    const original = f.ai.preparePhotoPageAgent
    f.setResponse({ questions: [{ ...question('q1', 'pending', ''), printedStemVisible: true }] })
    const unavailable = (code: string) => new Prisma.PrismaClientKnownRequestError('private database detail', { code, clientVersion: Prisma.prismaVersion.client })
    for (const scenario of [
      'prepare', 'pool', 'check', 'rollback', 'uncertain write', 'lost acknowledgement', 'credentials',
      'persistent read', 'shared limit', 'check after output', 'prior attempt', 'cancel while preparing',
    ]) await t.test(scenario, async () => {
      let batch = await f.stage(f.user.id, true, 'teacher')
      const pageId = batch.pages[0].id
      if (scenario === 'prior attempt') {
        f.ai.preparePhotoPageAgent = async () => { throw new Error('previous attempt') }
        batch = await f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
        assert.equal(batch.pages[0].agent?.status, 'failed')
      }
      const cmd = { requestId: randomUUID(), expectedBatchRevision: batch.revision }
      let prepares = 0, checks = 0, calls = 0, bind = false, transactions = 0
      const database = new Proxy(f.prisma, {
        get(target, key) {
          if (key !== '$transaction') return Reflect.get(target, key)
          return async (work: (tx: Prisma.TransactionClient) => Promise<unknown>) => {
            if (!bind) return target.$transaction(work)
            transactions++
            if (transactions === 1 && scenario === 'rollback') throw unavailable('P2034')
            if (transactions === 1 && scenario === 'uncertain write') { bind = false; throw unavailable('P2028') }
            const result = await target.$transaction(work)
            bind = false
            if (transactions === 1 && scenario === 'lost acknowledgement') throw unavailable('P1017')
            return result
          }
        },
      })
      const agent = new PhotoPageAgentService(database, f.ai, f.photos, f.refs)
      f.ai.preparePhotoPageAgent = async (signal: AbortSignal) => {
        prepares++
        if (scenario === 'credentials') throw unavailable('P1000')
        if (scenario === 'persistent read') throw unavailable('P1017')
        if (prepares === 1) {
          if (scenario === 'cancel while preparing') await agent.cancel(f.user.id, pageId, cmd)
          if (scenario === 'pool') throw unavailable('P2024')
          if (['prepare', 'shared limit', 'prior attempt', 'cancel while preparing'].includes(scenario)) throw unavailable('P1017')
        }
        const prepared = await original(signal)
        bind = true
        return { ...prepared,
          assertActive: async (active: AbortSignal) => {
            await prepared.assertActive(active)
            checks++
            if (checks === 1 && scenario === 'check' || scenario === 'check after output' && calls > 0) throw unavailable('P1017')
          },
          port: { ...prepared.port, async *stream(request: ChatCompletionRequest) {
            calls++
            if (scenario === 'shared limit') throw new ChatCompletionError('upstream_unavailable', 'private endpoint')
            yield* prepared.port.stream(request)
          } },
        }
      }
      const submit = () => agent.transcribeIncremental(f.user.id, pageId, cmd, () => {})
      const result = await submit()
      const ready = ['prepare', 'pool', 'check', 'rollback'].includes(scenario)
      const sent = ready || scenario === 'shared limit' || scenario === 'check after output'
      assert.equal(result.pages[0].agent?.status, ready ? 'ready' : scenario === 'cancel while preparing' ? 'cancelled' : 'failed')
      assert.doesNotMatch(result.pages[0].agent?.message || '', /private|P\d{4}/)
      assert.equal(result.candidates.length, ready ? 1 : 0)
      assert.equal(calls, sent ? 1 : 0)
      assert.equal(prepares, ['prepare', 'pool', 'persistent read', 'shared limit'].includes(scenario) ? 2 : 1)
      if (scenario === 'check after output') assert.equal(checks, 2)
      if (['rollback', 'uncertain write', 'lost acknowledgement'].includes(scenario)) assert.equal(transactions, scenario === 'rollback' ? 2 : 1)
      const before = { prepares, checks, calls, transactions }
      const replay = await submit()
      assert.deepEqual(replay.candidates, result.candidates)
      assert.equal(replay.pages[0].agent?.status, result.pages[0].agent?.status)
      assert.deepEqual({ prepares, checks, calls, transactions }, before)
    })
  } finally { await f.close() }
})

test('desktop first-page recovery keeps the original receipt, model and page budget', { skip: !url, timeout: 25_000 }, async t => {
  const f = await fixture(printedCalculation)
  try {
    const original = f.ai.preparePhotoPageAgent
    const item = { ...question('q1', 'pending', ''), printedStemVisible: true }
    f.setResponse({ questions: [item] })
    for (const scenario of [
      'unavailable', 'start stream failed', '503', 'persistent', 'rate limited', 'unauthorized', 'protocol', 'unclassified',
      'region', 'collection', 'stale page', 'changed model', 'cancel', 'expired', 'after fragment', 'after card', 'invalid after retry',
    ]) await t.test(scenario, async () => {
      const batch = await f.stage(f.user.id, true, scenario === 'collection' ? 'collect' : 'teacher')
      const pageId = batch.pages[0].id
      const cmd = { requestId: randomUUID(), expectedBatchRevision: batch.revision }
      const region = scenario === 'region' ? { x: 0, y: 0, width: 50, height: 40 } : undefined
      let attempts = 0, revoked = false
      const sent: ChatCompletionRequest[] = []
      f.ai.preparePhotoPageAgent = async (signal: AbortSignal) => {
        const prepared = await original(signal)
        const stream = prepared.port.stream
        return { ...prepared,
          assertActive: async (active: AbortSignal) => {
            await prepared.assertActive(active)
            if (revoked) throw new Error('synthetic binding change')
          },
          port: { ...prepared.port, async *stream(request: ChatCompletionRequest) {
            attempts++
            sent.push(structuredClone({ ...request, signal: undefined }))
            if (attempts > 1 && scenario !== 'persistent') {
              if (scenario === 'invalid after retry') f.setResponse({ questions: [{ ...item, invalid: true }] })
              yield* stream(request)
              return
            }
            if (scenario === 'after fragment' || scenario === 'after card') {
              const args = scenario === 'after card' ? '{"questions":[' + JSON.stringify(item) : '{"questions":['
              yield { content: '', model: 'synthetic-model', toolCallDeltas: [
                { index: 0, id: 'partial', type: 'function' as const, function: { name: 'propose_page_questions', arguments: args } },
              ] }
              throw new ChatCompletionError('upstream_stream_failed', 'synthetic stream lost')
            }
            if (scenario === 'cancel') await f.agent.cancel(f.user.id, pageId, cmd)
            if (scenario === 'stale page') await f.prisma.photoStudyBatch.update({ where: { id: batch.id }, data: { revision: { increment: 1 } } })
            if (scenario === 'expired') {
              const page = await f.prisma.photoStudyPage.findUniqueOrThrow({ where: { id: pageId } })
              await f.prisma.photoStudyPage.update({ where: { id: pageId }, data: { agentState: { ...page.agentState as object, deadlineAt: new Date(0).toISOString() } } })
            }
            if (scenario === 'changed model') revoked = true
            if (scenario === 'protocol') throw new ChatCompletionError('invalid_gateway_response', 'invalid response')
            if (scenario === 'unclassified') throw new Error('unknown outcome')
            if (scenario === 'start stream failed') throw new ChatCompletionError('upstream_stream_failed', 'no output')
            if (scenario === 'unavailable') throw new ChatCompletionError('upstream_unavailable', 'no connection')
            throw new ChatCompletionError('upstream_rejected', 'private upstream error', scenario === 'rate limited' ? 429 : scenario === 'unauthorized' ? 401 : 503)
          } },
        }
      }
      const submit = () => f.agent.transcribeIncremental(f.user.id, pageId, cmd, () => {}, region)
      const result = await submit()
      const recovered = ['unavailable', 'start stream failed', '503'].includes(scenario)
      const expectedCalls = scenario === 'invalid after retry' ? 4 : recovered || scenario === 'persistent' ? 2 : 1
      assert.equal(attempts, expectedCalls)
      if (recovered) {
        assert.deepEqual(sent[1], sent[0])
        const prompt = String(sent[0].messages[0].content)
        assert.doesNotMatch(prompt, /全部题面都闭合后/)
        assert.match(prompt, /本题闭合前.*assessment 仅写一次.*verdict、correctAnswer 和 analysis/)
        assert.match(prompt, /填写参考答案，再对照学生原作答判断/)
      }
      const state = result.pages[0].agent!
      assert.equal(state.status, recovered ? 'ready' : scenario === 'cancel' ? 'cancelled' : 'failed')
      assert.doesNotMatch(state.message || '', /private upstream|synthetic/)
      assert.equal(result.candidates.length, recovered || scenario === 'after card' ? 1 : 0)
      assert.equal(state.requestId, cmd.requestId)
      const replay = await submit()
      assert.equal(replay.pages[0].agent?.status, state.status)
      assert.equal(replay.revision, result.revision)
      assert.deepEqual(replay.candidates.map(c => c.id), result.candidates.map(c => c.id))
      assert.equal(attempts, expectedCalls)
    })
  } finally { await f.close() }
})

test('late OCR publishes the first desktop teaching preview without waiting for more model output', { skip: !url, timeout: 20_000 }, async () => {
  const sent = deferred(), layout = deferred(), tail = deferred()
  const f = await fixture(layout.promise.then(() => printedCalculation))
  let running: Promise<BatchView> | undefined
  try {
    const batch = await f.stage(f.user.id, true, 'teacher'), events: string[] = []
    f.setResponse({ questions: [question('q1'), question('q2')] })
    f.setVerified(new Map([['q1', { correctAnswer: '2', analysis: '独立验算得到 2。' }]]))
    f.setHoldAfterQuestion(tail.promise, sent.resolve)
    running = f.agent.transcribeIncremental(f.user.id, batch.pages[0].id,
      { expectedBatchRevision: batch.revision, requestId: randomUUID() }, id => events.push(id))
    await sent.promise
    assert.deepEqual(events, [])
    assert.equal((await f.photos.readBatch(f.user.id, batch.id)).candidates.length, 0)
    layout.resolve()
    await eventually(async () => events.length > 0)
    const partial = await f.photos.readBatch(f.user.id, batch.id)
    assert.equal(partial.pages[0].agent?.status, 'running')
    assert.deepEqual(partial.pages[0].agent?.visibleCandidateIds, events)
    assert.equal(partial.candidates.length, 1)
    const preview = partial.candidates[0]
    assert.deepEqual(events, [preview.id])
    assert.equal(preview.source?.questionNo, '1')
    assert.equal(preview.recognitionEvidence?.complete, false)
    assert.deepEqual(preview.review?.current, { verdict: 'pending', correctAnswer: '', analysis: '' })
    await assert.rejects(f.photos.startTeaching(f.user.id, preview.id, randomUUID(), preview.revision, partial.revision, true), /尚未完整识别/)
    tail.resolve()
    await running
    const saved = await f.photos.readBatch(f.user.id, batch.id)
    assert.equal(saved.pages[0].agent?.status, 'ready')
    assert.deepEqual(saved.candidates.map(item => item.source?.questionNo), ['1', '2'])
    const first = saved.candidates[0]
    assert.equal(first.id, preview.id)
    assert.equal(first.recognitionEvidence?.complete, true)
    assert.equal(first.review?.current.analysis, '独立验算得到 2。')
    assert.equal(first.sessionId, null)
    const learned = await f.photos.startTeaching(f.user.id, first.id, randomUUID(), first.revision, saved.revision, true)
    assert.equal((await f.photos.readBatch(f.user.id, batch.id)).candidates[0].sessionId, learned.sessionId)
  } finally { layout.resolve(); tail.resolve(); await running?.catch(() => {}); await f.close() }
})

test('late OCR cannot publish a queued teaching preview after cancellation', { skip: !url, timeout: 20_000 }, async () => {
  const sent = deferred(), layout = deferred(), tail = deferred()
  const f = await fixture(layout.promise.then(() => printedCalculation))
  let running: Promise<BatchView> | undefined
  try {
    const batch = await f.stage(f.user.id, true, 'teacher'), events: string[] = []
    const pageId = batch.pages[0].id, command = { expectedBatchRevision: batch.revision, requestId: randomUUID() }
    f.setHoldAfterQuestion(tail.promise, sent.resolve)
    running = f.agent.transcribeIncremental(f.user.id, pageId, command, id => events.push(id))
    await sent.promise
    await f.agent.cancel(f.user.id, pageId, command)
    layout.resolve()
    tail.resolve()
    await running
    const saved = await f.photos.readBatch(f.user.id, batch.id)
    assert.equal(saved.pages[0].agent?.status, 'cancelled')
    assert.deepEqual(saved.candidates, [])
    assert.deepEqual(events, [])
  } finally { layout.resolve(); tail.resolve(); await running?.catch(() => {}); await f.close() }
})

test('desktop reference verification overlaps transcription and commits only the final result', { skip: !url, timeout: 20_000 }, async t => {
  const f = await fixture(printedCalculation)
  const verify = f.ai.verifyDesktopPhotoReferences
  try {
    for (const serial of [true, false]) {
      const releaseTail = deferred()
      let tailTimer: ReturnType<typeof setTimeout> | undefined, tailReleasedAt = 0, verifierStartedAt = 0
      let allPending = false
      const batch = await f.stage(f.user.id, true, 'teacher')
      f.setResponse({ questions: [question('q1'), question('q2'), question('q3'), { ...question('q4'), hasVisualMaterial: true }] })
      f.setVerified(new Map(['q1', 'q2', 'q3'].map(key => [key, { correctAnswer: '2', analysis: '1 加 1 等于 2。' }])))
      f.ai.verifyDesktopPhotoReferences = async (items: Array<{ questionKey: string }>) => {
        if (serial) await releaseTail.promise
        verifierStartedAt = performance.now()
        const pending = await f.photos.readBatch(f.user.id, batch.id)
        allPending = pending.pages[0].agent?.status === 'running' && pending.candidates.length >= 3
          && pending.candidates.slice(0, 3).every(candidate => candidate.review?.current.correctAnswer === '')
        await delay(1_500)
        return verify(items)
      }
      f.setHoldAfterQuestion(releaseTail.promise, () => {
        tailTimer = setTimeout(() => { tailReleasedAt = performance.now(); releaseTail.resolve() }, 2_200)
      }, 3)
      try {
        const started = performance.now()
        const result = await f.agent.transcribeIncremental(f.user.id, batch.pages[0].id,
          { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
        t.diagnostic(`controlled recognition tail=2200ms, verification=1500ms, ${serial ? 'serial control' : 'overlap'} wall=${Math.round(performance.now() - started)}ms`)
        assert.ok(verifierStartedAt > started && tailReleasedAt > started)
        assert.equal(verifierStartedAt >= tailReleasedAt, serial, 'the candidate starts verification before the model finishes the page')
        assert.ok(allPending, 'verification is read-only until terminal tool execution')
        assert.deepEqual(f.verificationCalls.splice(0).map(items => items.map(item => item.questionKey)), [['q1', 'q2', 'q3']])
        assert.equal(result.pages[0].agent?.status, 'ready')
        assert.deepEqual(result.candidates.map(item => item.review?.current.correctAnswer), ['2', '2', '2', ''])
        assert.deepEqual((await f.photos.readBatch(f.user.id, batch.id)).candidates, result.candidates)
      } finally { if (tailTimer) clearTimeout(tailTimer); releaseTail.resolve() }
    }
  } finally { await f.close() }
})

test('a repaired desktop proposal discards early verification when the changed stem lacks source proof', { skip: !url, timeout: 20_000 }, async () => {
  const f = await fixture(printedCalculation.slice(0, 3)), releaseTail = deferred()
  try {
    const batch = await f.stage(f.user.id, true, 'teacher')
    const first = [question('q1'), question('q2'), question('q3')]
    const repaired = { ...first[2], card: { ...first[2].card, title: '计算 2+2' } }
    f.setPrintedStems([{ questionKey: 'q3', questionNo: '3', title: '计算 1+1' }])
    const previewIds: string[] = []
    let cancelled = false
    const referenceInputs: string[][] = []
    f.ai.verifyDesktopPhotoReferences = async (items: Array<{ questionKey: string; card: { title: string } }>, _model: number, signal: AbortSignal) => {
      referenceInputs.push(items.map(item => item.card.title))
      if (referenceInputs.length === 1) {
        await new Promise<void>(resolve => signal.addEventListener('abort', () => { cancelled = true; resolve() }, { once: true }))
        return new Map()
      }
      return new Map(items.map(item => [item.questionKey, { correctAnswer: item.questionKey === 'q3' ? '4' : '2', analysis: '独立计算。' }]))
    }
    f.setResponse({ questions: first, invalid: true })
    f.setHoldAfterQuestion(releaseTail.promise, () => {
      f.setResponse({ questions: [first[0], first[1], repaired] })
      f.setHoldAfterQuestion()
      releaseTail.resolve()
    }, 3)
    const result = await f.agent.transcribeIncremental(f.user.id, batch.pages[0].id,
      { expectedBatchRevision: batch.revision, requestId: randomUUID() }, id => previewIds.push(id))
    assert.equal(result.pages[0].agent?.status, 'ready')
    assert.equal(cancelled, true)
    assert.deepEqual(referenceInputs, [['计算 1+1', '计算 1+1', '计算 1+1'], ['计算 1+1', '计算 1+1']])
    assert.equal(previewIds.length, 3)
    const visible = result.pages[0].agent?.visibleCandidateIds
    assert.deepEqual(visible, previewIds.slice(0, 2))
    assert.deepEqual(result.candidates.filter(item => visible?.includes(item.id)).map(item => item.review?.current.correctAnswer), ['2', '2'])
    const oldCard = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: previewIds[2] } })
    assert.equal((oldCard.card as { title: string }).title, '计算 1+1')
    assert.equal((oldCard.review as { current: { correctAnswer: string } }).current.correctAnswer, '')
    assert.equal(oldCard.status, 'needs_review')
  } finally { releaseTail.resolve(); await f.close() }
})

test('combined request rejects incompatible batches without changing acquisition or receipts', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    for (const [mode, style] of [['teacher', 'batch'], ['collect', 'manual_single']] as const) {
      let batch = await f.photos.createBatch(f.user.id, mode, randomUUID(), null, style)
      batch = await f.photos.savePage(f.user.id, batch.id, { mimetype: 'image/png', buffer: f.image } as Express.Multer.File, randomUUID())
      const before = await f.photos.readBatch(f.user.id, batch.id)
      const count = await f.prisma.photoStudyReceipt.count({ where: { userId: f.user.id, operation: `batch:acquisition:${batch.id}` } })
      await assert.rejects(f.agent.transcribeStream(f.user.id, batch.pages[0].id, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, true, () => {}), /组合采集已停用/)
      await assert.rejects(f.agent.cancel(f.user.id, batch.pages[0].id, { expectedBatchRevision: batch.revision, requestId: randomUUID() }), /识别请求已改变/)
      assert.equal(await f.prisma.photoStudyReceipt.count({ where: { userId: f.user.id, operation: `page:transcribe-stop:${batch.pages[0].id}` } }), 0)
      assert.deepEqual(await f.photos.readBatch(f.user.id, batch.id), before)
      assert.equal(await f.prisma.photoStudyReceipt.count({ where: { userId: f.user.id, operation: `batch:acquisition:${batch.id}` } }), count)
    }
    assert.equal(f.calls.length, 0)
  } finally { await f.close() }
})

test('a stop received before registration fences the same transcription request', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    const batch = await f.stage(), pageId = batch.pages[0].id, requestId = randomUUID()
    const command = { expectedBatchRevision: batch.revision, requestId }
    const stopped = await f.agent.cancel(f.user.id, pageId, command)
    assert.equal('transcribeCancelled' in stopped && stopped.transcribeCancelled, true)
    const replay = await f.agent.transcribe(f.user.id, pageId, command)
    assert.equal('transcribeCancelled' in replay && replay.transcribeCancelled, true)
    assert.equal(f.calls.length, 0)
    assert.equal((await f.photos.readBatch(f.user.id, batch.id)).candidates.length, 0)

    const next = await f.stage(), nextPageId = next.pages[0].id
    const nextCommand = { expectedBatchRevision: next.revision, requestId: randomUUID() }
    const reached = deferred(), release = deferred(), withBudget = f.refs.withBudget.bind(f.refs)
    ;(f.refs as any).withBudget = async (...args: any[]) => { reached.resolve(); await release.promise; return (withBudget as any)(...args) }
    const pending = f.agent.transcribe(f.user.id, nextPageId, nextCommand)
    await reached.promise
    await f.agent.cancel(f.user.id, nextPageId, nextCommand)
    release.resolve()
    await pending
    assert.equal(f.calls.length, 0, 'the page lock rechecks a stop that arrived after the initial receipt lookup')
    assert.equal((await f.photos.readBatch(f.user.id, next.id)).candidates.length, 0)
  } finally { await f.close() }
})

test('a late stop cannot overwrite an earlier terminal transcription receipt', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    const batch = await f.stage(), pageId = batch.pages[0].id, firstId = randomUUID()
    f.setResponse({ reason: '题面不清楚' }, 'report_uncertain')
    const first = await f.transcribe(batch, firstId)
    assert.equal(first.pages[0].agent?.status, 'uncertain')
    const second = await f.transcribe(first, randomUUID())
    assert.equal(second.pages[0].agent?.status, 'uncertain')
    const result = await f.agent.cancel(f.user.id, pageId, { expectedBatchRevision: second.revision, requestId: firstId })
    assert.equal('transcribeCancelled' in result && result.transcribeCancelled, false)
    assert.equal('transcribeOutcome' in result && result.transcribeOutcome, 'uncertain')
    assert.equal(await f.prisma.photoStudyReceipt.count({ where: { userId: f.user.id, operation: `page:transcribe-stop:${pageId}`, requestId: firstId } }), 0)
    const replay = await f.transcribe(batch, firstId)
    assert.equal('transcribeCancelled' in replay && replay.transcribeCancelled, false)
    assert.equal('transcribeOutcome' in replay && replay.transcribeOutcome, 'uncertain')
    assert.deepEqual(await f.agent.readTranscriptionOutcome(f.user.id, pageId, firstId), { status: 'uncertain' })
    assert.deepEqual(await f.agent.readTranscriptionOutcome(f.user.id, pageId, randomUUID()), { status: null })
    await assert.rejects(f.agent.readTranscriptionOutcome(f.other.id, pageId, firstId), /图片不存在/)
    assert.equal(f.calls.length, 2)
  } finally { await f.close() }
})

test('stop waiting on the batch lock preserves expiry as failure', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture(), locked = deferred(), release = deferred(), realNow = Date.now
  let holder: Promise<any> | undefined, stopping: Promise<any> | undefined
  try {
    const batch = await f.stage(), pageId = batch.pages[0].id, requestId = randomUUID(), runId = randomUUID()
    const deadline = realNow() + 60_000
    await f.prisma.photoStudyPage.update({ where: { id: pageId }, data: { agentState: { version: 1, runId, requestId, status: 'running', deadlineAt: new Date(deadline).toISOString(), batchRevision: batch.revision, message: null } } })
    await f.prisma.photoStudyReceipt.create({ data: { userId: f.user.id, operation: `page:transcribe:${pageId}`, requestId, fingerprint: 'synthetic', result: { runId, status: 'running' } } })
    holder = f.prisma.$transaction(async tx => { await tx.$queryRaw`SELECT id FROM photo_study_batches WHERE id = ${batch.id}::uuid FOR UPDATE`; locked.resolve(); await release.promise }, { timeout: 15000 })
    await locked.promise
    stopping = f.agent.cancel(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId })
    await eventually(async () => {
      const rows = await f.prisma.$queryRaw<Array<{ count: bigint }>>`SELECT count(*)::bigint AS count FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`
      return rows[0].count > 0n
    })
    Date.now = () => deadline + 1
    assert.equal((await f.agent.readTranscriptionOutcome(f.user.id, pageId, requestId)).status, 'failed')
    release.resolve(); await holder
    const result = await stopping
    assert.equal(result.transcribeOutcome, 'failed')
    assert.equal(result.revision, batch.revision)
    assert.equal((await f.agent.readTranscriptionOutcome(f.user.id, pageId, requestId)).status, 'failed')
  } finally { Date.now = realNow; release.resolve(); await holder?.catch(() => undefined); await stopping?.catch(() => undefined); await f.close() }
})

test('upload receipt identifies the actual deduplicated page across concurrent batch views', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    let batch = await f.photos.createBatch(f.user.id, 'collect', randomUUID(), null, 'batch')
    batch = await f.photos.savePage(f.user.id, batch.id, { mimetype: 'image/png', buffer: f.image } as Express.Multer.File, randomUUID())
    const pageA = batch.uploadedPageId
    const second = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#000' } }).png().toBuffer()
    batch = await f.photos.savePage(f.user.id, batch.id, { mimetype: 'image/png', buffer: second } as Express.Multer.File, randomUUID())
    const pageB = batch.uploadedPageId, retryId = randomUUID()
    assert.ok(pageA && pageB && pageA !== pageB)
    const deduplicated = await f.photos.savePage(f.user.id, batch.id, { mimetype: 'image/png', buffer: f.image } as Express.Multer.File, retryId)
    assert.equal(deduplicated.uploadedPageId, pageA); assert.equal(deduplicated.pages.at(-1)?.id, pageB)
    assert.equal((await f.photos.savePage(f.user.id, batch.id, { mimetype: 'image/png', buffer: f.image } as Express.Multer.File, retryId)).uploadedPageId, pageA)
  } finally { await f.close() }
})

test('whole-page Agent persists all questions atomically, requires review, and retains source through collect and reload', { skip: !url, timeout: 20_000 }, async () => {
  const f = await fixture()
  try {
    f.setResponse({ questions: [question('q1'), question('q2', 'correct', '2'), question('q3', 'wrong', '')] })
    const initial = await f.stage(), requestId = randomUUID()
    const previews: string[] = []
    let batch = await f.agent.transcribe(f.user.id, initial.pages[0].id, { expectedBatchRevision: initial.revision, requestId }, content => { previews.push(content); if (content) throw new Error('synthetic closed viewer') })
    assert.ok(previews.some(content => content.includes('计算 1+1')))
    assert.ok(previews.every(content => !content.includes('1 加 1 得 2。')), 'preview excludes reference reasoning')
    assert.equal(batch.pages[0].agent?.status, 'ready')
    assert.equal(f.calls.length, 1, 'the committed terminal tool does not require a second model turn')
    assert.equal(batch.candidates.length, 3)
    assert.deepEqual(batch.candidates.map(candidate => candidate.selected), [true, false, false])
    assert.deepEqual(batch.candidates.map(candidate => candidate.review?.current.verdict), ['wrong', 'correct', 'pending'])
    assert.equal(batch.candidates[2].review?.model.verdict, 'wrong', 'normalizing blank work must preserve the original model suggestion')
    assert.ok(batch.candidates.every(candidate => candidate.regions.length === 0 && candidate.source?.pageId === initial.pages[0].id && candidate.review?.decision === 'pending'))
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 0)
    const serialized = assertSerializedView(batch)
    assert.deepEqual(Object.keys(serialized.pages[0].agent).sort(), ['deadlineAt', 'message', 'requestId', 'status'])
    assert.ok(!JSON.stringify(serialized).includes('private-not-for-browser'))
    assert.equal((await f.transcribe(initial, requestId)).candidates.length, 3)
    assert.equal(f.calls.length, 1)
    await assert.rejects(f.transcribe(batch), /本页已有题目/)
    await assert.rejects(f.photos.changeIntention(f.user.id, batch.id, 'teacher', batch.revision, randomUUID()), /整页题目/)
    await assert.rejects(f.agent.transcribe(f.other.id, initial.pages[0].id, { expectedBatchRevision: batch.revision, requestId: randomUUID() }), /图片不存在/)
    const premature = await f.collection.collect(f.user.id, batch.id, f.collectCommand(batch), randomUUID())
    assert.match(premature[0].error!, /核对/)
    await assert.rejects(f.photos.complete(f.user.id, batch.id, batch.revision, randomUUID()), /逐题核对/)
    const firstReview = f.reviewCommand(batch, 0, 'collect')
    await assert.rejects(f.photos.reviewWholePageCandidate(f.other.id, batch.candidates[0].id, firstReview), /题目不存在/)
    batch = await f.photos.reviewWholePageCandidate(f.user.id, batch.candidates[0].id, firstReview)
    assert.deepEqual(batch.candidates[0].verification, { complete: true, structureConfirmed: true, missing: [], answerStatus: 'readable', source: 'user' })
    batch = await f.photos.reviewWholePageCandidate(f.user.id, batch.candidates[1].id, f.reviewCommand(batch, 1, 'correct'))
    batch = await f.photos.reviewWholePageCandidate(f.user.id, batch.candidates[2].id, f.reviewCommand(batch, 2, 'excluded'))
    const command = f.collectCommand(batch), collectId = randomUUID()
    const collected = await f.collection.collect(f.user.id, batch.id, command, collectId)
    assert.equal(collected[0].error, null)
    assert.ok(collected[0].wrongQuestionId)
    assert.deepEqual(await f.collection.collect(f.user.id, batch.id, command, collectId), collected)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 1)
    const store = new PrismaQuestionCoachingStore(f.prisma, {} as any)
    const source = await store.readSourceImage(f.user.id, { kind: 'wrong-question', id: collected[0].wrongQuestionId! })
    const pageImage = await f.photos.readPageImage(f.user.id, batch.pages[0].id)
    assert.equal(source.mimeType, pageImage.mimeType); assert.deepEqual(source.data, pageImage.data)
    await assert.rejects(store.readSourceImage(f.other.id, { kind: 'wrong-question', id: collected[0].wrongQuestionId! }))
    const restarted = new PhotoStudyService(f.prisma, f.notebooks, f.owner, undefined, new PhotoReferenceService(f.prisma, f.ai))
    batch = await restarted.readBatch(f.user.id, batch.id)
    assertSerializedView(batch)
    assert.equal(batch.status, 'completed')
    assert.deepEqual(batch.candidates.map(candidate => candidate.review?.decision), ['collect', 'correct', 'excluded'])
    assert.ok(batch.candidates.every(candidate => candidate.source?.kind === 'whole_page'))
  } finally { await f.close() }
})

test('manual corrections invalidate prior assessment; explicitly correct or excluded pages can finish without a wrong question', { skip: !url, timeout: 15_000 }, async () => {
  const f = await fixture()
  try {
    let batch = await f.transcribe(await f.stage())
    const originalModel = structuredClone(batch.candidates[0].review!.model)
    const originalReview = f.reviewCommand(batch, 0, 'collect')
    batch = await f.photos.reviewWholePageCandidate(f.user.id, batch.candidates[0].id, originalReview)
    assert.equal((await f.photos.reviewWholePageCandidate(f.user.id, batch.candidates[0].id, originalReview)).revision, batch.revision)
    batch = await f.photos.saveCandidate(f.user.id, batch.id, batch.candidates[0].id, batch.candidates[0].revision, { card: { ...batch.candidates[0].card!, userAnswer: '2' } }, randomUUID())
    assert.equal(batch.candidates[0].selected, false)
    assert.deepEqual(batch.candidates[0].review, { model: originalModel, current: { verdict: 'pending', correctAnswer: '', analysis: '' }, decision: 'pending' })
    assert.equal(batch.candidates[0].verification, null)
    await assert.rejects(f.photos.reviewWholePageCandidate(f.user.id, batch.candidates[0].id, { ...originalReview, requestId: randomUUID() }), /内容已更新/)
    const corrected = f.reviewCommand(batch, 0, 'correct')
    corrected.assessment = { verdict: 'correct', correctAnswer: '2', analysis: '核对原作答为 2。' }
    batch = await f.photos.reviewWholePageCandidate(f.user.id, batch.candidates[0].id, corrected)
    batch = await f.photos.complete(f.user.id, batch.id, batch.revision, randomUUID())
    assert.equal(batch.status, 'completed')
    assert.equal((await f.photos.readBatch(f.user.id, batch.id)).status, 'completed')
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 0)
  } finally { await f.close() }
})

test('whole-page choice review and collection enforce answer labels and single-choice cardinality', { skip: !url, timeout: 20_000 }, async () => {
  const f = await fixture()
  try {
    const questions = ['single_choice', 'multiple_choice', 'single_choice'].map((type, index) => {
      const item = question(`q${index + 1}`)
      return { ...item,
        card: { ...item.card, title: index === 2 ? '核对缓存：计算 1+1' : item.card.title, type, options: [{ label: 'A', content: '2' }, { label: 'B', content: '3' }], userAnswer: 'B' },
        assessment: { ...item.assessment, correctAnswer: type === 'multiple_choice' ? 'AB' : 'A' },
      }
    })
    f.setResponse({ questions })
    let batch = await f.transcribe(await f.stage())
    const originalModel = structuredClone(batch.candidates[0].review!.model)
    for (const [index, invalidAnswers] of [[0, ['Z', 'A,B', 'A,A']], [1, ['Z', 'A,Z', 'A,A']]] as const) {
      for (const correctAnswer of invalidAnswers) {
        const command = f.reviewCommand(batch, index, 'collect')
        command.assessment.correctAnswer = correctAnswer
        await assert.rejects(f.photos.reviewWholePageCandidate(f.user.id, batch.candidates[index].id, command), /参考答案与选项标签或题型不匹配/)
        const current = await f.photos.readBatch(f.user.id, batch.id)
        assert.equal(current.revision, batch.revision)
        assert.equal(current.candidates[index].revision, batch.candidates[index].revision)
        assert.equal(current.candidates[index].review!.decision, 'pending')
      }
    }
    const invalidCorrect = f.reviewCommand(batch, 0, 'correct')
    invalidCorrect.assessment.correctAnswer = 'Z'
    await assert.rejects(f.photos.reviewWholePageCandidate(f.user.id, batch.candidates[0].id, invalidCorrect), /参考答案与选项标签或题型不匹配/)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 0)
    for (let index = 0; index < 3; index++) batch = await f.photos.reviewWholePageCandidate(f.user.id, batch.candidates[index].id, f.reviewCommand(batch, index, 'collect'))
    assert.deepEqual(batch.candidates[0].review!.model, originalModel)

    // Simulate a previously persisted invalid review: reads must defend independently of the review command.
    const candidate = batch.candidates[2], reviewed = structuredClone(candidate.review!)
    for (const correctAnswer of ['Z', 'A,B']) {
      await f.prisma.photoStudyCandidate.update({ where: { id: candidate.id }, data: { review: { ...reviewed, current: { ...reviewed.current, correctAnswer } } } })
      await assert.rejects(f.collection.solve(f.user.id, candidate.id, candidate.revision, randomUUID()), /参考答案与选项标签或题型不匹配/)
      const rejected = await f.collection.collect(f.user.id, batch.id, f.collectCommand(batch, 2), randomUUID())
      assert.equal(rejected[0].wrongQuestionId, null)
      assert.match(rejected[0].error!, /参考答案与选项标签或题型不匹配/)
      assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 0)
      assert.equal((await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })).solution, null)
    }
    await f.prisma.photoStudyCandidate.update({ where: { id: candidate.id }, data: {
      review: reviewed, solution: { candidateId: candidate.id, revision: candidate.revision, answer: 'Z', explanation: 'obsolete cached answer' },
    } })
    const solved = await f.collection.solve(f.user.id, candidate.id, candidate.revision, randomUUID())
    assert.equal(solved.answer, 'A', 'whole-page solve uses the checked assessment, never an obsolete solution')
    assert.equal(f.calls.length, 1, 'choice validation must not ask the model to judge again')
    for (let index = 0; index < 3; index++) {
      const result = await f.collection.collect(f.user.id, batch.id, f.collectCommand(batch, index), randomUUID())
      assert.equal(result[0].error, null)
      const stored = await f.prisma.wrongQuestion.findUniqueOrThrow({ where: { id: result[0].wrongQuestionId! } })
      assert.equal(stored.correctAnswer, index === 1 ? 'AB' : 'A')
      batch = await f.photos.readBatch(f.user.id, batch.id)
    }
    assert.equal(batch.status, 'completed')
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 3)
    assert.equal(f.calls.length, 1)
  } finally { await f.close() }
})

test('exact questions are deduplicated across a learner notebooks without replacing records or losing candidate review', { skip: !url, timeout: 25_000 }, async () => {
  const f = await fixture()
  try {
    const bookA = await f.notebooks.create(f.user.id, { name: '原错题本' }), bookB = await f.notebooks.create(f.user.id, { name: '新错题本' })
    const base = { ...question('q1'), card: { ...question('q1').card, title: '选择算式 $1+1$ 的结果', type: 'single_choice', options: [{ label: 'A', content: '2' }, { label: 'B', content: '3' }], userAnswer: 'B' }, assessment: { verdict: 'wrong', correctAnswer: 'A', analysis: '1 加 1 得 2。' } }
    const prepare = async (item: typeof base, notebookId: number | null, userId = f.user.id) => {
      f.setResponse({ questions: [item] })
      let batch = await f.stage(userId)
      batch = await f.photos.updateTarget(userId, batch.id, notebookId, batch.revision, randomUUID())
      batch = await f.agent.transcribe(userId, batch.pages[0].id, { expectedBatchRevision: batch.revision, requestId: randomUUID() })
      return f.photos.reviewWholePageCandidate(userId, batch.candidates[0].id, f.reviewCommand(batch, 0, 'collect'))
    }
    const first = await prepare(base, bookA.id)
    const accepted = await f.collection.collect(f.user.id, first.id, f.collectCommand(first), randomUUID())
    assert.equal(accepted[0].error, null)
    const original = await f.prisma.wrongQuestion.findUniqueOrThrow({ where: { id: accepted[0].wrongQuestionId! } })
    const changedAnswer = { ...base, card: { ...base.card, userAnswer: 'A' }, assessment: { ...base.assessment, correctAnswer: 'B', analysis: '新的人工核对说明，不改变题目身份。' } }
    let duplicate = await prepare(changedAnswer, bookB.id)
    const beforeCandidate = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: duplicate.candidates[0].id } })
    const rejected = await f.collection.collect(f.user.id, duplicate.id, f.collectCommand(duplicate), randomUUID())
    assert.equal(rejected[0].wrongQuestionId, null); assert.match(rejected[0].error!, /已有相同题目/)
    assert.deepEqual(await f.prisma.wrongQuestion.findUniqueOrThrow({ where: { id: original.id } }), original, 'duplicate cannot overwrite or move the original record')
    assert.deepEqual(await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: beforeCandidate.id } }), beforeCandidate)
    const restored = await f.photos.readBatch(f.user.id, duplicate.id)
    assert.equal(restored.revision, duplicate.revision); assert.equal(restored.status, 'draft'); assert.equal(restored.candidates[0].review!.decision, 'collect')
    await assert.rejects(f.photos.complete(f.user.id, duplicate.id, duplicate.revision, randomUUID()), /逐题核对/)
    duplicate = await f.photos.reviewWholePageCandidate(f.user.id, duplicate.candidates[0].id, f.reviewCommand(duplicate, 0, 'excluded'))
    assert.equal((await f.photos.complete(f.user.id, duplicate.id, duplicate.revision, randomUUID())).status, 'completed')

    const other = await prepare(base, null, f.other.id)
    assert.equal((await f.collection.collect(f.other.id, other.id, f.collectCommand(other), randomUUID()))[0].error, null)
    for (const variant of [
      { ...base, card: { ...base.card, title: '选择算式 $1-1$ 的结果' } },
      { ...base, card: { ...base.card, options: [{ label: 'A', content: '2' }, { label: 'B', content: '-3' }] } },
    ]) {
      const distinct = await prepare(variant, bookB.id)
      assert.equal((await f.collection.collect(f.user.id, distinct.id, f.collectCommand(distinct), randomUUID()))[0].error, null, 'a changed mathematical symbol or option creates a distinct exact identity')
    }
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 3)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.other.id } }), 1)
  } finally { await f.close() }
})

test('human completion of an incomplete model card uses checked evidence for duplicate detection', { skip: !url, timeout: 20_000 }, async () => {
  const f = await fixture()
  try {
    let first = await f.transcribe(await f.stage())
    first = await f.photos.reviewWholePageCandidate(f.user.id, first.candidates[0].id, f.reviewCommand(first, 0, 'collect'))
    const collected = await f.collection.collect(f.user.id, first.id, f.collectCommand(first), randomUUID())
    assert.equal(collected[0].error, null)
    const original = await f.prisma.wrongQuestion.findUniqueOrThrow({ where: { id: collected[0].wrongQuestionId! } })
    const incomplete = { ...question('q1'), complete: false, missing: ['第二个加数无法辨认'], card: { ...question('q1').card, title: '计算 1+□' } }
    f.setResponse({ questions: [incomplete] })
    let duplicate = await f.transcribe(await f.stage())
    const before = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: duplicate.candidates[0].id } })
    assert.equal((before.card as any).recognitionEvidence.complete, false)
    assert.equal(duplicate.candidates[0].review!.current.verdict, 'pending')
    const command = f.reviewCommand(duplicate, 0, 'collect')
    command.card = { ...command.card, title: first.candidates[0].card!.title }
    command.assessment = { verdict: 'wrong', correctAnswer: '2', analysis: '人工补全题干后核对：1 加 1 得 2。' }
    duplicate = await f.photos.reviewWholePageCandidate(f.user.id, duplicate.candidates[0].id, command)
    const checked = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: duplicate.candidates[0].id } })
    const rejected = await f.collection.collect(f.user.id, duplicate.id, f.collectCommand(duplicate), randomUUID())
    assert.equal(rejected[0].wrongQuestionId, null); assert.match(rejected[0].error!, /已有相同题目/)
    assert.deepEqual((checked.card as any).recognitionEvidence, checked.recognitionEvidence)
    assert.equal((checked.card as any).recognitionEvidence.complete, true)
    assert.deepEqual((checked.card as any).recognitionEvidence.missing, [])
    assert.equal((checked.rawCard as any).recognitionEvidence.complete, false, 'the original model evidence remains intact')
    assert.deepEqual(await f.prisma.wrongQuestion.findUniqueOrThrow({ where: { id: original.id } }), original)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 1)
    assert.deepEqual(await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: checked.id } }), checked)
  } finally { await f.close() }
})

test('concurrent collection from distinct batches creates only one exact question per learner', { skip: !url, timeout: 20_000 }, async () => {
  const f = await fixture()
  try {
    const batches: BatchView[] = []
    for (let index = 0; index < 2; index++) {
      let batch = await f.transcribe(await f.stage())
      batch = await f.photos.reviewWholePageCandidate(f.user.id, batch.candidates[0].id, f.reviewCommand(batch, 0, 'collect'))
      batches.push(batch)
    }
    const results = await Promise.all(batches.map(batch => f.collection.collect(f.user.id, batch.id, f.collectCommand(batch), randomUUID())))
    assert.equal(results.filter(result => result[0].wrongQuestionId !== null).length, 1)
    const rejectedIndex = results.findIndex(result => result[0].error !== null)
    assert.match(results[rejectedIndex][0].error!, /已有相同题目/)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 1)
    const pending = await f.photos.readBatch(f.user.id, batches[rejectedIndex].id)
    assert.equal(pending.status, 'draft'); assert.equal(pending.candidates[0].wrongQuestionId, null)
    assert.equal(pending.candidates[0].review!.decision, 'collect')
    const excluded = await f.photos.reviewWholePageCandidate(f.user.id, pending.candidates[0].id, f.reviewCommand(pending, 0, 'excluded'))
    assert.equal((await f.photos.complete(f.user.id, excluded.id, excluded.revision, randomUUID())).status, 'completed')
  } finally { await f.close() }
})

test('cancel and model binding changes fence delayed tools without inserting candidates', { skip: !url, timeout: 20_000 }, async () => {
  const f = await fixture()
  try {
    const initial = await f.stage(), gate = deferred(), requestId = randomUUID()
    f.setHold(gate.promise)
    const logs: any[] = [], interceptor = new PhotoTimingInterceptor()
    ;(interceptor as any).logger = { log: (value: string) => logs.push(JSON.parse(value)) }
    const context: any = { getHandler: () => function transcribe() {}, switchToHttp: () => ({ getRequest: () => ({ headers: { 'x-photo-trace': randomUUID() } }), getResponse: () => ({ headersSent: false, setHeader() {} }) }) }
    const pending = lastValueFrom(interceptor.intercept(context, { handle: () => defer(() => f.transcribe(initial, requestId)) }))
    await eventually(async () => f.calls.length === 1)
    let current = await f.photos.readBatch(f.user.id, initial.id)
    assert.equal(current.pages[0].agent?.status, 'running')
    await assert.rejects(f.agent.cancel(f.other.id, initial.pages[0].id, { expectedBatchRevision: current.revision, requestId }), /图片不存在/)
    current = await f.agent.cancel(f.user.id, initial.pages[0].id, { expectedBatchRevision: initial.revision, requestId })
    gate.resolve()
    assert.equal((await pending).pages[0].agent?.status, 'cancelled')
    assert.equal(logs[0].businessOutcome, 'cancelled')
    assert.equal(current.candidates.length, 0)
    f.setHold(undefined)
    current = await f.transcribe(current)
    assert.equal(current.pages[0].agent?.status, 'ready'); assert.equal(current.candidates.length, 1)

    const edited = await f.stage(), revisionGate = deferred()
    f.setHold(revisionGate.promise)
    const obsolete = f.transcribe(edited)
    await eventually(async () => f.calls.length === 3)
    const editView = await f.photos.readBatch(f.user.id, edited.id)
    await f.photos.updateTarget(f.user.id, edited.id, null, editView.revision, randomUUID())
    revisionGate.resolve()
    const stale = await obsolete
    assert.equal(stale.pages[0].agent?.status, 'failed'); assert.equal(stale.candidates.length, 0, 'a changed batch revision fences late tool results')

    const next = await f.stage(), secondGate = deferred()
    f.setHold(secondGate.promise)
    const changed = f.transcribe(next)
    await eventually(async () => f.calls.length === 4)
    f.revoke(); secondGate.resolve()
    const failed = await changed
    assert.equal(failed.pages[0].agent?.status, 'failed'); assert.equal(failed.candidates.length, 0)
    assert.match(failed.pages[0].agent?.message || '', /人工框选/)
  } finally { await f.close() }
})

test('an active page aborts at the remaining batch budget and fences late model output', { skip: !url, timeout: 15_000 }, async () => {
  const f = await fixture(), gate = deferred()
  let pending: Promise<BatchView> | undefined
  try {
    const initial = await f.stage(), startedAt = Date.now() - 599_000
    await f.prisma.photoStudyReceipt.create({ data: { userId: f.user.id, operation: `batch:model:${initial.id}`, requestId: 'budget', fingerprint: 'model-budget', result: { startedAt } } })
    f.setHold(gate.promise)
    pending = f.transcribe(initial)
    await eventually(async () => f.calls.length === 1)
    const signal = f.calls[0].signal!
    assert.equal(signal.aborted, false, 'the model must actually start before the batch deadline')
    const running = await f.photos.readBatch(f.user.id, initial.id)
    assert.equal(Date.parse(running.pages[0].agent!.deadlineAt), startedAt + 600_000)
    const expired = await pending
    assert.equal(signal.aborted, true, 'the active upstream request is aborted at the shared deadline')
    assert.equal(expired.pages[0].agent!.status, 'failed')
    assert.equal(expired.candidates.length, 0)
    assert.ok(Date.now() - (startedAt + 600_000) < 3000, 'the action must not continue for a fresh 45 seconds')
    gate.resolve()
    // A delayed upstream generator may finish after abort; the Runner must never execute its tool.
    await new Promise(resolve => setImmediate(resolve))
    const restored = await new PhotoStudyService(f.prisma, f.notebooks, f.owner, undefined, f.refs).readBatch(f.user.id, initial.id)
    assert.equal(restored.pages[0].agent!.status, 'failed'); assert.equal(restored.candidates.length, 0)
    assert.equal(await f.prisma.photoStudyReceipt.count({ where: { userId: f.user.id, operation: `page:tool:${initial.pages[0].id}` } }), 0)
    await assert.rejects(f.transcribe(restored), /10分钟预算/)
    assert.equal(f.calls.length, 1)
  } finally { gate.resolve(); await pending?.catch(() => undefined); await f.close() }
})

test('desktop selected recovery finishes the same provisional question after the batch deadline', { skip: !url, timeout: 20_000 }, async () => {
  const f = await fixture([...printedCalculation, '5. 计算 2+2'])
  const tail = deferred(), lateReference = deferred()
  let expiredRequest: Promise<BatchView> | undefined
  try {
    const batch = await f.stage(f.user.id, true, 'teacher'), pageId = batch.pages[0].id
    const whole = { expectedBatchRevision: batch.revision, requestId: randomUUID() }
    f.setVerified(new Map([['q1', { correctAnswer: '2', analysis: '原先已核实。' }]]))
    const first = await f.agent.transcribeIncremental(f.user.id, pageId, whole, () => {})
    const confirmed = first.candidates[0]
    assert.equal(confirmed.review?.current.correctAnswer, '2')

    const rect = { x: 0, y: 0, width: 40, height: 32 }
    const lease = { userId: f.user.id, operation: `batch:model:${batch.id}`, requestId: 'budget' }
    await f.prisma.photoStudyReceipt.update({ where: { userId_operation_requestId: lease }, data: { result: { startedAt: Date.now() - 596_000 } } })
    const later = question('q5')
    later.card.title = '计算 2+2'
    f.setResponse({ questions: [question('q2'), question('q3'), question('q4'), later] })
    f.setHoldAfterQuestion(tail.promise, undefined, 3)
    const calls: string[][] = []
    let earlySignal: AbortSignal | undefined
    f.ai.verifyDesktopPhotoReferences = async (items: Array<{ questionKey: string }>, _model: number, signal: AbortSignal) => {
      const keys = items.map(item => item.questionKey)
      calls.push(keys)
      if (keys.includes('q2')) {
        earlySignal = signal
        tail.resolve()
        await lateReference.promise
        return new Map(keys.map(key => [key, { correctAnswer: '99', analysis: '迟到的验算。' }]))
      }
      return new Map(keys.map(key => [key, { correctAnswer: '4', analysis: '2 加 2 得 4。' }]))
    }

    expiredRequest = f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: first.revision, requestId: randomUUID() }, () => {}, rect)
    await eventually(async () => calls.length === 2)
    assert.deepEqual(calls, [['q2', 'q3', 'q4'], ['q5']])
    const expired = await expiredRequest
    assert.equal(expired.pages[0].agent?.status, 'failed')
    assert.equal(expired.modelBudget?.paused, true)
    assert.equal(earlySignal?.aborted, true)
    const preview = expired.candidates.find(candidate => candidate.source?.questionNo === '5')!
    assert.equal(preview.recognitionEvidence?.complete, false)
    assert.equal(preview.review?.current.correctAnswer, '')
    await assert.rejects(f.photos.startTeaching(f.user.id, preview.id, randomUUID(), preview.revision, expired.revision, true))

    f.setHoldAfterQuestion()
    f.setResponse({ questions: [{ ...later, printedStemVisible: true }] })
    const retry = { expectedBatchRevision: expired.revision, requestId: randomUUID() }
    const recovered = await f.agent.transcribeIncremental(f.user.id, pageId, retry, () => {}, rect)
    assert.deepEqual(calls, [['q2', 'q3', 'q4'], ['q5'], ['q5']])
    assert.equal(recovered.candidates.filter(candidate => candidate.source?.questionNo === '5').length, 1)
    const ready = recovered.candidates.find(candidate => candidate.id === preview.id)!
    assert.equal(ready.recognitionEvidence?.complete, true)
    assert.equal(ready.review?.current.correctAnswer, '4')
    assert.equal(ready.card?.userAnswer, preview.card?.userAnswer)
    assert.deepEqual(ready.rawCard, preview.rawCard)
    assert.deepEqual(recovered.candidates.find(candidate => candidate.id === confirmed.id), confirmed)

    lateReference.resolve()
    const replay = await f.agent.transcribeIncremental(f.user.id, pageId, retry, () => {}, rect)
    assert.deepEqual(replay.candidates, recovered.candidates)
    assert.equal(calls.length, 3)
    const onReload = await f.photos.readBatch(f.user.id, batch.id)
    assert.deepEqual(onReload.candidates, recovered.candidates)
    assert.ok((await f.photos.startTeaching(f.user.id, ready.id, randomUUID(), ready.revision, onReload.revision, true)).sessionId)
  } finally { tail.resolve(); lateReference.resolve(); await expiredRequest?.catch(() => undefined); await f.close() }
})

test('desktop recovery uses the expanded source when a provisional drawing was outside the first crop', { skip: !url, timeout: 20_000 }, async () => {
  const f = await fixture([...printedCalculation, '5. 观察下图判断图形'])
  const tail = deferred(), late = deferred()
  let active: Promise<BatchView> | undefined
  try {
    const blue = Buffer.from('<svg width="64" height="48"><rect x="45" y="20" width="12" height="15" fill="#0000ff"/></svg>')
    const original = await sharp(f.image).composite([{ input: blue }]).png().toBuffer()
    let batch = await f.photos.createBatch(f.user.id, 'teacher', randomUUID(), null, 'batch', true)
    batch = await f.photos.savePage(f.user.id, batch.id, { mimetype: 'image/png', buffer: original } as Express.Multer.File, randomUUID())
    batch = await f.photos.acquisition(f.user.id, batch.id, 'end', batch.revision, randomUUID())
    const pageId = batch.pages[0].id
    const firstRect = { x: 0, y: 0, width: 40, height: 32 }
    const resumedRect = { x: 0, y: 0, width: 58, height: 40 }
    const stemRect = { x: 10, y: 6, width: 30, height: 11 }
    const figureRect = { x: 45, y: 20, width: 12, height: 15 }
    const lease = { userId: f.user.id, operation: `batch:model:${batch.id}`, requestId: 'budget' }
    await f.prisma.photoStudyReceipt.create({ data: { ...lease, fingerprint: 'model-budget', result: { startedAt: Date.now() - 596_000 } } })
    const diagram = { ...question('q5'), hasVisualMaterial: true }
    diagram.card.title = '观察下图判断图形'
    f.setResponse({ questions: [question('q1'), question('q2'), question('q3'), diagram] })
    f.setHoldAfterQuestion(tail.promise, undefined, 3)
    let visualReferenceCalls = 0
    f.ai.verifyDesktopPhotoReferences = async (items: Array<{ questionKey: string }>) => {
      if (items.some(item => item.questionKey === 'q5')) {
        visualReferenceCalls++
        return new Map([['q5', { correctAnswer: '图形未知', analysis: '仅有文字。' }]])
      }
      tail.resolve()
      await late.promise
      return new Map()
    }

    active = f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {}, firstRect)
    await eventually(async () => (await f.photos.readBatch(f.user.id, batch.id)).candidates.some(candidate => candidate.source?.questionNo === '5'))
    const expired = await active
    const preview = expired.candidates.find(candidate => candidate.source?.questionNo === '5')!
    assert.equal(preview.recognitionEvidence?.complete, false)
    assert.deepEqual(preview.regions, [{ pageId, rect: firstRect }])

    f.setHoldAfterQuestion()
    f.setResponse({ questions: [{ ...diagram, hasVisualMaterial: false, printedStemVisible: true }] })
    const unconfirmed = await f.agent.transcribeIncremental(f.user.id, pageId,
      { expectedBatchRevision: expired.revision, requestId: randomUUID() }, () => {}, firstRect)
    assert.equal(visualReferenceCalls, 0, 'a known drawing must not receive text-only grading')
    assert.deepEqual(unconfirmed.candidates.find(candidate => candidate.id === preview.id), preview)

    f.setResponse({ questions: [{ ...diagram, printedStemVisible: true }] })
    f.ai.locateUploadedQuestionImage = async () => [{ rect: stemRect, materialRects: [figureRect] }]
    const retry = { expectedBatchRevision: unconfirmed.revision, requestId: randomUUID() }
    const recovered = await f.agent.transcribeIncremental(f.user.id, pageId, retry, () => {}, resumedRect)
    const ready = recovered.candidates.find(candidate => candidate.id === preview.id)!
    assert.equal(ready.recognitionEvidence?.complete, true)
    assert.equal(ready.review?.current.correctAnswer, '')
    assert.equal(visualReferenceCalls, 0)
    assert.deepEqual(ready.regions, [{ pageId, rect: resumedRect }], 'the old crop excluded the diagram and must not be the coaching fallback')
    assert.deepEqual(recovered.pages[0].agent?.questionFrames?.find(frame => frame.candidateId === ready.id)?.regions, [
      { pageId, rect: stemRect }, { pageId, rect: figureRect },
    ])
    const session = await f.photos.startTeaching(f.user.id, ready.id, randomUUID(), ready.revision, recovered.revision, true)
    const store = new PrismaQuestionCoachingStore(f.prisma, {} as any)
    const source = await store.readSourceImage(f.user.id, { kind: 'photo-session', id: session.sessionId }, 'coaching-model')
    assert.ok(source)
    const colors = await sharp(source.data).removeAlpha().raw().toBuffer()
    assert.ok(colors.some((channel, index) => index % 3 === 2 && channel > 175 && colors[index - 2] < 80), 'the actual coaching image must include blue from the original figure')
  } finally { tail.resolve(); late.resolve(); await active?.catch(() => undefined); await f.close() }
})

test('the actual 45-second page deadline aborts a hanging model and leaves manual selection available', { skip: !url, timeout: 65_000 }, async () => {
  const f = await fixture(), gate = deferred()
  try {
    const initial = await f.stage(), started = Date.now()
    f.setHold(gate.promise)
    const pending = f.transcribe(initial)
    await eventually(async () => f.calls.length === 1)
    const signal = f.calls[0].signal!
    assert.equal(signal.aborted, false)
    const running = await f.photos.readBatch(f.user.id, initial.id)
    const budget = (await f.prisma.photoStudyReceipt.findUniqueOrThrow({ where: { userId_operation_requestId: { userId: f.user.id, operation: `batch:model:${initial.id}`, requestId: 'budget' } } })).result as any
    assert.equal(Date.parse(running.pages[0].agent!.deadlineAt) - budget.startedAt, 45_000, 'a fresh batch receives the real single-page allowance')
    const expired = await pending
    assert.ok(Date.now() - started >= 44_500, 'the production timer must actually elapse; no fake clock or shorter business timeout')
    assert.equal(signal.aborted, true)
    assert.equal(expired.pages[0].agent!.status, 'failed')
    assert.match(expired.pages[0].agent!.message!, /45秒/)
    assert.match(expired.pages[0].agent!.message!, /人工框选/)
    assert.equal(expired.candidates.length, 0)
    const manual = await f.photos.createCandidate(f.user.id, initial.id, [{ pageId: initial.pages[0].id, rect: { x: 0, y: 0, width: 30, height: 20 } }], expired.revision, randomUUID())
    assert.equal(manual.candidates.length, 1); assert.equal(manual.candidates[0].source, null)
    gate.resolve()
    await new Promise(resolve => setImmediate(resolve))
    const restored = await f.photos.readBatch(f.user.id, initial.id)
    assert.equal(restored.candidates.length, 1); assert.equal(restored.candidates[0].id, manual.candidates[0].id)
    assert.equal(await f.prisma.photoStudyReceipt.count({ where: { userId: f.user.id, operation: `page:tool:${initial.pages[0].id}` } }), 0)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 0)
    assert.equal(f.calls.length, 1)
  } finally { gate.resolve(); await f.close() }
})

test('terminal page tools replay the same call and reject a new call without duplicating candidates', { skip: !url, timeout: 15_000 }, async () => {
  const f = await fixture()
  try {
    const execute = (f.agent as any).execute.bind(f.agent)
    let replayed = false
    ;(f.agent as any).execute = async (...args: any[]) => {
      const result = await execute(...args)
      assert.deepEqual(await execute(...args), result, 'same call id and fingerprint replay the durable tool receipt')
      const input = args[4]
      await assert.rejects(execute(...args.slice(0, 4), { ...input, inputFingerprint: 'changed-input' }), /工具请求内容已改变/)
      await assert.rejects(execute(...args.slice(0, 4), { ...input, callId: `${input.callId}-again` }), /本页已有处理结果/)
      replayed = true
      return result
    }
    const batch = await f.transcribe(await f.stage())
    assert.equal(replayed, true); assert.equal(batch.pages[0].agent!.status, 'ready'); assert.equal(batch.candidates.length, 1)
    assert.equal(await f.prisma.photoStudyReceipt.count({ where: { userId: f.user.id, operation: `page:tool:${batch.pages[0].id}` } }), 1)
    assert.equal(f.calls.length, 1)
  } finally { await f.close() }
})

test('a lost response after the committed tool is recovered by a restarted service without another model call', { skip: !url, timeout: 15_000 }, async () => {
  const f = await fixture()
  try {
    const initial = await f.stage(), requestId = randomUUID(), read = f.photos.readBatch.bind(f.photos)
    f.photos.readBatch = async (...args: Parameters<PhotoStudyService['readBatch']>) => {
      const view = await read(...args)
      if (view.id === initial.id && view.pages[0].agent?.status === 'ready') throw new Error('synthetic response connection lost after commit')
      return view
    }
    await assert.rejects(f.transcribe(initial, requestId), /synthetic response connection lost/)
    const persisted = await f.prisma.photoStudyCandidate.findMany({ where: { batchId: initial.id } })
    assert.equal(persisted.length, 1)
    const restartedPhotos = new PhotoStudyService(f.prisma, f.notebooks, f.owner, undefined, f.refs)
    const restartedAgent = new PhotoPageAgentService(f.prisma, f.ai, restartedPhotos, f.refs)
    const recovered = await restartedAgent.transcribe(f.user.id, initial.pages[0].id, { expectedBatchRevision: initial.revision, requestId })
    assertSerializedView(recovered)
    assert.equal(recovered.pages[0].agent!.status, 'ready'); assert.equal(recovered.candidates.length, 1)
    assert.equal(recovered.candidates[0].id, persisted[0].id); assert.equal(f.calls.length, 1)
    await assert.rejects(restartedAgent.transcribe(f.user.id, initial.pages[0].id, { expectedBatchRevision: recovered.revision, requestId: randomUUID() }), /本页已有题目/)
    assert.equal(await f.prisma.photoStudyReceipt.count({ where: { userId: f.user.id, operation: `page:tool:${initial.pages[0].id}` } }), 1)
  } finally { await f.close() }
})

test('unreadable work preserves the model suggestion but remains pending and cannot be collected automatically', { skip: !url, timeout: 15_000 }, async () => {
  const f = await fixture()
  try {
    const item = { ...question('q1'), answerStatus: 'unreadable' }
    f.setResponse({ questions: [item] })
    const batch = await f.transcribe(await f.stage()), candidate = batch.candidates[0]
    assert.equal(batch.pages[0].agent!.status, 'ready')
    assert.equal(candidate.review!.model.verdict, 'wrong'); assert.equal(candidate.review!.current.verdict, 'pending')
    assert.equal(candidate.review!.decision, 'pending'); assert.equal(candidate.selected, false)
    const result = await f.collection.collect(f.user.id, batch.id, f.collectCommand(batch), randomUUID())
    assert.equal(result[0].wrongQuestionId, null); assert.ok(result[0].error)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 0)
    const restored = await f.photos.readBatch(f.user.id, batch.id)
    assert.equal(restored.candidates[0].review!.current.verdict, 'pending'); assert.equal(restored.candidates[0].selected, false)
  } finally { await f.close() }
})

test('late expired execution reports its own failed receipt after a new request succeeds', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture(), gate = deferred()
  let pending: ReturnType<typeof f.transcribe> | undefined
  try {
    const batch = await f.stage(), pageId = batch.pages[0].id, oldId = randomUUID()
    f.setHold(gate.promise)
    pending = f.transcribe(batch, oldId)
    await eventually(async () => f.calls.length === 1)
    const page = await f.prisma.photoStudyPage.findUniqueOrThrow({ where: { id: pageId } })
    const oldState = page.agentState as any
    await f.prisma.photoStudyPage.update({ where: { id: pageId }, data: { agentState: { ...oldState, deadlineAt: new Date(Date.now() - 1000).toISOString() } } })
    await f.prisma.photoStudyReceipt.update({ where: { userId_operation_requestId: { userId: f.user.id, operation: `batch:model:${batch.id}`, requestId: 'budget' } }, data: { result: { startedAt: Date.now(), busyUntil: 0 } } })
    f.setHold(undefined)
    const current = await f.photos.readBatch(f.user.id, batch.id)
    const next = await f.transcribe(current)
    assert.equal(next.pages[0].agent?.status, 'ready')
    gate.resolve()
    const late = await pending
    assert.equal('transcribeOutcome' in late && late.transcribeOutcome, 'failed')
    assert.equal(late.pages[0].agent?.status, 'ready')
    assert.deepEqual(await f.agent.readTranscriptionOutcome(f.user.id, pageId, oldId), { status: 'failed' })
  } finally { gate.resolve(); await pending?.catch(() => undefined); await f.close() }
})

test('crashed expired page runs recover on reload and a new request; old receipt cannot replay a write', { skip: !url, timeout: 15_000 }, async () => {
  const f = await fixture()
  try {
    let batch = await f.stage()
    const oldId = randomUUID(), operation = `page:transcribe:${batch.pages[0].id}`
    await f.prisma.photoStudyPage.update({ where: { id: batch.pages[0].id }, data: { agentState: { version: 1, runId: randomUUID(), requestId: oldId, status: 'running', deadlineAt: new Date(Date.now() - 1000).toISOString(), batchRevision: batch.revision, message: null } } })
    await f.prisma.photoStudyReceipt.create({ data: { userId: f.user.id, operation, requestId: oldId, fingerprint: 'crashed-synthetic-run', result: { status: 'running' } } })
    batch = await f.photos.readBatch(f.user.id, batch.id)
    assert.equal(batch.pages[0].agent?.status, 'failed')
    assert.deepEqual(await f.agent.readTranscriptionOutcome(f.user.id, batch.pages[0].id, oldId), { status: 'failed' }, 'an expired receipt is terminal even before another request takes over')
    const stopped = await f.agent.cancel(f.user.id, batch.pages[0].id, { expectedBatchRevision: batch.revision, requestId: oldId })
    assert.equal('transcribeOutcome' in stopped && stopped.transcribeOutcome, 'failed', 'a late stop cannot replace expired failure with cancellation')
    assert.equal(stopped.revision, batch.revision)
    assert.deepEqual(await f.agent.readTranscriptionOutcome(f.user.id, batch.pages[0].id, oldId), { status: 'failed' })
    const restarted = new PhotoPageAgentService(f.prisma, f.ai, f.photos, f.refs)
    batch = await restarted.transcribe(f.user.id, batch.pages[0].id, { expectedBatchRevision: batch.revision, requestId: randomUUID() })
    assert.equal(batch.pages[0].agent?.status, 'ready'); assert.equal(batch.candidates.length, 1)
    assert.deepEqual(await restarted.readTranscriptionOutcome(f.user.id, batch.pages[0].id, oldId), { status: 'failed' }, 'expired prior receipt becomes terminal when a new request takes over')
    assert.equal(f.calls.length, 1)
    const tools = await f.prisma.photoStudyReceipt.findMany({ where: { userId: f.user.id, operation: `page:tool:${batch.pages[0].id}` } })
    assert.equal(tools.length, 1)
  } finally { await f.close() }
})

test('explicit finish preserves collected wrong questions and favorites while excluding incomplete, duplicate and unprocessed work', { skip: !url, timeout: 25_000 }, async () => {
  const f = await fixture()
  try {
    const wrong = question('q1'), favorite = question('q2', 'correct', '4'), incomplete = question('q3', 'pending', '')
    favorite.card.title = '计算 2+2'; favorite.assessment.correctAnswer = '4'; favorite.assessment.analysis = '2 加 2 得 4。'
    incomplete.card.title = '计算 3+3'; incomplete.assessment.correctAnswer = '6'
    f.setResponse({ questions: [wrong, favorite, incomplete, { ...wrong, questionKey: 'q4', questionNo: '4' }] })
    let batch = await f.transcribe(await f.stage())
    batch = await f.photos.reviewWholePageCandidate(f.user.id, batch.candidates[0].id, f.reviewCommand(batch, 0, 'collect'))
    const [collected] = await f.collection.collect(f.user.id, batch.id, f.collectCommand(batch), randomUUID())
    assert.ok(collected.wrongQuestionId); assert.equal(collected.error, null)
    batch = await f.photos.readBatch(f.user.id, batch.id)
    batch = await f.photos.saveCandidate(f.user.id, batch.id, batch.candidates[1].id, batch.candidates[1].revision, { selected: true }, randomUUID())
    const saved = await f.photos.saveFavorite(f.user.id, batch.candidates[1].id, batch.candidates[1].revision, batch.revision, randomUUID())
    await f.prisma.wrongQuestion.update({ where: { id: collected.wrongQuestionId! }, data: { coachingState: { version: 0, messages: [{ role: 'user', content: '合成原有辅导记录' }] } } })
    const session = await f.prisma.photoStudySession.create({ data: { userId: f.user.id, candidateId: saved.candidateId, coachingState: { version: 0, messages: [{ role: 'user', content: '合成收藏辅导记录' }] } } })
    batch = await f.photos.readBatch(f.user.id, batch.id)
    batch = await f.photos.saveCandidate(f.user.id, batch.id, batch.candidates[2].id, batch.candidates[2].revision, { selected: true }, randomUUID())
    batch = await f.photos.reviewWholePageCandidate(f.user.id, batch.candidates[3].id, f.reviewCommand(batch, 3, 'collect'))
    const duplicate = await f.collection.collect(f.user.id, batch.id, f.collectCommand(batch, 3), randomUUID())
    assert.match(duplicate[0].error!, /已有相同题目/)
    batch = await f.photos.readBatch(f.user.id, batch.id)
    batch = await f.photos.acquisition(f.user.id, batch.id, 'resume', batch.revision, randomUUID())
    const extraImage = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#eee' } }).png().toBuffer()
    batch = await f.photos.savePage(f.user.id, batch.id, { mimetype: 'image/png', buffer: extraImage } as Express.Multer.File, randomUUID())
    batch = await f.photos.acquisition(f.user.id, batch.id, 'end', batch.revision, randomUUID())
    assert.equal(batch.pages.length, 2)
    assert.equal(batch.candidates.every(candidate => candidate.source?.pageId !== batch.pages[1].id), true)
    const keptIds = batch.candidates.slice(0, 2).map(candidate => candidate.id)
    const keptCandidates = await f.prisma.photoStudyCandidate.findMany({ where: { id: { in: keptIds } }, orderBy: { id: 'asc' } })
    const keptWrong = await f.prisma.wrongQuestion.findUniqueOrThrow({ where: { id: collected.wrongQuestionId! } })
    const keptFavorite = await f.prisma.photoSavedQuestion.findUniqueOrThrow({ where: { candidateId: saved.candidateId } })
    const originals = batch.candidates.slice(2).map(candidate => ({ card: candidate.card, assessment: candidate.review!.current, model: candidate.review!.model }))
    await assert.rejects(f.photos.complete(f.user.id, batch.id, batch.revision, randomUUID()), /逐题核对/)
    await assert.rejects(f.photos.complete(f.user.id, batch.id, batch.revision, randomUUID(), true), /逐题核对/)
    await assert.rejects(f.photos.complete(f.user.id, batch.id, batch.revision, randomUUID(), true, false), /逐题核对/)
    await assert.rejects(f.photos.complete(f.user.id, batch.id, batch.revision, randomUUID(), false, true), /不能结束剩余/)
    await assert.rejects(f.photos.complete(f.other.id, batch.id, batch.revision, randomUUID(), true, true), /不存在/)
    await assert.rejects(f.photos.complete(f.user.id, batch.id, batch.revision + 1, randomUUID(), true, true), /内容已更新/)
    await assert.rejects(f.photos.complete(f.user.id, batch.id, batch.revision, randomUUID(), true, 'true' as any), /结束方式无效/)
    const expectedRevision = batch.revision, requestId = randomUUID()
    const completed = await f.photos.complete(f.user.id, batch.id, expectedRevision, requestId, true, true)
    assert.equal(completed.status, 'completed')
    assert.deepEqual(await f.photos.complete(f.user.id, batch.id, expectedRevision, requestId, true, true), JSON.parse(JSON.stringify(completed)))
    await assert.rejects(f.photos.complete(f.user.id, batch.id, expectedRevision, requestId, true), /请求编号已用于其他内容/)
    await assert.rejects(f.photos.complete(f.user.id, batch.id, expectedRevision, requestId, true, false), /请求编号已用于其他内容/)
    assert.deepEqual(await f.prisma.photoStudyCandidate.findMany({ where: { id: { in: keptIds } }, orderBy: { id: 'asc' } }), keptCandidates)
    assert.deepEqual(await f.prisma.wrongQuestion.findUniqueOrThrow({ where: { id: keptWrong.id } }), keptWrong)
    assert.deepEqual(await f.prisma.photoSavedQuestion.findUniqueOrThrow({ where: { candidateId: saved.candidateId } }), keptFavorite)
    assert.deepEqual(await f.prisma.photoStudySession.findUniqueOrThrow({ where: { id: session.id } }), session)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 1)
    assert.equal(await f.prisma.photoSavedQuestion.count({ where: { userId: f.user.id } }), 1)
    for (const [index, candidate] of completed.candidates.slice(2).entries()) {
      assert.equal(candidate.selected, false); assert.equal(candidate.review!.decision, 'excluded')
      assert.deepEqual({ card: candidate.card, assessment: candidate.review!.current, model: candidate.review!.model }, originals[index])
    }
    const restarted = new PhotoStudyService(f.prisma, f.notebooks, f.owner, undefined, new PhotoReferenceService(f.prisma, f.ai))
    assert.equal((await restarted.readBatch(f.user.id, batch.id)).status, 'completed')
    await assert.rejects(f.photos.saveCandidate(f.user.id, batch.id, completed.candidates[2].id, completed.candidates[2].revision, { selected: true }, randomUUID()), /批次已结束/)
    assert.equal(f.calls.length, 1, 'finishing remaining work does not call a model')
  } finally { await f.close() }
})

test('explicit finish can close an empty unrecognized batch but rejects active recognition and other collection modes', { skip: !url, timeout: 20_000 }, async () => {
  const f = await fixture()
  try {
    const empty = await f.stage()
    assert.equal((await f.photos.complete(f.user.id, empty.id, empty.revision, randomUUID(), true, true)).status, 'completed')
    for (const [mode, style] of [['teacher', 'batch'], ['collect', 'manual_single']] as const) {
      const otherMode = await f.photos.createBatch(f.user.id, mode, randomUUID(), null, style)
      await assert.rejects(f.photos.complete(f.user.id, otherMode.id, otherMode.revision, randomUUID(), true, true), /不能/)
    }
    let batch = await f.stage()
    batch = await f.photos.acquisition(f.user.id, batch.id, 'resume', batch.revision, randomUUID())
    await assert.rejects(f.photos.complete(f.user.id, batch.id, batch.revision, randomUUID(), true, true), /逐题核对/)
    batch = await f.photos.acquisition(f.user.id, batch.id, 'end', batch.revision, randomUUID())
    await f.prisma.photoStudyPage.update({ where: { id: batch.pages[0].id }, data: { agentState: { version: 1, runId: randomUUID(), requestId: randomUUID(), status: 'running', deadlineAt: new Date(Date.now() + 30_000).toISOString(), batchRevision: batch.revision, message: null } } })
    await assert.rejects(f.photos.complete(f.user.id, batch.id, batch.revision, randomUUID(), true, true), /逐题核对/)
    assert.equal((await f.photos.readBatch(f.user.id, batch.id)).status, 'draft')
    await f.prisma.photoStudyPage.update({ where: { id: batch.pages[0].id }, data: { agentState: { version: 1, runId: randomUUID(), requestId: randomUUID(), status: 'failed', deadlineAt: new Date().toISOString(), batchRevision: batch.revision, message: '合成识别失败' } } })
    batch = await f.photos.createCandidate(f.user.id, batch.id, [{ pageId: batch.pages[0].id, rect: { x: 0, y: 0, width: 30, height: 20 } }], batch.revision, randomUUID())
    await f.prisma.photoStudyCandidate.update({ where: { id: batch.candidates[0].id }, data: { status: 'recognizing' } })
    await assert.rejects(f.photos.complete(f.user.id, batch.id, batch.revision, randomUUID(), true, true), /逐题核对/)
    await f.prisma.photoStudyCandidate.update({ where: { id: batch.candidates[0].id }, data: { status: 'failed' } })
    const completed = await f.photos.complete(f.user.id, batch.id, batch.revision, randomUUID(), true, true)
    assert.equal(completed.candidates[0].status, 'excluded'); assert.equal(completed.candidates[0].selected, false)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 0)
    assert.equal(await f.prisma.photoSavedQuestion.count({ where: { userId: f.user.id } }), 0)
    assert.equal(f.calls.length, 0)
  } finally { await f.close() }
})

test('uncertain, malformed and plain-text model results preserve the page and offer manual selection', { skip: !url, timeout: 20_000 }, async () => {
  const f = await fixture()
  try {
    for (const kind of ['uncertain', 'malformed', 'text']) {
      f.setResponse(kind === 'uncertain' ? { reason: '图片无法辨认' } : kind === 'malformed' ? { questions: [question('same'), question('same')] } : {}, kind === 'uncertain' ? 'report_uncertain' : kind === 'text' ? 'text' : 'propose_page_questions')
      let batch = await f.transcribe(await f.stage())
      assert.equal(batch.pages[0].agent?.status, kind === 'uncertain' ? 'uncertain' : 'failed')
      assert.match(batch.pages[0].agent?.message || '', /人工框选/)
      assert.equal(batch.candidates.length, 0)
      batch = await f.photos.createCandidate(f.user.id, batch.id, [{ pageId: batch.pages[0].id, rect: { x: 0, y: 0, width: 30, height: 20 } }], batch.revision, randomUUID())
      assert.equal(batch.candidates.length, 1)
      assert.equal(batch.candidates[0].source, null, 'fallback remains the real manual crop path')
    }
  } finally { await f.close() }
})

test('explicit recording preserves a blank-answer candidate without inventing a wrong occurrence', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    const unanswered = question('q1', 'pending', '')
    unanswered.assessment.correctAnswer = ''
    unanswered.assessment.analysis = ''
    f.setResponse({ questions: [unanswered] })
    const batch = await f.transcribe(await f.stage())
    const candidate = batch.candidates[0], requestId = randomUUID()
    const saved = await f.photos.recordCandidate(f.user.id, candidate.id, candidate.revision, batch.revision, requestId)
    assert.equal(saved.savedQuestionId, candidate.id)
    assert.equal((await f.photos.readBatch(f.user.id, batch.id)).revision, batch.revision + 1)
    assert.deepEqual(await f.photos.recordCandidate(f.user.id, candidate.id, candidate.revision, batch.revision, requestId), saved)
    assert.equal((await f.photos.listFavorites(f.user.id)).some(item => item.id === candidate.id && item.card.userAnswer === '' && item.assessment.verdict === 'pending'), true)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 0)
    await assert.rejects(f.photos.recordCandidate(f.other.id, candidate.id, candidate.revision, batch.revision, randomUUID()), /题目不存在/)
  } finally { await f.close() }
})

test('a complete desktop question without an original answer can start coaching after recording', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    f.setResponse({ questions: [question('q1', 'pending', '')] })
    const staged = await f.stage()
    await f.prisma.photoStudyBatch.update({ where: { id: staged.id }, data: { contractVersion: 3 } })
    const batch = await f.agent.transcribeIncremental(f.user.id, staged.pages[0].id, { expectedBatchRevision: staged.revision, requestId: randomUUID() }, () => {})
    const candidate = batch.candidates[0]
    await assert.rejects(f.photos.startTeaching(f.user.id, candidate.id, randomUUID(), candidate.revision, batch.revision))
    await f.photos.recordCandidate(f.user.id, candidate.id, candidate.revision, batch.revision, randomUUID())
    const [saved] = await f.photos.listFavorites(f.user.id)
    const session = await f.photos.startTeaching(f.user.id, saved.id, randomUUID(), saved.revision, saved.batchRevision)
    assert.ok(session.sessionId)
    assert.equal(session.wrongQuestionId, null)
    assert.equal((await f.photos.listFavorites(f.user.id))[0].assessment.verdict, 'pending')
  } finally { await f.close() }
})

test('recording a question does not interrupt recognition of another page', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture(), gate = deferred()
  try {
    let batch = await f.photos.createBatch(f.user.id, 'collect', randomUUID(), null, 'batch')
    batch = await f.photos.savePage(f.user.id, batch.id, { mimetype: 'image/png', buffer: f.image } as Express.Multer.File, randomUUID())
    const secondImage = await sharp({ create: { width: 65, height: 48, channels: 3, background: '#fff' } }).png().toBuffer()
    batch = await f.photos.savePage(f.user.id, batch.id, { mimetype: 'image/png', buffer: secondImage } as Express.Multer.File, randomUUID())
    batch = await f.photos.acquisition(f.user.id, batch.id, 'end', batch.revision, randomUUID())
    batch = await f.agent.transcribe(f.user.id, batch.pages[0].id, { expectedBatchRevision: batch.revision, requestId: randomUUID() })
    f.setHold(gate.promise)
    const inFlight = f.agent.transcribe(f.user.id, batch.pages[1].id, { expectedBatchRevision: batch.revision, requestId: randomUUID() })
    await eventually(async () => (await f.photos.readBatch(f.user.id, batch.id)).pages[1].agent?.status === 'running')
    const running = await f.photos.readBatch(f.user.id, batch.id), first = running.candidates[0]
    await f.photos.recordCandidate(f.user.id, first.id, first.revision, running.revision, randomUUID())
    gate.resolve()
    const finished = await inFlight
    assert.equal(finished.pages[1].agent?.status, 'ready')
    assert.equal(finished.candidates.length, 2)
    assert.equal((await f.photos.listFavorites(f.user.id)).some(item => item.id === first.id), true)
  } finally { gate.resolve(); await f.close() }
})

test('a question can be recorded before the remaining page transcription finishes', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture(), gate = deferred()
  let inFlight: Promise<BatchView> | undefined
  try {
    const first = question('q1'), second = question('q2')
    second.card.title = '计算 2+2'
    f.setResponse({ questions: [first, second] })
    f.setHoldAfterQuestion(gate.promise)
    const batch = await f.stage(), requestId = randomUUID(), notifications: string[] = []
    inFlight = f.agent.transcribeIncremental(f.user.id, batch.pages[0].id, { expectedBatchRevision: batch.revision, requestId }, id => notifications.push(id))
    await eventually(async () => (await f.photos.readBatch(f.user.id, batch.id)).candidates.length === 1)
    const current = await f.photos.readBatch(f.user.id, batch.id), candidate = current.candidates[0]
    assert.equal(current.pages[0].agent?.status, 'running')
    assert.deepEqual(notifications, [candidate.id])
    await f.photos.recordCandidate(f.user.id, candidate.id, candidate.revision, current.revision, randomUUID())
    gate.resolve()
    const complete = await inFlight!
    assert.equal(complete.pages[0].agent?.status, 'ready')
    assert.equal(complete.candidates.length, 2)
    assert.equal(complete.candidates.find(item => item.id === candidate.id)?.status, 'collected')
    assert.equal((await f.photos.listFavorites(f.user.id)).some(item => item.id === candidate.id), true)
  } finally { gate.resolve(); if (inFlight) await inFlight.catch(() => {}); await f.close() }
})

test('an invalid model choice reference stays unjudged before and after whole-page recording', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture(), gate = deferred()
  let inFlight: Promise<BatchView> | undefined
  try {
    const options = ['A', 'B', 'C', 'D'].map(label => ({ label, content: `选项 ${label}` }))
    const base = question('q1', 'correct', 'A、C')
    const first = { ...base, card: { ...base.card, type: 'multiple_choice', options }, assessment: { verdict: 'correct' as const, correctAnswer: 'A,Z', analysis: '错误参考答案的解析' } }
    const second = { ...first, questionKey: 'q2', questionNo: '2', assessment: { verdict: 'correct' as const, correctAnswer: 'AC', analysis: '有效参考答案的解析' } }
    f.setResponse({ questions: [first, second] })
    const pending = { verdict: 'pending', correctAnswer: '', analysis: '' }
    const assertPending = (candidate: BatchView['candidates'][number]) => {
      assert.deepEqual(candidate.review?.current, pending)
      assert.deepEqual(candidate.review?.model, first.assessment)
      assert.deepEqual(candidate.card?.options, options)
      assert.equal(candidate.card?.userAnswer, 'A、C')
      assert.equal(candidate.rawCard?.userAnswer, 'A、C')
      assert.equal(candidate.recognitionEvidence?.complete, true)
      assert.match(candidate.error || '', /参考答案与选项标签或题型不匹配/)
      assert.equal(candidate.selected, false)
    }

    const finalOnly = await f.transcribe(await f.stage())
    const [invalid, valid] = finalOnly.candidates
    assert.equal(finalOnly.pages[0].agent?.status, 'ready')
    assert.equal(invalid.status, 'needs_review')
    assertPending(invalid)
    assert.deepEqual(valid.review?.current, second.assessment)
    const correction = f.reviewCommand(finalOnly, 0, 'correct')
    correction.assessment = second.assessment
    const corrected = await f.photos.reviewWholePageCandidate(f.user.id, invalid.id, correction)
    assert.deepEqual(corrected.candidates[0].review, { model: first.assessment, current: second.assessment, decision: 'correct' })
    assert.equal(corrected.candidates[0].error, null)

    f.setHoldAfterQuestion(gate.promise)
    const staged = await f.stage(f.user.id, true)
    inFlight = f.agent.transcribeIncremental(f.user.id, staged.pages[0].id, { expectedBatchRevision: staged.revision, requestId: randomUUID() }, () => {})
    await eventually(async () => (await f.photos.readBatch(f.user.id, staged.id)).candidates.length === 1)
    const streaming = await f.photos.readBatch(f.user.id, staged.id)
    assert.equal(streaming.pages[0].agent?.status, 'running')
    assert.equal(streaming.candidates[0].status, 'needs_review')
    assertPending(streaming.candidates[0])
    const candidate = streaming.candidates[0], requestId = randomUUID()
    const record = () => f.photos.recordCandidate(f.user.id, candidate.id, candidate.revision, streaming.revision, requestId)
    const receipt = await record()
    gate.resolve()
    await inFlight
    const reread = await f.photos.readBatch(f.user.id, staged.id)
    assert.equal(reread.candidates[0].savedQuestionId, receipt.savedQuestionId)
    assertPending(reread.candidates[0])
    assert.deepEqual(reread.candidates[1].review?.current, second.assessment)
    assert.deepEqual(await record(), receipt)
    const saved = await f.photos.listFavorites(f.user.id)
    assert.equal(saved.length, 1)
    assert.deepEqual(saved[0].assessment, pending)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 0)
    assert.equal(f.calls.length, 2)
    assert.equal(f.verificationCalls.length, 0)
  } finally { gate.resolve(); if (inFlight) await inFlight.catch(() => {}); await f.close() }
})

test('legacy invalid model references are hidden in photo views and replayed receipts without changing stored reviews', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    const options = ['A', 'B', 'C', 'D'].map(label => ({ label, content: `选项 ${label}` }))
    const valid = { verdict: 'correct' as const, correctAnswer: 'A,C', analysis: '当时正确识别的解析' }
    const invalid = { verdict: 'correct' as const, correctAnswer: 'A,Z', analysis: '当时识别错的解析' }
    const correction = { verdict: 'wrong' as const, correctAnswer: 'B,D', analysis: '用户后来核对的解析' }
    const pending = { verdict: 'pending', correctAnswer: '', analysis: '' }
    const questions = ['q1', 'q2', 'q3', 'q4'].map(key => {
      const base = question(key, 'correct', 'A、C')
      return { ...base, card: { ...base.card, type: 'multiple_choice', options }, assessment: valid }
    })
    f.setResponse({ questions })
    const staged = await f.stage(f.user.id, true)
    let batch = await f.agent.transcribeIncremental(f.user.id, staged.pages[0].id, { expectedBatchRevision: staged.revision, requestId: randomUUID() }, () => {})
    const [active, toRecord, manuallyReviewed, validCandidate] = batch.candidates
    await f.photos.recordCandidate(f.user.id, toRecord.id, toRecord.revision, batch.revision, randomUUID())
    batch = await f.photos.readBatch(f.user.id, batch.id)
    const archivedCandidate = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: active.id } })
    const invalidReview = { model: invalid, current: invalid, decision: 'pending' }
    const legacyCard = { ...questions[0].card, userAnswer: 'B,C', correctAnswer: invalid.correctAnswer, analysis: invalid.analysis }
    for (const id of [active.id, toRecord.id]) await f.prisma.photoStudyCandidate.update({ where: { id }, data: {
      card: legacyCard, rawCard: { ...legacyCard, userAnswer: 'A、C' }, review: invalidReview, selected: false,
      recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'user' },
    } })
    await f.prisma.photoStudyCandidate.update({ where: { id: manuallyReviewed.id }, data: { review: { model: invalid, current: correction, decision: 'collect' } } })

    const input = { viewState: { selectedCandidateId: active.id }, expectedRevision: batch.revision }
    const requestId = randomUUID()
    const recordedReceipt = await f.photos.presentation(f.user.id, batch.id, input, requestId)
    const archivedBatch = { ...recordedReceipt, candidates: recordedReceipt.candidates.map(candidate => candidate.id === active.id ? {
      ...candidate, review: invalidReview, status: 'ready', referenceAnswer: { value: invalid.correctAnswer, source: 'model_reference' }, error: null,
    } : candidate) }
    const receiptKey = { userId_operation_requestId: { userId: f.user.id, operation: `batch:presentation:${batch.id}`, requestId } }
    await f.prisma.photoStudyReceipt.update({ where: receiptKey, data: { result: JSON.parse(JSON.stringify(archivedBatch)) } })

    const assertProjection = (view: BatchView) => {
      for (const id of [active.id, toRecord.id]) {
        const item = view.candidates.find(candidate => candidate.id === id)!
        assert.deepEqual(item.review?.current, pending)
        assert.deepEqual(item.review?.model, invalid)
        assert.equal(item.referenceAnswer, undefined)
        assert.equal(item.card?.userAnswer, 'B,C')
        assert.equal(item.rawCard?.userAnswer, 'A、C')
      }
      assert.equal(view.candidates.find(item => item.id === active.id)?.status, 'needs_review')
      assert.equal(view.candidates.find(item => item.id === toRecord.id)?.savedQuestionId, toRecord.id)
      assert.deepEqual(view.candidates.find(item => item.id === manuallyReviewed.id)?.review?.current, correction)
      assert.deepEqual(view.candidates.find(item => item.id === validCandidate.id)?.review?.current, valid)
    }
    assertProjection(await f.photos.readBatch(f.user.id, batch.id))
    assertProjection(await f.photos.presentation(f.user.id, batch.id, input, requestId))
    const saved = await f.photos.listFavorites(f.user.id)
    assert.equal(saved.length, 1)
    assert.equal(saved[0].id, toRecord.id)
    assert.equal(saved[0].card.userAnswer, 'B,C')
    assert.deepEqual(saved[0].assessment, pending)
    const stored = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: active.id } })
    assert.deepEqual(stored.review, invalidReview)
    assert.equal(stored.revision, archivedCandidate.revision)
    const persistedReceipt = await f.prisma.photoStudyReceipt.findUniqueOrThrow({ where: receiptKey })
    assert.deepEqual(persistedReceipt.result, archivedBatch)

    let latest = await f.photos.readBatch(f.user.id, batch.id)
    const learn = (id: string) => f.photos.startTeaching(f.user.id, id, randomUUID(), latest.candidates.find(item => item.id === id)!.revision, latest.revision)
    await assert.rejects(learn(toRecord.id), /题卡不完整/)
    assert.equal(await f.prisma.photoStudySession.count({ where: { candidateId: toRecord.id } }), 0)
    await f.photos.recordCandidate(f.user.id, validCandidate.id, validCandidate.revision, latest.revision, randomUUID())
    latest = await f.photos.readBatch(f.user.id, batch.id)
    const existingSession = await learn(validCandidate.id)
    assert.ok(existingSession.sessionId)
    assert.deepEqual(await f.prisma.photoStudySession.findUnique({ where: { id: existingSession.sessionId }, select: { candidateId: true } }), { candidateId: validCandidate.id })
    await f.prisma.photoStudyCandidate.update({ where: { id: validCandidate.id }, data: { card: legacyCard, review: invalidReview } })
    latest = await f.photos.readBatch(f.user.id, batch.id)
    assert.deepEqual(await learn(validCandidate.id), existingSession)
  } finally { await f.close() }
})

test('desktop solve uses the full page, keeps right-column options and starts one private coach session', { skip: !url, timeout: 20000 }, async () => {
  const options = ['A', 'B', 'C', 'D'].map(label => ({ label, content: `选项 ${label}` }))
  const printedOptions = options.map(({ label, content }) => `${label}. ${content}`).join(' ')
  const f = await fixture(Array.from({ length: 10 }, (_, i) => [`${i + 1}. 原图第 ${i + 1} 题`, printedOptions]).flat())
  try {
    const batch = await f.stage(f.user.id, true, 'teacher'), pageId = batch.pages[0].id
    const firstPass = { verdict: 'correct', correctAnswer: 'B', analysis: '首轮错误结论。' }
    const correct = { verdict: 'correct', correctAnswer: 'A', analysis: '独立计算得到 A。' }
    const questions = Array.from({ length: 10 }, (_, index) => ({
      ...question(`q${index + 1}`, 'pending', index === 0 || index === 4 ? 'B' : index === 2 ? 'A' : ''),
      card: { ...question('q1').card, title: `原图第 ${index + 1} 题`, type: 'single_choice', options, userAnswer: index === 0 || index === 4 ? 'B' : index === 2 ? 'A' : '' },
      assessment: index === 0 || index === 4 ? firstPass : index === 2 || index === 3 ? correct : { verdict: 'pending', correctAnswer: '', analysis: '' },
      ...(index === 1 ? { complete: false, missing: ['缺图'] } : {}),
    }))
    f.setResponse({ questions })
    f.setVerified(new Map<string, { correctAnswer: string; analysis: string }>([
      ['q1', { correctAnswer: 'D', analysis: '独立验算得到 D。' }],
      ['q3', correct],
      ['q4', correct],
    ]))
    const requestId = randomUUID()
    const result = await f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId }, () => {})
    assert.deepEqual(f.verificationCalls.map(items => items.map(item => item.questionKey)), [
      ['q1', 'q3', 'q4'], ['q5', 'q6', 'q7', 'q8', 'q9', 'q10'],
    ])
    assert.equal(f.calls.length, 1)
    const image = f.calls[0].messages.flatMap(message => Array.isArray(message.content) ? message.content : []).find(part => part.type === 'image_url')
    assert.ok(image && image.type === 'image_url')
    const dimensions = await sharp(Buffer.from(image.image_url.url.split(',')[1], 'base64')).metadata()
    assert.deepEqual([dimensions.width, dimensions.height], [64, 48], 'the recognition model gets the whole page')
    assert.equal(result.candidates.length, 10)
    assert.deepEqual(result.candidates[0].card?.options, options)
    assert.equal(result.candidates[9].source?.questionNo, '10')
    const [first, incomplete] = result.candidates
    await assert.rejects(f.photos.startTeaching(f.user.id, incomplete.id, randomUUID(), incomplete.revision, result.revision, true), /尚未完整识别/)
    await assert.rejects(f.photos.startTeaching(f.other.id, first.id, randomUUID(), first.revision, result.revision, true), /不存在/)
    const learned = await f.photos.startTeaching(f.user.id, first.id, randomUUID(), first.revision, result.revision, true)
    const saved = await f.photos.readBatch(f.user.id, result.id)
    assert.deepEqual(saved.candidates.slice(0, 5).map(item => [item.card?.userAnswer, item.review?.current.correctAnswer, item.review?.current.verdict]), [
      ['B', 'D', 'wrong'], ['', '', 'pending'], ['A', 'A', 'correct'], ['', 'A', 'pending'], ['B', '', 'pending'],
    ])
    assert.equal(saved.candidates[0].review?.model.verdict, 'correct', 'retain the first-pass evidence separately')
    assert.equal(saved.candidates[0].sessionId, learned.sessionId)
    assert.equal(saved.candidates[0].verification, null)
    assert.equal(saved.candidates[0].savedQuestionId, null)
    assert.equal(learned.wrongQuestionId, null)
    assert.equal(saved.candidates.filter(item => item.sessionId).length, 1)
    assert.deepEqual(await f.photos.startTeaching(f.user.id, first.id, randomUUID(), saved.candidates[0].revision, saved.revision), learned)
    const reselected = await f.photos.reselectPage(f.user.id, pageId, saved.revision, randomUUID())
    assert.deepEqual(reselected.candidates.map(item => item.id), [first.id], 'reselect keeps the previously learned question')
    const repeated = await f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: reselected.revision, requestId: randomUUID() }, () => {})
    assert.equal(repeated.candidates.length, 10)
    assert.equal(repeated.candidates[0].sessionId, learned.sessionId)

    const intake = await f.stage(f.user.id, true, 'collect')
    const recognized = await f.agent.transcribeIncremental(f.user.id, intake.pages[0].id, { expectedBatchRevision: intake.revision, requestId: randomUUID() }, () => {})
    const teachRequest = f.calls[0], intakeRequest = f.calls.at(-1)!
    assert.deepEqual(teachRequest.messages.slice(0, 2), intakeRequest.messages.slice(0, 2), 'the same page gets the same first-pass recognition instructions')
    assert.deepEqual(teachRequest.tools, intakeRequest.tools)
    assert.equal(teachRequest.modelAlias, intakeRequest.modelAlias)
    assert.deepEqual(f.verificationCalls.slice(2).map(items => items.map(item => item.questionKey)), [
      ['q3', 'q4', 'q5'], ['q6', 'q7', 'q8', 'q9', 'q10'],
    ], 'do not regrade a resumed session or dispatch desktop reference checks for collection')
    assert.deepEqual(result.candidates.map(item => item.card), recognized.candidates.map(item => item.card))
    assert.equal(recognized.candidates[0].review?.current.verdict, 'correct', 'collection retains its original result')
  } finally { await f.close() }
})

test('incremental transcription recovers an expired batch using only the selected range and replays without spending budget', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    const batch = await f.stage(), pageId = batch.pages[0].id
    const prior = await f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    assert.equal(prior.candidates.length, 1)
    const original = prior.candidates[0]
    const second = question('q2')
    second.card.title = '计算 2+2'
    f.setResponse({ questions: [second] })
    const rect = { x: 0, y: 0, width: 16, height: 24 }
    const startedAt = Date.now() - 600_001
    const leaseKey = { userId: f.user.id, operation: `batch:model:${batch.id}`, requestId: 'budget' }
    await f.prisma.photoStudyReceipt.update({ where: { userId_operation_requestId: leaseKey }, data: { result: { startedAt } } })
    const previousCalls = f.calls.length
    const command = { expectedBatchRevision: prior.revision, requestId: randomUUID() }
    await assert.rejects(f.agent.transcribeIncremental(f.user.id, pageId, command, () => {}), /本页已有题目/)
    assert.equal(f.calls.length, previousCalls)
    const result = await f.agent.transcribeIncremental(f.user.id, pageId, command, () => {}, rect)
    const content = f.calls[previousCalls].messages.flatMap(message => Array.isArray(message.content) ? message.content : [])
    const image = content.find(part => part.type === 'image_url')
    assert.ok(image && image.type === 'image_url')
    const dimensions = await sharp(Buffer.from(image.image_url.url.split(',')[1], 'base64')).metadata()
    assert.equal(dimensions.width, rect.width); assert.equal(dimensions.height, rect.height)
    assert.deepEqual(result.candidates.find(item => item.id === original.id)?.card, original.card)
    assert.equal(result.candidates.find(item => item.id === original.id)?.revision, original.revision)
    assert.equal(result.candidates.length, 2)
    const added = result.candidates.find(item => item.source?.questionNo === '2')!
    assert.deepEqual(added.regions, [{ pageId, rect }])
    assert.deepEqual(result.pages[0].agent?.visibleCandidateIds, [original.id, added.id])
    assert.deepEqual(result.pages[0].agent?.region, rect)
    assert.equal(validAgentView(JSON.parse(JSON.stringify(result))), true)
    const calls = f.calls.length
    const replay = await f.agent.transcribeIncremental(f.user.id, pageId, command, () => {}, rect)
    assert.deepEqual(replay.candidates.map(item => item.id), result.candidates.map(item => item.id))
    assert.equal(f.calls.length, calls)
    const receipt = await f.prisma.photoStudyReceipt.findUniqueOrThrow({ where: { userId_operation_requestId: leaseKey } })
    assert.deepEqual(receipt.result, { startedAt, recoveryAttempts: 1 })
  } finally { await f.close() }
})

test('incremental location matches OCR evidence to persisted questions without relying on region order', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    const batch = await f.stage(), pageId = batch.pages[0].id
    const first = question('q1'), second = question('q2'); second.card.title = '计算 2+2'
    f.setResponse({ questions: [first, second] })
    const ocr = { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines: [
      { id: 1, text: '1. 计算1+1', confidence: .9, rect: { x: 100, y: 100, width: 600, height: 80 } },
      { id: 2, text: '2. 计算2+2', confidence: .9, rect: { x: 100, y: 600, width: 600, height: 80 } },
    ] }) }
    f.ai.locateUploadedQuestionImage = async () => [
      { rect: { x: 3, y: 25, width: 55, height: 15 }, materialRects: [] },
      { rect: { x: 3, y: 3, width: 55, height: 15 }, materialRects: [] },
    ]
    const agent = new PhotoPageAgentService(f.prisma, f.ai, f.photos, f.refs, ocr as any), events: string[] = []
    const result = await agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, id => events.push(id))
    const one = result.candidates.find(item => item.source?.questionNo === '1')!, two = result.candidates.find(item => item.source?.questionNo === '2')!
    assert.deepEqual(result.pages[0].agent?.questionFrames?.find(frame => frame.candidateId === one.id)?.regions, [{ pageId, rect: { x: 3, y: 3, width: 55, height: 15 } }])
    assert.deepEqual(result.pages[0].agent?.questionFrames?.find(frame => frame.candidateId === two.id)?.regions, [{ pageId, rect: { x: 3, y: 25, width: 55, height: 15 } }])
    assert.deepEqual(one.regions, []); assert.deepEqual(two.regions, [])
    assert.ok(events.filter(id => id === one.id).length >= 2)
    assert.equal(validAgentView(JSON.parse(JSON.stringify(result))), true)
    await f.photos.recordCandidate(f.user.id, one.id, one.revision, result.revision, randomUUID())
    const current = await f.prisma.photoStudyPage.findUniqueOrThrow({ where: { id: pageId } })
    await f.prisma.photoStudyPage.update({ where: { id: pageId }, data: { agentState: { ...(current.agentState as object), questionFrames: [] } } })
    const restored = await f.photos.readBatch(f.user.id, batch.id)
    assert.deepEqual((restored.candidates.find(item => item.id === one.id) as any).displayRegions, [{ pageId, rect: { x: 3, y: 3, width: 55, height: 15 } }])
    assert.deepEqual(restored.candidates.find(item => item.id === one.id)?.regions, [], 'the saved source remains the complete original page')
  } finally { await f.close() }
})

test('location never changes the source of a question recorded while recognition continues', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture(), gate = deferred()
  let running: Promise<BatchView> | undefined
  try {
    const first = question('q1'), second = question('q2'); second.card.title = '计算 2+2'
    f.setResponse({ questions: [first, second] }); f.setHoldAfterQuestion(gate.promise)
    const ocr = { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines: [
      { id: 1, text: '1. 计算1+1', confidence: .9, rect: { x: 100, y: 100, width: 600, height: 80 } },
      { id: 2, text: '2. 计算2+2', confidence: .9, rect: { x: 100, y: 600, width: 600, height: 80 } },
    ] }) }
    f.ai.locateUploadedQuestionImage = async () => [
      { rect: { x: 3, y: 3, width: 55, height: 15 }, materialRects: [] },
      { rect: { x: 3, y: 25, width: 55, height: 15 }, materialRects: [] },
    ]
    const agent = new PhotoPageAgentService(f.prisma, f.ai, f.photos, f.refs, ocr as any), batch = await f.stage()
    running = agent.transcribeIncremental(f.user.id, batch.pages[0].id, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    await eventually(async () => (await f.photos.readBatch(f.user.id, batch.id)).candidates.length === 1)
    const current = await f.photos.readBatch(f.user.id, batch.id), candidate = current.candidates[0]
    await f.photos.recordCandidate(f.user.id, candidate.id, candidate.revision, current.revision, randomUUID())
    gate.resolve()
    const result = await running
    assert.deepEqual(result.candidates.find(item => item.id === candidate.id)?.regions, [])
    const other = result.candidates.find(item => item.source?.questionNo === '2')!
    assert.deepEqual(result.candidates.find(item => item.id === candidate.id)?.regions, [])
    assert.deepEqual(result.pages[0].agent?.questionFrames?.find(frame => frame.candidateId === candidate.id)?.regions, [{ pageId: batch.pages[0].id, rect: { x: 3, y: 3, width: 55, height: 15 } }])
    assert.deepEqual((result.candidates.find(item => item.id === candidate.id) as any).displayRegions, [{ pageId: batch.pages[0].id, rect: { x: 3, y: 3, width: 55, height: 15 } }])
    assert.deepEqual(result.pages[0].agent?.questionFrames?.find(frame => frame.candidateId === other.id)?.regions, [{ pageId: batch.pages[0].id, rect: { x: 3, y: 25, width: 55, height: 15 } }])
  } finally { gate.resolve(); if (running) await running.catch(() => {}); await f.close() }
})

test('location arriving more than two seconds after transcription still supplies the question frame', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    const batch = await f.stage(), pageId = batch.pages[0].id
    const ocr = { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines: [
      { id: 1, text: '1. 计算1+1', confidence: .9, rect: { x: 100, y: 100, width: 600, height: 80 } },
    ] }) }
    f.ai.locateUploadedQuestionImage = async () => {
      await new Promise(resolve => setTimeout(resolve, 2300))
      return [{ rect: { x: 3, y: 3, width: 55, height: 15 }, materialRects: [] }]
    }
    const agent = new PhotoPageAgentService(f.prisma, f.ai, f.photos, f.refs, ocr as any)
    const result = await agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    assert.equal(result.pages[0].agent?.questionFrames?.length, 1)
  } finally { await f.close() }
})

test('late location cannot attach frames after changing the selected range', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture(), gate = deferred()
  let running: Promise<BatchView> | undefined
  try {
    const batch = await f.stage(f.user.id, true), pageId = batch.pages[0].id, events: string[] = []
    const ocr = { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines: [
      { id: 1, text: '1. 计算1+1', confidence: .9, rect: { x: 100, y: 100, width: 600, height: 80 } },
    ] }) }
    f.ai.locateUploadedQuestionImage = async () => { await gate.promise; return [{ rect: { x: 3, y: 3, width: 55, height: 15 }, materialRects: [] }] }
    const agent = new PhotoPageAgentService(f.prisma, f.ai, f.photos, f.refs, ocr as any)
    running = agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, id => events.push(id))
    await eventually(async () => (await f.photos.readBatch(f.user.id, batch.id)).pages[0].agent?.status === 'ready')
    const ready = await f.photos.readBatch(f.user.id, batch.id), notified = events.length
    await f.photos.reselectPage(f.user.id, pageId, ready.revision, randomUUID())
    gate.resolve()
    const result = await running
    assert.equal(result.pages[0].agent?.questionFrames, undefined)
    assert.equal(events.length, notified, 'late locator did not send a stale refresh')
  } finally { gate.resolve(); if (running) await running.catch(() => {}); await f.close() }
})

test('cancelling recognition prevents late location from publishing frames', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture(), modelGate = deferred(), locatorGate = deferred()
  let running: Promise<BatchView> | undefined, locatorStarted = false
  try {
    const batch = await f.stage(), pageId = batch.pages[0].id, requestId = randomUUID(), events: string[] = []
    f.setHold(modelGate.promise)
    const ocr = { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines: [
      { id: 1, text: '1. 计算1+1', confidence: .9, rect: { x: 100, y: 100, width: 600, height: 80 } },
    ] }) }
    f.ai.locateUploadedQuestionImage = async () => { locatorStarted = true; await locatorGate.promise; return [{ rect: { x: 3, y: 3, width: 55, height: 15 }, materialRects: [] }] }
    const agent = new PhotoPageAgentService(f.prisma, f.ai, f.photos, f.refs, ocr as any)
    running = agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId }, id => events.push(id))
    await eventually(async () => locatorStarted && (await f.photos.readBatch(f.user.id, batch.id)).pages[0].agent?.status === 'running')
    await agent.cancel(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId })
    locatorGate.resolve(); modelGate.resolve()
    const result = await running
    assert.equal(result.pages[0].agent?.questionFrames, undefined)
    assert.deepEqual(events, [])
  } finally { locatorGate.resolve(); modelGate.resolve(); if (running) await running.catch(() => {}); await f.close() }
})

test('desktop recognition keeps consecutive parts that repeat the same numbered table on one saved card', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture(), sent = deferred(), rest = deferred()
  let running: Promise<BatchView> | undefined
  try {
    const batch = await f.stage(f.user.id, true, 'teacher'), pageId = batch.pages[0].id, requestId = randomUUID()
    const table = '| | 第一天 | 第二天 | 第三天 | 第四天 | 第五天 | 第六天 | 第七天 |\n|---|---|---|---|---|---|---|---|\n| 路程(km) | -8 | -12 | -16 | 0 | +22 | +31 | +33 |'
    const part = (key: string, parent: number, number: number, prompt: string, answer: string) => ({
      ...question(key, 'pending', answer), questionNo: `${parent}(${number})`, hasVisualMaterial: true,
      card: { ...question(key).card, type: number === 1 ? 'fill_blank' : 'short_answer', userAnswer: answer,
        title: `以每天行驶50千米为基准，以下是七天的里程偏差。\n\n${table}\n\n(${number}) ${prompt}` },
    })
    const [spread, total, cost, fourth, seventh] = [
      '最多与最少相差多少千米？', '七天共行驶多少千米？', '每100千米耗电15度，每度0.56元，求总费用。',
      '第四天行驶多少千米？', '第七天行驶多少千米？',
    ]
    const printedTable = `以每天行驶50千米为基准，以下是七天的里程偏差。

${table}

`
    f.setPrintedStems([
      { questionKey: 'q1', questionNo: '23', title: `${printedTable}(1) ${spread}
(2) ${total}
(3) ${cost}` },
      { questionKey: 'q4', questionNo: '24(1)', title: `${printedTable}(1) ${fourth}` },
      { questionKey: 'q5', questionNo: '25(2)', title: `${printedTable}(2) ${seventh}` },
    ])
    f.setResponse({ questions: [
      part('q1', 23, 1, spread, '49 千米'), part('q2', 23, 2, total, '350 千米'),
      part('q3', 23, 3, cost, '按122千米计算'), part('q4', 24, 1, fourth, '50 千米'), part('q5', 25, 2, seventh, '83 千米'),
    ] })
    const visible: string[] = []
    f.setHoldAfterQuestion(rest.promise, sent.resolve)
    running = f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId }, id => visible.push(id))
    await Promise.race([sent.promise, running.then(() => assert.fail('recognition ended before the first fragment'))])
    assert.deepEqual(visible, [])
    assert.deepEqual((await f.photos.readBatch(f.user.id, batch.id)).candidates, [])
    rest.resolve()
    const result = await running
    assert.equal(result.pages[0].agent?.status, 'ready')
    const readback = await f.photos.readBatch(f.user.id, batch.id)
    assert.deepEqual(readback.candidates.map(candidate => candidate.source?.questionNo), ['23', '24(1)', '25(2)'])
    const grouped = readback.candidates[0]
    assert.equal(grouped.card?.type, 'short_answer')
    assert.equal(grouped.card?.title.split(table).length, 2)
    assert.match(grouped.card?.title ?? '', /\(1\)[\s\S]+\(2\)[\s\S]+\(3\)/)
    assert.equal(grouped.card?.userAnswer, '（1）49 千米\n（2）350 千米\n（3）按122千米计算')
    assert.equal(grouped.review?.current.verdict, 'pending')
    const sameRequest = await f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId }, () => assert.fail('replayed request cannot publish new fragments'))
    assert.deepEqual(sameRequest.candidates.map(candidate => candidate.id), readback.candidates.map(candidate => candidate.id))
  } finally { rest.resolve(); if (running) await running.catch(() => {}); await f.close() }
})

test('location timeout aborts the extra call without blocking the recognized result', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    const batch = await f.stage(), pageId = batch.pages[0].id
    let cancelled = false
    const ocr = { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines: [
      { id: 1, text: '1. 计算1+1', confidence: .9, rect: { x: 100, y: 100, width: 600, height: 80 } },
    ] }) }
    f.ai.locateUploadedQuestionImage = async (_image: unknown, signal: AbortSignal) => new Promise(resolve => { signal.addEventListener('abort', () => { cancelled = true; resolve([]) }, { once: true }) })
    const agent = new PhotoPageAgentService(f.prisma, f.ai, f.photos, f.refs, ocr as any)
    const result = await agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    assert.equal(result.pages[0].agent?.status, 'ready')
    assert.equal(result.candidates.length, 1)
    assert.equal(result.pages[0].agent?.questionFrames, undefined)
    assert.equal(cancelled, true)
  } finally { await f.close() }
})

test('two concurrent page runs retain their revision fences while questions and frames arrive', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture(), firstGate = deferred(), secondGate = deferred()
  let firstRun: Promise<BatchView> | undefined, secondRun: Promise<BatchView> | undefined
  try {
    // The production budget serializes model calls; exercise the independent
    // database fences under concurrency without changing that budget policy.
    ;(f.refs as any).withBudget = async (_userId: number, _batchId: string, _version: number, action: () => Promise<unknown>) => action()
    let batch = await f.photos.createBatch(f.user.id, 'collect', randomUUID(), null, 'batch', true)
    batch = await f.photos.savePage(f.user.id, batch.id, { mimetype: 'image/png', buffer: f.image } as Express.Multer.File, randomUUID())
    const secondImage = await sharp({ create: { width: 65, height: 48, channels: 3, background: '#fff' } }).png().toBuffer()
    batch = await f.photos.savePage(f.user.id, batch.id, { mimetype: 'image/png', buffer: secondImage } as Express.Multer.File, randomUUID())
    batch = await f.photos.acquisition(f.user.id, batch.id, 'end', batch.revision, randomUUID())
    const ocr = { recognizeImageLayout: async () => ({ version: 1, coordinateSpace: 'normalized_1000', lines: [
      { id: 1, text: '1. 计算1+1', confidence: .9, rect: { x: 100, y: 100, width: 600, height: 80 } },
    ] }) }
    f.ai.locateUploadedQuestionImage = async () => [{ rect: { x: 3, y: 3, width: 55, height: 15 }, materialRects: [] }]
    const agent = new PhotoPageAgentService(f.prisma, f.ai, f.photos, f.refs, ocr as any)
    f.setHold(firstGate.promise)
    firstRun = agent.transcribeIncremental(f.user.id, batch.pages[0].id, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    await eventually(async () => f.calls.length === 1)
    const afterFirstClaim = await f.photos.readBatch(f.user.id, batch.id)
    f.setHold(secondGate.promise)
    secondRun = agent.transcribeIncremental(f.user.id, batch.pages[1].id, { expectedBatchRevision: afterFirstClaim.revision, requestId: randomUUID() }, () => {})
    await eventually(async () => f.calls.length === 2)
    firstGate.resolve(); await firstRun
    const midway = await f.photos.readBatch(f.user.id, batch.id)
    assert.equal(midway.pages[0].agent?.status, 'ready')
    assert.equal(midway.pages[0].agent?.questionFrames?.length, 1)
    assert.equal(midway.pages[1].agent?.status, 'running')
    secondGate.resolve(); const done = await secondRun
    assert.deepEqual(done.pages.map(page => page.agent?.status), ['ready', 'ready'])
    assert.deepEqual(done.pages.map(page => page.agent?.questionFrames?.length), [1, 1])
    assert.equal(done.candidates.length, 2)
  } finally { firstGate.resolve(); secondGate.resolve(); if (firstRun) await firstRun.catch(() => {}); if (secondRun) await secondRun.catch(() => {}); await f.close() }
})

test('linked cross-page diagram fulfills its explicitly resolved evidence and permits teacher learning', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    const diagramGap = '下一页中标注长方形边长的图及其数据'
    const productionDiagramGap = '下一页中标注长方形边长的图及具体数据'
    const otherGap = '下一页中标注题干和选项的图'
    const transcribe = (batch: BatchView, page: number) => f.agent.transcribeIncremental(f.user.id, batch.pages[page].id, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    let batch = await f.photos.createBatch(f.user.id, 'teacher', randomUUID(), null, 'batch', true)
    for (const width of [64, 65, 66]) {
      const image = await sharp({ create: { width, height: 48, channels: 3, background: '#fff' } }).png().toBuffer()
      batch = await f.photos.savePage(f.user.id, batch.id, { mimetype: 'image/png', buffer: image } as Express.Multer.File, randomUUID())
    }
    batch = await f.photos.acquisition(f.user.id, batch.id, 'end', batch.revision, randomUUID())
    const first = question('q1', 'pending', '')
    first.card.title = '如下一页图所示，求长方形的周长和面积。'
    const second = question('q2', 'pending', '')
    second.card.title = '如下一页图所示，求另一个长方形的面积。'
    f.setPrintedStems([
      { questionKey: 'q1', questionNo: '1', title: first.card.title },
      { questionKey: 'q2', questionNo: '2', title: second.card.title },
    ])
    f.setResponse({ questions: [
      { ...first, complete: false, missing: [diagramGap, productionDiagramGap], hasVisualMaterial: true },
      { ...second, complete: false, missing: [diagramGap, otherGap], hasVisualMaterial: true },
    ] })
    batch = await transcribe(batch, 0)
    const [firstCandidate, secondCandidate] = batch.candidates
    assert.equal(firstCandidate.card?.title, first.card.title)
    assert.equal(firstCandidate.recognitionEvidence?.complete, false)
    const rect = { x: 100, y: 100, width: 700, height: 600 }
    const material = { role: 'material', rect, answer: '', resolvedMissing: [diagramGap, productionDiagramGap] }
    f.setResponse({ questions: [], supplements: [
      { ...material, candidateId: firstCandidate.id, questionNo: '1' },
      { ...material, candidateId: secondCandidate.id, questionNo: '99' },
    ] })
    batch = await transcribe(batch, 1)
    assert.deepEqual(batch.candidates[1].regions, [])
    f.setResponse({ questions: [], supplements: [
      { role: 'answer', rect, answer: '20 厘米，24 平方厘米', resolvedMissing: [], candidateId: firstCandidate.id, questionNo: '1' },
      { ...material, resolvedMissing: ['长方形图', otherGap], candidateId: secondCandidate.id, questionNo: '2' },
    ] })
    await transcribe(batch, 2)
    batch = await f.photos.readBatch(f.user.id, batch.id)
    const [learnable, incomplete] = batch.candidates
    assert.deepEqual(batch.pages.map(page => page.agent?.status), ['ready', 'ready', 'ready'])
    assert.deepEqual(learnable.regions.map(region => [region.pageId, region.role]), batch.pages.map((page, index) => [page.id, ['stem', 'material', 'answer'][index]]))
    assert.equal(learnable.card?.userAnswer, '20 厘米，24 平方厘米')
    assert.deepEqual(incomplete.regions.map(region => region.role), ['stem', 'material'])
    assert.deepEqual(incomplete.recognitionEvidence?.missing, [diagramGap, otherGap])
    assert.equal(incomplete.recognitionEvidence?.complete, false)
    assert.equal(learnable.recognitionEvidence?.complete, true)
    assert.deepEqual(learnable.recognitionEvidence?.missing, [])
    assert.equal(learnable.error, null)
    const start = (candidate: BatchView['candidates'][number]) => f.photos.startTeaching(f.user.id, candidate.id, randomUUID(), candidate.revision, batch.revision, true)
    await assert.rejects(start(incomplete), /题面尚未完整识别/)
    const { sessionId } = await start(learnable)
    batch = await f.photos.readBatch(f.user.id, batch.id)
    assert.equal(batch.candidates[0].sessionId, sessionId)
    assert.equal(batch.candidates[1].sessionId, null)
  } finally { await f.close() }
})

test('reselect of a fully recorded page still allows the model to return reusable questions', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    const batch = await f.stage(f.user.id, true), pageId = batch.pages[0].id, ids = Array.from({ length: 20 }, () => randomUUID())
    for (const [index, id] of ids.entries()) {
      const item = question(`q${index + 1}`)
      await f.prisma.photoStudyCandidate.create({ data: { id, batchId: batch.id, regions: [], source: { kind: 'whole_page', pageId, questionKey: item.questionKey, questionNo: item.questionNo }, card: item.card, review: { model: item.assessment, current: item.assessment, decision: 'pending' }, status: 'collected' } })
      await f.prisma.photoSavedQuestion.create({ data: { candidateId: id, userId: f.user.id } })
    }
    const result = await f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    const input = f.calls[0].messages.flatMap(message => Array.isArray(message.content) ? message.content : []).find(part => part.type === 'text')
    assert.ok(input && input.type === 'text'); assert.match(input.text, /还能容纳 20 道题/)
    assert.equal(result.pages[0].agent?.status, 'ready')
    assert.equal(result.candidates.length, 20)
    assert.deepEqual(result.pages[0].agent?.visibleCandidateIds, [ids[0]])
  } finally { await f.close() }
})

test('changed recognition with the same page and number warns without blocking recording', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    let batch = await f.stage(f.user.id, true), pageId = batch.pages[0].id
    batch = await f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    const original = batch.candidates[0]
    await f.photos.recordCandidate(f.user.id, original.id, original.revision, batch.revision, randomUUID())
    batch = await f.photos.readBatch(f.user.id, batch.id)
    batch = await f.photos.reselectPage(f.user.id, pageId, batch.revision, randomUUID())
    const changed = question('q1'); changed.card.title = '计算 1+2'
    f.setResponse({ questions: [changed] })
    batch = await f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    const next = batch.candidates.find(item => item.id !== original.id)!
    assert.equal(next.possibleDuplicate, true)
    assert.equal(next.savedQuestionId, null)
    await f.photos.recordCandidate(f.user.id, next.id, next.revision, batch.revision, randomUUID())
    const reread = await f.photos.readBatch(f.user.id, batch.id)
    assert.equal(reread.candidates.find(item => item.id === next.id)?.savedQuestionId, next.id)
    assert.equal(reread.candidates.find(item => item.id === next.id)?.possibleDuplicate, undefined)
    assert.equal((await f.photos.listFavorites(f.user.id)).length, 2)
    assert.equal(validAgentView(JSON.parse(JSON.stringify(reread))), true)
  } finally { await f.close() }
})

test('multiple identical saved candidates are not silently merged by array order', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    const batch = await f.stage(f.user.id, true), pageId = batch.pages[0].id, item = question('q1')
    for (let index = 0; index < 2; index++) {
      const id = randomUUID()
      await f.prisma.photoStudyCandidate.create({ data: { id, batchId: batch.id, regions: [], source: { kind: 'whole_page', pageId, questionKey: item.questionKey, questionNo: item.questionNo }, card: item.card, review: { model: item.assessment, current: item.assessment, decision: 'pending' }, status: 'collected' } })
      await f.prisma.photoSavedQuestion.create({ data: { candidateId: id, userId: f.user.id } })
    }
    const result = await f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    assert.equal(result.candidates.length, 3)
    const current = result.candidates.find(candidate => candidate.status !== 'collected')!
    assert.equal(current.possibleDuplicate, true)
    assert.deepEqual(result.pages[0].agent?.visibleCandidateIds, [current.id])
  } finally { await f.close() }
})

test('retry reuses a uniquely matching unrecorded user edit without overwriting it', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    let batch = await f.stage(f.user.id, true), pageId = batch.pages[0].id
    batch = await f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    const candidate = batch.candidates[0]
    batch = await f.photos.editRecordedAnswer(f.user.id, candidate.id, '我的作答', candidate.revision, batch.revision, randomUUID())
    batch = await f.photos.reselectPage(f.user.id, pageId, batch.revision, randomUUID())
    assert.equal(batch.candidates.find(item => item.id === candidate.id)?.card?.userAnswer, '我的作答')
    batch = await f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    assert.deepEqual(batch.pages[0].agent?.visibleCandidateIds, [candidate.id])
    assert.equal(batch.candidates.length, 1)
    assert.equal(batch.candidates[0].card?.userAnswer, '我的作答')
    assert.equal(batch.candidates[0].recognitionEvidence?.source, 'user')
  } finally { await f.close() }
})

test('a prior unrecorded user edit remains recoverable when new recognition cannot match it', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    let batch = await f.stage(f.user.id, true), pageId = batch.pages[0].id
    batch = await f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    const candidate = batch.candidates[0]
    batch = await f.photos.editRecordedAnswer(f.user.id, candidate.id, '保留我的作答', candidate.revision, batch.revision, randomUUID())
    batch = await f.photos.reselectPage(f.user.id, pageId, batch.revision, randomUUID())
    assert.equal(batch.pages[0].agent, null)
    assert.equal(batch.candidates.find(item => item.id === candidate.id)?.recognitionEvidence?.source, 'user')
    const changed = question('q1'); changed.card.title = '无法确认是否相同的题面'
    f.setResponse({ questions: [changed] })
    batch = await f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    assert.equal(batch.candidates.find(item => item.id === candidate.id)?.card?.userAnswer, '保留我的作答')
    assert.equal(batch.pages[0].agent?.visibleCandidateIds?.includes(candidate.id), false)
    assert.equal(batch.candidates.length, 2)
    const previous = batch.candidates.find(item => item.id === candidate.id)!
    await f.photos.recordCandidate(f.user.id, previous.id, previous.revision, batch.revision, randomUUID())
    assert.equal((await f.photos.listFavorites(f.user.id)).some(item => item.id === candidate.id && item.card.userAnswer === '保留我的作答'), true)
  } finally { await f.close() }
})

test('full batch reports retained user edits and offers a new batch without deleting drafts', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    const batch = await f.stage(f.user.id, true), pageId = batch.pages[0].id
    for (let index = 0; index < 20; index++) {
      const item = question(`q${index + 1}`)
      await f.prisma.photoStudyCandidate.create({ data: { batchId: batch.id, regions: [], source: { kind: 'whole_page', pageId, questionKey: item.questionKey, questionNo: item.questionNo }, card: { ...item.card, userAnswer: `我的作答${index}` }, review: { model: item.assessment, current: item.assessment, decision: 'pending' }, recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'user' }, status: 'ready' } })
    }
    f.setResponse({ questions: [question('q21')] })
    const result = await f.agent.transcribeIncremental(f.user.id, pageId, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    assert.equal(result.pages[0].agent?.status, 'failed')
    assert.match(result.pages[0].agent?.message || '', /此前编辑的题已保留.*返回错题本.*再次拍题开始新一批/)
    assert.equal(result.candidates.length, 20)
    assert.equal(result.candidates.every(candidate => candidate.recognitionEvidence?.source === 'user' && candidate.card?.userAnswer.startsWith('我的作答')), true)
  } finally { await f.close() }
})

test('changing a selected range preserves recorded questions and does not duplicate a recognized saved question', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    const first = question('q1'), oldSecond = question('q2')
    oldSecond.card.title = '旧范围第二题'
    f.setResponse({ questions: [first, oldSecond] })
    let batch = await f.stage()
    await f.prisma.photoStudyBatch.update({ where: { id: batch.id }, data: { contractVersion: 3 } })
    batch = await f.agent.transcribeIncremental(f.user.id, batch.pages[0].id, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    const savedId = batch.candidates[0].id, outsideId = batch.candidates[1].id
    await f.photos.recordCandidate(f.user.id, savedId, batch.candidates[0].revision, batch.revision, randomUUID())
    batch = await f.photos.readBatch(f.user.id, batch.id)
    await f.photos.recordCandidate(f.user.id, outsideId, batch.candidates[1].revision, batch.revision, randomUUID())
    batch = await f.photos.readBatch(f.user.id, batch.id)
    batch = await f.photos.reselectPage(f.user.id, batch.pages[0].id, batch.revision, randomUUID())
    assert.deepEqual(new Set(batch.candidates.map(candidate => candidate.id)), new Set([savedId, outsideId]))
    const fresh = question('q3'); fresh.card.title = '新范围第三题'
    f.setResponse({ questions: [first, fresh] })
    batch = await f.agent.transcribeIncremental(f.user.id, batch.pages[0].id, { expectedBatchRevision: batch.revision, requestId: randomUUID() }, () => {})
    assert.equal(batch.candidates.length, 3)
    assert.equal(batch.candidates.filter(candidate => candidate.id === savedId).length, 1)
    assert.equal((await f.photos.listFavorites(f.user.id)).some(item => item.id === savedId), true)
    assert.ok(batch.pages[0].agent?.visibleCandidateIds?.includes(savedId))
    assert.ok(!batch.pages[0].agent?.visibleCandidateIds?.includes(outsideId))
    assert.equal(batch.pages[0].agent?.visibleCandidateIds?.length, 2)
  } finally { await f.close() }
})

test('correcting a recorded answer preserves successive versions and requires review before re-recording', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    const choice = { ...question('q1', 'wrong', 'B'), card: { title: '1+1等于多少', type: 'single_choice', subject: '数学', options: [{ label: 'A', content: '2' }, { label: 'B', content: '3' }], userAnswer: 'B' }, assessment: { verdict: 'wrong' as const, correctAnswer: 'A', analysis: '1+1等于2。' } }
    f.setResponse({ questions: [choice] })
    const staged = await f.stage()
    await f.prisma.photoStudyBatch.update({ where: { id: staged.id }, data: { contractVersion: 3 } })
    let batch = await f.agent.transcribeIncremental(f.user.id, staged.pages[0].id, { expectedBatchRevision: staged.revision, requestId: randomUUID() }, () => {})
    const id = batch.candidates[0].id
    await f.photos.recordCandidate(f.user.id, id, batch.candidates[0].revision, batch.revision, randomUUID())
    batch = await f.photos.readBatch(f.user.id, batch.id)
    const original = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id } })
    const originalPage = await f.prisma.photoStudyPage.findUniqueOrThrow({ where: { id: batch.pages[0].id } })
    const attempts = await f.prisma.learnerQuestionAttempt.count({ where: { learnerId: f.user.id } })
    const editId = randomUUID()
    const edit = (actor: number, confirm = true, requestId = editId) => f.photos.editRecordedAnswer(
      actor, id, 'A', original.revision, batch.revision, requestId, confirm)
    const record = (view: BatchView, confirm = true, requestId = randomUUID()) => f.photos.recordCandidate(
      f.user.id, view.candidates[0].id, view.candidates[0].revision, view.revision, requestId, confirm)
    const status = (expected: number) => (error: { getStatus?: () => number }) => error.getStatus?.() === expected
    await assert.rejects(edit(f.other.id), status(404))
    const revised = await edit(f.user.id)
    const next = revised.candidates[0]
    assert.notEqual(next.id, id, 'editing a collected original must create a distinct revision')
    assert.equal(next.status, 'needs_review')
    assert.equal(next.revisionNeedsReview, true)
    assert.equal(next.card?.userAnswer, 'A')
    assert.equal(next.review?.current.verdict, 'pending')
    assert.equal(next.review?.decision, 'pending')
    assert.equal(next.savedQuestionId, null)
    assert.equal(next.sessionId, null)
    assert.equal(next.verification, null)
    assert.deepEqual(next.lineage, { predecessorIds: [id] })
    const old = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id } })
    assert.equal(old.status, 'superseded')
    assert.deepEqual(old.lineage, { successorIds: [next.id] })
    assert.deepEqual(old.card, original.card)
    assert.deepEqual(old.rawCard, original.rawCard)
    assert.deepEqual(old.verification, original.verification)
    assert.deepEqual(old.source, original.source)
    assert.equal((await f.prisma.photoStudyPage.findUniqueOrThrow({ where: { id: originalPage.id } })).sha256, originalPage.sha256)
    assert.deepEqual(revised.pages[0].agent?.visibleCandidateIds, [next.id])
    assert.deepEqual((await edit(f.user.id)).candidates.map(item => item.id), [next.id])
    assert.equal(await f.prisma.photoStudyCandidate.count({ where: { batchId: revised.id } }), 2)
    await assert.rejects(edit(f.user.id, false, randomUUID()), status(409))
    await assert.rejects(f.photos.recordCandidate(f.user.id, id, old.revision, revised.revision, randomUUID()), status(409))
    await assert.rejects(record(revised, false), status(409))
    assert.deepEqual(await f.photos.listFavorites(f.user.id), [])
    const recordId = randomUUID()
    assert.equal((await record(revised, true, recordId)).savedQuestionId, next.id)
    assert.equal((await record(revised, true, recordId)).savedQuestionId, next.id)
    assert.deepEqual((await f.photos.listFavorites(f.user.id)).map(item => [item.id, item.card.userAnswer]), [[next.id, 'A']])
    const recorded = await f.photos.readBatch(f.user.id, revised.id)
    const teacherId = randomUUID()
    const start = () => f.photos.startTeaching(f.user.id, next.id, teacherId, recorded.candidates[0].revision, recorded.revision)
    const target = { kind: 'photo-session' as const, id: (await start()).sessionId }
    const store = new PrismaQuestionCoachingStore(f.prisma, {} as any)
    const session = await store.load(f.user.id, target)
    const originalState = session.coachingState!
    await assert.rejects(f.photos.editRecordedAnswer(
      f.user.id, next.id, 'B', recorded.candidates[0].revision, recorded.revision, randomUUID()), status(409))
    const secondEditId = randomUUID()
    const correctAgain = () => f.photos.editRecordedAnswer(
      f.user.id, next.id, 'B', recorded.candidates[0].revision, recorded.revision, secondEditId, true)
    const cancelReference = f.refs.cancel.bind(f.refs)
    f.refs.cancel = async () => { throw new Error('simulated failure after version and page updates') }
    try {
      await assert.rejects(correctAgain(), /simulated failure after version and page updates/)
    } finally {
      f.refs.cancel = cancelReference
    }
    const rolledBack = await f.photos.readBatch(f.user.id, revised.id)
    assert.equal(rolledBack.revision, recorded.revision)
    assert.deepEqual(rolledBack.pages[0].agent?.visibleCandidateIds, [next.id])
    assert.deepEqual(rolledBack.candidates.map(item => [item.id, item.status, item.card?.userAnswer]), [[next.id, 'collected', 'A']])
    assert.deepEqual((await f.photos.listFavorites(f.user.id)).map(item => item.id), [next.id])
    assert.equal(await f.prisma.photoStudyCandidate.count({ where: { batchId: revised.id } }), 2)
    assert.deepEqual(await store.load(f.user.id, target).then(row => row.coachingState), originalState)
    const third = await correctAgain()
    assert.equal(third.candidates[0].sessionId, null)
    assert.equal(third.candidates[0].revisionNeedsReview, true)
    await assert.rejects(start(), status(409))
    await assert.rejects(store.compareAndSwap(f.user.id, target, originalState,
      { ...originalState, version: originalState.version + 1 }, session.coachingRevision), status(409))
    const history = await store.load(f.user.id, target)
    assert.deepEqual(history.coachingState, { ...originalState, historicalVersion: true })
    assert.equal(history.coachingRevision, session.coachingRevision! + 1)
    assert.deepEqual(third.candidates[0].lineage, { predecessorIds: [next.id] })
    const middle = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: next.id } })
    assert.deepEqual(middle.lineage, { predecessorIds: [id], successorIds: [third.candidates[0].id] })
    assert.deepEqual(await f.photos.listFavorites(f.user.id), [])
    assert.equal(await f.prisma.photoSavedQuestion.count({ where: { userId: f.user.id } }), 2)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 0)
    assert.equal(await f.prisma.learnerQuestionAttempt.count({ where: { learnerId: f.user.id } }), attempts)
  } finally { await f.close() }
})
