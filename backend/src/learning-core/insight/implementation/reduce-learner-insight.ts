import type { LearningEvidenceRecordedEvent } from '../../events/public/v1'
import type { LearningEvidenceRecord } from '../../evidence/public/v1'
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
  if (event.payload.behaviorType === 'correction_completed' && event.payload.result.status !== 'failed') state.activity.corrections++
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
    if (event.payload.behaviorType === 'correction_completed' && event.payload.result.status !== 'failed') {
      existing.corrections++
      if (event.payload.result.resolved) existing.resolvedCorrections++
      if (!existing.stageEventKey || eventKey >= existing.stageEventKey) {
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

/**
 * The diagnostic reducer deliberately receives stored Evidence, not the
 * outbox event payload. Events are delivery intents; Evidence is the
 * rebuildable source of truth for a mastery decision.
 */
export function deriveLearnerInsightFromEvidence(input: {
  learnerRef: string
  records: LearningEvidenceRecord[]
  throughSourceVersion: string
}): LearnerInsightState {
  const ordered = [...input.records].sort(compareEvidenceAscending)
  const state = emptyLearnerInsightState(input.learnerRef)
  state.sourceVersion = ordered.length
  state.masteryAlgorithmVersion = 1
  state.masteryThroughSourceVersion = input.throughSourceVersion

  for (const record of ordered) {
    const occurredAt = normalizedInstant(record.occurredAt)
    const eventKey = `${occurredAt}|${evidenceSequence(record.evidenceRef)}`
    state.recentEvidence = [
      ...state.recentEvidence.filter(item => item.evidenceRef !== record.evidenceRef),
      { evidenceRef: record.evidenceRef, eventKey },
    ].sort((left, right) => left.eventKey.localeCompare(right.eventKey)).slice(-100)
    state.lastEventKey = eventKey
    state.asOf = occurredAt
    state.correlationId = record.correlationId
    incrementActivity(state, record)
    for (const knowledgePointRef of record.knowledgePointRefs) {
      const point = state.knowledgePoints.find(item => item.knowledgePointRef === knowledgePointRef)
        || emptyKnowledgePointInsight(knowledgePointRef, occurredAt)
      if (!state.knowledgePoints.includes(point)) state.knowledgePoints.push(point)
      point.evidenceCount++
      point.lastObservedAt = occurredAt
      if (record.behaviorType === 'practice_submitted' || record.behaviorType === 'retest_submitted') {
        point.assessmentSubmissions++
        if (record.result.status !== 'failed' && record.result.correct && record.result.score === 100) point.perfectAssessments++
      }
      if (record.behaviorType === 'correction_completed' && record.result.status !== 'failed') {
        point.corrections++
        if (record.result.resolved) point.resolvedCorrections++
      }
      if (record.behaviorType === 'teachback_submitted') {
        point.teachbacks++
        if (record.result.status !== 'failed' && record.result.correct && record.result.score === 100) point.passedTeachbacks++
      }
    }
  }

  for (const point of state.knowledgePoints) {
    const diagnostic = diagnoseKnowledgePoint(point.knowledgePointRef, ordered)
    point.masteryIndex = diagnostic.masteryIndex
    point.masteryBand = diagnostic.masteryBand
    point.evidenceSummary = diagnostic.evidenceSummary
    point.stage = diagnostic.stage
  }
  state.knowledgePoints.sort((left, right) => left.knowledgePointRef.localeCompare(right.knowledgePointRef))
  return state
}

type KnowledgePointDiagnostic = {
  masteryIndex: number | null
  masteryBand: 'insufficient_data' | 'needs_foundation' | 'needs_consolidation' | 'initial_mastery' | 'stable_mastery'
  stage: LearnerInsightState['knowledgePoints'][number]['stage']
  evidenceSummary: { hasCurrentAssessment: boolean; hasPassedTeachback: boolean; hasStableRetest: boolean }
}

function diagnoseKnowledgePoint(
  knowledgePointRef: string,
  records: LearningEvidenceRecord[],
): KnowledgePointDiagnostic {
  const micros = records.filter(isValidMicroAssessment).filter(record => record.knowledgePointRefs.includes(knowledgePointRef))
  const current = micros.at(-1)
  if (!current) return diagnostic(null, 'insufficient_data', 'insufficient_data', false, false, false)
  const assessment = assessedResult(current)
  if (!assessment) return diagnostic(null, 'insufficient_data', 'insufficient_data', false, false, false)
  const correctCount = current.evidence!.assessment!.items.filter(item => item.correct).length
  if (correctCount <= 1) return diagnostic(25, 'needs_foundation', 'needs_reinforcement', true, false, false)
  if (correctCount === 2) return diagnostic(50, 'needs_consolidation', 'needs_reinforcement', true, false, false)
  const teachback = records.find(record => isMatchingPassedTeachback(record, current))
  if (!teachback) return diagnostic(60, 'needs_consolidation', 'awaiting_teachback', true, false, false)
  const schedule = records.find(record => isMatchingSchedule(record, teachback, current))
  const retest = schedule && records.find(record => isMatchingRetest(record, schedule, teachback, current))
  if (!retest) return diagnostic(75, 'initial_mastery', 'initial_mastery', true, true, false)
  const retestCorrect = retest.evidence!.assessment!.items.filter(item => item.correct).length
  if (retestCorrect === 3) return diagnostic(90, 'stable_mastery', 'stable_mastery', true, true, true)
  return diagnostic(50, 'needs_consolidation', 'needs_reinforcement', true, true, false)
}

function diagnostic(
  masteryIndex: number | null,
  masteryBand: KnowledgePointDiagnostic['masteryBand'],
  stage: KnowledgePointDiagnostic['stage'],
  hasCurrentAssessment: boolean,
  hasPassedTeachback: boolean,
  hasStableRetest: boolean,
): KnowledgePointDiagnostic {
  return { masteryIndex, masteryBand, stage, evidenceSummary: { hasCurrentAssessment, hasPassedTeachback, hasStableRetest } }
}

function isValidMicroAssessment(record: LearningEvidenceRecord): record is Extract<LearningEvidenceRecord, { behaviorType: 'practice_submitted' }> {
  if (record.behaviorType !== 'practice_submitted' || record.source.type !== 'practice'
    || !record.source.ref.startsWith('micro-assessment:') || record.result.status !== 'completed'
    || !sameUniqueCanonicalRefs(record.knowledgePointRefs, 'knowledge-point')) return false
  const assessment = record.evidence?.assessment
  if (!assessment || assessment.items.length !== 3 || !sameUniqueCanonicalRefs(assessment.items.map(item => item.questionRef), 'question')) return false
  const refs = record.evidence?.refs || []
  const questions = assessment.items.map(item => item.questionRef)
  if (!questions.every(ref => refs.includes(ref)) || refs.some(ref => !isAllowedAssessmentRef(ref))) return false
  const correctCount = assessment.items.filter(item => item.correct).length
  const result = assessedResult(record)
  return !!result && result.score === Math.round((correctCount / 3) * 100) && result.correct === (correctCount === 3)
}

function isMatchingPassedTeachback(
  record: LearningEvidenceRecord,
  micro: Extract<LearningEvidenceRecord, { behaviorType: 'practice_submitted' }>,
): record is Extract<LearningEvidenceRecord, { behaviorType: 'teachback_submitted' }> {
  return record.behaviorType === 'teachback_submitted'
    && record.source.type === 'teachback'
    && record.source.ref === `teachback:${micro.source.ref}`
    && record.causationId === micro.evidenceRef
    && record.correlationId === micro.correlationId
    && sameRefs(record.contentRefs, micro.contentRefs)
    && sameRefs(record.knowledgePointRefs, micro.knowledgePointRefs)
    && sameRefs(record.evidence?.refs || [], [micro.source.ref])
    && record.result.status === 'completed' && record.result.correct && record.result.score === 100
}

function isMatchingSchedule(
  record: LearningEvidenceRecord,
  teachback: Extract<LearningEvidenceRecord, { behaviorType: 'teachback_submitted' }>,
  micro: Extract<LearningEvidenceRecord, { behaviorType: 'practice_submitted' }>,
): record is Extract<LearningEvidenceRecord, { behaviorType: 'retest_scheduled' }> {
  return record.behaviorType === 'retest_scheduled'
    && record.source.type === 'task'
    && record.causationId === teachback.evidenceRef
    && record.correlationId === teachback.correlationId
    && sameRefs(record.contentRefs, micro.contentRefs)
    && record.knowledgePointRefs.length === 0
    && sameRefs(record.evidence?.refs || [], [teachback.evidenceRef])
    && record.result.status === 'completed'
    && Date.parse(record.result.earliestAt) < Date.parse(record.result.latestAt)
}

function isMatchingRetest(
  record: LearningEvidenceRecord,
  schedule: Extract<LearningEvidenceRecord, { behaviorType: 'retest_scheduled' }>,
  teachback: Extract<LearningEvidenceRecord, { behaviorType: 'teachback_submitted' }>,
  micro: Extract<LearningEvidenceRecord, { behaviorType: 'practice_submitted' }>,
): record is Extract<LearningEvidenceRecord, { behaviorType: 'retest_submitted' }> {
  return record.behaviorType === 'retest_submitted'
    && record.source.type === 'task' && record.source.ref === schedule.source.ref
    && record.causationId === schedule.evidenceRef && record.correlationId === teachback.correlationId
    && sameRefs(record.contentRefs, micro.contentRefs) && sameRefs(record.knowledgePointRefs, micro.knowledgePointRefs)
    && Date.parse(record.occurredAt) >= Date.parse(schedule.result.earliestAt)
    && Date.parse(record.occurredAt) <= Date.parse(schedule.result.latestAt)
    && isValidAssessmentShape(record)
}

function isValidAssessmentShape(record: Extract<LearningEvidenceRecord, { behaviorType: 'retest_submitted' }>): boolean {
  if (record.result.status !== 'completed' || !record.evidence?.assessment || record.evidence.assessment.items.length !== 3) return false
  const questions = record.evidence.assessment.items.map(item => item.questionRef)
  if (!sameUniqueCanonicalRefs(questions, 'question')) return false
  const refs = record.evidence.refs || []
  if (!questions.every(ref => refs.includes(ref)) || refs.some(ref => !isAllowedAssessmentRef(ref))) return false
  const correctCount = record.evidence.assessment.items.filter(item => item.correct).length
  return record.result.score === Math.round((correctCount / 3) * 100)
    && record.result.correct === (correctCount === 3)
}

function assessedResult(record: LearningEvidenceRecord): { status: 'completed' | 'observed'; score: number; correct: boolean } | undefined {
  const result = record.result as { status: 'completed' | 'observed' | 'failed'; score?: unknown; correct?: unknown }
  return result.status !== 'failed' && typeof result.score === 'number' && typeof result.correct === 'boolean'
    ? { status: result.status, score: result.score, correct: result.correct }
    : undefined
}

function incrementActivity(state: LearnerInsightState, record: LearningEvidenceRecord): void {
  if (record.behaviorType === 'tutor_answered') state.activity.tutorAnswers++
  if (record.behaviorType === 'practice_submitted' || record.behaviorType === 'retest_submitted') state.activity.assessmentSubmissions++
  if (record.behaviorType === 'correction_completed' && record.result.status !== 'failed') state.activity.corrections++
  if (record.behaviorType === 'teachback_submitted') state.activity.teachbacks++
  if (record.behaviorType === 'task_completed') state.activity.completedTasks++
}

function compareEvidenceAscending(left: LearningEvidenceRecord, right: LearningEvidenceRecord): number {
  return normalizedInstant(left.occurredAt).localeCompare(normalizedInstant(right.occurredAt))
    || evidenceSequence(left.evidenceRef).localeCompare(evidenceSequence(right.evidenceRef))
}

function normalizedInstant(value: string): string {
  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) throw new LearningCoreError('invalid_state', '学习画像读到无效事实时间')
  return new Date(timestamp).toISOString()
}

function sameUniqueCanonicalRefs(refs: string[], prefix: string): boolean {
  return refs.length > 0 && new Set(refs).size === refs.length && refs.every(ref => readCanonicalNumericLearningRef(ref, prefix) !== null)
}

function sameRefs(left: string[], right: string[]): boolean {
  return left.length === right.length && new Set(left).size === left.length && new Set(right).size === right.length && left.every(ref => right.includes(ref))
}

function isAllowedAssessmentRef(ref: string): boolean {
  return readCanonicalNumericLearningRef(ref, 'question') !== null || readCanonicalNumericLearningRef(ref, 'wrong-question') !== null
}
