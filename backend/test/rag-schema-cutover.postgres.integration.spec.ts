import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'
import { RetrievalService } from '../src/rag/retrieval.service'
import { ConversationContext } from '../src/rag/conversation-context'

const url = process.env.RAG_CUTOVER_DATABASE_URL
const dbTest = url ? test : test.skip
const db = () => new PrismaClient({ datasources: { db: { url } } })

dbTest('cutover preserves live relation identity, refreshes changed/added/deleted rows, and keeps original data', async () => {
  const p = db()
  try {
    const identities = await p.$queryRawUnsafe<any[]>(`SELECT name,live_oid=to_regclass('rag.'||name)::oid AS preserved FROM public.cutover_test_identity`)
    assert.ok(identities.length === 3 && identities.every(row => row.preserved))
    const live = await p.knowledgeChunk.findMany({ orderBy: { chunkIndex: 'asc' } })
    const frozen = await p.$queryRawUnsafe<any[]>('SELECT content FROM public.knowledge_chunks ORDER BY chunk_index')
    assert.deepEqual(live.map(row => row.content), ['RAG_CURRENT_FACT', 'RAG_ADDED_FACT'])
    assert.deepEqual(frozen.map(row => row.content), live.map(row => row.content))
    const foreignKeys = await p.$queryRawUnsafe<any[]>(`SELECT confrelid='rag.knowledge_documents'::regclass AS preserved FROM pg_constraint WHERE conrelid='public.cutover_test_reference'::regclass AND contype='f'`)
    assert.equal(foreignKeys[0].preserved, true)
    const schemas = await p.$queryRawUnsafe<any[]>(`SELECT nspname FROM pg_namespace WHERE nspname='_rag_cutover_stage'`)
    assert.equal(schemas.length, 0)
  } finally { await p.$disconnect() }
})

dbTest('real AI coach context and retrieval read new rag writes while public stays frozen', async () => {
  const p = db(); const rollback = new Error('fixture rollback')
  try {
    await assert.rejects(p.$transaction(async tx => {
      const kb = await tx.knowledgeBase.findFirstOrThrow()
      const document = await tx.knowledgeDocument.findFirstOrThrow()
      await tx.knowledgeChunk.updateMany({ where: { documentId: document.id, chunkIndex: 0 }, data: { content: 'RAG_LIVE_ONLY_FACT' } })
      const retrieval = new RetrievalService(tx as any, { areKnowledgeBasesReady: async () => true, embedText: async () => { throw new Error('offline deterministic lexical fallback') } } as any, {} as any)
      const context = new ConversationContext(tx as any, retrieval)
      const result = await context.prepare({ sessionId: -1, knowledgeBaseIds: [kb.id], question: 'RAG_LIVE_ONLY_FACT', ordinary: true })
      assert.match(result.options.conversationBackground || '', /RAG_LIVE_ONLY_FACT/)
      assert.doesNotMatch(result.options.conversationBackground || '', /RAG_CURRENT_FACT/)
      assert.ok(result.chunks.some(chunk => chunk.content.includes('RAG_LIVE_ONLY_FACT')), 'retrieval must use rag too')
      const frozen = await tx.$queryRawUnsafe<any[]>('SELECT content FROM public.knowledge_chunks WHERE chunk_index=0')
      assert.equal(frozen[0].content, 'RAG_CURRENT_FACT')
      throw rollback
    }), rollback)
  } finally { await p.$disconnect() }
})

dbTest('new textbook documents use live sequences and public business FKs follow rag', async () => {
  const p = db(); const rollback = new Error('fixture rollback')
  try {
    await assert.rejects(p.$transaction(async tx => {
      const source = await tx.knowledgeDocument.findFirstOrThrow()
      const { id: oldId, ...data } = source
      const created = await tx.knowledgeDocument.create({ data: { ...data, fileName: 'new-rag-only.pdf' } })
      assert.ok(created.id > oldId)
      await tx.$executeRawUnsafe('INSERT INTO public.cutover_test_reference(document_id) VALUES($1)', created.id)
      const frozen = await tx.$queryRawUnsafe<any[]>('SELECT id FROM public.knowledge_documents WHERE id=$1',created.id)
      assert.equal(frozen.length, 0)
      throw rollback
    }), rollback)
    await assert.rejects(p.$executeRawUnsafe("UPDATE public.knowledge_chunks SET content='should fail'"), /frozen migration snapshot/)
    await assert.rejects(p.$executeRawUnsafe('TRUNCATE public.knowledge_chunks'), /frozen migration snapshot/)
  } finally { await p.$disconnect() }
})

dbTest('immutable version triggers resolve rag parents created after cutover', async () => {
  const p = db(); const rollback = new Error('fixture rollback')
  try {
    await assert.rejects(p.$transaction(async tx => {
      const doc = await tx.knowledgeDocument.findFirstOrThrow()
      const version = await tx.knowledgeDocumentVersion.create({ data: {
        versionRef: 'rag-test-version', documentId: doc.id, generation: 1, idempotencyKey: 'rag-test',
        canonicalInputFingerprint: 'a'.repeat(64), attemptTokenHash: 'a'.repeat(64), documentKind: 'textbook', retrievalMode: 'lexical', versionPolicyFingerprint: 'a'.repeat(64), status: 'ready', sourceFileNameSnapshot: 'fixture.pdf', sourceFileType: 'pdf', sourceFileSizeBytes: 10, sourceFileHash: 'a'.repeat(64), createdById: doc.uploadedById,
      } })
      await tx.knowledgeDocument.update({ where: { id: doc.id }, data: { currentReadyVersionId: version.id, currentReadyVersionDocumentId: doc.id } })
      await tx.$executeRawUnsafe('SAVEPOINT expected_reject')
      await assert.rejects(tx.documentVersionChunk.create({ data: { chunkRef: 'rag-test-chunk', documentVersionId: version.id, chunkIndex: 0, content: 'invalid late insert', contentHash: 'a'.repeat(64), tokenCount: 1 } }), /ready document artifact is immutable/)
      await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT expected_reject')
      const rows = await tx.$queryRawUnsafe<any[]>('SELECT id FROM rag.knowledge_document_versions WHERE id=$1 FOR SHARE',version.id)
      assert.equal(rows.length, 1)
      throw rollback
    }), rollback)
  } finally { await p.$disconnect() }
})

dbTest('public course trigger and ORM relation join use a new rag textbook edition', async () => {
  const p = db(); const rollback = new Error('fixture rollback')
  try {
    await assert.rejects(p.$transaction(async tx => {
      const grade = await tx.grade.create({ data: { code: 'rag-test', name: 'Rag grade' } })
      const subject = await tx.subject.create({ data: { code: 'rag-test', name: 'Rag subject' } })
      const textbook = await tx.textbook.create({ data: { name: 'RAG_ONLY_TEXTBOOK' } })
      const edition = await tx.textbookEdition.create({ data: { code: 'rag-edition', textbookId: textbook.id, gradeId: grade.id, subjectId: subject.id, editionLabel: 'test', volumeLabel: 'test' } })
      const course = await tx.course.create({ data: { name: 'Rag course', gradeId: grade.id, subjectId: subject.id, textbookId: textbook.id, textbookEditionId: edition.id }, include: { textbook: true } })
      assert.equal(course.textbook?.name, 'RAG_ONLY_TEXTBOOK')
      const old = await tx.$queryRawUnsafe<any[]>('SELECT id FROM public.textbook_editions WHERE id=$1', edition.id)
      assert.equal(old.length, 0)
      throw rollback
    }), rollback)
  } finally { await p.$disconnect() }
})
