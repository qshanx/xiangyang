import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import sharp = require('sharp')
import Ajv from 'ajv'
import { createPrismaPhotoCollectionOwner, createPrismaWrongQuestionNotebookOwner } from '../src/learning-core/correction/adapters/prisma/uploaded-wrong-question-state'
import type { ChatCompletionPort, ChatCompletionRequest } from '../src/learning-core/ports/chat-completion.port'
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

/** Real business services, CoachAgentRunner, locks, receipts, collection and PostgreSQL; only the upstream model port is controlled. */
async function fixture() {
  assert.equal(new URL(url!).hostname, '127.0.0.1')
  assert.equal(new URL(url!).pathname, '/photo_study_test')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  const user = await prisma.user.create({ data: { username: `page-agent-${randomUUID()}`, password: 'synthetic', name: 'page-agent' } })
  const other = await prisma.user.create({ data: { username: `page-foreign-${randomUUID()}`, password: 'synthetic', name: 'foreign' } })
  const model = await prisma.aiModel.create({ data: { name: `page-model-${randomUUID()}`, provider: 'synthetic', modelCode: 'synthetic-model', encryptedApiKey: 'synthetic-unused', maxTokensLimit: 8192 } })
  let payload: unknown = { questions: [question('q1')] }, toolName = 'propose_page_questions', hold: Promise<void> | undefined, active = true
  const calls: ChatCompletionRequest[] = []
  const port: ChatCompletionPort = {
    complete: async () => { throw new Error('unexpected nonstreaming request') },
    async *stream(request) {
      calls.push(request)
      assert.equal(request.modelAlias, 'synthetic-photo'); assert.equal(request.expectedRouteRevision, 'synthetic-route')
      assert.ok(request.tools?.some(tool => tool.function.name === 'propose_page_questions'))
      assert.ok(request.messages.some(message => Array.isArray(message.content) && message.content.some(part => part.type === 'image_url')))
      const response = structuredClone(payload), name = toolName, wait = hold
      if (wait) await wait
      yield { content: '', model: 'synthetic-model', routeRevision: 'synthetic-route' }
      if (name === 'text') yield { content: '普通文字不是完成的题卡。', finishReason: 'stop' }
      else yield { content: '', toolCallDeltas: [{ index: 0, id: `call-${calls.length}`, type: 'function' as const, function: { name, arguments: JSON.stringify(response) } }], finishReason: 'tool_calls' }
    },
  }
  const ai = { preparePhotoPageAgent: async (signal?: AbortSignal) => {
    signal?.throwIfAborted()
    if (!active) throw new Error('synthetic capability revoked')
    return { port, modelAlias: 'synthetic-photo', routeRevision: 'synthetic-route', actualModel: 'synthetic-model', binding: { modelId: model.id, syntheticProof: 'private-not-for-browser' }, assertActive: async (signal: AbortSignal) => { signal.throwIfAborted(); if (!active) throw new Error('synthetic capability revoked') } }
  } } as any
  const owner = createPrismaPhotoCollectionOwner(prisma)
  const notebooks = new StudentNotebooksService(prisma, createPrismaWrongQuestionNotebookOwner(prisma))
  const refs = new PhotoReferenceService(prisma, ai)
  const photos = new PhotoStudyService(prisma, notebooks, owner, undefined, refs)
  const agent = new PhotoPageAgentService(prisma, ai, photos, refs)
  const collection = new PhotoCollectionService(prisma, ai, owner, refs)
  const image = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#fff' } }).png().toBuffer()
  async function stage() {
    let batch = await photos.createBatch(user.id, 'collect', randomUUID(), null, 'batch')
    batch = await photos.savePage(user.id, batch.id, { mimetype: 'image/png', buffer: image } as Express.Multer.File, randomUUID())
    return photos.acquisition(user.id, batch.id, 'end', batch.revision, randomUUID())
  }
  const transcribe = (batch: BatchView, requestId = randomUUID()) => agent.transcribe(user.id, batch.pages[0].id, { expectedBatchRevision: batch.revision, requestId })
  const reviewCommand = (batch: BatchView, index: number, decision: PhotoReviewCommand['decision']): PhotoReviewCommand => ({ expectedRevision: batch.candidates[index].revision, expectedBatchRevision: batch.revision, requestId: randomUUID(), card: batch.candidates[index].card!, assessment: { ...batch.candidates[index].review!.current, ...(decision === 'correct' ? { verdict: 'correct' as const } : {}) }, decision })
  const collectCommand = (batch: BatchView, index = 0) => ({ expectedBatchRevision: batch.revision, targetNotebookId: batch.targetNotebookId, candidates: [{ id: batch.candidates[index].id, expectedRevision: batch.candidates[index].revision }] })
  return { prisma, user, other, photos, agent, refs, collection, image, calls, ai, owner, notebooks, stage, transcribe, reviewCommand, collectCommand,
    setResponse(value: unknown, name = 'propose_page_questions') { payload = value; toolName = name }, setHold(value?: Promise<void>) { hold = value }, revoke() { active = false },
    async close() { await refs.onModuleDestroy(); await prisma.aiModel.delete({ where: { id: model.id } }); await prisma.$disconnect() },
  }
}

test('whole-page Agent persists all questions atomically, requires review, and retains source through collect and reload', { skip: !url, timeout: 20_000 }, async () => {
  const f = await fixture()
  try {
    f.setResponse({ questions: [question('q1'), question('q2', 'correct', '2'), question('q3', 'wrong', '')] })
    const initial = await f.stage(), requestId = randomUUID()
    let batch = await f.transcribe(initial, requestId)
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
        card: { ...item.card, type, options: [{ label: 'A', content: '2' }, { label: 'B', content: '3' }], userAnswer: 'B' },
        assessment: { ...item.assessment, correctAnswer: type === 'multiple_choice' ? 'A,B' : 'A' },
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
      assert.equal(stored.correctAnswer, index === 1 ? 'A,B' : 'A')
      batch = await f.photos.readBatch(f.user.id, batch.id)
    }
    assert.equal(batch.status, 'completed')
    assert.equal(await f.prisma.wrongQuestion.count({ where: { userId: f.user.id } }), 3)
    assert.equal(f.calls.length, 1)
  } finally { await f.close() }
})

test('cancel and model binding changes fence delayed tools without inserting candidates', { skip: !url, timeout: 20_000 }, async () => {
  const f = await fixture()
  try {
    const initial = await f.stage(), gate = deferred(), requestId = randomUUID()
    f.setHold(gate.promise)
    const pending = f.transcribe(initial, requestId)
    await eventually(async () => f.calls.length === 1)
    let current = await f.photos.readBatch(f.user.id, initial.id)
    assert.equal(current.pages[0].agent?.status, 'running')
    await assert.rejects(f.agent.cancel(f.other.id, initial.pages[0].id, { expectedBatchRevision: current.revision, requestId }), /图片不存在/)
    current = await f.agent.cancel(f.user.id, initial.pages[0].id, { expectedBatchRevision: current.revision, requestId })
    gate.resolve()
    assert.equal((await pending).pages[0].agent?.status, 'cancelled')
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

test('crashed expired page runs recover on reload and a new request; old receipt cannot replay a write', { skip: !url, timeout: 15_000 }, async () => {
  const f = await fixture()
  try {
    let batch = await f.stage()
    const oldId = randomUUID(), operation = `page:transcribe:${batch.pages[0].id}`
    await f.prisma.photoStudyPage.update({ where: { id: batch.pages[0].id }, data: { agentState: { version: 1, runId: randomUUID(), requestId: oldId, status: 'running', deadlineAt: new Date(Date.now() - 1000).toISOString(), batchRevision: batch.revision, message: null } } })
    await f.prisma.photoStudyReceipt.create({ data: { userId: f.user.id, operation, requestId: oldId, fingerprint: 'crashed-synthetic-run', result: { status: 'running' } } })
    batch = await f.photos.readBatch(f.user.id, batch.id)
    assert.equal(batch.pages[0].agent?.status, 'failed')
    const restarted = new PhotoPageAgentService(f.prisma, f.ai, f.photos, f.refs)
    batch = await restarted.transcribe(f.user.id, batch.pages[0].id, { expectedBatchRevision: batch.revision, requestId: randomUUID() })
    assert.equal(batch.pages[0].agent?.status, 'ready'); assert.equal(batch.candidates.length, 1)
    assert.equal(f.calls.length, 1)
    const tools = await f.prisma.photoStudyReceipt.findMany({ where: { userId: f.user.id, operation: `page:tool:${batch.pages[0].id}` } })
    assert.equal(tools.length, 1)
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
