import { LearningCoreError } from '../../public/v1'
import type { LearningEvidenceFact } from '../public/v1'
import {
  isCanonicalNumericLearningRef,
  isCanonicalNumericLearningRefValue,
} from '../../implementation/canonical-learning-ref'

const numericRefPrefixes = new Set([
  'admin',
  'chunk',
  'conversation',
  'course',
  'daily-task',
  'document',
  'knowledge-base',
  'knowledge-point',
  'learner-insight',
  'learning-evidence',
  'lesson',
  'model',
  'parent',
  'practice',
  'question',
  'student',
  'student-v1',
  'student-v1-message',
  'student-v2',
  'student-v2-message',
  'study-record',
  'teacher',
  'wrong-question',
  'wrong-question-review',
])

export function validateLearningEvidenceFacts(facts: LearningEvidenceFact[]): void {
  for (const fact of facts) validateLearningEvidenceFact(fact)
}

function validateLearningEvidenceFact(fact: LearningEvidenceFact): void {
  if (!fact.idempotencyKey.trim()
    || !isCanonicalNumericLearningRef(fact.learnerRef, 'student')
    || !fact.source.ref.trim()) {
    throw new LearningCoreError('invalid_command', 'learning evidence identity fields are required')
  }
  if (!Number.isFinite(Date.parse(fact.occurredAt))) {
    throw new LearningCoreError('invalid_command', 'learning evidence occurredAt must be an ISO timestamp')
  }
  if (!fact.contentRefs.every(isCanonicalNumericLearningRefValue)
    || !fact.knowledgePointRefs.every(ref => (
      isCanonicalNumericLearningRef(ref, 'knowledge-point')
    ))
    || !(fact.evidence?.refs || []).every(isCanonicalLearningRef)
    || !(fact.evidence?.assessment?.items || []).every(item => (
      isCanonicalNumericLearningRef(item.questionRef, 'question')
      && typeof item.correct === 'boolean'
    ))
    || (fact.behaviorType === 'tutor_answered'
      && fact.result.retrieval?.knowledgeBaseRef !== undefined
      && !isCanonicalNumericLearningRef(
        fact.result.retrieval.knowledgeBaseRef,
        'knowledge-base',
      ))
    || (fact.behaviorType === 'lesson_completed'
      && fact.result.nextLessonRef !== undefined
      && !isCanonicalNumericLearningRef(fact.result.nextLessonRef, 'lesson'))) {
    throw new LearningCoreError('invalid_command', 'learning evidence references must be canonical')
  }
  if (fact.source.type !== 'legacy_import' && !isCanonicalEvidenceSource(fact.source)) {
    throw new LearningCoreError('invalid_command', 'learning evidence source reference must be canonical')
  }
  if (fact.source.type === 'legacy_import' || fact.result.status === 'failed') return

  if (fact.behaviorType === 'practice_submitted' || fact.behaviorType === 'reinforcement_practice_submitted' || fact.behaviorType === 'reinforcement_recheck_submitted'
    || fact.behaviorType === 'teachback_submitted'
    || fact.behaviorType === 'retest_submitted') {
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
  if (fact.evidence?.assessment
    && (!['practice_submitted', 'retest_submitted'].includes(fact.behaviorType)
      || fact.evidence.assessment.items.length !== 3
      || new Set(
        fact.evidence.assessment.items.map(item => item.questionRef),
      ).size !== 3)) {
    throw new LearningCoreError(
      'invalid_command',
      'assessment evidence requires exactly three unique questions for a micro-assessment or spaced retest',
    )
  }
  if (fact.evidence?.teachback
    && (fact.behaviorType !== 'teachback_submitted'
      || !fact.evidence.teachback.feedback.trim()
      || (fact.evidence.teachback.explanation !== undefined
        && !fact.evidence.teachback.explanation.trim())
      || (fact.evidence.teachback.followUpPrompt !== undefined
        && !fact.evidence.teachback.followUpPrompt.trim())
      || (fact.evidence.teachback.followUpAnswer !== undefined
        && !fact.evidence.teachback.followUpAnswer.trim())
      || [
        fact.evidence.teachback.conceptCorrect,
        fact.evidence.teachback.evidenceUsed,
        fact.evidence.teachback.logicalSteps,
        fact.evidence.teachback.followUpHandled,
      ].some(value => typeof value !== 'boolean'))) {
    throw new LearningCoreError(
      'invalid_command',
      'teachback details are only valid for a completed teachback',
    )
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
  if (fact.behaviorType === 'plan_item_committed'
    && (fact.result.status !== 'observed'
      || !['practice', 'review', 'lesson', 'daily'].includes(fact.result.taskType)
      || !isCanonicalNumericLearningRef(fact.result.taskRef, 'daily-task'))) {
    throw new LearningCoreError(
      'invalid_command',
      'plan_item_committed evidence requires an observed supported task',
    )
  }
  if (fact.behaviorType === 'teacher_task_assigned'
    && (!['practice', 'review', 'lesson', 'daily'].includes(fact.result.taskType)
      || (fact.result.dueAt !== undefined && !isCanonicalUtcInstant(fact.result.dueAt)))) {
    throw new LearningCoreError(
      'invalid_command',
      'teacher_task_assigned evidence requires a supported taskType and valid dueAt',
    )
  }
  if (fact.behaviorType === 'teacher_task_feedback_received'
    && !isCanonicalNumericLearningRef(fact.result.taskRef, 'daily-task')) {
    throw new LearningCoreError(
      'invalid_command',
      'teacher_task_feedback_received evidence requires a daily task reference',
    )
  }
  if (fact.behaviorType === 'retest_scheduled'
    && (!isCanonicalUtcInstant(fact.result.earliestAt)
      || !isCanonicalUtcInstant(fact.result.latestAt)
      || Date.parse(fact.result.earliestAt) >= Date.parse(fact.result.latestAt))) {
    throw new LearningCoreError(
      'invalid_command',
      'retest_scheduled evidence requires a valid retest window',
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

function isCanonicalUtcInstant(value: string): boolean {
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
}

function isCanonicalEvidenceSource(source: LearningEvidenceFact['source']): boolean {
  if (source.type === 'learning_unit') {
    return ['conversation', 'student-v1', 'student-v2'].some(prefix => (
      isCanonicalNumericLearningRef(source.ref, prefix)
    ))
  }
  if (source.type === 'wrong_question') {
    return isCanonicalNumericLearningRef(source.ref, 'wrong-question')
  }
  if (source.type === 'lesson') return isCanonicalNumericLearningRef(source.ref, 'lesson')
  if (source.type === 'task') return isCanonicalNumericLearningRef(source.ref, 'daily-task')
  if (source.type === 'plan_item') {
    return isCanonicalNumericLearningRef(source.ref, 'plan-item')
      || isCanonicalNumericLearningRef(source.ref, 'family-agreement')
  }
  if (source.type === 'teacher_task') {
    return isCanonicalNumericLearningRef(source.ref, 'teacher-task-publication')
      || isCanonicalNumericLearningRef(source.ref, 'teacher-task-feedback')
  }
  if (source.type === 'practice' || source.type === 'teachback') {
    return isCanonicalLearningRef(source.ref)
  }
  if (source.type === 'reinforcement_cycle') return isCanonicalNumericLearningRef(source.ref, 'daily-task')
  return source.type === 'legacy_import'
}

function isCanonicalLearningRef(value: string): boolean {
  const prefix = value.split(':', 1)[0]
  if (numericRefPrefixes.has(prefix) || isCanonicalNumericLearningRefValue(value)) {
    return isCanonicalNumericLearningRefValue(value)
  }
  if (value.startsWith('micro-assessment:')) return isCanonicalMicroAssessmentRef(value)
  if (value.startsWith('variant-practice:')) return isCanonicalVariantPracticeRef(value)
  if (value.startsWith('teachback:')) {
    return isCanonicalMicroAssessmentRef(value.slice('teachback:'.length))
  }
  return false
}

function isCanonicalMicroAssessmentRef(value: string): boolean {
  const nestedRef = value.slice('micro-assessment:'.length)
  if (isCanonicalNumericLearningRefValue(nestedRef)) return true
  const match = /^micro-assessment:([1-9]\d*)(?:-([1-9]\d*)|:([^:\s]+))$/.exec(value)
  if (!match) return false
  return isCanonicalNumericLearningRef(`lesson:${match[1]}`, 'lesson')
    && (!match[2] || isCanonicalNumericLearningRef(`assessment-sequence:${match[2]}`, 'assessment-sequence'))
}

function isCanonicalVariantPracticeRef(value: string): boolean {
  const legacy = /^variant-practice:([1-9]\d*)-([1-9]\d*)$/.exec(value)
  if (legacy) {
    return isCanonicalNumericLearningRef(`lesson:${legacy[1]}`, 'lesson')
      && isCanonicalNumericLearningRef(`practice-sequence:${legacy[2]}`, 'practice-sequence')
  }
  const match = /^variant-practice:(wrong-question:[^:]+):(question:[^:]+)$/.exec(value)
  return Boolean(match
    && isCanonicalNumericLearningRef(match[1], 'wrong-question')
    && isCanonicalNumericLearningRef(match[2], 'question'))
}
