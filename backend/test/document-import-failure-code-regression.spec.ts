import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { DocumentImportService } from '../src/knowledge-admin/document-import.service'
import { EmbeddingError } from '../src/learning-core/ports/embedding.port'

test('versioned import failure classification hides provider detail and preserves safe categories', () => {
  const service = new DocumentImportService({} as any, {} as any, {} as any)
  const classify = (error: unknown) => (service as any).versionedFailureCode(error)

  assert.equal(
    classify(new EmbeddingError('upstream_rejected', 'provider detail must not escape', 502)),
    'VECTOR_GATEWAY_UPSTREAM_REJECTED',
  )
  assert.equal(classify(new Error('VECTOR_/private/provider-detail')), 'VERSIONED_PIPELINE_FAILED')
  assert.equal(classify(new Error('VECTOR_INTEGRITY_MISMATCH')), 'VECTOR_INTEGRITY_MISMATCH')
  assert.equal(classify(new Error('VECTOR_PROMOTION_VECTOR_HASH_MISMATCH')), 'VECTOR_PROMOTION_VECTOR_HASH_MISMATCH')
  assert.equal(classify(new Error('VECTOR_PROMOTION_/private/provider-detail')), 'VERSIONED_PIPELINE_FAILED')
})
