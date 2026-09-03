import { after, test } from 'node:test'
import * as assert from 'node:assert/strict'
import { DocumentVersionQualityReviewService } from '../src/knowledge-admin/document-version-quality-review.service'

const originalAlias = process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS

function harness(reply: string | Error) {
  const writes: any[] = []
  const prisma: any = {
    knowledgeDocumentVersion: {
      findUnique: async () => ({
        id: 7,
        status: 'building',
        qualityReview: null,
        blocks: [
          { blockRef: 'block:0', blockIndex: 0, blockType: 'paragraph', content: '勾股定理说明。', source: { pageNumber: 1 } },
          { blockRef: 'block:1', blockIndex: 1, blockType: 'formula', content: 'a²+b²=c²', source: { pageNumber: 2 } },
        ],
      }),
    },
    documentVersionQualityReview: { create: async ({ data }: any) => { writes.push(data); return data } },
  }
  const chat = { complete: async () => { if (reply instanceof Error) throw reply; return { content: reply } } }
  return { service: new DocumentVersionQualityReviewService(prisma, chat as any), writes }
}

test('quality gate records references but not sampled textbook text when Gateway approves', async () => {
  process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS = 'textbook-review'
  const { service, writes } = harness('{"approved":true,"lowConfidence":false,"failureCode":null,"reasons":[]}')
  const result = await service.review('document-version:7:1')
  assert.equal(result.status, 'approved')
  assert.equal(writes[0].modelAlias, 'textbook-review')
  assert.deepEqual(writes[0].sampleRefs[0], { blockRef: 'block:0', blockIndex: 0, pageNumber: 1, blockType: 'paragraph' })
  assert.doesNotMatch(JSON.stringify(writes[0]), /勾股定理|a²/)
})

test('quality gate rejects low-confidence output and fails closed when Gateway is unavailable', async () => {
  process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS = 'textbook-review'
  const rejected = harness('{"approved":true,"lowConfidence":true,"failureCode":"FORMULA_UNCERTAIN","reasons":["formula"]}')
  const result = await rejected.service.review('document-version:7:1')
  assert.equal(result.status, 'rejected')
  assert.equal(result.failureCode, 'FORMULA_UNCERTAIN')

  const unavailable = harness(new Error('timeout'))
  await assert.rejects(unavailable.service.review('document-version:7:1'), /QUALITY_REVIEW_GATEWAY_UNAVAILABLE/)
})

after(() => {
  if (originalAlias === undefined) delete process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS
  else process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS = originalAlias
})
