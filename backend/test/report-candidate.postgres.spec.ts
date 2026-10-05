import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { PrismaClient } from '@prisma/client'
import { PrismaReportStore } from '../src/learning-core/learning-report/adapters/prisma-report-store'
import { ReportService } from '../src/learning-core/learning-report/implementation/report-service'
import { ReportWorker } from '../src/learning-core/learning-report/implementation/report-worker'
import { fixture } from './learning-report-fixture'

const url = process.env.LEARNING_REPORT_TEST_DATABASE_URL
 test('candidate survives export failure and rejects stale or different content', { skip: !url }, async () => {
  assert.equal(new URL(url!).hostname, '127.0.0.1')
  assert.equal(new URL(url!).pathname, '/learning_report_test')
  const db = new PrismaClient({ datasources: { db: { url } } })
  try {
    const user = await db.user.create({ data: { username: randomUUID(), name: '测试学生', password: 'test-only' } })
    const session = await db.chatSession.create({ data: { userId: user.id } })
    const message = await db.chatMessage.create({ data: { sessionId: session.id, sequence: 1, role: 'user', content: '整理学习记录' } })
    const store = new PrismaReportStore(db), service = new ReportService(store)
    const actor = { role: 'student' as const, userId: user.id }
    const scope = { sessionId: session.id, cutoffSequence: 1, subjects: [], from: null, to: null }
    const job = await service.request({ actor, scope, requestMessageId: message.id, requestKey: randomUUID(), instruction: '整理报告', reportId: null, baseVersion: null })
    const first = (await store.claim())!
    const content = fixture(); content.scope = scope
    content.sections[0].items[0].evidenceRefs = [`chat-message:${message.id}`]
    assert.equal(await store.loadCandidate(first), null)
    const snapshot = await db.learningReportVersion.findUniqueOrThrow({ where: { reportId_version: { reportId: job.reportId, version: 1 } } })
    assert.equal((snapshot.sourceSnapshot as any[])[0].content, '整理学习记录')
    assert.match(snapshot.sourceSnapshotHash!, /^[a-f0-9]{64}$/)
    await assert.rejects(store.publish(first, content, { fileKey: 'x.docx', contentHash: 'a'.repeat(64) }), /report_candidate_missing/)
    await store.freezeCandidate(first, content)
    await assert.rejects(store.published(user.id, job.reportId, null), /report_not_found/)
    await assert.rejects(db.learningReportVersion.update({ where: { reportId_version: { reportId: job.reportId, version: 1 } }, data: { content: { ...content, title: '覆盖冻结正文' } as any } }), /immutable/)
    await store.freezeAssets(first, [{ assetId: 'fixture-image', originalHash: 'c'.repeat(64), fileKey: 'snapshot.asset', exportHash: 'a'.repeat(64) }])
    await assert.rejects(store.freezeAssets(first, [{ assetId: 'fixture-image', originalHash: 'c'.repeat(64), fileKey: 'snapshot.asset', exportHash: 'b'.repeat(64) }]), /report_asset_changed/)
    await store.fail(first, 'export_failed')
    await service.retry(actor, job.id, randomUUID())
    const retry = (await store.claim())!
    assert.deepEqual(await store.loadCandidate(retry), content)
    await assert.rejects(store.freezeCandidate(first, content), /report_lease_lost/)
    await assert.rejects(store.freezeCandidate(retry, { ...content, title: '换一份' }), /report_candidate_conflict/)
    await assert.rejects(store.publish(retry, { ...content, title: '偷偷修改' }, { fileKey: 'x.docx', contentHash: 'a'.repeat(64) }), /report_candidate_conflict/)
    await store.fail(retry, 'export_failed')
    await service.retry(actor, job.id, randomUUID())
    let generated = false
    await new ReportWorker(store, async () => { generated = true; throw new Error('must reuse frozen candidate') }, async frozen => {
      assert.deepEqual(frozen, content)
      return { fileKey: 'x.docx', contentHash: 'a'.repeat(64) }
    }).runOnce()
    assert.equal(generated, false)
    const published = await store.published(user.id, job.reportId, null)
    assert.deepEqual(published.content, content)
    assert.equal(published.contentHash, 'a'.repeat(64))
  } finally { await db.$disconnect() }
})
