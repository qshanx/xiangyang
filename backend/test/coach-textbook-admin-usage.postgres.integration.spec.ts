import 'reflect-metadata'
import { strict as assert } from 'node:assert'
import { randomUUID, createHash } from 'node:crypto'
import { test } from 'node:test'
import { Module } from '@nestjs/common'
import { NestFactory, Reflector } from '@nestjs/core'
import { Prisma, PrismaClient } from '@prisma/client'
import { PermissionGuard } from '../src/auth/guards/permission.guard'
import { CoachTextbookUsageController, CoachTextbookUsageService } from '../src/knowledge-admin/coach-textbook-usage'

const url = process.env.ISSUE107_DATABASE_URL
const end = new Date('2359-02-20T12:30:00Z')
const start = new Date('2359-02-13T12:30:00Z')
const old = new Date('2359-02-03T12:30:00Z')
const sentinel = 'fixture-private-original-and-identity'
const digest = (s: string) => createHash('sha256').update(s).digest('hex')

async function fixture(tx: Prisma.TransactionClient) {
  const user = await tx.user.create({ data: { username: randomUUID(), name: '合成管理员', password: 'synthetic-unused' } })
  const subject = await tx.subject.create({ data: { name: '合成管理英语', code: randomUUID().slice(0, 12) } })
  for (const role of ['admin_regular','admin_super']) {
    const r = await tx.role.upsert({ where: { name: role }, create: { name: role, displayName: role }, update: {} })
    await tx.userRole.create({ data: { roleId: r.id, userId: user.id } })
  }
  async function book(label: string, grant = true) {
    const kb = await tx.knowledgeBase.create({ data: { name: '【教材】' + label, createdById: user.id, subjectId: subject.id, status: 1 } })
    if (grant) await tx.knowledgeBasePermission.create({ data: { knowledgeBaseId: kb.id, grantType: 'user', grantId: user.id,
      permissionLevel: 'audit', createdById: user.id } })
    const fileHash = digest(label)
    const doc = await tx.knowledgeDocument.create({ data: { knowledgeBaseId: kb.id, uploadedById: user.id, fileHash, fileType: 'pdf',
      fileName: sentinel, fileSizeBytes: 48, filePath: sentinel } })
    return { knowledgeBaseId: kb.id, documentId: doc.id, pageStart: 2, fileHash }
  }
  const first = await book('带可归因轨迹'), previous = await book('只有旧引用'), empty = await book('未知'), hidden = await book('其他人的库', false)
  const editor = await tx.role.findUniqueOrThrow({ where: { name: 'admin_regular' } })
  await tx.knowledgeBasePermission.updateMany({ where: { knowledgeBaseId: previous.knowledgeBaseId }, data: { grantType: 'role', grantId: editor.id } })
  await tx.knowledgeBase.update({ where: { id: previous.knowledgeBaseId }, data: { parseStatus: 2, totalChunks: 1, embeddingStatus: 2 } })
  await tx.knowledgeDocument.update({ where: { id: previous.documentId }, data: { chunkStatus: 2, qualityStatus: 1 } })
  await tx.knowledgeChunk.create({ data: { documentId: previous.documentId, chunkIndex: 0, content: sentinel, contentHash: digest(sentinel), metadata: { pageStart: 2 } } })
  const version = await tx.knowledgeDocumentVersion.create({ data: { documentId: first.documentId, versionRef: randomUUID(),
    generation: 1, idempotencyKey: randomUUID(), canonicalInputFingerprint: first.fileHash, attemptTokenHash: first.fileHash,
    versionPolicyFingerprint: first.fileHash, documentKind: 'textbook', retrievalMode: 'lexical', status: 'building', createdById: user.id,
    sourceFileNameSnapshot: sentinel, sourceFileType: 'pdf', sourceFileSizeBytes: 48, sourceFileHash: first.fileHash } })
  await tx.documentVersionSource.create({ data: { sourceRef: randomUUID(), documentVersionId: version.id, storageObjectRef: sentinel,
    fileNameSnapshot: sentinel, mediaType: 'application/pdf', sha256: first.fileHash, sizeBytes: 48 } })
  await tx.knowledgeDocumentVersion.update({ where: { id: version.id }, data: { status: 'ready', readyAt: new Date() } })
  await tx.knowledgeDocument.update({ where: { id: first.documentId }, data: { currentReadyVersionId: version.id, currentReadyVersionDocumentId: first.documentId } })
  const ref = { ...first, documentVersionId: version.id }
  const session = await tx.chatSession.create({ data: { userId: user.id } })
  const v2 = await tx.chatSessionV2.create({ data: { userId: user.id, title: sentinel, subject: '合成' } })
  const trace = (kbIds: number[], attempts = 1, reason: string | null = null) => ({ version: 1, kbIds, attempts, reason, sourceCount: 17 })
  let sequence = 0
  async function message(observation: object | null, sources: Prisma.InputJsonValue, when = start, contentType?: string) {
    const msg = await tx.chatMessage.create({ data: { sessionId: session.id, role: 'assistant', content: sentinel,
      sequence: ++sequence, contentType, sources, createdAt: when } })
    if (observation) await tx.$executeRaw`UPDATE public.chat_messages SET textbook_retrieval_trace=${JSON.stringify(observation)}::jsonb WHERE id=${msg.id}`
  }
  await message(trace([first.knowledgeBaseId], 2), [ref, ref])
  await message(trace([first.knowledgeBaseId], 0, 'not_requested'), [{ ...ref, fileHash: digest('old') }])
  await message(trace([first.knowledgeBaseId], 0, 'not_requested'), [previous])
  await message(trace([first.knowledgeBaseId, hidden.knowledgeBaseId]), [ref, hidden])
  await message(null, [previous, { ...ref, documentVersionId: -1 }, { ...ref, documentVersionRef: 'another-version' },
    { ...ref, knowledgeBaseId: empty.knowledgeBaseId }])
  await message(trace([first.knowledgeBaseId], 1, 'retrieval_failed'), [ref], old)
  await message(trace([first.knowledgeBaseId]), [ref], end)
  await message(trace([first.knowledgeBaseId]), [ref], start, 'process_tool')
  await tx.chatMessageV2.create({ data: { sessionId: v2.id, content: sentinel, role: 'assistant', sequence: 1, sources: [previous], createdAt: start } })
  await tx.chatMessageV2.create({ data: { sessionId: v2.id, content: sentinel, role: 'assistant', sequence: 2,
    sources: [], textbookRetrievalTrace: trace([first.knowledgeBaseId], 1, 'answer_failed'), createdAt: start } })
  await tx.knowledgeDocumentProcessingJob.create({ data: { documentId: previous.documentId, jobRef: randomUUID(), requestKey: digest(randomUUID()),
    requestedById: user.id, sourceHash: previous.fileHash, strategy: 'automatic', stage: 'parsed', status: 'failed', failureCode: 'PDF_PAGE_OCR_EMPTY:7' } })
  return { user, first, previous, empty, hidden, version }
}

test('admin HTTP inventory scopes role and KB, counts observed single-book reads and persisted same-PDF pages separately, and retains unknown history',
  { skip: !url }, async () => {
    const endpoint = new URL(url!)
    assert.ok(['localhost','127.0.0.1','[::1]'].includes(endpoint.hostname) && endpoint.pathname === '/xiangyang_regression')
    const prisma = new PrismaClient({ datasources: { db: { url } } })
    let app: Awaited<ReturnType<typeof NestFactory.create>> | undefined
    try {
      const f = await prisma.$transaction(fixture)
      const svc = new CoachTextbookUsageService(prisma, { getTarget: () => ({ model: 'synthetic', dimension: 2 }), isLexicalMode: () => true })
      @Module({ controllers: [CoachTextbookUsageController], providers: [{ provide: CoachTextbookUsageService, useValue: {
        list: (userId: number, role: string, page: number, pageSize: number) => svc.list(userId, role, page, pageSize, end),
      } }] })
      class FixtureModule {}
      app = await NestFactory.create(FixtureModule, { logger: false })
      app.use((req: any, _res: any, next: () => void) => {
        const role = req.headers.role
        req.user = { id: req.headers.unregistered ? 999999 : f.user.id, roles: [role], activeRole: role,
          permissions: req.headers.noview ? [] : ['knowledge_base:view'] }
        next()
      })
      app.useGlobalGuards(new PermissionGuard(new Reflector()))
      await app.listen(0, '127.0.0.1')
      const entry = (await app.getUrl()) + '/knowledge-admin/coach-textbooks/usage'
      const fetchRole = (role: string, params = '', extras: Record<string,string> = {}) => fetch(entry + params, { headers: { role,...extras } })
      assert.equal((await fetchRole('teacher')).status, 403)
      assert.equal((await fetchRole('admin_regular','',{ noview: '1' })).status, 403)
      assert.equal((await fetchRole('admin_regular','',{ unregistered: '1' })).status, 403)
      assert.equal((await fetchRole('admin_regular','?pageSize=200')).status, 400)
      const response = await fetchRole('admin_regular')
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('cache-control'), 'private, no-store')
      const data = await response.json() as Awaited<ReturnType<CoachTextbookUsageService['list']>>
      assert.equal(data.total, 3)
      assert.deepEqual(data.window, { since: start.toISOString(), untilExclusive: end.toISOString() })
      assert.deepEqual(data.items.map(b => b.kbId), [f.first.knowledgeBaseId, f.previous.knowledgeBaseId, f.empty.knowledgeBaseId])
      const [first, previous, empty] = data.items
      assert.deepEqual(first.readyVersions, [{ documentId: f.first.documentId, versionId: f.version.id, generation: 1 }])
      assert.deepEqual([first.retrievedRounds, first.citedRounds, first.lastFailure], [2, 2,
        { source: 'answer', reason: 'answer_failed', at: start.toISOString() }])
      assert.deepEqual([previous.retrievedRounds, previous.citedRounds, previous.lastJob, previous.lastFailure?.reason],
        [null, 2, { status: 'failed', stage: 'parsed' }, 'PDF_PAGE_OCR_EMPTY:7'])
      assert.deepEqual([empty.retrievedRounds, empty.citedRounds, empty.lastFailure], [null, null, null])
      assert.deepEqual([previous.studentUsable, previous.indexMode, empty.studentUsable, empty.indexMode], [true, 'legacy', false, 'preparing'])
      const serialized = JSON.stringify(data)
      for (const value of [sentinel, f.user.username, f.first.fileHash, 'sessionId','filePath','kbIds','sourceCount']) assert.ok(!serialized.includes(value))
      const lastPage = await (await fetchRole('admin_regular','?page=3&pageSize=1')).json() as typeof data
      assert.deepEqual([lastPage.total, lastPage.items.map(b => b.kbId)], [3, [f.empty.knowledgeBaseId]])
      const superReport = await (await fetchRole('admin_super','?pageSize=100')).json() as typeof data
      assert.ok(superReport.items.some(b => b.kbId === f.hidden.knowledgeBaseId))
    } finally { await app?.close(); await prisma.$disconnect() }
  })
