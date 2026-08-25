import type { ContentScope } from '../../content/public/v1'
import type { TaskGuidance } from '../../public/v1/intervention.interface'
import { LearningCoreError } from '../../public/v1/errors'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

export type TeacherTaskPublicationContext = {
  publicationRef: string
  correlationId: string
  contentScope?: ContentScope
  guidance: TaskGuidance
}

export function readTeacherTaskPublicationContext(input: {
  id: number
  correlationId: string
  contentScope: unknown
  guidance: unknown
}): TeacherTaskPublicationContext {
  if (!Number.isSafeInteger(input.id) || input.id <= 0 || !input.correlationId.trim()) {
    throw new LearningCoreError('invalid_state', '教师任务发布批次数据无效')
  }
  return {
    publicationRef: `teacher-task-publication:${input.id}`,
    correlationId: input.correlationId,
    guidance: readGuidance(input.guidance),
    ...(input.contentScope === null ? {} : { contentScope: readContentScope(input.contentScope) }),
  }
}

function readGuidance(value: unknown): TaskGuidance {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new LearningCoreError('invalid_state', '教师任务指引数据无效')
  }
  const guidance = value as Record<string, unknown>
  if (
    typeof guidance.reason !== 'string' || !guidance.reason.trim() || guidance.reason.trim().length > 500
    || !Number.isInteger(guidance.estimatedMinutes) || Number(guidance.estimatedMinutes) < 1
    || Number(guidance.estimatedMinutes) > 240
    || typeof guidance.completionCriteria !== 'string' || !guidance.completionCriteria.trim()
    || guidance.completionCriteria.trim().length > 500
    || typeof guidance.nextStep !== 'string' || !guidance.nextStep.trim() || guidance.nextStep.trim().length > 500
  ) {
    throw new LearningCoreError('invalid_state', '教师任务指引数据无效')
  }
  return {
    reason: guidance.reason.trim(),
    estimatedMinutes: Number(guidance.estimatedMinutes),
    completionCriteria: guidance.completionCriteria.trim(),
    nextStep: guidance.nextStep.trim(),
  }
}

function readContentScope(value: unknown): ContentScope {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new LearningCoreError('invalid_state', '教师任务教材范围数据无效')
  }
  const scope = value as Record<string, unknown>
  if (
    !isCanonicalNumericLearningRef(scope.documentRef, 'document')
    || (scope.chapterRef !== undefined
      && !isCanonicalNumericLearningRef(scope.chapterRef, 'document-outline'))
    || (scope.sectionRef !== undefined
      && !isCanonicalNumericLearningRef(scope.sectionRef, 'document-section'))
  ) {
    throw new LearningCoreError('invalid_state', '教师任务教材范围引用无效')
  }
  return {
    documentRef: scope.documentRef,
    ...(scope.chapterRef !== undefined ? { chapterRef: scope.chapterRef } : {}),
    ...(scope.sectionRef !== undefined ? { sectionRef: scope.sectionRef } : {}),
  }
}
