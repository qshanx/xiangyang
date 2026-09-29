import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { canPublish, ReportWorker } from '../src/learning-core/learning-report/implementation/report-worker'

test('publication requires the exact base version', () => {
  assert.equal(canPublish(1, 1), true)
  assert.equal(canPublish(1, 2), false)
})

test('worker never publishes before confirmed file and records a safe failure code', async () => {
  const calls: string[] = []
  const store = { loadCandidate: async () => null, freezeCandidate: async () => {}, claim: async () => ({ id: 'job', attempt: 1 }), heartbeat: async () => true,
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
  const store = { loadCandidate: async () => null, freezeCandidate: async () => {}, claim: async () => ({ id: 'job', attempt: 1 }), heartbeat: async () => true,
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

test('request rejects ambiguous date-only and invalid dates before persisting', async () => {
  const { ReportService } = await import('../src/learning-core/learning-report/implementation/report-service')
  let writes = 0
  const service = new ReportService({ request: async () => { writes++; return {} } } as any)
  const request = { actor: { userId: 1, role: 'student' as const }, scope: { sessionId: 1, cutoffSequence: 1, subjects: [], from: null as string | null, to: null as string | null },
    requestMessageId: 1, requestKey: 'scope-date', instruction: '整理报告', reportId: null, baseVersion: null }
  for (const invalid of ['2026-09-29', '2026-02-30T00:00:00Z', 'September 29, 2026', '2026-09-29T08:00:00']) {
    await assert.rejects(service.request({ ...request, scope: { ...request.scope, from: invalid } }), /report_scope_invalid/)
  }
  await assert.rejects(service.request({ ...request, scope: { ...request.scope, from: '2026-09-29T00:00:00Z', to: '2026-09-28T23:59:59Z' } }), /report_scope_invalid/)
  assert.equal(writes, 0)
})
