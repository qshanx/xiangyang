import { strict as assert } from 'node:assert'
import { createHash, randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { Prisma, PrismaClient } from '@prisma/client'
import { runCoachTextbookAudit } from '../scripts/audit-coach-textbook-readiness'

const databaseUrl = process.env.ISSUE107_DATABASE_URL
const until = new Date('2362-03-31T08:30:00.000Z')
const since = new Date('2362-03-01T08:30:00.000Z')
const inside = new Date('2362-03-15T00:00:00.000Z')
const privateContent = 'synthetic audit fixture whose message or PDF text must stay out of the report'
const digest = (input: string) => createHash('sha256').update(input).digest('hex')

/** No real PDFs or chats are required for counting stored references. */
async function seedSources(tx: Prisma.TransactionClient, userId: number) {
  const edition = await tx.textbook.create({ data: { name: randomUUID() } })
  async function source(name: string, documentKind: 'textbook' | 'generic', linkedEdition = false, fileType = 'pdf') {
    const kb = await tx.knowledgeBase.create({ data: {
      name, createdById: userId, status: 1, textbookId: linkedEdition ? edition.id : undefined,
    } })
    const hash = digest(name)
    const doc = await tx.knowledgeDocument.create({ data: {
      knowledgeBaseId: kb.id, uploadedById: userId, fileName: name, fileHash: hash, fileType,
      filePath: 'private-synthetic-object', fileSizeBytes: 20,
    } })
    const version = await tx.knowledgeDocumentVersion.create({ data: {
      documentId: doc.id, versionRef: randomUUID(), generation: 1, idempotencyKey: randomUUID(),
      canonicalInputFingerprint: hash, attemptTokenHash: hash, versionPolicyFingerprint: hash,
      documentKind, retrievalMode: 'lexical', status: 'building', createdById: userId,
      sourceFileNameSnapshot: name, sourceFileType: fileType, sourceFileSizeBytes: 20, sourceFileHash: hash,
    } })
    await tx.documentVersionSource.create({ data: {
      sourceRef: randomUUID(), documentVersionId: version.id, storageObjectRef: 'private-synthetic-object',
      fileNameSnapshot: name, mediaType: fileType, sizeBytes: 20, sha256: hash,
    } })
    await tx.knowledgeDocumentVersion.update({ where: { id: version.id }, data: { status: 'ready', readyAt: new Date() } })
    await tx.knowledgeDocument.update({ where: { id: doc.id }, data: {
      currentReadyVersionId: version.id, currentReadyVersionDocumentId: doc.id,
    } })
    return { knowledgeBaseId: kb.id, documentId: doc.id, documentVersionId: version.id, fileHash: hash, pageStart: 10 }
  }
  const named = await source('【教材】合成英语', 'generic')
  const classified = await source('已分类的合成数学', 'textbook')
  const linked = await source('绑定版别的合成讲义', 'generic', true, 'txt')
  const general = await source('普通资料库合成 PDF', 'generic')
  const courseBook = await source('仅由已绑教材的课程关联', 'generic')
  const grade = await tx.grade.create({ data: { name: '合成年级', code: randomUUID().slice(0, 12) } })
  const subject = await tx.subject.create({ data: { name: '合成科目', code: randomUUID().slice(0, 12) } })
  await tx.course.create({ data: { name: '合成教材课程', gradeId: grade.id, subjectId: subject.id,
    status: 1, textbookId: edition.id, defaultKnowledgeBaseId: courseBook.knowledgeBaseId } })
  const building = await tx.knowledgeDocumentVersion.create({ data: {
    documentId: named.documentId, versionRef: randomUUID(), generation: 2, idempotencyKey: randomUUID(),
    canonicalInputFingerprint: named.fileHash, attemptTokenHash: named.fileHash, versionPolicyFingerprint: named.fileHash,
    documentKind: 'generic', retrievalMode: 'lexical', status: 'building', createdById: userId,
    sourceFileNameSnapshot: 'synthetic revision', sourceFileType: 'pdf', sourceFileSizeBytes: 20, sourceFileHash: named.fileHash,
  } })
  return { named, classified, linked, general, courseBook, building }
}

async function seedUsage(tx: Prisma.TransactionClient) {
  const user = await tx.user.create({ data: { username: randomUUID(), password: 'synthetic-unused', name: '合成用户' } })
  const { named, classified, linked, general, courseBook, building } = await seedSources(tx, user.id)
  const sessionV1 = (selectedKbIds: string) => tx.chatSession.create({ data: { userId: user.id, selectedKbIds } })
  const sessionV2 = (knowledgeBaseId: number) => tx.chatSessionV2.create({ data: { userId: user.id, title: '合成会话', subject: '英语', knowledgeBaseId } })
  const v1 = await sessionV1(JSON.stringify([general.knowledgeBaseId, named.knowledgeBaseId]))
  const malformed = await sessionV1('[broken')
  // PostgreSQL accepts this as JSON text, but rejects its '\u0000' escape on jsonb input.
  const unsupportedJson = await sessionV1('["\\u0000"]')
  const nonTextbook = await sessionV1(JSON.stringify([general.knowledgeBaseId]))
  const inactive = await sessionV1(JSON.stringify([classified.knowledgeBaseId]))
  const v2 = await sessionV2(classified.knowledgeBaseId)
  const v2Linked = await sessionV2(linked.knowledgeBaseId)
  const v2Plain = await sessionV2(general.knowledgeBaseId)
  const v2Course = await sessionV2(courseBook.knowledgeBaseId)
  let sequence = 0
  const message = (sessionId: number, role: string, sources?: Prisma.InputJsonValue, when = inside) => ({
    sessionId, role, sources, content: privateContent, createdAt: when, sequence: ++sequence,
  })
  await tx.chatMessage.createMany({ data: [
    message(v1.id, 'assistant', [named, named], since),
    message(v1.id, 'assistant', [{ ...named, fileHash: digest('wrong hash') }]),
    message(v1.id, 'assistant', [{ ...named, documentVersionId: classified.documentVersionId }]),
    message(v1.id, 'assistant', [{ ...named, documentId: -1 }]),
    message(v1.id, 'assistant', [{ ...named, knowledgeBaseId: classified.knowledgeBaseId }]),
    message(v1.id, 'assistant', { malformed: true }),
    message(v1.id, 'assistant', [{ ...named, documentVersionId: building.id }]),
    message(v1.id, 'assistant', [{ ...named, pageStart: 0 }]),
    message(malformed.id, 'assistant'),
    message(unsupportedJson.id, 'user'),
    message(nonTextbook.id, 'assistant', [general]),
    { ...message(inactive.id, 'assistant', [named]), contentType: 'process_event' },
    message(inactive.id, 'assistant', [named], new Date(since.getTime() - 1)),
    message(inactive.id, 'assistant', [named], until),
  ] })
  await tx.chatMessageV2.createMany({ data: [
    message(v2.id, 'user', [classified]),
    message(v2.id, 'assistant', [classified], new Date(until.getTime() - 1)),
    message(v2.id, 'assistant'),
    message(v2Linked.id, 'assistant', [linked]),
    message(v2Plain.id, 'assistant', [general]),
    message(v2Course.id, 'user'),
  ] })
  return { named, classified, linked, general, courseBook }
}

test('real read-only audit reports V1/V2 current textbook selections, source references, and valid versioned PDF page ratios',
  { skip: !databaseUrl }, async context => {
    const url = new URL(databaseUrl!)
    assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) && url.pathname === '/xiangyang_regression')
    const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
    try {
      const fixture = await prisma.$transaction(seedUsage)
      const result = await runCoachTextbookAudit(prisma, 'isolated-synthetic', until)
      assert.equal(result.readOnly, true)
      assert.equal(result.usage.since, since.toISOString())
      assert.equal(result.usage.untilExclusive, until.toISOString())
      const bookIds = result.books.map(book => book.kbId)
      for (const source of [fixture.named, fixture.classified, fixture.linked, fixture.courseBook]) assert.ok(bookIds.includes(source.knowledgeBaseId))
      assert.ok(!bookIds.includes(fixture.general.knowledgeBaseId))
      const ratio = (n: number, d: number) => ({ numerator: n, denominator: d, ratio: d ? n / d : null })
      const expected = [
        { version: 'all', activeSessionsWithSelectedTextbook: ratio(4, 8), malformedSelectionCount: 2,
          repliesWithTextbookSource: ratio(7, 14), repliesWithVersionedPdfPageReference: ratio(2, 14) },
        { version: 'v1', activeSessionsWithSelectedTextbook: ratio(1, 4), malformedSelectionCount: 2,
          repliesWithTextbookSource: ratio(5, 10), repliesWithVersionedPdfPageReference: ratio(1, 10) },
        { version: 'v2', activeSessionsWithSelectedTextbook: ratio(3, 4), malformedSelectionCount: 0,
          repliesWithTextbookSource: ratio(2, 4), repliesWithVersionedPdfPageReference: ratio(1, 4) },
      ]
      assert.deepEqual(result.usage.metrics, expected)
      assert.doesNotMatch(JSON.stringify(result), /synthetic audit fixture|private-synthetic-object/)
      const empty = await runCoachTextbookAudit(prisma, 'isolated-synthetic-empty', new Date('2363-03-31T08:30:00Z'))
      for (const row of empty.usage.metrics) {
        assert.deepEqual(row.activeSessionsWithSelectedTextbook, ratio(0, 0))
        assert.deepEqual(row.repliesWithTextbookSource, ratio(0, 0))
        assert.deepEqual(row.repliesWithVersionedPdfPageReference, ratio(0, 0))
      }
      const cli = spawnSync(process.execPath, ['--require', 'ts-node/register', 'scripts/audit-coach-textbook-readiness.ts',
        '--environment', 'isolated-cli'], {
        cwd: resolve(__dirname, '..'), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, timeout: 30000,
        env: { PATH: process.env.PATH, TEXTBOOK_AUDIT_DATABASE_URL: databaseUrl!, EMBEDDING_PROVIDER: 'lexical' },
      })
      assert.equal(cli.status, 0, cli.stderr)
      const report = JSON.parse(cli.stdout)
      assert.equal(report.environment, 'isolated-cli')
      assert.equal(report.readOnly, true)
      assert.equal(report.configuration.embedding.provider, 'lexical')
      assert.ok(report.books.some((book: { kbId: number }) => book.kbId === fixture.named.knowledgeBaseId))
      context.diagnostic('real audit ratios ' + JSON.stringify(result.usage.metrics))
    } finally {
      await prisma.$disconnect()
    }
  })
