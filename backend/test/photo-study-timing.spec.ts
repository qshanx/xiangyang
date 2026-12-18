import 'reflect-metadata'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
import { PHOTO_INCREMENTAL_DELTA_SCHEMA, PHOTO_TIMING_DELTA_SCHEMA } from '../src/student/photo-study/photo-agent-contract'
import Ajv from 'ajv'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { defer, lastValueFrom, of } from 'rxjs'
import { PhotoTimingMiddleware, PhotoTimingInterceptor, timePhotoPhase, markPhotoReceived, photoTimingOutcome, photoTimingSnapshot, photoTimingMilestone } from '../src/student/photo-study/photo-timing'

const traces = ['d5286f7b-caa1-4b9e-9f50-550ceec3a113', 'd5286f7b-caa1-4b9e-9f50-550ceec3a114']
function fixture(traceId: string) {
  const headers: Record<string, string> = {}, logs: any[] = []
  const interceptor = new PhotoTimingInterceptor()
  ;(interceptor as any).logger = { log: (value: string) => logs.push(JSON.parse(value)) }
  const context: any = { getHandler: () => function savePage() {}, switchToHttp: () => ({
    getRequest: () => ({ headers: { 'x-photo-trace': traceId }, body: { secret: 'student text' } }),
    getResponse: () => ({ headersSent: false, setHeader: (key: string, value: string) => { headers[key] = value } }),
  }) }
  return { interceptor, context, headers, logs }
}
test('photo timing is opt-in, isolates concurrent requests, and never captures student content', async () => {
  const off = fixture('bad')
  assert.equal(await lastValueFrom(off.interceptor.intercept(off.context, { handle: () => of('unchanged') })), 'unchanged')
  assert.deepEqual(off.logs, []); assert.deepEqual(off.headers, {})
  const items = traces.map(fixture)
  await Promise.all(items.map(async (item, index) => {
    const value = await lastValueFrom(item.interceptor.intercept(item.context, { handle: () => defer(async () => {
      markPhotoReceived()
      await timePhotoPhase(index ? 'model_prepare' : 'upload_database', () => Promise.resolve())
      photoTimingOutcome(index ? 'failed' : 'ready')
      return { secret: 'student text', ok: true }
    }) }))
    assert.deepEqual(value, { secret: 'student text', ok: true })
    assert.equal(item.logs.length, 1)
    assert.equal(item.logs[0].traceId, traces[index])
    assert.equal(item.logs[0].businessOutcome, index ? 'failed' : 'ready')
    assert.ok(item.headers['Server-Timing'].includes(index ? 'model_prepare' : 'upload_database'))
    assert.ok(!item.headers['Server-Timing'].includes(index ? 'upload_database' : 'model_prepare'))
    assert.ok(!JSON.stringify(item.logs).includes('student text'))
  }))
})
test('failed phases preserve the original error; failed telemetry cannot change success', async () => {
  const item = fixture(traces[0]), error = new Error('private failure')
  await assert.rejects(lastValueFrom(item.interceptor.intercept(item.context, { handle: () => defer(() => timePhotoPhase('image_normalize', async () => { throw error })) })), value => value === error)
  assert.equal(item.logs[0].outcome, 'failed')
  assert.ok(item.headers['Server-Timing'].includes('image_normalize'))
  assert.ok(!JSON.stringify(item.logs).includes('private failure'))
  ;(item.interceptor as any).logger = { log: () => { throw Error('logging unavailable') } }
  assert.equal(await lastValueFrom(item.interceptor.intercept(item.context, { handle: () => of(42) })), 42)
})

test('stream timing snapshot is opt-in and only exposes bounded known phases', async () => {
  assert.equal(photoTimingSnapshot(), undefined)
  const item = fixture(traces[0])
  await lastValueFrom(item.interceptor.intercept(item.context, { handle: () => defer(async () => {
    photoTimingMilestone('model_first_delta_at')
    photoTimingMilestone('private_value')
    const snapshot = photoTimingSnapshot()!
    assert.ok(snapshot.elapsedMs >= 0)
    assert.ok(snapshot.phases.model_first_delta_at! >= 0)
    assert.equal('private_value' in snapshot.phases, false)
    snapshot.phases.model_first_delta_at = 12345
    assert.notEqual(photoTimingSnapshot()!.phases.model_first_delta_at, 12345)
    return 'ok'
  }) }))
})

test('route middleware measures pre-handler work without changing handler timing or opt-in behavior', async () => {
  const item = fixture(traces[0])
  const req = item.context.switchToHttp().getRequest()
  const response = item.context.switchToHttp().getResponse()
  item.context.switchToHttp = () => ({ getRequest: () => req, getResponse: () => response })
  let continued = 0
  new PhotoTimingMiddleware().use(req, response, () => { continued++ })
  await new Promise(resolve => setTimeout(resolve, 15))
  await lastValueFrom(item.interceptor.intercept(item.context, { handle: () => of('ok') }))
  assert.equal(continued, 1)
  assert.ok(item.logs[0].phases.before_handler >= 10)
  assert.match(item.headers['Server-Timing'], /before_handler;dur=/)
  const off = fixture('bad')
  new PhotoTimingMiddleware().use(off.context.switchToHttp().getRequest(), {}, () => { continued++ })
  assert.equal(continued, 2)
})

test('stream diagnostics precede final success/error and do not add content when disabled', async () => {
  for (const enabled of [true, false]) for (const failed of [true, false]) {
    const item = fixture(enabled ? traces[0] : 'bad'), chunks: string[] = []
    const controller = new PhotoStudyController({} as any, {} as any, {} as any, {
      transcribeStream: async (_user: any, _id: any, _command: any, _end: any, preview: any) => {
        preview('完整题面', '完整题面')
        if (failed) throw new Error('private detail')
        return { candidates: [] }
      },
    } as any)
    const res: any = { status() {}, setHeader() {}, flushHeaders() {}, write: (s: string) => chunks.push(s), end() {} }
    await lastValueFrom(item.interceptor.intercept(item.context, { handle: () => defer(() => controller.transcribeStream(
      { user: { id: 1, roles: ['student'] } }, traces[0], { requestId: traces[1], expectedBatchRevision: 1, stage: 'photo_transcribe', traceId: traces[0] }, res,
    )) }))
    const events = chunks.filter(chunk => chunk.startsWith('event:'))
    assert.ok(events[0].includes('完整题面'))
    assert.equal(events.some(chunk => chunk.includes('photoTiming')), enabled)
    assert.ok(events.at(-1)!.startsWith(failed ? 'event: error' : 'event: done'))
    assert.equal(events.join('').includes('private detail'), false)
    if (enabled) assert.ok(events.at(-2)!.includes('"content":""'))
  }
})

function incrementalEvents(chunks: string[]) {
  return chunks.filter(chunk => chunk.startsWith('event:')).map(chunk => {
    const [event, payload] = chunk.split('\n')
    return { event: event.slice(7), value: JSON.parse(payload.slice(6)) }
  })
}

test('only the first incremental candidate can include an opt-in batch; read failure keeps both id notifications', async () => {
  const validateCandidate = new Ajv().compile(PHOTO_INCREMENTAL_DELTA_SCHEMA)
  const batchId = 'd5286f7b-caa1-4b9e-9f50-550ceec3a115', secondId = 'd5286f7b-caa1-4b9e-9f50-550ceec3a116'
  const firstBatch = { id: batchId, revision: 2, pages: [{ id: traces[0] }], candidates: [{ id: traces[1] }] }
  const result = { ...firstBatch, revision: 3, candidates: [...firstBatch.candidates, { id: secondId }] }
  assert.equal(validateCandidate({ content: '', candidateId: traces[1], firstBatch: { id: batchId } }), false)
  for (const mode of ['legacy', 'snapshot', 'read failure', 'stalled read']) {
    const chunks: string[] = [], reads: Array<[number, string]> = []
    const controller = new PhotoStudyController({
      readBatch: async (userId: number, id: string) => {
        reads.push([userId, id])
        if (mode === 'read failure') throw new Error('private read failure')
        if (mode === 'stalled read') return new Promise(() => {})
        return firstBatch
      },
    } as any, {} as any, {} as any, {
      transcribeIncremental: async (_user: unknown, _id: unknown, _command: unknown, publish: (id: string, batchId: string) => Promise<void>) => {
        await publish(traces[1], batchId)
        await publish(secondId, batchId)
        return result
      },
    } as any)
    const res: any = { status() {}, setHeader() {}, flushHeaders() {}, write: (s: string) => chunks.push(s), end() {} }
    const headers = mode === 'legacy' ? undefined : { 'x-photo-first-batch': '1' }
    await controller.transcribeIncremental({ user: { id: 1, roles: ['student'] }, headers }, traces[0],
      { requestId: traces[1], expectedBatchRevision: 1, stage: 'photo_transcribe', traceId: traces[0] }, res)
    const events = incrementalEvents(chunks)
    assert.deepEqual(reads, mode === 'legacy' ? [] : [[1, batchId]])
    assert.deepEqual(events, [
      { event: 'delta', value: { content: '', candidateId: traces[1], ...(mode === 'snapshot' ? { firstBatch } : {}) } },
      { event: 'delta', value: { content: '', candidateId: secondId } },
      { event: 'done', value: result },
    ])
    for (const { value } of events.slice(0, 2)) assert.equal(validateCandidate(value), true, JSON.stringify(validateCandidate.errors))
  }
})

test('incremental candidate notifications and terminal frames retain opt-in timing without changing business data', async () => {
  const ajv = new Ajv()
  const validateCandidate = ajv.compile(PHOTO_INCREMENTAL_DELTA_SCHEMA)
  const validateTiming = ajv.compile(PHOTO_TIMING_DELTA_SCHEMA)
  for (const enabled of [true, false]) for (const { candidate, failed } of [
    { candidate: true, failed: false }, { candidate: true, failed: true },
    { candidate: false, failed: false }, { candidate: false, failed: true },
  ]) {
    const item = fixture(enabled ? traces[0] : 'bad'), chunks: string[] = []
    const controller = new PhotoStudyController({} as any, {} as any, {} as any, {
      transcribeIncremental: async (_user: unknown, _id: unknown, _command: unknown, publish: (id: string, batchId: string) => Promise<void>) => {
        photoTimingMilestone('private_value')
        if (candidate) {
          photoTimingMilestone('first_candidate_validated_at')
          photoTimingMilestone('first_candidate_committed_at')
          await publish(traces[1], traces[0])
        }
        photoTimingMilestone('result_read_at')
        if (failed) throw new Error('private failure')
        return { candidates: [] }
      },
    } as any)
    const res: any = { status() {}, setHeader() {}, flushHeaders() {}, write: (s: string) => chunks.push(s), end() {} }
    await lastValueFrom(item.interceptor.intercept(item.context, { handle: () => defer(() => controller.transcribeIncremental(
      { user: { id: 1, roles: ['student'] } }, traces[0], { requestId: traces[1], expectedBatchRevision: 1, stage: 'photo_transcribe', traceId: traces[0] }, res,
    )) }))
    const events = incrementalEvents(chunks)
    const diagnostic = events.filter(({ value }) => value.diagnosticOnly === true)
    assert.equal(diagnostic.length, enabled ? (candidate ? 2 : 1) : 0)
    const business = events.filter(({ value }) => !value.diagnosticOnly)
    if (candidate) {
      assert.deepEqual(business[0], { event: 'delta', value: { content: '', candidateId: traces[1] } })
      assert.equal(validateCandidate(business[0].value), true)
    }
    assert.equal(diagnostic.every(({ value }) => validateTiming(value) && !validateCandidate(value)), true)
    assert.equal(business.length, candidate ? 2 : 1)
    assert.equal(events.at(-1)?.event, failed ? 'error' : 'done')
    assert.equal(JSON.stringify(events).includes('private failure'), false)
    if (enabled) {
      assert.deepEqual(Object.keys(diagnostic[0].value).sort(), ['content', 'diagnosticOnly', 'photoTiming'])
      const phases = diagnostic[0].value.photoTiming.phases
      if (candidate) {
        assert.deepEqual(Object.keys(phases), ['first_candidate_validated_at', 'first_candidate_committed_at'])
        assert.ok(phases.first_candidate_committed_at >= phases.first_candidate_validated_at)
      } else assert.deepEqual(Object.keys(phases), ['result_read_at'])
      assert.equal(events.at(-2), diagnostic.at(-1))
      assert.ok(diagnostic.at(-1)?.value.photoTiming.phases.result_read_at >= 0)
    }
  }
})
