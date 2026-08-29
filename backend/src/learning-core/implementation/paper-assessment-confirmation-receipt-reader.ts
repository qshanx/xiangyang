import type { LearningEvidence } from '../evidence/public/v1'
import type { MicroAssessmentOutcome } from '../public/v1'
import type { PaperAssessmentConfirmationReceiptReader } from './ports'

/** Rehydrates only this owner’s committed micro-assessment receipt for recovery. */
export class PaperAssessmentConfirmationEvidenceReader implements PaperAssessmentConfirmationReceiptReader {
  constructor(private readonly evidence: LearningEvidence) {}

  async findReviewedConfirmation(input: Parameters<PaperAssessmentConfirmationReceiptReader['findReviewedConfirmation']>[0]) {
    const records = await this.evidence.query({
      learnerRef: input.learnerRef,
      idempotencyKey: input.idempotencyKey,
      behaviorTypes: ['practice_submitted'],
      sourceRef: input.attemptRef,
      limit: 2,
    })
    const record = records.records.find(item => item.behaviorType === 'practice_submitted'
      && item.source.ref === input.attemptRef && item.idempotencyKey === input.idempotencyKey)
    const items = record?.evidence?.assessment?.items
    if (!record || !items || items.length !== 3 || !('score' in record.result) || typeof record.result.score !== 'number' || !('correct' in record.result)) return undefined
    const correct = items.filter(item => item.correct).length
    const decision = correct === 3
      ? { state: 'checking' as const, mastery: 'awaiting_teachback' as const, nextAction: 'explain_reasoning' as const }
      : correct === 2
        ? { state: 'correcting' as const, mastery: 'reinforcing' as const, nextAction: 'correction' as const }
        : { state: 'learning' as const, mastery: 'not_mastered' as const, nextAction: 'reteach' as const }
    const outcome: MicroAssessmentOutcome = {
      unitId: input.unitRef,
      correlationId: record.correlationId,
      stateVersion: record.result.stateVersion || 1,
      state: decision.state,
      assessment: {
        assessmentRef: input.attemptRef,
        total: items.length,
        correct,
        score: record.result.score,
        items: items.map(item => ({ questionRef: item.questionRef, correct: item.correct })),
      },
      mastery: decision.mastery,
      wrongQuestionRefs: (record.evidence?.refs || []).filter(ref => /^wrong-question:[1-9]\d*$/.test(ref)),
      evidenceRefs: [record.evidenceRef],
      nextAction: decision.nextAction,
    }
    return { outcome, outcomeRef: record.evidenceRef }
  }
}
