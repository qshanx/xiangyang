import { LearningCoreError } from '../../public/v1'
import type { LearningEvidenceFact } from '../public/v1'

export function validateLearningEvidenceFacts(facts: LearningEvidenceFact[]): void {
  for (const fact of facts) validateLearningEvidenceFact(fact)
}

function validateLearningEvidenceFact(fact: LearningEvidenceFact): void {
  if (!fact.idempotencyKey.trim() || !fact.learnerRef.trim() || !fact.source.ref.trim()) {
    throw new LearningCoreError('invalid_command', 'learning evidence identity fields are required')
  }
  if (!Number.isFinite(Date.parse(fact.occurredAt))) {
    throw new LearningCoreError('invalid_command', 'learning evidence occurredAt must be an ISO timestamp')
  }
  if (fact.source.type === 'legacy_import' || fact.result.status === 'failed') return

  if (fact.behaviorType === 'practice_submitted' || fact.behaviorType === 'teachback_submitted') {
    if (typeof fact.result.score !== 'number' || typeof fact.result.correct !== 'boolean') {
      throw new LearningCoreError(
        'invalid_command',
        `${fact.behaviorType} evidence requires score and correct`,
      )
    }
    if (fact.result.score < 0 || fact.result.score > 100) {
      throw new LearningCoreError('invalid_command', `${fact.behaviorType} score must be between 0 and 100`)
    }
  }
  if (fact.behaviorType === 'correction_completed'
    && (typeof fact.result.correct !== 'boolean'
      || typeof fact.result.wrongCount !== 'number'
      || typeof fact.result.resolved !== 'boolean')) {
    throw new LearningCoreError(
      'invalid_command',
      'correction_completed evidence requires correct, wrongCount and resolved',
    )
  }
  if (fact.behaviorType === 'task_completed'
    && !['practice', 'review', 'lesson', 'daily'].includes(fact.result.taskType)) {
    throw new LearningCoreError(
      'invalid_command',
      'task_completed evidence requires a supported taskType',
    )
  }
  if (fact.behaviorType === 'lesson_completed'
    && ((!Number.isInteger(fact.result.durationMinutes) || fact.result.durationMinutes <= 0)
      || !Number.isInteger(fact.result.completedLessons)
      || !Number.isInteger(fact.result.totalLessons)
      || fact.result.completedLessons <= 0
      || fact.result.totalLessons <= 0
      || fact.result.completedLessons > fact.result.totalLessons
      || !['created', 'updated'].includes(fact.result.completion))) {
    throw new LearningCoreError(
      'invalid_command',
      'lesson_completed evidence requires valid duration, progress and completion state',
    )
  }
}
