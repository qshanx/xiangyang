import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Prisma, PrismaClient } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { PrismaReportStore } from '../src/learning-core/learning-report/adapters/prisma-report-store'
import { ReportService } from '../src/learning-core/learning-report/implementation/report-service'
import { ReportWorker } from '../src/learning-core/learning-report/implementation/report-worker'
import type { GenerateRequest, ReportContent } from '../src/learning-core/learning-report/public/v1/learning-report.interface'

const url = process.env.LEARNING_REPORT_TEST_DATABASE_URL
const content = (scope: GenerateRequest['scope']): ReportContent => ({ schemaVersion: 1, title: '学习报告', learnerName: '测试学生', scope,
  sections: [{ id: 'plan', title: '巩固计划', kind: 'plan', subject: null, items: [{ id: 'p1', title: '复习', basis: 'suggested', evidenceRefs: [], questionIds: [], answerFor: [], blocks: [{ kind: 'paragraph', content: [{ kind: 'text', text: '复习已学内容' }] }] }] }], limitations: [] })

test('isolated PostgreSQL: published report day boundaries and keyset pages are invariant across database time zones', { skip: !url }, async t => {
  const target = new URL(url!)
  assert.equal(target.hostname, '127.0.0.1'); assert.equal(target.pathname, '/learning_report_test')
  const db = new PrismaClient({ datasources: { db: { url } } })
  try {
    const learner = await db.user.create({ data: { username: `report-zone-${randomUUID()}`, password: 'test-only', name: '报告学生' } })
    const parent = await db.user.create({ data: { username: `report-parent-${randomUUID()}`, password: 'test-only', name: '报告家长' } })
    const session = await db.chatSession.create({ data: { userId: learner.id } })
    const scope = { sessionId: session.id, cutoffSequence: 1, subjects: [], from: null, to: null }
    const from = new Date('2026-09-29T00:00:00.000+08:00'), to = new Date('2026-09-29T23:59:59.999+08:00')
    const times = [new Date(from.getTime() - 1), from, ...Array.from({ length: 22 }, () => new Date('2026-09-29T04:00:00.000Z')), to, new Date(to.getTime() + 1)]
    const reports: Array<{ reportId: string; title: string; latestVersion: number; readVersion: number; publishedAt: string }> = []
    for (const publishedAt of times) {
      const report = await db.learningReport.create({ data: { learnerId: learner.id, sessionId: session.id, publishedVersion: 1,
        versions: { create: { version: 1, content: content(scope) as Prisma.InputJsonValue, scope, sourceMessageIds: [],
          contentHash: 'a'.repeat(64), fileKey: 'private/time-zone.docx', publishedAt } } } })
      reports.push({ reportId: report.id, title: '学习报告', latestVersion: 1, readVersion: 0, publishedAt: publishedAt.toISOString() })
    }
    const expected = reports.filter(row => row.publishedAt >= from.toISOString() && row.publishedAt <= to.toISOString())
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || b.reportId.localeCompare(a.reportId))
    await new PrismaReportStore(db).markRead(learner.id, parent.id, expected[0].reportId, 1)
    expected[0].readVersion = 1
    const zones = {
      UTC: Prisma.sql`SET LOCAL TIME ZONE 'UTC'`,
      'Asia/Shanghai': Prisma.sql`SET LOCAL TIME ZONE 'Asia/Shanghai'`,
      'Asia/Kathmandu': Prisma.sql`SET LOCAL TIME ZONE 'Asia/Kathmandu'`,
    }
    for (const [zone, statement] of Object.entries(zones)) {
      await t.test(`${zone}: Beijing day boundaries`, async () => {
        await db.$transaction(async tx => {
          await tx.$executeRaw(statement)
          const store = new PrismaReportStore(tx as PrismaClient)
          const first = await store.listPublished(learner.id, parent.id, from, to, null)
          assert.deepEqual(first.items, expected.slice(0, 20), `${zone}: first page must preserve UTC publication instants and Beijing day bounds`)
          assert.ok(first.nextCursor)
          const cursor = JSON.parse(Buffer.from(first.nextCursor, 'base64url').toString())
          assert.deepEqual(cursor, { at: expected[19].publishedAt, id: expected[19].reportId })
          const second = await store.listPublished(learner.id, parent.id, from, to, cursor)
          assert.deepEqual(second, { items: expected.slice(20), nextCursor: null }, `${zone}: equal-time keyset rows must not repeat or disappear`)
          assert.equal(new Set([...first.items, ...second.items].map(row => row.reportId)).size, 24)
          assert.deepEqual((await store.listPublished(learner.id, parent.id, from, from, null)).items, expected.filter(row => row.publishedAt === from.toISOString()))
          assert.deepEqual((await store.listPublished(learner.id, parent.id, to, to, null)).items, expected.filter(row => row.publishedAt === to.toISOString()))
        })
      })
      await t.test(`${zone}: equal-time pagination`, async () => {
        await db.$transaction(async tx => {
          await tx.$executeRaw(statement)
          const store = new PrismaReportStore(tx as PrismaClient)
          const wideFrom = new Date('2026-09-20T00:00:00.000Z'), wideTo = new Date('2026-10-05T00:00:00.000Z')
          const all = [...reports].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || b.reportId.localeCompare(a.reportId))
          const first = await store.listPublished(learner.id, parent.id, wideFrom, wideTo, null)
          assert.deepEqual(first.items, all.slice(0, 20))
          assert.ok(first.nextCursor)
          const cursor = JSON.parse(Buffer.from(first.nextCursor, 'base64url').toString())
          const second = await store.listPublished(learner.id, parent.id, wideFrom, wideTo, cursor)
          assert.deepEqual(second, { items: all.slice(20), nextCursor: null }, `${zone}: cursor must compare the same UTC timestamp, including tied UUID order`)
        })
      })
    }
  } finally { await db.$disconnect() }
})

test('published report dates include only the Shanghai day boundaries in UTC and Shanghai DB sessions', { skip: !url }, async () => {
  const target = new URL(url!); assert.equal(target.hostname, '127.0.0.1'); assert.equal(target.pathname, '/learning_report_test')
  const db = new PrismaClient({ datasources: { db: { url } } })
  try {
    const learner = await db.user.create({ data: { username: `report-dates-${randomUUID()}`, name: '日期边界学生', password: 'test-only' } })
    const session = await db.chatSession.create({ data: { userId: learner.id } })
    const timestamps = ['2026-10-02T15:59:59.999Z', '2026-10-02T16:00:00.000Z', '2026-10-03T15:59:59.999Z', '2026-10-03T16:00:00.000Z']
    const reports: string[] = []
    for (const publishedAt of timestamps) {
      const report = await db.learningReport.create({ data: { learnerId: learner.id, sessionId: session.id, publishedVersion: 1 } })
      await db.learningReportVersion.create({ data: { reportId: report.id, version: 1, scope: {}, sourceMessageIds: [], content: { title: publishedAt },
        publishedAt: new Date(publishedAt), contentHash: 'a'.repeat(64), fileKey: `private/${report.id}.docx` } })
      reports.push(report.id)
    }
    for (const zone of ['UTC', 'Asia/Shanghai']) {
      const result = await db.$transaction(async tx => {
        await tx.$queryRaw`SELECT set_config('TimeZone', ${zone}, true)`
        const store = new PrismaReportStore(tx as unknown as PrismaClient)
        return store.listPublished(learner.id, learner.id, new Date('2026-10-03T00:00:00.000+08:00'), new Date('2026-10-03T23:59:59.999+08:00'), null)
      })
      assert.deepEqual(result.items.map(row => row.reportId), [reports[2], reports[1]], zone)
      assert.deepEqual(result.items.map(row => row.publishedAt), [timestamps[2], timestamps[1]], zone)
      assert.equal(result.nextCursor, null, zone)
    }
  } finally { await db.$disconnect() }
})

test('published report cursor returns all same-timestamp reports once in UTC and Shanghai DB sessions', { skip: !url }, async () => {
  const target = new URL(url!); assert.equal(target.hostname, '127.0.0.1'); assert.equal(target.pathname, '/learning_report_test')
  const db = new PrismaClient({ datasources: { db: { url } } })
  try {
    const learner = await db.user.create({ data: { username: `report-cursor-${randomUUID()}`, name: '分页学生', password: 'test-only' } })
    const session = await db.chatSession.create({ data: { userId: learner.id } })
    const ids = Array.from({ length: 25 }, (_, n) => `ac070000-0000-4000-8000-${(n + 1).toString(16).padStart(12, '0')}`)
    for (const id of ids) {
      await db.learningReport.create({ data: { id, learnerId: learner.id, sessionId: session.id, publishedVersion: 1 } })
      await db.learningReportVersion.create({ data: { reportId: id, version: 1, scope: {}, sourceMessageIds: [], content: { title: id },
        publishedAt: new Date('2026-10-03T04:00:00.000Z'), contentHash: 'b'.repeat(64), fileKey: `private/${id}.docx` } })
    }
    const expected = ids.slice().reverse()
    for (const zone of ['UTC', 'Asia/Shanghai']) {
      await db.$transaction(async tx => {
        await tx.$queryRaw`SELECT set_config('TimeZone', ${zone}, true)`
        const store = new PrismaReportStore(tx as unknown as PrismaClient)
        const from = new Date('2026-10-03T00:00:00.000+08:00'), to = new Date('2026-10-03T23:59:59.999+08:00')
        const first = await store.listPublished(learner.id, learner.id, from, to, null)
        assert.deepEqual(first.items.map(row => row.reportId), expected.slice(0, 20), zone)
        assert.ok(first.nextCursor, zone)
        const cursor = JSON.parse(Buffer.from(first.nextCursor, 'base64url').toString())
        const second = await store.listPublished(learner.id, learner.id, from, to, cursor)
        assert.deepEqual(second.items.map(row => row.reportId), expected.slice(20), zone)
        assert.equal(second.nextCursor, null, zone)
        const all = [...first.items, ...second.items].map(row => row.reportId)
        assert.equal(new Set(all).size, 25, zone)
        assert.deepEqual(all, expected, zone)
      })
    }
  } finally { await db.$disconnect() }
})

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
    const forged = content(request.scope); forged.sections[0].items[0].evidenceRefs = [`chat-message:${message.id + 99999}`]
    await assert.rejects(store.publish(reclaimed, forged, { fileKey: 'private/forged.docx', contentHash: 'a'.repeat(64) }), /report_source_changed/)
    await assert.rejects(store.publish({ ...reclaimed, sourceMessageIds: [] }, content(request.scope), { fileKey: 'private/forged.docx', contentHash: 'a'.repeat(64) }), /report_source_changed/)
    await store.freezeCandidate(reclaimed, content(request.scope))
    const beforePublish = new Date()
    await store.publish(reclaimed, content(request.scope), { fileKey: 'private/one.docx', contentHash: 'a'.repeat(64) })
    const afterPublish = new Date(), published = await store.published(learner.id, one.reportId, null)
    assert.ok(new Date(published.publishedAt) >= beforePublish && new Date(published.publishedAt) <= afterPublish)
    for (const zone of ['UTC', 'Asia/Shanghai']) {
      const list = await db.$transaction(async tx => {
        await tx.$queryRaw`SELECT set_config('TimeZone', ${zone}, true)`
        return new PrismaReportStore(tx as unknown as PrismaClient).listPublished(learner.id, learner.id, beforePublish, afterPublish, null)
      })
      assert.deepEqual(list.items.map(row => ({ id: row.reportId, at: row.publishedAt })), [{ id: one.reportId, at: published.publishedAt }], zone)
    }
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
    await store.freezeCandidate(rangedLease, content(rangedLease.input.scope))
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

import { ReportLifecycle } from '../src/learning-core/learning-report/implementation/report-lifecycle'
import { PrivateReportFiles } from '../src/learning-core/learning-report/adapters/private-report-files'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('frozen sources: late pending completion, retry, missing/changed rows and render-time mutation fail closed', { skip: !url }, async () => {
  const target = new URL(url!); assert.equal(target.hostname, '127.0.0.1'); assert.equal(target.pathname, '/learning_report_test')
  const db = new PrismaClient({ datasources: { db: { url } } }), directory = await mkdtemp(join(tmpdir(), 'frozen-report-'))
  try {
    const learner = await db.user.create({ data: { username: `frozen-${randomUUID()}`, password: 'test', name: '学生' } })
    const model = await db.aiModel.create({ data: { name: '冻结来源测试', provider: 'ollama', modelCode: 'test', encryptedApiKey: '', maxTokensLimit: 16000, allowStudentSelect: 1, isActive: 1, connectionStatus: 1 } })
    const session = await db.chatSession.create({ data: { userId: learner.id, selectedModelId: model.id } })
    const first = await db.chatMessage.create({ data: { sessionId: session.id, sequence: 1, role: 'user', content: '只有一条已完成学习材料' } })
    const pending = await db.chatMessage.create({ data: { sessionId: session.id, sequence: 2, role: 'assistant', content: '等待回答', contentType: 'process_pending' } })
    const requestMessage = await db.chatMessage.create({ data: { sessionId: session.id, sequence: 3, role: 'user', content: '整理报告' } })
    const input: GenerateRequest = { actor: { userId: learner.id, role: 'student' }, scope: { sessionId: session.id, cutoffSequence: 2, subjects: [], from: null, to: null }, requestMessageId: requestMessage.id, requestKey: 'frozen', instruction: '整理报告', reportId: null, baseVersion: null }
    const store = new PrismaReportStore(db), service = new ReportService(store), seen: number[][] = []
    let duringGeneration: (() => Promise<unknown>) | undefined
    const llm = { completeWithModelMessages: async (_model: number, messages: any[]) => {
      const payload = JSON.parse(messages[1].content)
      if (payload.materials.messages) {
        const ids = payload.materials.messages.map((m: any) => m.id); seen.push(ids)
        if (duringGeneration) { const mutate = duringGeneration; duringGeneration = undefined; await mutate() }
        return JSON.stringify({ coveredMessageIds: ids, notes: [{ messageIds: ids, summary: '材料不足', basis: 'observed', subject: null }], limitations: [] })
      }
      const missing = '缺少完整题目，无法生成练习与答案。'
      const report: ReportContent = { schemaVersion: 1, title: '冻结来源报告', learnerName: '学生', scope: input.scope,
        sections: (['goals', 'diagnosis', 'mistakes', 'explanation', 'practice', 'plan', 'answers', 'self_check'] as const).map(kind => ({ id: kind, kind, title: kind, subject: null,
          items: [{ id: kind, title: kind, basis: 'suggested', evidenceRefs: [], questionIds: [], answerFor: [], blocks: [{ kind: 'paragraph', content: [{ kind: 'text', text: missing }] }] }] })), limitations: [missing] }
      return JSON.stringify({ coveredMessageIds: payload.materials.notes.flatMap((n: any) => n.coveredMessageIds), content: report })
    } }
    const lifecycle = new ReportLifecycle(db, store, new PrivateReportFiles(directory), llm as any, {} as any)
    const job = await service.request(input)
    const initialLease = await store.claim(); assert.equal(initialLease!.id, job.id)
    await store.fail(initialLease!, 'report_generation_failed')
    await db.chatMessage.update({ where: { id: pending.id }, data: { contentType: null, content: '后来完成的答案不得进入冻结版本' } })
    assert.equal((await service.retry(input.actor, job.id, 'pending-completed-retry')).id, job.id)
    assert.equal((await service.retry(input.actor, job.id, 'pending-completed-retry')).id, job.id)
    await lifecycle.tick()
    assert.deepEqual(seen, [[first.id]], 'model receives only the IDs frozen before pending completion')
    const published = await store.published(learner.id, job.reportId, 1)
    assert.deepEqual(published.sourceMessageIds, seen[0])
    assert.ok(published.content.limitations.includes('source_cutoff_excluded:2'))
    assert.equal((await service.request(input)).id, job.id, 'replay ignores internal snapshot metadata')

    for (const mode of ['content', 'attachments', 'missing', 'render', 'missing-fingerprint']) {
      seen.length = 0
      const next = await service.request({ ...input, requestKey: mode })
      const restore = async () => db.chatMessage.update({ where: { id: first.id }, data: { sequence: 1, content: first.content, attachments: Prisma.DbNull } })
      if (mode === 'content') await db.chatMessage.update({ where: { id: first.id }, data: { content: '原地更改正文' } })
      if (mode === 'attachments') await db.chatMessage.update({ where: { id: first.id }, data: { attachments: [{ url: 'https://example.invalid/changed' }] } })
      if (mode === 'missing') await db.chatMessage.update({ where: { id: first.id }, data: { sequence: 4 } })
      if (mode === 'render') duringGeneration = () => db.chatMessage.update({ where: { id: first.id }, data: { content: '模型完成前材料被修改' } })
      if (mode === 'missing-fingerprint') {
        const row = await db.learningReportJob.findUniqueOrThrow({ where: { id: next.id } })
        const request = { ...(row.request as any) }; delete request.sourceFingerprint
        await db.learningReportJob.update({ where: { id: next.id }, data: { request } })
      }
      await lifecycle.tick()
      const failed = await service.job(input.actor, next.id)
      assert.equal(failed.status, 'failed', mode)
      assert.equal(failed.errorCode, mode === 'missing-fingerprint' ? 'report_source_snapshot_missing' : 'report_source_changed', mode)
      assert.equal(seen.length, mode === 'render' ? 1 : 0, mode)
      await assert.rejects(store.published(learner.id, next.reportId, null), /report_not_found/)
      await restore()
      if (mode !== 'missing-fingerprint') {
        assert.equal((await service.retry(input.actor, next.id, `retry-${mode}`)).id, next.id)
        await lifecycle.tick()
        const version = await store.published(learner.id, next.reportId, 1)
        assert.deepEqual(version.sourceMessageIds, [first.id, pending.id])
        assert.deepEqual(seen.at(-1), version.sourceMessageIds)
      }
    }
  } finally { await db.$disconnect(); await rm(directory, { recursive: true, force: true }) }
})
