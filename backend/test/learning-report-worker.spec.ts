import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { canPublish, ReportWorker } from '../src/learning-core/learning-report/implementation/report-worker'

test('publication requires the exact base version', () => {
  assert.equal(canPublish(1, 1), true)
  assert.equal(canPublish(1, 2), false)
})

test('worker never publishes before confirmed file and records a safe failure code', async () => {
  const calls: string[] = []
  const store = { claim: async () => ({ id: 'job', attempt: 1 }), heartbeat: async () => true,
    rendering: async () => { calls.push('rendering') }, publish: async () => { calls.push('publish') },
    fail: async (_job: unknown, code: string) => { calls.push(code) } }
  await new ReportWorker(store as any, async () => ({}) as any, async () => { throw new Error('private provider secret') }).runOnce()
  assert.deepEqual(calls, ['rendering', 'report_generation_failed'])
})

test('worker waits for file storage and transaction completion in order', async () => {
  const calls: string[] = []
  let releaseFile!: () => void
  const stored = new Promise<void>(resolve => { releaseFile = resolve })
  let releasePublication!: () => void
  const committed = new Promise<void>(resolve => { releasePublication = resolve })
  const store = { claim: async () => ({ id: 'job', attempt: 1 }), heartbeat: async () => true,
    rendering: async () => { calls.push('rendering') }, publish: async () => { calls.push('publish'); await committed; calls.push('committed') },
    fail: async () => { calls.push('failed') } }
  const worker = new ReportWorker(store as any, async () => { calls.push('generate'); return {} as any }, async () => {
    calls.push('file'); await stored; return { fileKey: 'private/one.docx', contentHash: 'a'.repeat(64) }
  })
  let finished = false
  const execution = worker.runOnce().then(() => { finished = true })
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(calls, ['generate', 'rendering', 'file']); assert.equal(finished, false)
  releaseFile()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(calls, ['generate', 'rendering', 'file', 'publish']); assert.equal(finished, false)
  releasePublication(); await execution
  assert.equal(finished, true); assert.equal(calls.at(-1), 'committed')
})
