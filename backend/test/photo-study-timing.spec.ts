import 'reflect-metadata'
import { PhotoStudyController } from '../src/student/photo-study/photo-study.controller'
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
