import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCoachLatency } from '../src/modules/ai-coach-latency.ts'

const traceId = 'd5286f7b-caa1-4b9e-9f50-550ceec3a113'

test('one turn records user wait milestones without answer content', () => {
  let now = 10
  const metric = createCoachLatency(traceId, 'ordinary', () => now)
  now = 50; metric.mark('sessionReadyMs')
  now = 90; metric.mark('headersMs')
  now = 210; metric.mark('firstContentMs')
  now = 230; metric.mark('firstContentMs')
  now = 245; metric.mark('firstFrameMs')
  now = 610; metric.finish('success')
  assert.deepEqual(metric.snapshot(), { traceId, mode: 'ordinary', outcome: 'success', fallback: false,
    sessionReadyMs: 40, headersMs: 80, firstContentMs: 200, firstFrameMs: 235, elapsedMs: 600 })
  now = 900
  assert.equal(metric.snapshot().elapsedMs, 600)
})

test('fallback and missing content retain separate outcome and null milestones', () => {
  let now = 0
  const metric = createCoachLatency(traceId, 'learning', () => now)
  now = 20; metric.mark('sessionReadyMs')
  now = 100; metric.useFallback()
  now = 140; metric.finish('timeout')
  assert.deepEqual(metric.snapshot(), { traceId, mode: 'learning', outcome: 'timeout', fallback: true,
    sessionReadyMs: 20, headersMs: null, firstContentMs: null, firstFrameMs: null, elapsedMs: 140 })
})
