import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { QuestionCoachingService, newCoaching } from '../src/student/question-coaching/question-coaching.service'
import { WrongQuestionLatency } from '../src/student/wrong-question-latency'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { PhotoCoachingController } from '../src/student/photo-study/photo-coaching.controller'

test('photo latency accepts only an owned session and a valid bounded report', async () => {
  const writes: unknown[] = []
  const sessionId = randomUUID()
  const prisma: any = {
    photoStudySession: { findFirst: async ({ where }: any) => where.userId === 8 && where.id === sessionId ? { id: sessionId } : null },
    $executeRaw: async (row: unknown) => { writes.push(row); return 1 },
  }
  const photos = new PhotoStudyService(prisma, {} as any, {} as any)
  const report = { traceId: randomUUID(), stage: 'guide', messageKind: 'short_message', outcome: 'success', prepareMs: 1, headersMs: 2, acceptedMs: null, firstContentMs: 3, elapsedMs: 4 }
  await assert.rejects(photos.recordClientLatency(9, sessionId, 'map', report))
  await assert.rejects(photos.recordClientLatency(8, sessionId, 'map', { ...report, elapsedMs: -1 }))
  assert.equal(writes.length, 0)
  assert.deepEqual(await photos.recordClientLatency(8, sessionId, 'map', report), { accepted: true })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(writes.length, 1)
})

test('photo map and chat forward one trace into model attempts', async () => {
  const traceId = randomUUID()
  const seen: any[] = []
  let state: any = newCoaching()
  const store: any = {
    load: async () => ({ target: { kind: 'photo-session', id: 'session' }, coachingState: state, photoStudyOrigin: true,
      question: { title: '题目', options: [], knowledgePoints: [] }, correctAnswer: '1', userAnswer: '2',
      readConversation: async () => null, readTraining: async () => null, readHistory: async () => [] }),
    compareAndSwap: async (_user: unknown, _target: unknown, _expected: unknown, next: unknown) => { state = next; return next },
  }
  const ai: any = {
    learningMapStream: async function* (_question: unknown, _photo: unknown, _signal: unknown, observation: unknown) {
      seen.push(observation); yield { type: 'first_content' }; yield { type: 'delta', content: '讲解' }; yield { type: 'completed', content: '讲解' }
    },
    discussLearningStream: async function* (input: any) { seen.push(input.observation); yield '请再想想' },
  }
  const common = new QuestionCoachingService(store, ai)
  const map = new WrongQuestionLatency(traceId, 'guide', 'other')
  for await (const event of common.prepareLearningMapStream(8, { kind: 'photo-session', id: 'session' }, undefined, map)) void event
  const chat = new WrongQuestionLatency(traceId, 'guide', 'short_message')
  await common.learningAction(8, { kind: 'photo-session', id: 'session' }, { action: 'chat', message: '为什么', version: state.version, requestId: randomUUID() }, { signal: new AbortController().signal, onDelta() {}, observation: chat })
  assert.deepEqual(seen, [map.context, chat.context])
})

test('cancelled photo map records a cancelled model attempt with the same trace', async () => {
  const traceId = randomUUID(), controller = new AbortController()
  const writes: Array<{ operation: string; outcome: string; details: string }> = []
  const ai: any = Object.create(StudentWrongQuestionAiAnalysisService.prototype)
  Object.assign(ai, {
    prisma: { $executeRaw: async (_sql: unknown, ...values: any[]) => { writes.push({ operation: values[0], outcome: values[5], details: values[9] }); return 1 } },
    gatewayRouting: { resolve: () => null }, logger: { log() {} },
    uploadedCoachModels: async () => [{ modelCode: 'synthetic', provider: 'zhipu' }],
    streamLearningMapContent: async function* () { controller.abort(); throw new Error('cancelled upstream') },
  })
  await assert.rejects(async () => { for await (const event of ai.learningMapStream({ title: 'synthetic' }, false, controller.signal, { traceId })) void event })
  assert.equal(writes.length, 1)
  assert.equal(writes[0].operation, 'learning_map')
  assert.equal(writes[0].outcome, 'cancelled')
  assert.equal(JSON.parse(writes[0].details).traceId, traceId)
})

test('closing a completed map response keeps the server outcome successful', async () => {
  const traceId = randomUUID(), rows: any[] = []
  const response: any = new EventEmitter()
  response.status = () => response; response.setHeader = () => response; response.flushHeaders = () => {}
  response.write = (chunk: string) => { if (chunk.includes('event: done')) response.emit('close'); return true }
  response.end = () => {}
  const common: any = { prepareLearningMapStream: async function* () { yield { type: 'completed', result: { learningMap: { content: '2+3=5' } } }; await new Promise(resolve => setTimeout(resolve, 5)) } }
  const photos: any = { recordConversationLatency: (row: any) => rows.push(row) }
  await new PhotoCoachingController(photos, common).mapStream('session', { user: { id: 8 } }, { traceId }, response)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].outcome, 'success')
  assert.equal(rows[0].details.traceId, traceId)
})
