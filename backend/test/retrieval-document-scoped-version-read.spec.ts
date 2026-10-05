import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { RetrievalService } from '../src/rag/retrieval.service'

test('逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG', async () => {
  const previousGlobal = process.env.DOCUMENT_VERSION_RETRIEVAL_READ
  const previousIds = process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS
  delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
  process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS = '392'
  const service = new RetrievalService({
    knowledgeDocument: { findMany: async () => [
      { id: 392, fileName: '八上数学.pdf', fileType: 'pdf', fileHash: 'a'.repeat(64), knowledgeBaseId: 56, currentReadyVersionId: 601,
        _count: { chunks: 106 }, currentReadyVersion: { id: 601, status: 'ready', sourceFileNameSnapshot: '八上数学.pdf', sourceFileType: 'pdf', sourceFileHash: 'a'.repeat(64), _count: { chunks: 198 }, retrievalPointer: { embeddingGenerationId: 701 } } },
      { id: 390, fileName: '七上数学.pdf', fileType: 'pdf', fileHash: 'b'.repeat(64), knowledgeBaseId: 55, currentReadyVersionId: 602,
        _count: { chunks: 80 }, currentReadyVersion: { id: 602, status: 'ready', sourceFileNameSnapshot: '七上数学.pdf', sourceFileType: 'pdf', sourceFileHash: 'b'.repeat(64), _count: { chunks: 160 }, retrievalPointer: { embeddingGenerationId: 702 } } },
    ] },
  } as any, {} as any, {} as any)

  try {
    const snapshot = await (service as any).captureSnapshot([55, 56]) as Map<number, any>
    assert.equal(snapshot.get(392).versionId, 601)
    assert.equal(snapshot.get(392).chunkCount, 198)
    assert.equal(snapshot.get(390).versionId, null)
    assert.equal(snapshot.get(390).chunkCount, 80)
  } finally {
    if (previousGlobal === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
    else process.env.DOCUMENT_VERSION_RETRIEVAL_READ = previousGlobal
    if (previousIds === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS
    else process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS = previousIds
  }
})

test('已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env', async () => {
  const previousGlobal = process.env.DOCUMENT_VERSION_RETRIEVAL_READ
  const previousIds = process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS
  delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
  delete process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS
  const sourceHash = 'aa361d0672af8f5a58f93cac172e902db30bed75ad600ece8129387532a9d6d7'
  const service = new RetrievalService({
    knowledgeDocument: { findMany: async () => [
      { id: 392, fileName: '八上数学.pdf', fileType: 'pdf', fileHash: sourceHash, knowledgeBaseId: 56, currentReadyVersionId: 601,
        _count: { chunks: 106 }, currentReadyVersion: { id: 601, status: 'ready', parserVersion: 'codex-page-reviewed-textbook/v1', sourceFileNameSnapshot: '八上数学.pdf', sourceFileType: 'pdf', sourceFileHash: sourceHash, _count: { chunks: 198 }, retrievalPointer: { embeddingGenerationId: 701 } } },
      { id: 390, fileName: '七上数学.pdf', fileType: 'pdf', fileHash: 'b'.repeat(64), knowledgeBaseId: 55, currentReadyVersionId: 602,
        _count: { chunks: 80 }, currentReadyVersion: { id: 602, status: 'ready', parserVersion: 'other-parser/v1', sourceFileNameSnapshot: '七上数学.pdf', sourceFileType: 'pdf', sourceFileHash: 'b'.repeat(64), _count: { chunks: 160 }, retrievalPointer: { embeddingGenerationId: 702 } } },
    ] },
  } as any, {} as any, {} as any)

  try {
    const snapshot = await (service as any).captureSnapshot([55, 56]) as Map<number, any>
    assert.equal(snapshot.get(392).versionId, 601)
    assert.equal(snapshot.get(392).chunkCount, 198)
    assert.equal(snapshot.get(390).versionId, null)
    assert.equal(snapshot.get(390).chunkCount, 80)
  } finally {
    if (previousGlobal === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_READ
    else process.env.DOCUMENT_VERSION_RETRIEVAL_READ = previousGlobal
    if (previousIds === undefined) delete process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS
    else process.env.DOCUMENT_VERSION_RETRIEVAL_DOCUMENT_IDS = previousIds
  }
})
