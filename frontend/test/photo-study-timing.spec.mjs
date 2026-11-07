import { test } from 'node:test'
import assert from 'node:assert/strict'
import axios from 'axios'
import { installPhotoTiming, timePhotoStep, photoResponseTrace, recordPhotoServerTiming } from '../src/modules/photo-study-timing.ts'

test('photo diagnostics preserve unwrapped responses and errors, redact IDs and remain bounded', async () => {
  const originalInfo = console.info, originalWindow = globalThis.window, originalStorage = globalThis.sessionStorage
  let enabled = false, calls = 0
  globalThis.window = {}
  globalThis.sessionStorage = { getItem: () => enabled ? '1' : null }
  console.info = () => {}
  try {
    const request = axios.create({ adapter: async config => {
      calls++
      if (config.url.endsWith('/fail')) throw new axios.AxiosError('private error', 'ECONNABORTED', config)
      config.onUploadProgress?.({ loaded: 50, total: 50 })
      return { data: '{"ok":true}', status: 200, headers: { 'server-timing': 'server;dur=4, upload_database;dur=2' }, config, statusText: 'OK' }
    } })
    request.interceptors.response.use(response => response.data)
    installPhotoTiming(request)
    const id = 'd5286f7b-caa1-4b9e-9f50-550ceec3a113'
    assert.deepEqual(await request.get(`/student/photo-study/batches/${id}`), { ok: true })
    assert.equal(window.__xiangyangPhotoTimings, undefined)
    enabled = true
    assert.deepEqual(await request.post(`/student/photo-study/batches/${id}/pages`, { secret: 'student text' }), { ok: true })
    const metric = window.__xiangyangPhotoTimings.at(-1)
    assert.equal(metric.outcome, 'success'); assert.ok(metric.uploadSentMs >= 0)
    assert.match(metric.serverTiming, /upload_database/)
    assert.ok(!metric.operation.includes(id))
    assert.ok(!JSON.stringify(metric).includes('student text'))
    const traceId = '12345678-1234-4234-8234-123456789abc'
    await timePhotoStep('image_prepare', () => Promise.resolve(), traceId)
    const savedView = await request.post(`/student/photo-study/batches/${id}/pages`, {}, { headers: { 'X-Photo-Trace': traceId } })
    assert.equal(photoResponseTrace(savedView), traceId)
    assert.equal(window.__xiangyangPhotoTimings.at(-2).traceId, traceId)
    assert.equal(window.__xiangyangPhotoTimings.at(-1).traceId, traceId, 'the local preparation and upload share the server trace')
    await assert.rejects(request.get('/student/photo-study/fail'), error => error.code === 'ECONNABORTED')
    assert.equal(window.__xiangyangPhotoTimings.at(-1).outcome, 'timeout')
    recordPhotoServerTiming(traceId, { elapsedMs: 30, phases: { model_first_delta_at: 10 } })
    assert.equal(window.__xiangyangPhotoTimings.at(-1).phases.model_first_delta_at, 10)
    const count = window.__xiangyangPhotoTimings.length
    recordPhotoServerTiming(traceId, { elapsedMs: 30, phases: { secret: 'student text' } })
    recordPhotoServerTiming(traceId, { elapsedMs: -1, phases: {} })
    assert.equal(window.__xiangyangPhotoTimings.length, count)
    const before = window.__xiangyangPhotoTimings.length
    await request.get('/auth/login')
    assert.equal(window.__xiangyangPhotoTimings.length, before)
    for (let i = 0; i < 210; i++) await timePhotoStep('image_prepare', () => Promise.resolve())
    assert.equal(window.__xiangyangPhotoTimings.length, 200)
    assert.equal(calls, 5, 'local instrumentation sends no telemetry requests')
    const failure = Error('original'); await assert.rejects(timePhotoStep('image_prepare', async () => { throw failure }), error => error === failure)
  } finally { console.info = originalInfo; globalThis.window = originalWindow; globalThis.sessionStorage = originalStorage }
})
