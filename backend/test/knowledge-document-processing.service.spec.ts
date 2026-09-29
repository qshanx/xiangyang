import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { KnowledgeDocumentProcessingService } from '../src/knowledge-admin/knowledge-document-processing.service'

const hash = 'a'.repeat(64)

function documentRecord(id = 9) {
  return { id, knowledgeBaseId: 3, fileHash: hash }
}

test('a completed request is returned as an idempotent receipt without starting OCR again', async () => {
  const existing = {
    id: 1, jobRef: 'knowledge-document-processing:existing', documentId: 9,
    strategy: 'automatic', status: 'completed', stage: 'published', attempts: 1,
    result: { totalChunks: 12 }, failureCode: null,
  }
  const prisma = {
    knowledgeDocument: { findUnique: async () => documentRecord() },
    knowledgeDocumentProcessingJob: { findUnique: async () => existing },
  }
  const service = new KnowledgeDocumentProcessingService(prisma as any, {} as any, {} as any)
  ;(service as any).drain = async () => undefined

  const receipt = await service.enqueue({ documentId: 9, requestedById: 7, strategy: 'automatic' })

  assert.deepEqual(receipt, {
    jobRef: existing.jobRef, documentId: 9, strategy: 'automatic', status: 'completed',
    stage: 'published', attempts: 1, result: { totalChunks: 12 },
  })
})

test('a duplicate source receives an auditable deduplicated receipt instead of a second source run', async () => {
  let created: any
  const prisma = {
    knowledgeDocument: {
      findUnique: async () => documentRecord(10),
      findFirst: async () => ({ id: 4, totalChunks: 18 }),
    },
    knowledgeDocumentProcessingJob: {
      findUnique: async () => null,
      create: async ({ data }: any) => { created = data; return { id: 2, attempts: 0, ...data } },
    },
  }
  const service = new KnowledgeDocumentProcessingService(prisma as any, {} as any, {} as any)
  ;(service as any).drain = async () => undefined
  const receipt = await service.enqueue({ documentId: 10, requestedById: 7, strategy: 'automatic' })

  assert.equal(created.sourceRunKey, undefined)
  assert.equal(receipt.status, 'deduplicated')
  assert.deepEqual(receipt.result, { canonicalDocumentId: 4, canonicalChunks: 18 })
})

test('a failed request is reset to pending so the same source can be retried', async () => {
  const failed = {
    id: 1, jobRef: 'knowledge-document-processing:failed', documentId: 9,
    strategy: 'automatic', status: 'failed', stage: 'failed', attempts: 3, result: null,
  }
  let updateInput: any
  const prisma = {
    knowledgeDocument: { findUnique: async () => documentRecord() },
    knowledgeDocumentProcessingJob: {
      findUnique: async () => updateInput ? { ...failed, status: 'pending', stage: 'queued', attempts: 0 } : failed,
      updateMany: async (input: any) => {
        updateInput = input
        return { ...failed, status: 'pending', stage: 'queued', attempts: 0, failureCode: null }
      },
    },
  }
  const service = new KnowledgeDocumentProcessingService(prisma as any, {} as any, {} as any)
  ;(service as any).drain = async () => undefined

  const receipt = await service.enqueue({ documentId: 9, requestedById: 7, strategy: 'automatic' })

  assert.equal(updateInput.where.id, 1)
  assert.equal(updateInput.data.status, 'pending')
  assert.equal(receipt.status, 'pending')
  assert.equal(receipt.stage, 'queued')
})

for (const deduplicated of [false, true]) test(`same-request unique race returns winning receipt (deduplicated=${deduplicated})`, async () => {
  let winner: any, creates = 0
  const prisma = {
    knowledgeDocument: { findUnique: async () => documentRecord(), findFirst: async () => deduplicated ? { id: 4, totalChunks: 12 } : null },
    knowledgeDocumentProcessingJob: {
      findUnique: async ({ where }: any) => where.requestKey ? winner : null,
      create: async ({ data }: any) => {
        creates++
        if (winner) throw { code: 'P2002' }
        winner = { id: 1, attempts: 0, status: 'pending', stage: 'queued', ...data }
        return winner
      },
    },
  }
  const service = new KnowledgeDocumentProcessingService(prisma as any, {} as any, {} as any)
  ;(service as any).drain = async () => undefined
  const input = { documentId: 9, requestedById: 7, strategy: 'automatic' as const }
  const receipts = await Promise.all([service.enqueue(input), service.enqueue(input)])
  assert.equal(creates, 2)
  assert.deepEqual(receipts[0], receipts[1])
})

test('late retry cannot reset a job already claimed by a worker', async () => {
  const failed = { id: 1, documentId: 9, status: 'failed', attempts: 3, updatedAt: new Date(0) }
  let current: any = { ...failed }, reads = 0
  const prisma = {
    knowledgeDocument: { findUnique: async () => documentRecord() },
    knowledgeDocumentProcessingJob: {
      findUnique: async () => { if (++reads === 1) { current = { ...failed, status: 'processing', attempts: 1 }; return failed }; return current },
      update: async ({ data }: any) => (current = { ...current, ...data }),
      updateMany: async ({ where, data }: any) => {
        if (where.status !== current.status) return { count: 0 }
        current = { ...current, ...data }; return { count: 1 }
      },
    },
  }
  const service = new KnowledgeDocumentProcessingService(prisma as any, {} as any, {} as any)
  ;(service as any).drain = async () => undefined
  const receipt = await service.enqueue({ documentId: 9, requestedById: 7, strategy: 'automatic' })
  assert.equal(current.status, 'processing'); assert.equal(current.attempts, 1)
  assert.equal(receipt.status, 'processing')
})

test('automatic processing checks final vector completeness once and reuses complete vectors', async () => {
  let counts = 0, embeddings = 0, completed = false
  const prisma = {
    knowledgeDocument: { findUnique: async () => ({ fileHash: hash, totalChunks: 12, qualityStatus: 1 }) },
    knowledgeEmbedding: { count: async () => { counts++; return 12 } },
  }
  const service = new KnowledgeDocumentProcessingService(prisma as any, { run: async () => {} } as any, {
    isLexicalMode: () => false, getTarget: () => ({ model: 'fixture', dimension: 8 }), embedDocument: async () => { embeddings++ },
  } as any)
  ;(service as any).stage = async () => {}
  ;(service as any).complete = async () => { completed = true }
  ;(service as any).fail = async () => assert.fail('unexpected job failure')
  await (service as any).execute({ documentId: 9, sourceHash: hash, strategy: 'automatic' })
  assert.equal(counts, 1); assert.equal(embeddings, 0); assert.equal(completed, true)
})
