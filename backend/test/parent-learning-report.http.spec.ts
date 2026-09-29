import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { ParentReportController } from '../src/parent/parent-report.controller'
import { PrismaReportStore } from '../src/learning-core/learning-report/adapters/prisma-report-store'
import { LearningAccessHandler } from '../src/learning-core/access/implementation/learning-access-handler'
const id = 'b6359d28-65ab-40f7-9b03-f536c5e30c59'
const req = { user: { id: 8, activeRole: 'parent' }, headers: {} }
function fixture(mode: 'shared_self' | 'guardian_binding' | null, owner = 7) {
  let contents = 0, files = 0, assets = 0
  const access = new LearningAccessHandler({ inspect: async () => ({ actorActive: true, actorRoles: ['parent'], learnerActive: true, guardianLinked: !!mode, guardianAccessMode: mode, instructorAssignments: [] }) } as any, { record: async () => 'audit' } as any, {} as any)
  const store = new PrismaReportStore({ learningReport: { findFirst: async ({ where }: any) => where.learnerId === owner ? { publishedVersion: 1 } : null }, learningReportVersion: { findFirst: async () => { contents++; return null } } } as any)
  const controller = new ParentReportController(access, store, { readReportFile: async () => { files++; return Buffer.from('file') } } as any)
  const res = { setHeader: () => {}, send: () => {} } as any
  return { controller, res, counts: () => ({ contents, files, assets }), access }
}
for (const scenario of ['unbound', 'revoked', 'cross-student', 'old file URL']) test(`${scenario}: denial before reading content or file`, async () => {
  const f = fixture(scenario === 'cross-student' ? 'guardian_binding' : null, scenario === 'cross-student' ? 99 : 7)
  await assert.rejects(f.controller.read('7', id, req))
  await assert.rejects(f.controller.download('7', id, '1', req, f.res))
  await assert.rejects(f.controller.image('7', id, '1', 'asset:x', req, f.res))
  assert.deepEqual(f.counts(), { contents: 0, files: 0, assets: 0 })
})
for (const mode of ['shared_self', 'guardian_binding'] as const) test(`${mode} authorizes the narrow report capability`, async () => {
  const f = fixture(mode)
  const result = await f.access.authorize({ actor: { actorId: 'parent:8', role: 'parent' }, learnerRef: 'student:7', capability: 'learning_report.read', context: { requestId: 'r', correlationId: 'c', occurredAt: new Date().toISOString() } })
  assert.equal(result.decision, 'allow')
  await assert.rejects(f.controller.read('7', id, req))
  assert.equal(f.counts().contents, 1)
})

import { PrismaClient } from '@prisma/client'
import { randomUUID, createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { LEARNING_ACCESS } from '../src/learning-core/public/v1'
import { REPORT_VERSION_READER, REPORT_FILE_READER } from '../src/learning-core/learning-report/public/v1/report-ports'
import { PrivateReportFiles } from '../src/learning-core/learning-report/adapters/private-report-files'
import { renderReportDocx } from '../src/learning-core/learning-report/adapters/report-docx-writer'
import { PrismaLearningAccessRelations } from '../src/learning-core/access/adapters/prisma/prisma-learning-access-relations'
import { LearningAssetOwner } from '../src/learning-core/learning-asset/learning-asset-owner'
import { PrismaLearningAssetStore } from '../src/learning-core/learning-asset/prisma-learning-asset-store'
import { PrivateLearningAssetBlobStore } from '../src/learning-core/learning-asset/private-learning-asset-blob-store'
import type { ReportContent } from '../src/learning-core/learning-report/public/v1/learning-report.interface'
import sharp = require('sharp')
const databaseUrl = process.env.LEARNING_REPORT_TEST_DATABASE_URL
test('isolated PostgreSQL + real HTTP: published dates, bound/self, version/read monotonicity, private files and revocation', { skip: !databaseUrl, timeout: 60000 }, async () => {
  const url = new URL(databaseUrl!); assert.equal(url.hostname, '127.0.0.1'); assert.equal(url.pathname, '/learning_report_test')
  const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } }), directory = await mkdtemp(join(tmpdir(), 'parent-report-test-'))
  let app: any
  try {
    const student = await db.user.create({ data: { username: `student-${randomUUID()}`, password: 'test', name: '学生' } })
    const parent = await db.user.create({ data: { username: `parent-${randomUUID()}`, password: 'test', name: '家长' } })
    const stranger = await db.user.create({ data: { username: `stranger-${randomUUID()}`, password: 'test', name: '未授权家长' } })
    for (const roleName of ['student', 'parent']) {
      const role = await db.role.upsert({ where: { name: roleName }, create: { name: roleName, displayName: roleName }, update: {} })
      await db.userRole.createMany({ data: (roleName === 'student' ? [student.id] : [student.id, parent.id, stranger.id]).map(userId => ({ userId, roleId: role.id })) })
    }
    await db.parentChild.create({ data: { parentId: parent.id, childId: student.id } })
    const session = await db.chatSession.create({ data: { userId: student.id } }), reportId = randomUUID(), assetId = randomUUID()
    const content: ReportContent = { schemaVersion: 1, title: '完整学习报告', learnerName: '学生', scope: { sessionId: session.id, cutoffSequence: 1, subjects: ['数学'], from: null, to: null }, sections: [{ id: 'goals', title: '学习目标', kind: 'goals', subject: null, items: [{ id: 'goal', title: '分式', blocks: [{ kind: 'paragraph', content: [{ kind: 'text', text: '学习分式运算' }] }, { kind: 'image', assetId, alt: '题图' }], basis: 'suggested', evidenceRefs: [], questionIds: [], answerFor: [] }] }], limitations: [] }
    const png = await sharp({ create: { width: 12, height: 8, channels: 3, background: '#009966' } }).png().toBuffer()
    const assetDir = join(directory, 'assets'); await mkdir(assetDir); await writeFile(join(assetDir, 'image'), png)
    await db.learningAsset.create({ data: { publicRef: assetId, ownerId: student.id, originalName: '题图', detectedType: 'image', detectedMime: 'image/png', privateObjectKey: 'image', sizeBytes: png.length, sha256: createHash('sha256').update(png).digest('hex'), status: 'claimed', expiresAt: new Date(Date.now() + 86400000) } })
    const files = new PrivateReportFiles(directory), store = new PrismaReportStore(db), blobs = new PrivateLearningAssetBlobStore(assetDir)
    const assets = new LearningAssetOwner(new PrismaLearningAssetStore(db), blobs, {} as any)
    await db.learningReport.create({ data: { id: reportId, learnerId: student.id, sessionId: session.id, publishedVersion: 2 } })
    const expectedBytes = new Map<number, Buffer>()
    for (const version of [1, 2]) {
      const bytes = await renderReportDocx(content, new Map([[assetId, png]])); expectedBytes.set(version, bytes)
      const file = await files.writeReportFile(randomUUID(), bytes)
      await db.learningReportVersion.create({ data: { reportId, version, content: content as any, scope: content.scope, sourceMessageIds: [], fileKey: file.fileKey, contentHash: file.sha256, publishedAt: new Date(`2026-09-${version === 1 ? '27' : '29'}T02:00:00.000Z`) } })
    }
    const foreignAssetId = randomUUID(), foreignReportId = randomUUID()
    const foreignContent = structuredClone(content)
    foreignContent.sections[0].items[0].blocks = [{ kind: 'image', assetId: foreignAssetId, alt: '另一报告的图' }]
    const foreignFile = await files.writeReportFile(randomUUID(), await renderReportDocx(foreignContent, new Map([[foreignAssetId, png]])))
    await db.learningReport.create({ data: { id: foreignReportId, learnerId: student.id, sessionId: session.id, publishedVersion: 1 } })
    await db.learningReportVersion.create({ data: { reportId: foreignReportId, version: 1, content: foreignContent as any, scope: content.scope, sourceMessageIds: [], fileKey: foreignFile.fileKey, contentHash: foreignFile.sha256, publishedAt: new Date('2026-09-26T02:00:00.000Z') } })
    let contentReads = 0, fileReads = 0, assetReads = 0
    const originalContent = db.learningReportVersion.findFirst.bind(db.learningReportVersion)
    db.learningReportVersion.findFirst = ((...args: any[]) => { contentReads++; return originalContent(...args) }) as any
    const originalFile = files.readReportFile.bind(files); files.readReportFile = async key => { fileReads++; return originalFile(key) }
    const originalAsset = blobs.read.bind(blobs); blobs.read = async key => { assetReads++; return originalAsset(key) }
    const access = new LearningAccessHandler(new PrismaLearningAccessRelations(db as any), { record: async () => 'audit' } as any, {} as any)
    @Module({ controllers: [ParentReportController], providers: [{ provide: LEARNING_ACCESS, useValue: access }, { provide: REPORT_VERSION_READER, useValue: store }, { provide: REPORT_FILE_READER, useValue: files }, { provide: LearningAssetOwner, useValue: assets }] })
    class TestModule {}
    app = await NestFactory.create(TestModule, { logger: false })
    app.use((request: any, _res: any, next: any) => { request.user = { id: Number(request.headers['x-test-user']), activeRole: 'parent' }; next() })
    await app.listen(0, '127.0.0.1'); const base = await app.getUrl(), path = `/parent/children/${student.id}/learning-reports`
    const get = (tail: string, actor = parent.id, options: any = {}) => fetch(base + path + tail, { ...options, headers: { 'x-test-user': String(actor), 'Content-Type': 'application/json' } })
    for (const actor of [student.id, parent.id]) {
      const response = await get(`/${reportId}`, actor); assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'private, no-store')
      const body: any = await response.json(); assert.equal(body.version, 2); assert.equal(body.fileKey, undefined); assert.deepEqual(body.content, content)
    }
    const list: any = await (await get('?from=2026-09-29&to=2026-09-29')).json(); assert.equal(list.items.length, 1); assert.equal(list.items[0].latestVersion, 2)
    const oldDate: any = await (await get('?from=2026-09-27&to=2026-09-27')).json(); assert.equal(oldDate.items.length, 0)
    const history: any = await (await get(`/${reportId}/versions`)).json(); assert.deepEqual(history.map((v: any) => v.version), [2, 1])
    for (const version of [2, 1]) {
      assert.equal((await get(`/${reportId}/read`, parent.id, { method: 'POST', body: JSON.stringify({ version }) })).status, 201)
      const response = await get(`/${reportId}/versions/${version}/file`); assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'private, no-store'); assert.deepEqual(Buffer.from(await response.arrayBuffer()), expectedBytes.get(version))
    }
    assert.equal((await db.learningReportRead.findUniqueOrThrow({ where: { parentUserId_reportId: { parentUserId: parent.id, reportId } } })).version, 2)
    // Published Word is the immutable image snapshot after the original asset expires and is cleaned.
    await db.learningAsset.update({ where: { publicRef: assetId }, data: { expiresAt: new Date(0) } })
    await rm(join(assetDir, 'image'))
    const image = await get(`/${reportId}/versions/1/images/${assetId}`); assert.equal(image.status, 200); assert.deepEqual(Buffer.from(await image.arrayBuffer()), png)
    assert.equal(image.headers.get('content-type'), 'image/png'); assert.equal(image.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(assetReads, 0, 'published images do not return to expired source storage')
    const beforeImage = { fileReads, assetReads }; assert.equal((await get(`/${reportId}/versions/1/images/${foreignAssetId}`)).status, 403); assert.deepEqual({ fileReads, assetReads }, beforeImage)
    // Unbound parent, wrong learner path, then formerly valid saved URLs after actual relation removal.
    let before = { contentReads, fileReads, assetReads }
    assert.equal((await get(`/${reportId}`, stranger.id)).status, 403)
    assert.equal((await fetch(`${base}/parent/children/${stranger.id}/learning-reports/${reportId}/versions/1/file`, { headers: { 'x-test-user': String(parent.id) } })).status, 403)
    assert.deepEqual({ contentReads, fileReads, assetReads }, before)
    await db.parentChild.delete({ where: { parentId_childId: { parentId: parent.id, childId: student.id } } })
    before = { contentReads, fileReads, assetReads }
    for (const tail of [`/${reportId}`, `/${reportId}/versions/1`, `/${reportId}/versions/1/file`, `/${reportId}/versions/1/images/${assetId}`, `/${reportId}/versions`]) assert.equal((await get(tail)).status, 403)
    assert.deepEqual({ contentReads, fileReads, assetReads }, before)
  } finally { await app?.close(); await db.$disconnect(); await rm(directory, { recursive: true, force: true }) }
})
