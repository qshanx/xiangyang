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
      findUnique: async () => failed,
      update: async (input: any) => {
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
