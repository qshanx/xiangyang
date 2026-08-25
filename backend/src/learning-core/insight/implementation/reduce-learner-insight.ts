import type { LearningEvidenceRecordedEvent } from '../../events/public/v1'
import type { LearnerInsightState } from './learner-insight-store'
import { LearningCoreError } from '../../public/v1'
import { readCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

export function reduceLearnerInsight(
  current: LearnerInsightState | undefined,
  event: LearningEvidenceRecordedEvent,
): LearnerInsightState {
  const state = current ? structuredClone(current) : emptyLearnerInsightState(event.payload.learnerRef)
  const occurredAt = new Date(event.occurredAt).toISOString()
  const eventKey = `${occurredAt}|${evidenceSequence(event.payload.evidenceRef)}`
  state.sourceVersion++
  state.recentEvidence = [
    ...state.recentEvidence.filter(item => item.evidenceRef !== event.payload.evidenceRef),
    { evidenceRef: event.payload.evidenceRef, eventKey },
  ].sort((left, right) => left.eventKey.localeCompare(right.eventKey)).slice(-100)
  if (!state.lastEventKey || eventKey >= state.lastEventKey) {
    state.lastEventKey = eventKey
    state.asOf = occurredAt
    state.correlationId = event.correlationId
  }

  if (event.payload.behaviorType === 'tutor_answered') state.activity.tutorAnswers++
  if (event.payload.behaviorType === 'practice_submitted') state.activity.assessmentSubmissions++
  if (event.payload.behaviorType === 'retest_submitted') state.activity.assessmentSubmissions++
  if (event.payload.behaviorType === 'correction_completed') state.activity.corrections++
  if (event.payload.behaviorType === 'teachback_submitted') state.activity.teachbacks++
  if (event.payload.behaviorType === 'task_completed') state.activity.completedTasks++

  for (const knowledgePointRef of event.payload.knowledgePointRefs) {
    const existing = state.knowledgePoints.find(item => (
      item.knowledgePointRef === knowledgePointRef
    )) || emptyKnowledgePointInsight(knowledgePointRef, occurredAt)
    if (!state.knowledgePoints.includes(existing)) state.knowledgePoints.push(existing)
    existing.evidenceCount++
    if (occurredAt > existing.lastObservedAt) existing.lastObservedAt = occurredAt

    if (event.payload.behaviorType === 'practice_submitted') {
      existing.assessmentSubmissions++
      const result = event.payload.result
      if (result.status !== 'failed' && result.correct && result.score === 100) {
        existing.perfectAssessments++
      }
      const stage = result.status !== 'failed'
        ? event.payload.source.ref.startsWith('variant-practice:')
          ? 'needs_reinforcement' as const
          : result.correct && result.score === 100
          ? 'awaiting_teachback' as const
          : 'needs_reinforcement' as const
        : undefined
      if (stage && (!existing.stageEventKey || eventKey >= existing.stageEventKey)) {
        existing.stage = stage
        existing.stageEventKey = eventKey
      }
    }
    if (event.payload.behaviorType === 'correction_completed') {
      existing.corrections++
      const result = event.payload.result
      if (result.status !== 'failed' && result.resolved) existing.resolvedCorrections++
      if (result.status !== 'failed' && (
        !existing.stageEventKey || eventKey >= existing.stageEventKey
      )) {
        existing.stage = 'needs_reinforcement'
        existing.stageEventKey = eventKey
      }
    }
    if (event.payload.behaviorType === 'teachback_submitted') {
      existing.teachbacks++
      const result = event.payload.result
      const passed = result.status !== 'failed' && result.correct && result.score === 100
      if (passed) existing.passedTeachbacks++
      const stage = result.status !== 'failed'
        ? passed
          ? 'initial_mastery' as const
          : 'awaiting_teachback' as const
        : undefined
      if (stage && (!existing.stageEventKey || eventKey >= existing.stageEventKey)) {
        existing.stage = stage
        existing.stageEventKey = eventKey
      }
    }
    if (event.payload.behaviorType === 'retest_submitted') {
      existing.assessmentSubmissions++
      const result = event.payload.result
      const passed = result.status !== 'failed' && result.correct && result.score === 100
      if (passed) existing.perfectAssessments++
      const stage = result.status !== 'failed'
        ? passed
          ? 'stable_mastery' as const
          : 'needs_reinforcement' as const
        : undefined
      if (stage && (!existing.stageEventKey || eventKey >= existing.stageEventKey)) {
        existing.stage = stage
        existing.stageEventKey = eventKey
      }
    }
  }
  state.knowledgePoints.sort((left, right) => (
    left.knowledgePointRef.localeCompare(right.knowledgePointRef)
  ))
  return state
}

function evidenceSequence(evidenceRef: string): string {
  const value = readCanonicalNumericLearningRef(evidenceRef, 'learning-evidence')
  if (value === null) {
    throw new LearningCoreError('invalid_state', '学习画像事件包含无效的证据引用')
  }
  return String(value).padStart(20, '0')
}

export function emptyLearnerInsightState(learnerRef: string): LearnerInsightState {
  return {
    learnerRef,
    sourceVersion: 0,
    recentEvidence: [],
    activity: {
      tutorAnswers: 0,
      assessmentSubmissions: 0,
      corrections: 0,
      teachbacks: 0,
      completedTasks: 0,
    },
    knowledgePoints: [],
  }
}

function emptyKnowledgePointInsight(
  knowledgePointRef: string,
  occurredAt: string,
): LearnerInsightState['knowledgePoints'][number] {
  return {
    knowledgePointRef,
    stage: 'insufficient_data' as const,
    evidenceCount: 0,
    assessmentSubmissions: 0,
    perfectAssessments: 0,
    corrections: 0,
    resolvedCorrections: 0,
    teachbacks: 0,
    passedTeachbacks: 0,
    lastObservedAt: occurredAt,
  }
}
