const OUTLINE_QUESTION = /^(?:FULL_OUTLINE|PARENT_OUTLINE|CONTEXT_FULL_OUTLINE|CONTEXT_PARENT_FOLLOWUP)/
const SAFE_OUTLINE_FAILURES = new Set([
  '目录顺序或节点不完整',
  '根级/小节统计未同时命中',
])

function uniqueStrings(values) {
  return [...new Set(values.filter(Boolean).map(String))]
}

function matchingTrustedRecord(records, book, predicate = () => true) {
  return records.find(record => (
    Number(record.documentId) === Number(book.sourceDocumentId)
    && record.fileHash === book.fileHash
    && predicate(record)
  ))
}

function buildRemediationPlan({
  failedBooks = [],
  attempts = [],
  approvals = [],
  pdfAudits = [],
}) {
  const actions = failedBooks.map(book => {
    const failures = attempts.filter(attempt => (
      attempt.event === 'QUESTION_ATTEMPT'
      && attempt.status === 'FAILED'
      && Number(attempt.documentId) === Number(book.sourceDocumentId)
    ))
    const reasons = uniqueStrings(failures.flatMap(attempt => attempt.failedChecks || []))
    const failedQuestionIds = uniqueStrings(failures.map(attempt => attempt.questionId))
    const outlineOnly = failures.length > 0 && failures.every(attempt => (
      OUTLINE_QUESTION.test(attempt.questionType || '')
      && (attempt.failedChecks || []).length > 0
      && (attempt.failedChecks || []).every(reason => SAFE_OUTLINE_FAILURES.has(reason))
    ))
    const approval = matchingTrustedRecord(
      approvals,
      book,
      record => record.status === 'ACCEPTED' && Number(record.bodyAnchorCount) >= 3,
    )
    const pdfAudit = matchingTrustedRecord(
      pdfAudits,
      book,
      record => record.status === 'PASS',
    )
    const blockedBy = []
    if (!outlineOnly) blockedBy.push('失败类型不是可确定修复的目录问题')
    if (!approval) blockedBy.push('缺少与当前 PDF 哈希匹配的目录审批')
    if (!pdfAudit) blockedBy.push('缺少与当前 PDF 哈希匹配的原 PDF MCP 校验')

    return blockedBy.length === 0
      ? {
          documentId: Number(book.sourceDocumentId),
          action: 'REOUTLINE_AND_RERUN',
          reasons,
          failedQuestionIds,
        }
      : {
          documentId: Number(book.sourceDocumentId),
          action: 'REVIEW_REQUIRED',
          reasons,
          failedQuestionIds,
          blockedBy,
        }
  })

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    summary: {
      total: actions.length,
      automatic: actions.filter(action => action.action === 'REOUTLINE_AND_RERUN').length,
      reviewRequired: actions.filter(action => action.action === 'REVIEW_REQUIRED').length,
    },
    actions,
  }
}

async function executeRemediationPlan({ plan, reoutline, rerun }) {
  const automatic = (plan.actions || []).filter(action => action.action === 'REOUTLINE_AND_RERUN')
  const reviewRequired = (plan.actions || []).filter(action => action.action === 'REVIEW_REQUIRED')
  const repairedDocumentIds = []
  const failures = []

  for (const action of automatic) {
    try {
      await reoutline(action.documentId)
      repairedDocumentIds.push(action.documentId)
    } catch (error) {
      failures.push({
        documentId: action.documentId,
        stage: 'REOUTLINE',
        error: String(error?.message || error),
      })
    }
  }

  let rerunResult = null
  if (repairedDocumentIds.length > 0) {
    try {
      const failedQuestionIds = new Map(
        automatic.map(action => [action.documentId, action.failedQuestionIds || []]),
      )
      rerunResult = await rerun(repairedDocumentIds, failedQuestionIds)
      if (rerunResult?.status !== 'PASS') {
        failures.push({
          documentIds: repairedDocumentIds,
          stage: 'RERUN',
          error: `修复后复测状态为 ${rerunResult?.status || 'UNKNOWN'}`,
        })
      }
    } catch (error) {
      failures.push({
        documentIds: repairedDocumentIds,
        stage: 'RERUN',
        error: String(error?.message || error),
      })
    }
  }

  return {
    schemaVersion: 1,
    status: failures.length > 0
      ? 'FAIL'
      : reviewRequired.length > 0
        ? 'BLOCKED'
        : 'PASS',
    repairedDocumentIds,
    reviewRequiredDocumentIds: reviewRequired.map(action => action.documentId),
    rerunResult,
    failures,
  }
}

module.exports = {
  buildRemediationPlan,
  executeRemediationPlan,
}
