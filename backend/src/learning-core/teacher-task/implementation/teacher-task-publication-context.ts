import type { ContentScope } from '../../content/public/v1'
import { LearningCoreError } from '../../public/v1/errors'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

export type TeacherTaskPublicationContext = {
  publicationRef: string
  correlationId: string
  contentScope?: ContentScope
}

export function readTeacherTaskPublicationContext(input: {
  id: number
  correlationId: string
  contentScope: unknown
}): TeacherTaskPublicationContext {
  if (!Number.isSafeInteger(input.id) || input.id <= 0 || !input.correlationId.trim()) {
    throw new LearningCoreError('invalid_state', '教师任务发布批次数据无效')
  }
  return {
    publicationRef: `teacher-task-publication:${input.id}`,
    correlationId: input.correlationId,
    ...(input.contentScope === null ? {} : { contentScope: readContentScope(input.contentScope) }),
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
