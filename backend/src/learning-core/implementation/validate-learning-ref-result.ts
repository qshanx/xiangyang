import { LearningCoreError } from '../public/v1'
import type { LearningSourceCitation } from '../public/v1'
import { isCanonicalNumericLearningRef } from './canonical-learning-ref'

export function validateDependencyRef(
  value: unknown,
  prefix: string,
  message: string,
): asserts value is string {
  if (!isCanonicalNumericLearningRef(value, prefix)) {
    throw new LearningCoreError('invalid_state', message)
  }
}

export function validateDependencyRefs(
  values: unknown[],
  prefix: string,
  message: string,
): asserts values is string[] {
  if (!values.every(value => isCanonicalNumericLearningRef(value, prefix))) {
    throw new LearningCoreError('invalid_state', message)
  }
}

export function validateLearningSourceCitations(sources: LearningSourceCitation[]): void {
  for (const source of sources) {
    validateDependencyRef(source.documentRef, 'document', '学习来源包含无效的文档引用')
    if (source.knowledgeBaseRef !== undefined) {
      validateDependencyRef(
        source.knowledgeBaseRef,
        'knowledge-base',
        '学习来源包含无效的知识库引用',
      )
    }
    if (source.chunkRef !== undefined) {
      validateDependencyRef(source.chunkRef, 'chunk', '学习来源包含无效的片段引用')
    }
  }
}
