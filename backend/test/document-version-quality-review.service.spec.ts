import { after, test } from 'node:test'
import * as assert from 'node:assert/strict'
import { DocumentVersionQualityReviewService } from '../src/knowledge-admin/document-version-quality-review.service'

const originalAlias = process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS

function harness(reply: string | Error) {
  const writes: any[] = []
  const requests: any[] = []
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
  const chat = { complete: async (request: any) => { requests.push(request); if (reply instanceof Error) throw reply; return { content: reply } } }
  return { service: new DocumentVersionQualityReviewService(prisma, chat as any), writes, requests }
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

test('quality gate distinguishes source-grounded AI summaries from textbook quotations', async () => {
  process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS = 'textbook-review'
  const { service, requests, writes } = harness('{"approved":true,"lowConfidence":false,"failureCode":null,"reasons":[]}')
  const prisma = (service as any).prisma
  prisma.knowledgeDocumentVersion.findUnique = async () => ({
    id: 7,
    status: 'building',
    qualityReview: null,
    blocks: [
      { blockRef: 'block:0', blockIndex: 0, blockType: 'body', content: '把一个多项式化成几个整式乘积的形式，叫作因式分解。', source: { pageNumber: 5, textbookBlockKey: 'source:factorization', contentRole: 'explanation', structuredKind: 'source_block' } },
      { blockRef: 'block:1', blockIndex: 1, blockType: 'body', content: '【AI整理】因式分解\n判断变形是否把多项式写成整式乘积。', source: { pageNumber: 5, textbookBlockKey: 'knowledge-point:factorization', contentRole: 'knowledge_point_ai_summary', structuredKind: 'knowledge_point', sourceBlockRefs: ['source:factorization'] } },
    ],
  })

  await service.review('document-version:7:1')

  const system = requests[0].messages[0].content
  const payload = JSON.parse(requests[0].messages[1].content)
  assert.match(system, /不得仅因.*AI整理.*拒绝/)
  assert.equal(payload.policy, 'textbook-semantic-quality/v2')
  assert.equal(payload.samples[1].kind, 'ai_derived_summary')
  assert.deepEqual(payload.samples[1].sourceRefs, ['source:factorization'])
  assert.match(payload.samples[1].groundingText, /多项式化成几个整式乘积/)
  assert.equal(writes[0].policyVersion, 'textbook-semantic-quality/v2')
})

test('quality gate fails closed before model review when an AI summary has no resolvable source grounding', async () => {
  process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS = 'textbook-review'
  const { service, requests, writes } = harness('{"approved":true,"lowConfidence":false,"failureCode":null,"reasons":[]}')
  const prisma = (service as any).prisma
  prisma.knowledgeDocumentVersion.findUnique = async () => ({
    id: 7,
    status: 'building',
    qualityReview: null,
    blocks: [
      { blockRef: 'block:0', blockIndex: 0, blockType: 'body', content: '【AI整理】因式分解\n判断变形是否把多项式写成整式乘积。', source: { pageNumber: 5, textbookBlockKey: 'knowledge-point:factorization', contentRole: 'knowledge_point_ai_summary', structuredKind: 'knowledge_point', sourceBlockRefs: ['source:missing'] } },
    ],
  })

  await assert.rejects(service.review('document-version:7:1'), /QUALITY_REVIEW_AI_GROUNDING_MISSING/)
  assert.equal(requests.length, 0)
  assert.equal(writes.length, 0)
})

after(() => {
  if (originalAlias === undefined) delete process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS
  else process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS = originalAlias
})
