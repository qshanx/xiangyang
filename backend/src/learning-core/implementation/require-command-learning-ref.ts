import { LearningCoreError } from '../public/v1/errors'
import { readCanonicalNumericLearningRef } from './canonical-learning-ref'

export function requireCanonicalNumericLearningRef(
  value: unknown,
  prefix: string,
): number {
  const id = readCanonicalNumericLearningRef(value, prefix)
  if (id === null) {
    throw new LearningCoreError('invalid_command', `无效的 ${prefix} 引用`)
  }
  return id
}
