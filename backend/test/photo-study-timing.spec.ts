import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { defer, lastValueFrom, of } from 'rxjs'
import { PhotoTimingInterceptor, timePhotoPhase, markPhotoReceived, photoTimingOutcome } from '../src/student/photo-study/photo-timing'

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
