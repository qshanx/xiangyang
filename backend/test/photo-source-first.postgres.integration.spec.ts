import 'reflect-metadata'
import { test, type TestContext } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { Prisma, PrismaClient } from '@prisma/client'
import { photoOfficialRoute } from '../src/ai-models/adapters/photo-official-chat-completion.adapter'
import { modelAgentFingerprint } from '../src/learning-core/coach-agent/coach-agent-capability'
import { syntheticAgentEvidence } from './fixtures/coach-agent-evidence'
import sharp = require('sharp')
import { AdapterRegistry } from '../src/ai-models/adapters/adapter-registry'
import { AiCallStatisticsService } from '../src/ai-models/ai-call-statistics.service'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionNotebookOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import { encrypt } from '../src/common/crypto.util'
import { StudentNotebooksService } from '../src/student/notebooks/student-notebooks.service'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { PhotoRecognitionService } from '../src/student/photo-study/photo-recognition.service'
import { PhotoReferenceService } from '../src/student/photo-study/photo-reference.service'
import { PhotoCollectionService } from '../src/student/photo-study/photo-collection.service'
import type { BatchView, QuestionVerification } from '../src/student/photo-study/photo-study.types'

const url = process.env.PHOTO_STUDY_TEST_DATABASE_URL
const reference = { solvable: true, correctAnswer: 'x=3，y=1', analysis: '第二式得 x=y+2，代入第一式得 3y=3，因此 y=1，x=3。' }
const verification: QuestionVerification = { complete: true, structureConfirmed: true, missing: [], answerStatus: 'readable', source: 'image' }
const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done }); return { promise, resolve } }
async function within<T>(promise: Promise<T>, message: string, ms = 2000): Promise<T> {
  let timer!: ReturnType<typeof setTimeout>
  try { return await Promise.race([promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms) })]) }
  finally { clearTimeout(timer) }
}
async function eventually(check: () => Promise<boolean>, message: string) {
  const deadline = Date.now() + 4000
  do { if (await check()) return; await delay(20) } while (Date.now() < deadline)
  assert.fail(message)
}
const receiptWhere = (userId: number, candidateId: string) => ({ userId_operation_requestId: { userId, operation: `candidate:reference:${candidateId}`, requestId: 'current' } })
const observe = <T>(promise: Promise<T>) => promise.then(value => ({ value, error: undefined }), error => ({ value: undefined, error }))

/** Barriers surround real Prisma operations; business methods and database locks stay intact. */
function transactionBarrier(prisma: PrismaClient, hook: (phase: 'before' | 'after', operation: string, args: any[]) => Promise<void>): PrismaClient {
  return new Proxy(prisma, {
    get(client, key) {
      if (key !== '$transaction') { const value = Reflect.get(client, key); return typeof value === 'function' ? value.bind(client) : value }
      return (action: (tx: any) => Promise<unknown>, options?: any) => client.$transaction(tx => action(new Proxy(tx, {
        get(target, property) {
          const value = Reflect.get(target, property)
          if (typeof value === 'function') return async (...args: any[]) => {
            await hook('before', String(property), args)
            const result = await value.apply(target, args)
            await hook('after', String(property), args)
            return result
          }
          if (!['photoStudyCandidate', 'photoStudyBatch', 'photoStudyReceipt'].includes(String(property))) return value
          return new Proxy(value, { get(delegate, method) {
            const operation = `${String(property)}.${String(method)}`, call = Reflect.get(delegate, method)
            if (typeof call !== 'function') return call
            return async (...args: any[]) => {
              await hook('before', operation, args)
              const result = await call.apply(delegate, args)
              await hook('after', operation, args)
              return result
            }
          } })
        },
      })), options)
    },
  })
}

/** All business services and Prisma writes are real; only the external provider fetch is controlled. */
async function fixture(provider: 'deepseek' | 'zhipu' = 'deepseek') {
  assert.equal(new URL(url!).hostname, '127.0.0.1')
  assert.equal(new URL(url!).pathname, '/photo_study_test')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  process.env.ENCRYPTION_KEY ||= 'photo-source-first-synthetic-encryption-key'
  const user = await prisma.user.create({ data: { username: `source-${randomUUID()}`, password: 'synthetic', name: 'source-first' } })
  const other = await prisma.user.create({ data: { username: `foreign-${randomUUID()}`, password: 'synthetic', name: 'other' } })
  const endpoint = provider === 'deepseek' ? 'https://api.deepseek.com/v1/chat/completions' : 'https://open.bigmodel.cn/api/paas/v4/chat/completions'
  const model = await prisma.aiModel.create({ data: { name: `source-first-${user.id}`, provider, modelCode: provider === 'deepseek' ? 'deepseek-flash' : 'glm-5.3-flash', apiEndpoint: endpoint, encryptedApiKey: encrypt('source-first-synthetic-provider-key'), maxTokensLimit: 8192, isActive: 1, isDefault: 1, sortOrder: -2_000_000_000, connectionStatus: 1, allowStudentSelect: 1 } })
  const notebooks = new StudentNotebooksService(prisma, createPrismaWrongQuestionNotebookOwner(prisma))
  const book = await notebooks.create(user.id, { name: '参考任务测试' })
  const sourceRequests: any[] = [], referenceRequests: Array<{ body: any; signal: AbortSignal }> = []
  const responses = new Map<string, Array<ReturnType<typeof deferred<unknown>>>>()
  const unexpectedReferenceRequests: string[] = []
  let nextSource: any, sourceHold: Promise<void> | undefined, sequence = 0, sourceFailure = false, agentStream: string | undefined
  let rejectSourceRequest = false
  const ai = new StudentWrongQuestionAiAnalysisService(prisma, new AdapterRegistry(), {} as any, ChatGatewayRouting.disabled(), async (destination, options) => {
    assert.equal(destination, endpoint)
    assert.ok(options?.signal)
    const body = JSON.parse(options!.body as string)
    if (rejectSourceRequest) {
      sourceRequests.push(body)
      return new Response('synthetic provider secret', { status: 429 })
    }
    if (body.stream) {
      sourceRequests.push(body)
      assert.ok(agentStream, 'every Agent dispatch has an explicitly configured stream')
      return new Response(agentStream, { headers: { 'content-type': 'text/event-stream' } })
    }
    let result: unknown
    if (body.messages.some((message: any) => Array.isArray(message.content))) {
      if (sourceFailure) { sourceFailure = false; throw new Error('synthetic provider connection interrupted') }
      const card = structuredClone(nextSource), hold = sourceHold
      sourceRequests.push(body)
      if (hold) await hold
      result = body.messages[0].content.includes('整页首次判读协议') && card.kind !== 'regions' ? { kind: 'single', questionCount: 1, question: card } : card
    } else {
      const input = JSON.parse(body.messages[1].content)
      referenceRequests.push({ body, signal: options!.signal! })
      const response = responses.get(input.title)?.shift()
      if (!response) unexpectedReferenceRequests.push(input.title)
      assert.ok(response, 'every reference dispatch must correspond to an explicitly released provider response')
      result = await response.promise
    }
    return Response.json({ choices: [{ message: { content: JSON.stringify(result) } }] })
  })
  const refs = new PhotoReferenceService(prisma, ai), workers = [refs]
  const owner = createPrismaPhotoCollectionOwner(prisma)
  const photos = new PhotoStudyService(prisma, notebooks, owner, undefined, refs)
  const recognition = new PhotoRecognitionService(prisma, ai, photos, refs)
  const collection = new PhotoCollectionService(prisma, ai, owner, refs)
  const image = await sharp({ create: { width: 80, height: 60, channels: 3, background: '#fff' } }).png().toBuffer()
  const task = async (candidateId: string) => (await prisma.photoStudyReceipt.findUniqueOrThrow({ where: receiptWhere(user.id, candidateId) })).result as any
  const budget = async (batchId: string) => (await prisma.photoStudyReceipt.findUniqueOrThrow({ where: { userId_operation_requestId: { userId: user.id, operation: `batch:model:${batchId}`, requestId: 'budget' } } })).result as any
  const stage = async (path: 'crop' | 'page' = 'crop', stopBeforeSourceCommit = false, sourcePatch: Record<string, unknown> = {}, mode: 'collect' | 'teacher' = 'collect') => {
    const key = `source-${++sequence}`
    nextSource = { title: `${key}：解方程组 \\begin{cases}2x+y=7,\\\\x-y=2。\\end{cases}`, type: 'short_answer', options: [], subject: '数学', userAnswer: '原作答', correctAnswer: '不可信图片答案', analysis: '不可信图片解析', stepHints: ['不可信提示'], difficulty: 1, knowledgePoints: [], pitfalls: [], variants: [], diagramDescription: '两个方程须同时成立。', recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } }
    Object.assign(nextSource, sourcePatch)
    const rawTitle = nextSource.title, response = deferred<unknown>()
    responses.set(rawTitle, [response])
    let batch = await photos.createBatch(user.id, mode, `${key}-batch`, mode === 'collect' ? book.id : null)
    batch = await photos.savePage(user.id, batch.id, { mimetype: 'image/png', buffer: image } as Express.Multer.File, `${key}-page`)
    batch = await photos.acquisition(user.id, batch.id, 'end', batch.revision, `${key}-end`)
    const regions = [{ pageId: batch.pages[0].id, rect: { x: 0, y: 0, width: 80, height: 60 } }]
    if (path === 'crop') batch = await photos.createCandidate(user.id, batch.id, regions, batch.revision, `${key}-candidate`)
    const heldSource = deferred<void>(), callsBefore = sourceRequests.length
    sourceHold = stopBeforeSourceCommit ? heldSource.promise : undefined
    const pending = path === 'page' ? recognition.locate(user.id, batch.pages[0].id, batch.revision) : recognition.recognize(user.id, batch.candidates[0].id, batch.candidates[0].revision)
    if (stopBeforeSourceCommit) {
      await eventually(async () => sourceRequests.length === callsBefore + 1, 'source provider was not dispatched')
      await refs.onModuleDestroy()
      heldSource.resolve()
    }
    await within<unknown>(pending, 'source response waited for the blocked reference')
    sourceHold = undefined
    batch = await photos.readBatch(user.id, batch.id)
    const candidate = batch.candidates[0]
    assert.equal(candidate.status, 'source_ready')
    return { batch, candidate, response, regions, rawTitle }
  }
  const verify = async (batch: BatchView) => photos.verifyCandidate(user.id, batch.candidates[0].id, verification, batch.candidates[0].revision, batch.revision, `verify-${randomUUID()}`)
  const command = (batch: BatchView) => ({ expectedBatchRevision: batch.revision, targetNotebookId: book.id, candidates: batch.candidates.map(candidate => ({ id: candidate.id, expectedRevision: candidate.revision })) })
  const restart = () => { const worker = new PhotoReferenceService(prisma, ai); workers.push(worker); return worker }
  return { prisma, user, other, book, ai, refs, photos, recognition, collection, image, sourceRequests, referenceRequests, responses, unexpectedReferenceRequests, stage, task, budget, verify, command, restart, setAgentStream: (value: string) => { agentStream = value }, setSource: (card: unknown) => { nextSource = card }, failSource: () => { sourceFailure = true }, rateLimitSource: () => { rejectSourceRequest = true },
    async close() {
      await Promise.all(workers.map(worker => worker.onModuleDestroy()))
      await prisma.photoStudyReceipt.deleteMany({ where: { userId: user.id } })
      await prisma.aiModel.update({ where: { id: model.id }, data: { isActive: 0 } })
      await prisma.$disconnect()
    },
  }
}
type Fixture = Awaited<ReturnType<typeof fixture>>
async function scenario(t: TestContext, name: string, run: (f: Fixture) => Promise<void>, provider: 'deepseek' | 'zhipu' = 'deepseek') {
  await t.test(name, async () => { const f = await fixture(provider); try { await run(f) } finally { await f.close() } })
}

test('five independent choice questions persist their own options, references and idempotent collections', { skip: !url, timeout: 30_000 }, async () => {
  const f = await fixture()
  try {
    // Synthetic text and controlled provider output exercise the real service/PG path, not image-model accuracy.
    const questions = [
      { title: '1. What is the plural of dog?', contents: ['dog', 'dogs', 'doges'], userAnswer: 'A', correctAnswer: 'B' },
      { title: '2. The sky is ___ today.', contents: ['slow', 'small', 'blue'], userAnswer: 'B', correctAnswer: 'C' },
      { title: '3. I ___ a red pencil.', contents: ['have', 'has', 'having'], userAnswer: 'C', correctAnswer: 'A' },
      { title: '4. Which word is a color?', contents: ['apple', 'green', 'chair'], userAnswer: 'A', correctAnswer: 'B' },
      { title: '5. Two plus one is ___.', contents: ['two', 'four', 'three'], userAnswer: 'B', correctAnswer: 'C' },
    ].map(question => ({ ...question, options: question.contents.map((content, index) => ({ label: 'ABC'[index], content })), analysis: `Independent reference for ${question.title}` }))
    let batch = await f.photos.createBatch(f.user.id, 'collect', 'five-choice-batch', f.book.id)
    batch = await f.photos.savePage(f.user.id, batch.id, { mimetype: 'image/png', buffer: f.image } as Express.Multer.File, 'five-choice-page')
    batch = await f.photos.acquisition(f.user.id, batch.id, 'end', batch.revision, 'five-choice-end')
    f.setSource({ kind: 'regions', coordinateSpace: 'normalized_1000', pageWidth: 80, pageHeight: 60,
      questions: questions.map((_, index) => ({ rect: { x: 100, y: index * 200 + 20, width: 800, height: 150 }, materialRects: [] })) })
    batch = await f.recognition.locate(f.user.id, batch.pages[0].id, batch.revision)
    assert.equal(batch.candidates.length, 5)
    assert.equal(new Set(batch.candidates.map(candidate => candidate.id)).size, 5)
    assert.ok(batch.candidates.every(candidate => candidate.status === 'located' && candidate.card === null))
    assert.equal(await f.prisma.photoStudyCandidate.count({ where: { batchId: batch.id } }), 5)
    const candidateIds = batch.candidates.map(candidate => candidate.id)

    for (const [index, question] of questions.entries()) {
      const candidate = batch.candidates.find(candidate => candidate.id === candidateIds[index])!
      const response = deferred<unknown>()
      f.responses.set(question.title, [response])
      f.setSource({ title: question.title, type: 'single_choice', options: question.options, subject: '英语', userAnswer: question.userAnswer,
        correctAnswer: question.userAnswer, analysis: 'Untrusted answer written on the source image', stepHints: [], difficulty: 1, knowledgePoints: [], pitfalls: [], variants: [],
        recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } })
      const recognized = await f.recognition.recognize(f.user.id, candidate.id, candidate.revision)
      assert.equal(recognized.status, 'source_ready')
      assert.equal(recognized.card!.title, question.title)
      assert.deepEqual(recognized.card!.options, question.options)
      assert.equal(recognized.card!.userAnswer, question.userAnswer)
      assert.equal(recognized.referenceAnswer, undefined)
      const raw = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })
      assert.equal((raw.rawCard as any).correctAnswer, '')
      assert.equal((raw.rawCard as any).analysis, '')
      await eventually(async () => f.referenceRequests.length === index + 1, 'independent question reference was not dispatched')
      const input = JSON.parse(f.referenceRequests[index].body.messages[1].content)
      assert.deepEqual(Object.keys(input).sort(), ['diagramDescription', 'options', 'title', 'type'])
      assert.equal(input.title, question.title)
      assert.deepEqual(input.options, question.options)
      response.resolve({ solvable: true, correctAnswer: question.correctAnswer, analysis: question.analysis })
      await eventually(async () => (await f.task(candidate.id)).status === 'ready', 'independent question reference was not persisted')
      await eventually(async () => !(await f.budget(batch.id)).busyUntil, 'reference did not release the batch model budget')
      batch = await f.photos.readBatch(f.user.id, batch.id)
    }

    for (const [index, question] of questions.entries()) {
      const candidate = batch.candidates.find(candidate => candidate.id === candidateIds[index])!
      assert.deepEqual(candidate.card!.options.map(option => option.label), ['A', 'B', 'C'])
      assert.equal(candidate.card!.title, question.title)
      assert.equal(candidate.card!.userAnswer, question.userAnswer)
      assert.deepEqual(candidate.referenceAnswer, { value: question.correctAnswer, source: 'model_reference' })
      batch = await f.photos.verifyCandidate(f.user.id, candidate.id, verification, candidate.revision, batch.revision, `verify-choice-${index}`)
    }
    const command = f.command(batch)
    const collected = await f.collection.collect(f.user.id, batch.id, command, 'collect-five-choices')
    assert.equal(collected.length, 5)
    assert.ok(collected.every(result => result.wrongQuestionId && result.error === null), JSON.stringify(collected))
    assert.equal(new Set(collected.map(result => result.wrongQuestionId)).size, 5)
    assert.deepEqual(await f.collection.collect(f.user.id, batch.id, command, 'collect-five-choices'), collected)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 5)

    batch = await f.photos.readBatch(f.user.id, batch.id)
    assert.equal(batch.status, 'completed')
    assert.deepEqual(batch.candidates.map(candidate => candidate.id), candidateIds)
    for (const [index, question] of questions.entries()) {
      const candidate = batch.candidates[index], result = collected.find(result => result.candidateId === candidate.id)!
      assert.equal(candidate.status, 'collected')
      assert.equal(candidate.wrongQuestionId, result.wrongQuestionId)
      assert.equal(candidate.card!.title, question.title)
      assert.deepEqual(candidate.card!.options, question.options)
      assert.equal(candidate.card!.userAnswer, question.userAnswer)
      const saved = await f.prisma.wrongQuestion.findUniqueOrThrow({ where: { id: result.wrongQuestionId! } })
      assert.equal((saved.uploadCoachCard as any).title, question.title)
      assert.deepEqual((saved.uploadCoachCard as any).options, question.options)
      assert.equal(saved.userAnswer, question.userAnswer)
      assert.equal(saved.correctAnswer, question.correctAnswer)
      assert.equal((saved.uploadCoachCard as any).analysis, question.analysis)
      assert.equal(saved.notebookId, f.book.id)
    }
    assert.equal(f.sourceRequests.length, 6, 'one location request and one recognition request per independent question')
    assert.equal(f.referenceRequests.length, 5)
    assert.deepEqual(f.unexpectedReferenceRequests, [])
  } finally { await f.close() }
})

test('historical verified choice cards cannot bypass option validation through cached references or solutions', { skip: !url, timeout: 30_000 }, async t => {
  const variants: { name: string; labels: string[]; missingContent?: boolean }[] = [
    { name: 'repeated-ABC', labels: ['A', 'B', 'C', 'A', 'B', 'C'] },
    { name: 'case-colliding-labels', labels: ['A', 'a', 'C'] },
    { name: 'over-eight-options', labels: [...'ABCDEFGHI'] },
    { name: 'empty-option-content', labels: ['A', 'B', 'C'], missingContent: true },
  ]
  for (const variant of variants) for (const cached of ['card', 'solution'] as const) await scenario(t, `${variant.name}-${cached}`, async f => {
    const options = ['A', 'B', 'C'].map(label => ({ label, content: `Synthetic answer ${label}` }))
    const staged = await f.stage('crop', false, { title: 'Choose the synthetic answer marked A.', type: 'single_choice', options, userAnswer: 'B' })
    staged.response.resolve({ solvable: true, correctAnswer: 'A', analysis: 'Synthetic independent explanation.' })
    await eventually(async () => (await f.task(staged.candidate.id)).budgetReleased === true, 'reference worker did not finish before the legacy-state fixture')
    const checked = await f.verify(await f.photos.readBatch(f.user.id, staged.batch.id))
    const candidate = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: staged.candidate.id } })
    // Seed a historical ready/verified row that predates intake validation; no production API admits this write.
    const invalidOptions = variant.labels.map((label, index) => ({ label, content: variant.missingContent && index === 1 ? '  ' : `Legacy option ${index + 1}` }))
    await f.prisma.photoStudyReceipt.delete({ where: receiptWhere(f.user.id, candidate.id) })
    await f.prisma.photoStudyCandidate.update({ where: { id: candidate.id }, data: {
      status: 'ready', card: { ...(candidate.card as any), options: invalidOptions, correctAnswer: cached === 'card' ? 'A' : '', analysis: cached === 'card' ? 'Cached card reference.' : '' },
      ...(cached === 'solution' ? { solution: { candidateId: candidate.id, revision: candidate.revision, answer: 'A', explanation: 'Cached solution reference.' } } : {}),
    } })
    const before = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })
    assert.equal((before.verification as any).complete, true)
    assert.equal((before.verification as any).structureConfirmed, true)
    const calls = f.referenceRequests.length
    await assert.rejects(f.collection.solve(f.user.id, candidate.id, candidate.revision, 'legacy-invalid-solve'), /选项|独立题/)
    const rejected = await f.collection.collect(f.user.id, checked.id, f.command(checked), 'legacy-invalid-collect')
    assert.equal(rejected[0].wrongQuestionId, null)
    assert.match(rejected[0].error!, /选项|独立题/)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 0)
    const after = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })
    assert.equal(after.wrongQuestionId, null)
    assert.equal(after.revision, before.revision)
    assert.deepEqual(after.card, before.card)
    assert.deepEqual(after.solution, before.solution)
    assert.equal(f.referenceRequests.length, calls, 'invalid cached cards must fail before calling the model')
    assert.deepEqual(f.unexpectedReferenceRequests, [])
  })
})

test('historical source-ready choice cards cannot enroll using a matching ready reference with repeated options', { skip: !url, timeout: 30_000 }, async () => {
  const f = await fixture()
  try {
    const options = ['A', 'B', 'C'].map(label => ({ label, content: `Synthetic answer ${label}` }))
    const staged = await f.stage('crop', false, { title: 'Choose the synthetic answer marked A.', type: 'single_choice', options, userAnswer: 'B' })
    staged.response.resolve({ solvable: true, correctAnswer: 'A', analysis: 'Synthetic independent explanation.' })
    await eventually(async () => (await f.task(staged.candidate.id)).budgetReleased === true, 'reference worker did not finish before the legacy-state fixture')
    const checked = await f.verify(await f.photos.readBatch(f.user.id, staged.batch.id))
    const candidate = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: staged.candidate.id } }), task = await f.task(candidate.id)
    assert.equal(candidate.status, 'source_ready')
    assert.equal(task.status, 'ready')
    const invalidOptions = [...options, ...options]
    // Old accepted source and its matching durable reference both contain the merged option groups.
    await f.prisma.photoStudyCandidate.update({ where: { id: candidate.id }, data: { card: { ...(candidate.card as any), options: invalidOptions } } })
    await f.prisma.photoStudyReceipt.update({ where: receiptWhere(f.user.id, candidate.id), data: { result: { ...task, source: {
      ...task.source, rawCard: { ...task.source.rawCard, options: invalidOptions }, displayCard: { ...task.source.displayCard, options: invalidOptions },
    } } } })
    const calls = f.referenceRequests.length
    await assert.rejects(f.collection.solve(f.user.id, candidate.id, candidate.revision, 'legacy-source-invalid-solve'), /选项|独立题/)
    const rejected = await f.collection.collect(f.user.id, checked.id, f.command(checked), 'legacy-source-invalid-collect')
    assert.equal(rejected[0].wrongQuestionId, null)
    assert.match(rejected[0].error!, /选项|独立题/)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 0)
    const saved = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })
    assert.equal(saved.status, 'source_ready')
    assert.equal(saved.wrongQuestionId, null)
    assert.equal(saved.solution, null)
    assert.equal(saved.revision, candidate.revision)
    assert.equal(f.referenceRequests.length, calls)
    assert.deepEqual(f.unexpectedReferenceRequests, [])
  } finally { await f.close() }
})

test('manual source edits survive reference and provider failures through retry and collection', { skip: !url, timeout: 30_000 }, async t => {
  for (const edit of ['question', 'answer', 'subject'] as const) for (const failure of ['unsolvable', 'connection'] as const) await scenario(t, `${edit}-${failure}`, async f => {
    const staged = await f.stage('crop', false, { title: '源题：解方程组 2x+y=7，x-y=2。' })
    staged.response.resolve({ solvable: false })
    await eventually(async () => (await f.task(staged.candidate.id)).status === 'unsolvable', 'initial reference did not fail')
    let batch = await f.photos.readBatch(f.user.id, staged.batch.id)
    const edited = { ...batch.candidates[0].card!,
      ...(edit === 'question' ? { title: '补录完整条件：解方程组 2x+y=7，x-y=2。' } : {}),
      ...(edit === 'subject' ? { subject: '人工补录学科' } : { userAnswer: '人工补录原作答：x=1，y=3' }),
    }
    batch = await f.photos.saveCandidate(f.user.id, batch.id, staged.candidate.id, batch.candidates[0].revision, { card: edited }, 'supplement')
    const respond = (title: string, result: unknown, count = 1) => { f.responses.set(title, Array.from({ length: count }, () => { const response = deferred<unknown>(); response.resolve(result); return response })) }
    if (failure === 'connection') f.failSource()
    else {
      respond(staged.rawTitle, { solvable: false }, edited.title === staged.rawTitle ? 2 : 1)
      if (edited.title !== staged.rawTitle) respond(edited.title, { solvable: false })
    }
    const failed = await f.recognition.recognize(f.user.id, staged.candidate.id, batch.candidates[0].revision)
    assert.deepEqual(f.unexpectedReferenceRequests, [])
    assert.equal(failed.status, failure === 'unsolvable' && edit !== 'question' ? 'needs_review' : 'failed')
    // Read from PostgreSQL, rather than relying on the request's in-memory card.
    batch = await f.photos.readBatch(f.user.id, staged.batch.id)
    assert.deepEqual(batch.candidates[0].card, edited)
    const stored = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: staged.candidate.id } })
    assert.equal((stored.rawCard as any).title, staged.rawTitle)
    const blocked = await f.collection.collect(f.user.id, batch.id, f.command(batch), 'blocked-collection')
    assert.equal(blocked[0].wrongQuestionId, null)
    assert.ok(blocked[0].error)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 0)

    f.responses.clear()
    respond(staged.rawTitle, reference)
    if (edited.title !== staged.rawTitle) respond(edited.title, reference)
    const restartedRecognition = new PhotoRecognitionService(f.prisma, f.ai, f.photos, f.refs)
    const recovered = await restartedRecognition.recognize(f.user.id, staged.candidate.id, batch.candidates[0].revision)
    assert.deepEqual(f.unexpectedReferenceRequests, [])
    assert.deepEqual(recovered.card, edited)
    assert.equal(recovered.status, 'ready')
    const input = JSON.parse(f.referenceRequests.at(-1)!.body.messages[1].content)
    assert.equal(input.title, edited.title)
    assert.equal(Object.prototype.hasOwnProperty.call(input, 'userAnswer'), false)
    batch = await f.verify(await f.photos.readBatch(f.user.id, batch.id))
    const command = f.command(batch)
    const collected = await f.collection.collect(f.user.id, batch.id, command, 'recovered-collection')
    assert.ok(collected[0].wrongQuestionId)
    assert.deepEqual(await f.collection.collect(f.user.id, batch.id, command, 'recovered-collection'), collected)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 1)
    const saved = await f.prisma.wrongQuestion.findUniqueOrThrow({ where: { id: collected[0].wrongQuestionId! } })
    assert.equal((saved.uploadCoachCard as any).title, edited.title)
    assert.equal(saved.userAnswer, edited.userAnswer)
    assert.equal((saved.uploadCoachCard as any).subject, edited.subject)
    assert.equal(saved.correctAnswer, reference.correctAnswer)
    assert.equal((saved.uploadCoachCard as any).analysis, reference.analysis)
    assert.equal(saved.notebookId, f.book.id)
  })
})

test('durable source-first services preserve PostgreSQL state, ownership and concurrent commands', { skip: !url, timeout: 90_000 }, async t => {
  await scenario(t, 'DeepSeek empty-analysis crop and page sources wait for one durable reference before teaching and collection', async f => {
    for (const path of ['crop', 'page'] as const) {
      const staged = await f.stage(path, false, { analysis: '' })
      const task = await f.task(staged.candidate.id)
      assert.equal(task.source.model.provider, 'deepseek')
      assert.equal(task.source.rawCard.correctAnswer, '')
      assert.equal(task.source.rawCard.analysis, '')
      const checked = await f.verify(staged.batch), candidate = checked.candidates[0]
      const requestCount = f.sourceRequests.length
      const starting = f.photos.startTeaching(f.user.id, candidate.id, `fallback-${path}`, candidate.revision, checked.revision)
      await eventually(async () => f.referenceRequests.length === requestCount, 'fallback did not start its durable reference')
      assert.equal(await f.prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 0)
      const input = JSON.parse(f.referenceRequests[requestCount - 1].body.messages[1].content)
      assert.deepEqual(Object.keys(input).sort(), ['diagramDescription', 'options', 'title', 'type'])
      assert.equal(input.title, staged.rawTitle)
      staged.response.resolve(reference)
      assert.ok((await within(starting, 'fallback teaching remained blocked')).sessionId)
      const current = await f.photos.readBatch(f.user.id, checked.id)
      const enrolled = await f.collection.collect(f.user.id, current.id, f.command(current), `fallback-collect-${path}`)
      assert.ok(enrolled[0].wrongQuestionId)
      const saved = await f.prisma.wrongQuestion.findUniqueOrThrow({ where: { id: enrolled[0].wrongQuestionId! } })
      assert.equal(saved.correctAnswer, reference.correctAnswer)
      assert.equal((saved.uploadCoachCard as any).analysis, reference.analysis)
      assert.equal(f.referenceRequests.length, requestCount)
      assert.equal((await f.task(candidate.id)).sourceEpoch, task.sourceEpoch)
    }
  })

  await scenario(t, 'teacher opens recognized crop without a human check and another device resumes the same session', async f => {
    const { batch, candidate, response } = await f.stage('crop', false, {}, 'teacher')
    const args = [f.user.id, candidate.id, 'desktop-source-start', candidate.revision, batch.revision, true] as const
    await assert.rejects(f.photos.startTeaching(f.user.id, candidate.id, 'legacy-no-check', candidate.revision, batch.revision), /请核对/)
    const starting = observe(Promise.all([f.photos.startTeaching(...args), f.photos.startTeaching(...args)]))
    await eventually(async () => f.referenceRequests.length === 1, 'reference did not start')
    assert.equal(await f.prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 0)
    response.resolve(reference)
    const result = await within(starting, 'recognized source did not open teaching')
    if (!result.value) throw result.error
    const [first, replay] = result.value
    assert.deepEqual(first, replay)
    const current = await f.photos.readBatch(f.user.id, batch.id)
    assert.equal(current.candidates[0].sessionId, first.sessionId)
    assert.equal(current.candidates[0].verification, null)
    assert.deepEqual(await f.photos.startTeaching(f.user.id, candidate.id, 'resume-existing', current.candidates[0].revision, current.revision), first)
    assert.equal(await f.prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 1)
  })

  await scenario(t, 'crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection', async f => {
    const staged = await f.stage()
    const stored = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: staged.candidate.id } })
    assert.equal((stored.card as any).correctAnswer, '')
    assert.equal((stored.rawCard as any).title, staged.rawTitle)
    assert.notEqual((stored.card as any).title, staged.rawTitle, 'display delimiters must not alter raw solver input')
    assert.equal((stored.recognitionEvidence as any).complete, true)
    const initialTask = await f.task(stored.id), budget = await f.budget(stored.batchId)
    assert.equal(budget.token, initialTask.budget.token)
    assert.equal(initialTask.budget.deadlineAt, budget.busyUntil)
    assert.deepEqual(Object.keys(initialTask.source.model).sort(), ['apiEndpoint', 'id', 'modelCode', 'provider', 'updatedAt'])
    const checked = await f.verify(staged.batch), candidate = checked.candidates[0]
    const starts = Promise.all([f.photos.startTeaching(f.user.id, candidate.id, 'teacher-once', candidate.revision, checked.revision), f.photos.startTeaching(f.user.id, candidate.id, 'teacher-once', candidate.revision, checked.revision)])
    await eventually(async () => f.referenceRequests.length === 1, 'reference did not start')
    await f.prisma.$transaction(async tx => {
      await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '150ms'")
      await tx.$queryRaw`SELECT id FROM photo_study_candidates WHERE id = ${candidate.id}::uuid FOR UPDATE`
    })
    assert.equal(await f.prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 0)
    assert.equal(await f.prisma.photoStudyReceipt.count({ where: { userId: f.user.id, operation: 'teacher:start' } }), 0)
    staged.response.resolve(reference)
    const [first, repeated] = await within(starts, 'teaching did not finish after the reference')
    assert.deepEqual(first, repeated)
    let current = await f.photos.readBatch(f.user.id, checked.id)
    const solved = await f.collection.solve(f.user.id, candidate.id, current.candidates[0].revision, 'solve-same-reference')
    assert.equal(solved.answer, reference.correctAnswer)
    current = await f.photos.readBatch(f.user.id, checked.id)
    const command = f.command(current)
    const enrolled = await f.collection.collect(f.user.id, checked.id, command, 'collect-same-reference')
    assert.ok(enrolled[0].wrongQuestionId, JSON.stringify(enrolled))
    assert.deepEqual(await f.collection.collect(f.user.id, checked.id, command, 'collect-same-reference'), enrolled)
    assert.equal(await f.prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 1)
    const wrong = await f.prisma.wrongQuestion.findUniqueOrThrow({ where: { id: enrolled[0].wrongQuestionId! } })
    assert.equal(wrong.correctAnswer, reference.correctAnswer)
    assert.equal((wrong.uploadCoachCard as any).analysis, reference.analysis)
    assert.equal(f.sourceRequests.length, 1)
    assert.equal(f.referenceRequests.length, 1)
    assert.equal(JSON.parse(f.referenceRequests[0].body.messages[1].content).title, staged.rawTitle)
    assert.equal((await f.task(candidate.id)).sourceEpoch, initialTask.sourceEpoch)
  })

  await scenario(t, 'full-page source supports pending solve and pending collection without duplicate provider calls', async f => {
    const solveStage = await f.stage('page')
    const solve = f.collection.solve(f.user.id, solveStage.candidate.id, solveStage.candidate.revision, 'pending-solve')
    await eventually(async () => f.referenceRequests.length === 1, 'pending solve dispatched an extra reference')
    assert.equal((await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: solveStage.candidate.id } })).solution, null)
    solveStage.response.resolve(reference)
    assert.equal((await within(solve, 'solve remained pending')).answer, reference.correctAnswer)
    const staged = await f.stage('page'), checked = await f.verify(staged.batch), command = f.command(checked)
    const collect = Promise.all([f.collection.collect(f.user.id, checked.id, command, 'pending-collect'), f.collection.collect(f.user.id, checked.id, command, 'pending-collect')])
    await eventually(async () => f.referenceRequests.length === 2, 'pending collection did not share the source job')
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 0)
    staged.response.resolve(reference)
    const results = await within(collect, 'collection remained pending')
    assert.ok(results[0][0].wrongQuestionId, JSON.stringify(results))
    assert.deepEqual(results[0], results[1])
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 1)
    assert.equal(f.sourceRequests.length, 2)
    assert.equal(f.referenceRequests.length, 2)
  })

  await scenario(t, 'subject and student-answer edits keep the task and diagram but invalidate earlier verification and teaching revisions', async f => {
    const staged = await f.stage(), checked = await f.verify(staged.batch), candidate = checked.candidates[0]
    const task = await f.task(candidate.id)
    const waiting = observe(f.photos.startTeaching(f.user.id, candidate.id, 'teacher-before-edit', candidate.revision, checked.revision))
    const edited = await within(f.photos.saveCandidate(f.user.id, checked.id, candidate.id, candidate.revision, { card: { ...candidate.card!, subject: '物理', userAnswer: '重新写的作答' } }, 'edit-nonsolver'), 'reference wait held the candidate edit lock')
    const afterEdit = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })
    assert.equal(afterEdit.verification, null)
    assert.equal(afterEdit.status, 'source_ready')
    assert.equal((afterEdit.card as any).diagramDescription, '两个方程须同时成立。')
    assert.equal((await f.task(candidate.id)).sourceEpoch, task.sourceEpoch)
    assert.equal((await f.task(candidate.id)).fingerprint, task.fingerprint)
    await assert.rejects(f.photos.verifyCandidate(f.user.id, candidate.id, verification, candidate.revision, checked.revision, 'old-verification'), /更新/)
    const rechecked = await f.verify(edited)
    staged.response.resolve(reference)
    const old = await within(waiting, 'old teaching request did not reject after edit')
    assert.ok(old.error)
    assert.match(old.error.message, /更新|核对/)
    const beforeConsume = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })
    assert.equal(beforeConsume.revision, rechecked.candidates[0].revision, 'worker must not increment the editing revision')
    assert.deepEqual(beforeConsume.verification, verification)
    assert.equal((beforeConsume.card as any).userAnswer, '重新写的作答')
    assert.equal((beforeConsume.card as any).correctAnswer, '', 'background reference belongs only to its receipt')
    await f.photos.startTeaching(f.user.id, candidate.id, 'teacher-after-edit', rechecked.candidates[0].revision, rechecked.revision)
    const consumed = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })
    assert.equal((consumed.card as any).subject, '物理')
    assert.equal((consumed.card as any).userAnswer, '重新写的作答')
    assert.equal((consumed.card as any).diagramDescription, '两个方程须同时成立。')
    assert.equal(f.referenceRequests.length, 1)
  })

  await scenario(t, 'title, option content/order, regions, split, merge and abandonment reject late reference commits', async f => {
    for (const change of ['title', 'options', 'option-order', 'regions', 'split', 'merge', 'abandon'] as const) {
      const options = [{ label: 'A', content: 'x=3，y=1' }, { label: 'B', content: 'x=1，y=3' }]
      const staged = await f.stage('crop', false, change === 'options' || change === 'option-order' ? { type: 'single_choice', options, userAnswer: 'B' } : {})
      const checked = await f.verify(staged.batch), candidate = checked.candidates[0]
      await eventually(async () => (await f.task(candidate.id)).status === 'running', `${change}: reference was not claimed`)
      if (change === 'title') await f.photos.saveCandidate(f.user.id, checked.id, candidate.id, candidate.revision, { card: { ...candidate.card!, title: '修改后：解方程 2x=10。' } }, `invalidate-${change}`)
      if (change === 'options' || change === 'option-order') await f.photos.saveCandidate(f.user.id, checked.id, candidate.id, candidate.revision, { card: { ...candidate.card!, options: change === 'options' ? [{ ...options[0], content: 'x=4，y=0' }, options[1]] : [...options].reverse() } }, `invalidate-${change}`)
      if (change === 'regions') await f.photos.saveCandidate(f.user.id, checked.id, candidate.id, candidate.revision, { regions: [{ ...staged.regions[0], rect: { x: 1, y: 0, width: 79, height: 60 }, role: 'material' }] }, `invalidate-${change}`)
      if (change === 'split') await f.photos.changeStructure(f.user.id, checked.id, { expectedRevision: checked.revision, candidates: [{ id: candidate.id, expectedRevision: candidate.revision }], groups: [{ regions: [{ ...staged.regions[0], rect: { x: 0, y: 0, width: 40, height: 60 } }] }, { regions: [{ ...staged.regions[0], rect: { x: 40, y: 0, width: 40, height: 60 } }] }] }, 'invalidate-split')
      if (change === 'merge') {
        const withSecond = await f.photos.createCandidate(f.user.id, checked.id, [{ ...staged.regions[0], rect: { x: 40, y: 0, width: 40, height: 60 } }], checked.revision, 'second-merge-region')
        assert.equal(withSecond.candidates.length, 2)
        const merged = await f.photos.changeStructure(f.user.id, checked.id, { expectedRevision: withSecond.revision, candidates: withSecond.candidates.map(item => ({ id: item.id, expectedRevision: item.revision })), groups: [{ regions: withSecond.candidates.flatMap(item => item.regions) }] }, 'invalidate-merge')
        assert.equal(merged.candidates.length, 1)
        assert.notEqual(merged.candidates[0].id, candidate.id)
        assert.equal(merged.candidates[0].card, null)
        assert.equal(merged.candidates[0].referenceStatus, undefined)
      }
      if (change === 'abandon') await f.photos.abandon(f.user.id, checked.id, checked.revision, 'invalidate-abandon')
      staged.response.resolve(reference)
      await eventually(async () => (await f.task(candidate.id)).budgetReleased === true, `${change}: cancelled task retained its budget`)
      const task = await f.task(candidate.id)
      assert.equal(task.status, 'cancelled', change)
      assert.equal(task.reference, undefined, change)
      await assert.rejects(f.refs.waitForReference(f.user.id, candidate.id), /更新/, change)
      assert.equal(await f.prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 0)
      const stored = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })
      assert.equal(stored.wrongQuestionId, null)
      if (change === 'title') assert.equal((stored.card as any).title, '修改后：解方程 2x=10。')
      if (change === 'options') assert.equal((stored.card as any).options[0].content, 'x=4，y=0')
      if (change === 'option-order') assert.deepEqual((stored.card as any).options.map((option: any) => option.label), ['B', 'A'])
      if (change === 'regions') assert.equal(stored.card, null)
      if (change === 'split' || change === 'merge') assert.equal(stored.status, 'superseded')
    }
    assert.equal(f.referenceRequests.length, 7)
  })

  await scenario(t, 'candidate and batch lock ordering lets abandonment cancel teaching or solve and lets teaching fence a competing edit', async f => {
    const owner = createPrismaPhotoCollectionOwner(f.prisma)
    const notebooks = new StudentNotebooksService(f.prisma, createPrismaWrongQuestionNotebookOwner(f.prisma))
    for (const operation of ['teacher', 'solve'] as const) {
      const staged = await f.stage(), checked = await f.verify(staged.batch), candidate = checked.candidates[0]
      staged.response.resolve(reference)
      await f.refs.waitForReference(f.user.id, candidate.id)
      await eventually(async () => (await f.task(candidate.id)).budgetReleased === true, 'reference worker did not finish before lock contention')
      const candidateLocked = deferred<void>(), batchLocked = deferred<void>(), wantsBatch = deferred<void>()
      const advanceConsumer = deferred<void>(), advanceCancellation = deferred<void>()
      const consumerPrisma = transactionBarrier(f.prisma, async (phase, method, args) => {
        const sql = method === '$queryRaw' ? args[0].join(' ') as string : ''
        if (phase === 'after' && sql.includes('photo_study_candidates') && sql.includes('FOR UPDATE')) { candidateLocked.resolve(); await advanceConsumer.promise }
        if (phase === 'before' && (sql.includes('photo_study_batches') && sql.includes('FOR UPDATE') || method === 'photoStudyBatch.updateMany')) wantsBatch.resolve()
      })
      const cancellationPrisma = transactionBarrier(f.prisma, async (phase, method, args) => {
        if (phase === 'after' && method === 'photoStudyBatch.updateMany' && args[0].data.status === 'abandoned') { batchLocked.resolve(); await advanceCancellation.promise }
      })
      const photos = new PhotoStudyService(consumerPrisma, notebooks, owner, undefined, f.refs)
      const collection = new PhotoCollectionService(consumerPrisma, f.ai, owner, f.refs)
      const cancelling = new PhotoStudyService(cancellationPrisma, notebooks, owner, undefined, f.refs)
      const consumer = observe<unknown>(operation === 'teacher'
        ? photos.startTeaching(f.user.id, candidate.id, `lock-${operation}`, candidate.revision, checked.revision)
        : collection.solve(f.user.id, candidate.id, candidate.revision, `lock-${operation}`))
      let abandoned: ReturnType<typeof observe<BatchView>> | undefined
      try {
        await within(candidateLocked.promise, `${operation}: candidate lock was not acquired`)
        abandoned = observe(cancelling.abandon(f.user.id, checked.id, checked.revision, `cancel-${operation}`))
        await within(batchLocked.promise, `${operation}: abandonment could not acquire the batch`)
        advanceConsumer.resolve()
        await within(wantsBatch.promise, `${operation}: consumer did not serialize with the batch cancellation`)
        const taskLock = `${f.user.id}:candidate:reference:${candidate.id}`
        const [lock] = await f.prisma.$queryRaw<Array<{ acquired: boolean }>>`SELECT pg_try_advisory_xact_lock(hashtextextended(${taskLock}, 0)) AS acquired`
        assert.equal(lock.acquired, true, `${operation}: consumer held the task lock while waiting for the batch, reversing cancellation order`)
        advanceCancellation.resolve()
        const [consumed, cancelled] = await within(Promise.all([consumer, abandoned]), `${operation}: cancellation and consumption deadlocked`)
        assert.equal(cancelled.error, undefined)
        assert.equal(cancelled.value!.status, 'abandoned')
        assert.ok(consumed.error, `${operation}: a cancelled batch was consumed`)
        assert.match(consumed.error.message, /更新|核对|结束/)
        assert.equal((await f.task(candidate.id)).status, 'cancelled')
        const stored = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })
        assert.equal(stored.solution, null)
        assert.equal((stored.card as any).correctAnswer, '')
        assert.equal(await f.prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 0)
      } finally {
        advanceConsumer.resolve(); advanceCancellation.resolve()
        await Promise.allSettled([consumer, ...(abandoned ? [abandoned] : [])])
      }
    }

    const staged = await f.stage(), checked = await f.verify(staged.batch), candidate = checked.candidates[0]
    staged.response.resolve(reference)
    await f.refs.waitForReference(f.user.id, candidate.id)
    const teacherRead = deferred<void>(), editReachedCandidate = deferred<void>(), advanceTeacher = deferred<void>()
    const teacherPrisma = transactionBarrier(f.prisma, async (phase, method, args) => {
      if (phase === 'after' && method === 'photoStudyCandidate.findFirst' && args[0].where.id === candidate.id) { teacherRead.resolve(); await advanceTeacher.promise }
    })
    const editPrisma = transactionBarrier(f.prisma, async (phase, method) => {
      if (phase === 'before' && method === 'photoStudyCandidate.updateMany') editReachedCandidate.resolve()
    })
    const teacher = new PhotoStudyService(teacherPrisma, notebooks, owner, undefined, f.refs)
    const editor = new PhotoStudyService(editPrisma, notebooks, owner, undefined, f.refs)
    const teaching = observe(teacher.startTeaching(f.user.id, candidate.id, 'teach-before-edit-lock', candidate.revision, checked.revision))
    let editing: ReturnType<typeof observe<BatchView>> | undefined
    try {
      await within(teacherRead.promise, 'teaching did not read its locked candidate')
      editing = observe(editor.saveCandidate(f.user.id, checked.id, candidate.id, candidate.revision, { card: { ...candidate.card!, title: '竞争修改：2x=10。' } }, 'edit-after-teach-lock'))
      await within(editReachedCandidate.promise, 'edit did not reach the locked candidate')
      advanceTeacher.resolve()
      const [taught, edited] = await within(Promise.all([teaching, editing]), 'edit cancellation and teaching deadlocked')
      assert.equal(taught.error, undefined)
      assert.ok(taught.value!.sessionId)
      assert.ok(edited.error)
      assert.match(edited.error.message, /更新|学习记录/)
      assert.equal((await f.task(candidate.id)).status, 'ready', 'a rolled-back edit cannot cancel the authoritative task')
      assert.equal(await f.prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 1)
    } finally { advanceTeacher.resolve(); await Promise.allSettled([teaching, ...(editing ? [editing] : [])]) }
  })

  await scenario(t, 'source committed after worker shutdown is recovered by one of two PostgreSQL lease contenders', async f => {
    const staged = await f.stage('crop', true), before = await f.task(staged.candidate.id)
    assert.equal(before.status, 'pending')
    assert.equal(before.attempt, 0)
    assert.equal(f.referenceRequests.length, 0)
    // This is the durable shape left by a crashed process with an expired claim.
    await f.prisma.photoStudyReceipt.update({ where: receiptWhere(f.user.id, staged.candidate.id), data: { result: { ...before, status: 'running', leaseToken: 'expired-process', leaseUntil: Date.now() - 1, attempt: 1 } } })
    const left = f.restart(), right = f.restart()
    await Promise.all([left.recover(), right.recover(), left.recover()])
    await eventually(async () => f.referenceRequests.length === 1, 'recovery contenders did not dispatch exactly one reference')
    const claimed = await f.task(staged.candidate.id)
    assert.equal(claimed.attempt, 2)
    assert.notEqual(claimed.leaseToken, 'expired-process')
    assert.equal(claimed.sourceEpoch, before.sourceEpoch)
    assert.equal(claimed.budget.deadlineAt, before.budget.deadlineAt)
    staged.response.resolve(reference)
    await within(left.waitForReference(f.user.id, staged.candidate.id), 'recovered reference did not finish')
    await eventually(async () => (await f.task(staged.candidate.id)).budgetReleased === true, 'recovered task did not release original budget')
    assert.equal(f.sourceRequests.length, 1, 'recovery must not repeat image recognition')
    assert.equal(f.referenceRequests.length, 1)
    assert.deepEqual(await f.budget(staged.batch.id), { startedAt: before.budget.startedAt })
  })

  await scenario(t, 'expired operation recovery cannot gain another 45 seconds or release a later budget token', async f => {
    const staged = await f.stage('crop', true), before = await f.task(staged.candidate.id)
    await f.prisma.photoStudyReceipt.update({ where: receiptWhere(f.user.id, staged.candidate.id), data: { result: { ...before, budget: { ...before.budget, deadlineAt: Date.now() - 1 } } } })
    const nextBudget = { startedAt: before.budget.startedAt, token: 'newer-budget-token', busyUntil: Date.now() + 45_000 }
    const budgetWhere = { userId_operation_requestId: { userId: f.user.id, operation: `batch:model:${staged.batch.id}`, requestId: 'budget' } }
    await f.prisma.photoStudyReceipt.update({ where: budgetWhere, data: { result: nextBudget } })
    const worker = f.restart()
    await worker.recover()
    await eventually(async () => (await f.task(staged.candidate.id)).budgetReleased === true, 'expired operation was not settled')
    const expired = await f.task(staged.candidate.id)
    assert.equal(expired.status, 'failed')
    assert.match(expired.error, /45秒/)
    assert.equal(f.referenceRequests.length, 0)
    assert.deepEqual(await f.budget(staged.batch.id), nextBudget)
    assert.equal((await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: staged.candidate.id } })).revision, staged.candidate.revision)
    await f.prisma.photoStudyReceipt.update({ where: budgetWhere, data: { result: { startedAt: Date.now() - 600_001 } } })
    let dispatched = false
    await assert.rejects(worker.withBudget(f.user.id, staged.batch.id, 2, async () => { dispatched = true }), /10分钟/)
    assert.equal(dispatched, false)
  })

  await scenario(t, 'foreign and stale commands reject before waking a durable task', async f => {
    const staged = await f.stage('crop', true), checked = await f.verify(staged.batch), candidate = checked.candidates[0]
    await assert.rejects(f.photos.startTeaching(f.other.id, candidate.id, 'foreign-teacher', candidate.revision, checked.revision), /不存在/)
    await assert.rejects(f.collection.solve(f.other.id, candidate.id, candidate.revision, 'foreign-solve'), /不存在/)
    await assert.rejects(f.collection.collect(f.other.id, checked.id, f.command(checked), 'foreign-collect'), /不存在/)
    await assert.rejects(f.photos.startTeaching(f.user.id, candidate.id, 'stale-teacher', candidate.revision - 1, checked.revision), /更新/)
    await assert.rejects(f.collection.solve(f.user.id, candidate.id, candidate.revision - 1, 'stale-solve'), /更新/)
    await assert.rejects(f.collection.collect(f.user.id, checked.id, { ...f.command(checked), expectedBatchRevision: checked.revision - 1 }, 'stale-collect'), /更新/)
    const task = await f.task(candidate.id)
    assert.equal(task.status, 'pending')
    assert.equal(task.attempt, 0)
    assert.equal(f.referenceRequests.length, 0)
    assert.equal(await f.prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 0)
  })

  await scenario(t, 'strict reference failures preserve complete source and block teaching and enrollment without fallback', async f => {
    for (const result of [{ solvable: false }, { solvable: true, correctAnswer: '3' }]) {
      const staged = await f.stage(), checked = await f.verify(staged.batch), candidate = checked.candidates[0]
      staged.response.resolve(result)
      await eventually(async () => ['failed', 'unsolvable'].includes((await f.task(candidate.id)).status), 'invalid reference became usable')
      await assert.rejects(f.photos.startTeaching(f.user.id, candidate.id, `failed-teach-${candidate.id}`, candidate.revision, checked.revision), /参考答案/)
      const collected = await f.collection.collect(f.user.id, checked.id, f.command(checked), `failed-collect-${candidate.id}`)
      assert.equal(collected[0].wrongQuestionId, null)
      assert.match(collected[0].error!, /参考答案/)
      const stored = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })
      assert.equal((stored.recognitionEvidence as any).complete, true)
      assert.equal((stored.card as any).correctAnswer, '')
      assert.equal(await f.prisma.photoStudySession.count({ where: { candidateId: candidate.id } }), 0)
    }
    assert.equal(f.referenceRequests.length, 2)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 0)
  })
})


test('single-source owner rejects a revoked Agent binding before publishing or enqueueing reference in PostgreSQL', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    const model = await f.prisma.aiModel.findFirstOrThrow({ where: { name: `source-first-${f.user.id}` } })
    const route = photoOfficialRoute(model)
    const capability = { protocolVersion: 1 as const, alias: route.modelAlias, routeRevision: route.routeRevision, configFingerprint: modelAgentFingerprint(model),
      verifiedAt: new Date().toISOString(), tools: true as const, streaming: true as const, vision: true, actualModel: model.modelCode,
      evidence: { ...syntheticAgentEvidence(model.modelCode), environment: 'configured-photo-official' as const } }
    await f.prisma.aiModel.update({ where: { id: model.id }, data: { photoAgentCapability: capability as unknown as Prisma.InputJsonValue } })
    f.ai.recognizePhotoStudyQuestionSource = async () => {
      // Revoke after the controlled provider returns, immediately before the real owner's transaction.
      await f.prisma.aiModel.update({ where: { id: model.id }, data: { photoAgentCapability: Prisma.DbNull } })
      const card: any = { title: '合成撤销后禁止发布的题干', type: 'short_answer', subject: '数学', options: [], userAnswer: '原作答', correctAnswer: '', analysis: '',
        recognitionEvidence: { complete: true, missing: [], answerStatus: 'readable', source: 'image' } }
      return { rawCard: card, displayCard: card, model: { id: model.id, provider: model.provider, modelCode: model.modelCode, apiEndpoint: model.apiEndpoint, updatedAt: model.updatedAt.toISOString() }, requiresReference: true, agentBinding: { modelId: model.id, capability } }
    }
    let batch = await f.photos.createBatch(f.user.id, 'collect', randomUUID(), f.book.id)
    batch = await f.photos.savePage(f.user.id, batch.id, { mimetype: 'image/png', buffer: f.image } as Express.Multer.File, randomUUID())
    batch = await f.photos.acquisition(f.user.id, batch.id, 'end', batch.revision, randomUUID())
    batch = await f.photos.createCandidate(f.user.id, batch.id, [{ pageId: batch.pages[0].id, rect: { x: 0, y: 0, width: 80, height: 60 } }], batch.revision, randomUUID())
    const candidate = batch.candidates[0]
    await assert.rejects(f.recognition.recognize(f.user.id, candidate.id, candidate.revision), /改变|更新/)
    const persisted = await f.prisma.photoStudyCandidate.findUniqueOrThrow({ where: { id: candidate.id } })
    assert.equal(persisted.status, 'failed'); assert.equal(persisted.card, null); assert.equal(persisted.rawCard, null)
    assert.equal(await f.prisma.photoStudyReceipt.findUnique({ where: receiptWhere(f.user.id, candidate.id) }), null)
    assert.equal(f.referenceRequests.length, 0, 'revoked output must never start a reference or collection action')
    const publicView = await f.photos.readBatch(f.user.id, batch.id)
    assert.doesNotMatch(JSON.stringify(publicView), /合成撤销后禁止发布的题干|agentBinding|configFingerprint/)
  } finally { await f.close() }
})


async function verifySourceAgent(f: Fixture) {
  const model = await f.prisma.aiModel.findFirstOrThrow({ where: { name: `source-first-${f.user.id}` } })
  const route = photoOfficialRoute(model)
  const capability = { protocolVersion: 1 as const, alias: route.modelAlias, routeRevision: route.routeRevision, configFingerprint: modelAgentFingerprint(model),
    verifiedAt: new Date().toISOString(), tools: true as const, streaming: true as const, vision: true, actualModel: model.modelCode,
    evidence: { ...syntheticAgentEvidence(model.modelCode), environment: 'configured-photo-official' as const } }
  await f.prisma.aiModel.update({ where: { id: model.id }, data: { photoAgentCapability: capability as unknown as Prisma.InputJsonValue } })
  return model
}
async function stageUnrecognizedSource(f: Fixture) {
  let batch = await f.photos.createBatch(f.user.id, 'collect', randomUUID(), f.book.id)
  batch = await f.photos.savePage(f.user.id, batch.id, { mimetype: 'image/png', buffer: f.image } as Express.Multer.File, randomUUID())
  batch = await f.photos.acquisition(f.user.id, batch.id, 'end', batch.revision, randomUUID())
  return f.photos.createCandidate(f.user.id, batch.id, [{ pageId: batch.pages[0].id, rect: { x: 0, y: 0, width: 80, height: 60 } }], batch.revision, randomUUID())
}
function sourceAgentStream(delta: unknown, finishReason: string) {
  return `data: ${JSON.stringify({ model: 'deepseek-flash', choices: [{ index: 0, delta, finish_reason: finishReason }] })}\n\ndata: [DONE]\n\n`
}

test('single-source report_uncertain uses the actual Runner and official Port then restores the review reason without reference enrollment', { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    await verifySourceAgent(f)
    const reason = '合成题图缺少右侧已知条件，请调整题框或补拍'
    f.setAgentStream(sourceAgentStream({ tool_calls: [{ index: 0, id: 'uncertain-source', type: 'function', function: { name: 'report_uncertain', arguments: JSON.stringify({ reason }) } }] }, 'tool_calls'))
    const batch = await stageUnrecognizedSource(f), candidate = batch.candidates[0]
    const result = await f.recognition.recognize(f.user.id, candidate.id, candidate.revision)
    assert.equal(result.status, 'needs_review'); assert.equal(result.error, reason)
    assert.equal(result.recognitionEvidence?.complete, false); assert.deepEqual(result.recognitionEvidence?.missing, [reason])
    const restored = await f.photos.readBatch(f.user.id, batch.id), saved = restored.candidates.find(item => item.id === candidate.id)!
    assert.equal(saved.status, 'needs_review'); assert.equal(saved.error, reason); assert.deepEqual(saved.recognitionEvidence?.missing, [reason])
    assert.equal(f.sourceRequests.length, 1); assert.ok(f.sourceRequests[0].tools.some((tool: any) => tool.function.name === 'report_uncertain'))
    assert.equal(f.referenceRequests.length, 0); assert.equal(await f.prisma.photoStudyReceipt.findUnique({ where: receiptWhere(f.user.id, candidate.id) }), null)
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 0)
    assert.doesNotMatch(JSON.stringify(restored), /agentBinding|configFingerprint/)
  } finally { await f.close() }
})

const singleSourceFailures = [
  { name: 'unconfigured', failure: 'model_unconfigured' },
  { name: 'empty_response', failure: 'empty_response' },
  { name: 'invalid_response', failure: 'invalid_response' },
  { name: 'agent_rate_limit', failure: 'upstream_rejected', upstreamStatus: 429 },
  { name: 'compatibility_rate_limit', failure: 'upstream_http', upstreamStatus: 429 },
] as const

for (const scenario of singleSourceFailures) test(`single-source ${scenario.name} returns a safe actionable failure through the actual owner and PostgreSQL`, { skip: !url, timeout: 20000 }, async () => {
  const f = await fixture()
  try {
    const { name, failure } = scenario
    const upstreamStatus = 'upstreamStatus' in scenario ? scenario.upstreamStatus : undefined
    const stats = new AiCallStatisticsService(f.prisma)
    const readMetrics = async (traceId?: string) => (await stats.read({ operation: 'photo_question_recognize', traceId })).recent as Array<{ id: number; outcome: string; details: { traceId: string } | null }>
    const metricIds = new Set((await readMetrics()).map(row => row.id))
    if (name !== 'compatibility_rate_limit') {
      const model = await verifySourceAgent(f)
      if (name === 'unconfigured') await f.prisma.aiModel.update({ where: { id: model.id }, data: { isActive: 0 } })
    }
    if (upstreamStatus === 429) f.rateLimitSource()
    if (name === 'empty_response') f.setAgentStream(sourceAgentStream({ content: '' }, 'stop'))
    if (name === 'invalid_response') f.setAgentStream(sourceAgentStream({ tool_calls: [
      { index: 0, id: 'first', type: 'function', function: { name: 'report_uncertain', arguments: '{"reason":"synthetic provider secret"}' } },
      { index: 0, id: 'different', type: 'function', function: { name: 'report_uncertain', arguments: '{}' } },
    ] }, 'tool_calls'))
    const batch = await stageUnrecognizedSource(f), candidate = batch.candidates[0]
    const result = await f.recognition.recognize(f.user.id, candidate.id, candidate.revision)
    const expected = name === 'unconfigured' ? '识别服务的模型配置未通过，请联系管理员检查；原图已保留'
      : upstreamStatus === 429 ? '识别服务繁忙，请稍后重试；原图已保留'
        : '模型没有返回完整题目，原图已保留，可重试识别或调整题框'
    assert.equal(result.status, 'failed'); assert.equal(result.error, expected)
    const restored = await f.photos.readBatch(f.user.id, batch.id)
    assert.equal(restored.candidates[0].error, expected); assert.equal(restored.candidates[0].card, null)
    assert.equal(f.sourceRequests.length, name === 'unconfigured' ? 0 : 1, 'no dispatch for missing config and no alternate request after a dispatched failure')
    assert.equal(f.referenceRequests.length, 0); assert.equal(await f.prisma.photoStudyReceipt.findUnique({ where: receiptWhere(f.user.id, candidate.id) }), null)
    assert.doesNotMatch(JSON.stringify(restored), /synthetic provider secret|agentBinding|configFingerprint/)
    const newMetrics = async () => (await readMetrics()).filter(row => !metricIds.has(row.id))
    if (name === 'unconfigured') {
      assert.deepEqual(await newMetrics(), [], 'when no model dispatches, there is no attempt metric')
    } else {
      assert.equal(Boolean(f.sourceRequests[0].stream), name !== 'compatibility_rate_limit')
      await eventually(async () => (await newMetrics()).length > 0, 'recognition attempt metric was not written')
      const rows = await newMetrics()
      assert.equal(rows.length, 1)
      const [storedMetric] = rows
      assert.equal(storedMetric.outcome, 'failed')
      assert.ok(storedMetric.details, 'single-photo failure category must survive in the private statistics readback')
      const { details } = storedMetric
      assert.match(details.traceId, /^[0-9a-f-]{36}$/)
      assert.deepEqual(details, { traceId: details.traceId, failure, ...(upstreamStatus === undefined ? {} : { upstreamStatus }) })
      assert.equal((await readMetrics(details.traceId))[0]?.id, storedMetric.id)
      assert.doesNotMatch(JSON.stringify(storedMetric), /synthetic provider secret|synthetic-provider-key|api\.deepseek/)
    }
  } finally { await f.close() }
})
