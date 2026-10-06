import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PhotoStudyService } from '../src/student/photo-study/photo-study.service'
import { QuestionCoachingService, newCoaching } from '../src/student/question-coaching/question-coaching.service'
import { WrongQuestionLatency } from '../src/student/wrong-question-latency'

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
