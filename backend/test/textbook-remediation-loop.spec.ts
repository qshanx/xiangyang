import * as assert from 'node:assert/strict'
import { test } from 'node:test'

const {
  buildRemediationPlan,
  executeRemediationPlan,
} = require('../scripts/lib/textbook-remediation-loop')

const outlineFailure = {
  event: 'QUESTION_ATTEMPT',
  documentId: 455,
  fileHash: 'pdf-hash-455',
  questionType: 'FULL_OUTLINE_AND_STATS',
  status: 'FAILED',
  failedChecks: ['目录顺序或节点不完整'],
}

test('原 PDF MCP 校验和审批哈希均匹配时，目录失败进入自动修复', () => {
  const plan = buildRemediationPlan({
    failedBooks: [{ sourceDocumentId: 455, fileHash: 'pdf-hash-455' }],
    attempts: [outlineFailure],
    approvals: [{
      status: 'ACCEPTED',
      documentId: 455,
      fileHash: 'pdf-hash-455',
      bodyAnchorCount: 3,
    }],
    pdfAudits: [{
      status: 'PASS',
      documentId: 455,
      fileHash: 'pdf-hash-455',
    }],
  })

  assert.deepEqual(plan.actions, [{
    documentId: 455,
    action: 'REOUTLINE_AND_RERUN',
    reasons: ['目录顺序或节点不完整'],
    failedQuestionIds: [],
  }])
})

test('没有原 PDF MCP 校验时禁止自动修改', () => {
  const plan = buildRemediationPlan({
    failedBooks: [{ sourceDocumentId: 455, fileHash: 'pdf-hash-455' }],
    attempts: [outlineFailure],
    approvals: [{
      status: 'ACCEPTED',
      documentId: 455,
      fileHash: 'pdf-hash-455',
      bodyAnchorCount: 3,
    }],
    pdfAudits: [],
  })

  assert.equal(plan.actions[0].action, 'REVIEW_REQUIRED')
  assert.match(plan.actions[0].blockedBy.join('、'), /原 PDF MCP/)
})

test('内容、模型或来源失败不允许按目录问题自动改库', () => {
  const plan = buildRemediationPlan({
    failedBooks: [{ sourceDocumentId: 455, fileHash: 'pdf-hash-455' }],
    attempts: [{
      ...outlineFailure,
      questionType: 'CONTENT_FIRST',
      failedChecks: ['回答是系统降级/失败文案', '来源原文件无法打开'],
    }],
    approvals: [{
      status: 'ACCEPTED',
      documentId: 455,
      fileHash: 'pdf-hash-455',
      bodyAnchorCount: 3,
    }],
    pdfAudits: [{
      status: 'PASS',
      documentId: 455,
      fileHash: 'pdf-hash-455',
    }],
  })

  assert.equal(plan.actions[0].action, 'REVIEW_REQUIRED')
  assert.deepEqual(plan.actions[0].reasons, [
    '回答是系统降级/失败文案',
    '来源原文件无法打开',
  ])
})

test('自动修复只重建通过门禁的教材，并只重跑对应失败教材', async () => {
  const calls: string[] = []
  const result = await executeRemediationPlan({
    plan: {
      actions: [
        {
          documentId: 455,
          action: 'REOUTLINE_AND_RERUN',
          reasons: ['目录顺序或节点不完整'],
          failedQuestionIds: ['doc-455-main-01'],
        },
        { documentId: 456, action: 'REVIEW_REQUIRED', reasons: ['来源原文件无法打开'] },
      ],
    },
    reoutline: async (documentId: number) => calls.push(`repair:${documentId}`),
    rerun: async (documentIds: number[], failedQuestionIds: Map<number, string[]>) => {
      calls.push(`rerun:${documentIds.join(',')}:${failedQuestionIds.get(455)?.join(',')}`)
      return { status: 'PASS' }
    },
  })

  assert.deepEqual(calls, ['repair:455', 'rerun:455:doc-455-main-01'])
  assert.equal(result.status, 'BLOCKED')
  assert.deepEqual(result.repairedDocumentIds, [455])
  assert.deepEqual(result.reviewRequiredDocumentIds, [456])
})

test('任一失败项没有完成修改和原问题复测时，闭环不得标记完成', async () => {
  const result = await executeRemediationPlan({
    plan: {
      actions: [{
        documentId: 456,
        action: 'REVIEW_REQUIRED',
        reasons: ['回答是系统降级/失败文案'],
      }],
    },
    reoutline: async () => undefined,
    rerun: async () => ({ status: 'PASS' }),
  })

  assert.equal(result.status, 'BLOCKED')
  assert.deepEqual(result.reviewRequiredDocumentIds, [456])
})
