import type { ClassTeachingReviewCheckpoint } from './class-teaching-review-job'

export const CLASS_TEACHING_REVIEW_REDUCER_VERSION = 2

/** Deterministic and aggregate-only: no learner, Evidence, answer, or text input. */
export function reduceClassTeachingReview(checkpoint: Pick<ClassTeachingReviewCheckpoint, 'learnerInput' | 'taskInput'>) {
  const tasks = checkpoint.taskInput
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
    },
  }
}
