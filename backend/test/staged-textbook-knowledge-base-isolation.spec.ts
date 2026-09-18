import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { StagedTextbookKnowledgeBaseIsolation } from '../src/courses-admin/staged-textbook-knowledge-base-isolation'

function harness() {
  let nextKnowledgeBaseId = 900
  const knowledgeBases: any[] = [{
    id: 61,
    name: '【教材】七年级上册语文人教统编版（五·四学制）',
    description: '教材', gradeId: 7, subjectId: 1, textbookId: null, sortOrder: 0,
    isActive: 1, status: 1, version: null, promptName: null, parseStatus: 2, embeddingStatus: 2, createdById: 1,
    totalChunks: 402, totalSizeBytes: BigInt(2048),
  }]
  const documents: any[] = [
    { id: 402, knowledgeBaseId: 61, filePath: '/data/xiangyang/backend/uploads/textbook_ingress/20260918-grade7/chinese.md', totalChunks: 300, fileSizeBytes: 1000, qualityStatus: 1 },
    { id: 377, knowledgeBaseId: 61, filePath: '/data/xiangyang/backend/uploads/legacy/chinese.pdf', totalChunks: 102, fileSizeBytes: 1048, qualityStatus: 1 },
  ]
  const tx: any = {
    $executeRawUnsafe: async () => undefined,
    knowledgeBase: {
      findUnique: async ({ where }: any) => {
        const kb = knowledgeBases.find(candidate => candidate.id === where.id)
        return kb ? { ...kb, documents: documents.filter(document => document.knowledgeBaseId === kb.id).map(document => ({ ...document })) } : null
      },
      findFirst: async ({ where }: any) => knowledgeBases.find(candidate => candidate.name === where.name && candidate.gradeId === where.gradeId && candidate.subjectId === where.subjectId && candidate.description.includes('来源知识库#61')) || null,
      create: async ({ data }: any) => { const row = { id: nextKnowledgeBaseId++, totalChunks: 0, totalSizeBytes: BigInt(0), ...data }; knowledgeBases.push(row); return { id: row.id } },
      update: async ({ where, data }: any) => Object.assign(knowledgeBases.find(candidate => candidate.id === where.id), data),
    },
    knowledgeDocument: {
      updateMany: async ({ where, data }: any) => {
        const ids = new Set(where.id.in)
        documents.filter(document => document.knowledgeBaseId === where.knowledgeBaseId && ids.has(document.id)).forEach(document => { document.knowledgeBaseId = data.knowledgeBaseId })
      },
      findMany: async ({ where }: any) => documents.filter(document => document.knowledgeBaseId === where.knowledgeBaseId).map(document => ({ ...document })),
    },
  }
  return { service: new StagedTextbookKnowledgeBaseIsolation({ $transaction: async callback => callback(tx) }), knowledgeBases, documents }
}

test('keeps the staged textbook on the published KB and moves only older files to history', async () => {
  const f = harness()
  const result = await f.service.run(61, '/data/xiangyang/backend/uploads/textbook_ingress/20260918-grade7')
  assert.deepEqual(result, { knowledgeBaseId: 61, sourceDocumentId: 402, historyKnowledgeBaseId: 900, movedDocumentIds: [377] })
  assert.equal(f.documents.find(document => document.id === 402)?.knowledgeBaseId, 61)
  assert.equal(f.documents.find(document => document.id === 377)?.knowledgeBaseId, 900)
  assert.equal(f.knowledgeBases.find(knowledgeBase => knowledgeBase.id === 61)?.totalChunks, 300)
  assert.equal(f.knowledgeBases.find(knowledgeBase => knowledgeBase.id === 900)?.totalChunks, 102)
})

test('rejects ambiguous staged source sets before moving any file', async () => {
  const f = harness()
  f.documents.push({ id: 403, knowledgeBaseId: 61, filePath: '/data/xiangyang/backend/uploads/textbook_ingress/20260918-grade7/duplicate.md', totalChunks: 3, fileSizeBytes: 3, qualityStatus: 1 })
  await assert.rejects(() => f.service.run(61, '/data/xiangyang/backend/uploads/textbook_ingress/20260918-grade7'), /STAGED_TEXTBOOK_ISOLATION_SOURCE_SET_INVALID/)
  assert.equal(f.documents.find(document => document.id === 377)?.knowledgeBaseId, 61)
})
