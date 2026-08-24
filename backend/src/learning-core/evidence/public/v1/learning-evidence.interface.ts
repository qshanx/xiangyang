export type LearningEvidenceBehaviorType =
  | 'tutor_answered'
  | 'practice_submitted'
  | 'correction_completed'
  | 'task_completed'
  | 'teachback_submitted'

export type LearningEvidenceSource = {
  type: 'learning_unit' | 'practice' | 'wrong_question' | 'task' | 'teachback' | 'legacy_import'
  ref: string
}

export type LearningEvidenceResult = {
  status: 'completed' | 'failed' | 'observed'
  stateVersion?: number
  score?: number
  correct?: boolean
  retrieval?: {
    knowledgeBaseRef: string
    totalFound: number
    mode: 'section_location' | 'outline' | 'semantic'
  }
}

export type LearningEvidenceDetails = {
  refs?: string[]
  summary?: string
  inputHash?: string
}

export type LearningEvidenceFact = {
  idempotencyKey: string
  learnerRef: string
  behaviorType: LearningEvidenceBehaviorType
  source: LearningEvidenceSource
  contentRefs: string[]
  knowledgePointRefs: string[]
  occurredAt: string
  result: LearningEvidenceResult
  evidence?: LearningEvidenceDetails
}

export type LearningEvidenceRecordContext = {
  requestId: string
  correlationId: string
  causationId?: string
}

export type LearningEvidenceRecordResult = {
  status: 'recorded' | 'duplicate' | 'conflict'
  idempotencyKey: string
  evidenceRef: string
}

export type LearningEvidenceReceipt = {
  results: LearningEvidenceRecordResult[]
}

export type LearningEvidenceRecord = LearningEvidenceFact & {
  evidenceRef: string
  correlationId: string
  causationId?: string
}

export type LearningEvidenceQuery = {
  learnerRef: string
  idempotencyKey?: string
  behaviorTypes?: LearningEvidenceBehaviorType[]
  sourceRef?: string
  limit?: number
}

export type LearningEvidenceQueryResult = {
  records: LearningEvidenceRecord[]
}

export interface LearningEvidence {
  record(
    facts: LearningEvidenceFact[],
    context: LearningEvidenceRecordContext,
  ): Promise<LearningEvidenceReceipt>

  query(query: LearningEvidenceQuery): Promise<LearningEvidenceQueryResult>
}
