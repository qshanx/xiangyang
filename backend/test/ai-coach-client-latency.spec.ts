import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { clientCoachLatency } from '../src/student/ai-coach-client-latency'
import { StudentService } from '../src/student/student.service'
import { CoachLatencyRetentionService } from '../src/ai-models/coach-latency-retention.service'

const report = { traceId: 'd5286f7b-caa1-4b9e-9f50-550ceec3a113', mode: 'ordinary', outcome: 'success', fallback: false,
  sessionReadyMs: 40, headersMs: 80, firstContentMs: 200, firstFrameMs: 235, elapsedMs: 600 }

test('client report accepts visible frame after response completion and drops arbitrary content', () => {
  assert.deepEqual(clientCoachLatency({ ...report, content: 'private question', token: 'secret' }), report)
  for (const change of [{ traceId: 'bad' }, { mode: 'private' }, { outcome: 'unknown' }, { fallback: 'yes' },
    { sessionReadyMs: null }, { headersMs: 20 }, { firstContentMs: -1 }, { firstContentMs: 700 },
    { firstFrameMs: 1700 }, { firstFrameMs: 100 }, { elapsedMs: 600001 }]) {
    assert.throws(() => clientCoachLatency({ ...report, ...change }))
  }
  assert.equal(clientCoachLatency({ ...report, firstFrameMs: 640 }).firstFrameMs, 640)
})

test('only owned sessions can report and metric persistence does not hold the response', async () => {
  const writes: any[] = []
  const service: any = Object.create(StudentService.prototype)
  service.prisma = { chatSession: { findFirst: async ({ where }: any) => where.id === 7 && where.userId === 8 ? { id: 7 } : null },
    $executeRaw: (...args: any[]) => { writes.push(args); return new Promise(() => {}) } }
  await assert.rejects(() => service.recordClientCoachLatency(9, 7, report))
  assert.equal(writes.length, 0)
  assert.deepEqual(await service.recordClientCoachLatency(8, 7, { ...report, content: 'private question' }), { accepted: true })
  assert.equal(writes.length, 1)
  assert.equal(JSON.stringify(writes).includes('private question'), false)
  await service.recordClientCoachLatency(8, 7, { ...report, outcome: 'timeout' })
  assert.ok(writes[1].includes('failed'))
  assert.ok(writes[1].includes(true))
})

test('retention deletes only old journey timing rows', async () => {
  let where: any
  const service = new CoachLatencyRetentionService({ journeyLatency: { deleteMany: async (query: any) => { where = query.where } } } as any)
  await service.sweep(new Date('2026-10-02T00:00:00Z'))
  assert.equal(where.createdAt.lt.toISOString(), '2026-09-02T00:00:00.000Z')
})
