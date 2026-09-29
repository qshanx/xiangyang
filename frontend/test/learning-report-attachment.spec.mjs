import test from 'node:test'
import assert from 'node:assert/strict'
import { decodeReportAttachment, decodeReportJob, createReportPoller, retryAfterMs } from '../src/modules/learning-report.ts'
const id = 'b6359d28-65ab-40f7-9b03-f536c5e30c59'
const job = { id, reportId: id, requestedVersion: 2, status: 'collecting', errorCode: null }
test('attachment decoder discards arbitrary file URLs and wrong types', () => {
  assert.equal(decodeReportAttachment({ type: 'learning_report', reportId: id, jobId: id, version: 2, url: '/private' }), null)
  assert.deepEqual(decodeReportAttachment({ type: 'learning_report', reportId: id, jobId: id, version: 2 }), { type: 'learning_report', reportId: id, jobId: id, version: 2 })
  assert.throws(() => decodeReportJob({ ...job, status: 'done' }))
})
test('active jobs poll every 3 seconds; terminal jobs stop; hide cancels and ignores late data', async () => {
  const timers = []; const seen = []; let resolve; let calls = 0
  const poller = createReportPoller({ read: async signal => { calls++; if (calls === 2) return new Promise(r => { resolve = r }); return job }, update: value => seen.push(value), clear: () => {}, error: () => {}, schedule: (fn, ms) => { timers.push({ fn, ms }); return 1 }, cancel: () => {} })
  poller.setActive(true); await new Promise(setImmediate)
  assert.equal(timers[0].ms, 3000)
  timers[0].fn(); await new Promise(setImmediate); poller.setActive(false)
  resolve({ ...job, status: 'completed' }); await new Promise(setImmediate)
  assert.equal(seen.length, 1)
  poller.dispose()
})
test('403 clears the card and 429 respects Retry-After', async () => {
  let cleared = 0; const delays = []
  for (const status of [401, 403, 429]) {
    const poller = createReportPoller({ read: async () => { throw { response: { status, headers: { 'retry-after': '12' } } } }, update: () => {}, clear: () => cleared++, error: () => {}, schedule: (_, ms) => { delays.push(ms); return 1 }, cancel: () => {} })
    poller.setActive(true); await new Promise(setImmediate); poller.dispose()
  }
  assert.equal(cleared, 2); assert.deepEqual(delays, [12000]); assert.equal(retryAfterMs('5'), 5000)
})
test('terminal jobs stop timers, visibility resume rechecks, and retry refresh restarts polling', async () => {
  let status = 'failed', reads = 0; const timers = []; const values = []
  const poller = createReportPoller({ read: async () => { reads++; return { ...job, status } }, update: value => values.push(value), clear: () => {}, error: () => {}, schedule: (fn, ms) => { timers.push({ fn, ms }); return 1 }, cancel: () => {} })
  poller.setActive(true); await new Promise(setImmediate); assert.equal(timers.length, 0)
  status = 'collecting'; poller.refresh(); await new Promise(setImmediate); assert.equal(timers.length, 1)
  poller.setActive(false); status = 'completed'; poller.setActive(true); await new Promise(setImmediate)
  assert.equal(reads, 3); assert.equal(values.at(-1).status, 'completed'); assert.equal(timers.length, 1)
  poller.dispose()
})
