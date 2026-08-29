import type { ClassTeachingReviewCheckpoint } from './class-teaching-review-job'
import { LearningCoreError } from '../../public/v1/errors'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { TeachingReviewEffectAtClose, TeachingReviewKnowledgePointEffectAtClose } from '../../intervention/implementation/teaching-review-snapshot-source'

export const CLASS_TEACHING_REVIEW_REDUCER_VERSION = 3

/** Deterministic and aggregate-only: no learner, Evidence, answer, or text input. */
export function reduceClassTeachingReview(checkpoint: Pick<ClassTeachingReviewCheckpoint, 'learnerInput' | 'taskInput'>) {
  const tasks = checkpoint.taskInput
  const effectAtCloseByKnowledgePoint = checkedTargetBreakdown(tasks.effectAtCloseByKnowledgePoint, tasks.effectAtClose)
  return {
    schemaVersion: 1 as const,
    reducerVersion: CLASS_TEACHING_REVIEW_REDUCER_VERSION,
    roster: {
      count: checkpoint.learnerInput.learnerCount,
      coveredCount: checkpoint.learnerInput.coveredLearnerCount,
      insufficientDataCount: checkpoint.learnerInput.insufficientDataCount,
    },
    learning: {
      activityCount: checkpoint.learnerInput.activityCount,
      contentCoverageCount: checkpoint.learnerInput.contentCoverageCount,
      knowledgePointCoverageCount: checkpoint.learnerInput.knowledgePointCoverageCount,
    },
    tasks: {
      completedCount: tasks.completedTaskCount,
      pendingCount: tasks.pendingTaskCount,
      skippedCount: tasks.skippedTaskCount,
      totalCount: tasks.completedTaskCount + tasks.pendingTaskCount + tasks.skippedTaskCount,
      cohortAtClose: tasks.cohortAtClose,
      effectAtClose: tasks.effectAtClose,
      ...(effectAtCloseByKnowledgePoint.length ? { effectAtCloseByKnowledgePoint } : {}),
    },
  }
}

function checkedTargetBreakdown(
  value: TeachingReviewKnowledgePointEffectAtClose[] | undefined,
  total: TeachingReviewEffectAtClose,
): TeachingReviewKnowledgePointEffectAtClose[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw new LearningCoreError('dependency_unavailable', '班级复盘知识点目标快照无效')
  const seen = new Set<string>()
  const sum = emptyEffectAtClose()
  for (const target of value) {
    if (!isCanonicalNumericLearningRef(target?.knowledgePointRef, 'knowledge-point') || typeof target.displayNameSnapshot !== 'string' || !target.displayNameSnapshot.trim() || target.displayNameSnapshot.length > 200 || seen.has(target.knowledgePointRef) || !validEffectAtClose(target.effectAtClose)) {
      throw new LearningCoreError('dependency_unavailable', '班级复盘知识点目标快照无效')
    }
    seen.add(target.knowledgePointRef)
    for (const key of effectKeys) sum[key] += target.effectAtClose[key]
    sum.denominator += target.effectAtClose.denominator
  }
  if (!sameEffectAtClose(sum, total)) throw new LearningCoreError('dependency_unavailable', '班级复盘知识点目标快照分母不守恒')
  return value
}

const effectKeys = ['notMeasurable', 'pending', 'inProgress', 'needsReinforcement', 'verifiedEffective', 'incompleteFollowUp', 'notApplicable', 'temporarilyUnavailable'] as const

function emptyEffectAtClose(): TeachingReviewEffectAtClose {
  return { denominator: 0, notMeasurable: 0, pending: 0, inProgress: 0, needsReinforcement: 0, verifiedEffective: 0, incompleteFollowUp: 0, notApplicable: 0, temporarilyUnavailable: 0 }
}

function validEffectAtClose(value: unknown): value is TeachingReviewEffectAtClose {
  if (!value || typeof value !== 'object') return false
  const effect = value as TeachingReviewEffectAtClose
  return Number.isSafeInteger(effect.denominator) && effect.denominator >= 0 && effectKeys.every(key => Number.isSafeInteger(effect[key]) && effect[key] >= 0) && effectKeys.reduce((sum, key) => sum + effect[key], 0) === effect.denominator
}

function sameEffectAtClose(left: TeachingReviewEffectAtClose, right: TeachingReviewEffectAtClose): boolean {
  return left.denominator === right.denominator && effectKeys.every(key => left[key] === right[key])
}
