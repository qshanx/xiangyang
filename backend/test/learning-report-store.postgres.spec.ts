import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { PrismaReportStore } from '../src/learning-core/learning-report/adapters/prisma-report-store'
import { ReportService } from '../src/learning-core/learning-report/implementation/report-service'
import { ReportWorker } from '../src/learning-core/learning-report/implementation/report-worker'
import type { GenerateRequest, ReportContent } from '../src/learning-core/learning-report/public/v1/learning-report.interface'

const url = process.env.LEARNING_REPORT_TEST_DATABASE_URL
const content = (scope: GenerateRequest['scope']): ReportContent => ({ schemaVersion: 1, title: '学习报告', learnerName: '测试学生', scope,
  sections: [{ id: 'plan', title: '巩固计划', kind: 'plan', subject: null, items: [{ id: 'p1', title: '复习', basis: 'suggested', evidenceRefs: [], questionIds: [], answerFor: [], blocks: [{ kind: 'paragraph', content: [{ kind: 'text', text: '复习已学内容' }] }] }] }], limitations: [] })

test('isolated PostgreSQL: idempotency, leases, fencing, CAS and retained versions', { skip: !url }, async () => {
  const target = new URL(url!)
  assert.equal(target.hostname, '127.0.0.1'); assert.equal(target.pathname, '/learning_report_test')
  const db = new PrismaClient({ datasources: { db: { url } } })
  try {
    const learner = await db.user.create({ data: { username: `report-${randomUUID()}`, name: '报告学生', password: 'test-only' } })
    const other = await db.user.create({ data: { username: `report-${randomUUID()}`, name: '另一学生', password: 'test-only' } })
    const session = await db.chatSession.create({ data: { userId: learner.id } })
    const message = await db.chatMessage.create({ data: { sessionId: session.id, role: 'user', content: '整理报告', sequence: 1 } })
    const store = new PrismaReportStore(db); const service = new ReportService(store)
    const request: GenerateRequest = { actor: { userId: learner.id, role: 'student' }, scope: { sessionId: session.id, cutoffSequence: 1, subjects: [], from: null, to: null }, requestMessageId: message.id, requestKey: 'first', instruction: '整理报告', reportId: null, baseVersion: null }
    const [one, duplicate] = await Promise.all([service.request(request), service.request(request)])
    assert.equal(one.id, duplicate.id)
    assert.equal(await db.learningReportJob.count({ where: { learnerId: learner.id } }), 1)
    assert.equal(await db.learningReportVersion.count({ where: { reportId: one.reportId } }), 1)
    assert.deepEqual((await db.learningReportVersion.findFirstOrThrow({ where: { reportId: one.reportId } })).sourceMessageIds, [message.id])
    await assert.rejects(service.request({ ...request, instruction: '不同内容' }), /idempotency_conflict/)
    await assert.rejects(service.request({ ...request, reportId: one.reportId, baseVersion: 0, requestKey: 'other' }), /report_busy/)
    await assert.rejects(service.job({ userId: other.id, role: 'student' }, one.id), /report_not_found/)
    await assert.rejects(service.request({ ...request, actor: { userId: other.id, role: 'student' } }), /report_source_forbidden/)
    await assert.rejects(service.request({ ...request, requestKey: 'future', scope: { ...request.scope, cutoffSequence: 999 } }), /report_source_cutoff_invalid/)
    await assert.rejects(db.learningReport.create({ data: { learnerId: other.id, sessionId: session.id } }))
    const claimRace = await Promise.all([store.claim(), store.claim()])
    assert.equal(claimRace.filter(Boolean).length, 1)
    const lease = claimRace.find(Boolean)!
    assert.equal(await store.claim(), null)
    assert.ok(lease.leaseUntil!.getTime() - Date.now() > 55000)
    assert.equal(await store.heartbeat(lease), true)
    await db.learningReportJob.update({ where: { id: one.id }, data: { leaseUntil: new Date(0) } })
    const reclaimed = await store.claim(); assert.ok(reclaimed)
    assert.equal(reclaimed.attempt, lease.attempt + 1)
    assert.equal(await store.heartbeat(lease), false)
    await store.fail(lease, 'stale_failure')
    assert.equal((await service.job(request.actor, one.id)).status, 'collecting')
    await assert.rejects(store.publish(lease, content(request.scope), { fileKey: 'private/old.docx', contentHash: 'a'.repeat(64) }), /report_lease_lost/)
    await store.rendering(reclaimed)
    await store.publish(reclaimed, content(request.scope), { fileKey: 'private/one.docx', contentHash: 'a'.repeat(64) })
    assert.equal((await service.job(request.actor, one.id)).status, 'completed')
    assert.equal((await store.published(learner.id, one.reportId, null)).fileKey, 'private/one.docx')
    await assert.rejects(store.published(other.id, one.reportId, 1), /report_not_found/)
    assert.equal((await db.learningReport.findUniqueOrThrow({ where: { id: one.reportId } })).publishedVersion, 1)
    assert.equal((await service.request(request)).id, one.id)
    await assert.rejects(store.publish(reclaimed, content(request.scope), { fileKey: 'private/duplicate.docx', contentHash: 'a'.repeat(64) }), /report_lease_lost/)
    const second = await service.request({ ...request, reportId: one.reportId, baseVersion: 1, requestKey: 'second' })
    await new ReportWorker(store, async () => content(request.scope), async () => { throw new Error('file failure') }).runOnce()
    assert.equal((await service.job(request.actor, second.id)).status, 'failed')
    assert.equal((await store.published(learner.id, one.reportId, null)).version, 1)
    await assert.rejects(store.published(learner.id, one.reportId, 2), /report_not_found/)
    assert.equal((await db.learningReport.findUniqueOrThrow({ where: { id: one.reportId } })).publishedVersion, 1)
    await assert.rejects(service.retry(request.actor, second.id, 'first'), /idempotency_conflict/)
    const retry = await service.retry(request.actor, second.id, 'retry-second')
    assert.equal(retry.id, second.id)
    assert.equal((await service.retry(request.actor, second.id, 'retry-second')).id, second.id)
    const retryLease = await store.claim(); assert.ok(retryLease)
    await db.learningReport.update({ where: { id: one.reportId }, data: { publishedVersion: 0 } })
    await assert.rejects(store.publish(retryLease, content(request.scope), { fileKey: 'private/two.docx', contentHash: 'b'.repeat(64) }), /report_version_conflict/)
    assert.equal((await db.learningReportVersion.findUniqueOrThrow({ where: { reportId_version: { reportId: one.reportId, version: 2 } } })).publishedAt, null)
    await db.learningReport.update({ where: { id: one.reportId }, data: { publishedVersion: 1 } })
    await store.publish(retryLease, content(request.scope), { fileKey: 'private/two.docx', contentHash: 'b'.repeat(64) })
    assert.equal((await db.learningReport.findUniqueOrThrow({ where: { id: one.reportId } })).publishedVersion, 2)
    assert.equal(await db.learningReportVersion.count({ where: { reportId: one.reportId, publishedAt: { not: null } } }), 2)
    assert.equal((await db.chatMessage.findUniqueOrThrow({ where: { id: message.id } })).content, '整理报告')
    await assert.rejects(db.learningReportVersion.update({ where: { reportId_version: { reportId: one.reportId, version: 1 } }, data: { fileKey: 'mutated' } }), /immutable/)
    // Accepted offset timestamps are canonicalized before fingerprinting/storage, then publish unchanged.
    await db.chatMessage.update({ where: { id: message.id }, data: { createdAt: new Date('2026-09-29T04:00:00.000Z') } })
    await db.chatMessage.create({ data: { sessionId: session.id, role: 'user', content: '范围之前', sequence: 2, createdAt: new Date('2026-09-28T15:59:59.999Z') } })
    const rangeMessage = await db.chatMessage.create({ data: { sessionId: session.id, role: 'user', content: '范围之后的生成请求', sequence: 3, createdAt: new Date('2026-09-29T16:00:00.000Z') } })
    const rangeRequest: GenerateRequest = { ...request, requestMessageId: rangeMessage.id, requestKey: 'date-range', scope: { ...request.scope, cutoffSequence: 3,
      from: '2026-09-29T00:00:00+08:00', to: '2026-09-29T23:59:59.999+08:00' } }
    const ranged = await service.request(rangeRequest)
    const rangedLease = await store.claim(); assert.ok(rangedLease)
    assert.equal(rangedLease.id, ranged.id)
    // The actual accepted scope must be publishable, not merely syntactically accepted at request time.
    await store.publish(rangedLease, content(rangedLease.input.scope), { fileKey: 'private/range.docx', contentHash: 'c'.repeat(64) })
    const canonicalScope = { ...request.scope, cutoffSequence: 3, from: '2026-09-28T16:00:00.000Z', to: '2026-09-29T15:59:59.999Z' }
    assert.deepEqual(rangedLease.input.scope, canonicalScope)
    assert.deepEqual(rangedLease.sourceMessageIds, [message.id])
    assert.equal((await service.job(request.actor, ranged.id)).status, 'completed')
    assert.deepEqual((await store.published(learner.id, ranged.reportId, null)).content.scope, canonicalScope)
    assert.equal((await service.request({ ...rangeRequest, scope: canonicalScope })).id, ranged.id)
    assert.equal(rangeRequest.scope.from, '2026-09-29T00:00:00+08:00', 'caller request remains unchanged')

  } finally { await db.$disconnect() }
})
