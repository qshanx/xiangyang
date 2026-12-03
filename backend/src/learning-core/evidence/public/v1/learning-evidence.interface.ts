export type LearningEvidenceBehaviorType =
  | 'tutor_answered'
  | 'practice_submitted'
  | 'reinforcement_practice_submitted'
  | 'reinforcement_recheck_submitted'
  | 'correction_completed'
  | 'lesson_completed'
  | 'task_completed'
  | 'plan_item_committed'
  | 'teacher_task_assigned'
  | 'teacher_task_feedback_received'
  | 'teachback_submitted'
  | 'retest_scheduled'
  | 'retest_submitted'
  | 'paper_assessment_submitted'
  | 'legacy_imported'

export type LearningEvidenceSource = {
  type: 'learning_unit' | 'practice' | 'reinforcement_cycle' | 'wrong_question' | 'lesson' | 'task' | 'plan_item' | 'teacher_task' | 'teachback' | 'reviewed_whole_paper' | 'legacy_import'
  ref: string
}

export type LearningEvidenceBaseResult = {
  status: 'completed' | 'failed' | 'observed'
  stateVersion?: number
}

export type TutorAnsweredEvidenceResult = LearningEvidenceBaseResult & {
  retrieval?: {
    knowledgeBaseRef: string
    totalFound: number
    mode: 'section_location' | 'outline' | 'semantic'
  }
}

export type AssessedEvidenceResult =
  | (LearningEvidenceBaseResult & {
      status: 'completed' | 'observed'
      score: number
      correct: boolean
    })
  | (LearningEvidenceBaseResult & { status: 'failed' })

export type CorrectionEvidenceResult =
  | (LearningEvidenceBaseResult & {
      status: 'completed' | 'observed'
      correct: boolean
      wrongCount: number
      resolved: boolean
    })
  | (LearningEvidenceBaseResult & {
      status: 'failed'
      wrongCount?: number
      resolved?: boolean
    })

export type LearningTaskType = 'practice' | 'review' | 'lesson' | 'daily'

export type TaskCompletedEvidenceResult = LearningEvidenceBaseResult & {
  status: 'completed' | 'observed'
  taskType: LearningTaskType
}

export type PlanItemCommittedEvidenceResult = LearningEvidenceBaseResult & {
  status: 'observed'
  taskType: LearningTaskType
  taskRef: string
}

export type TeacherTaskAssignedEvidenceResult = LearningEvidenceBaseResult & {
  status: 'observed'
  taskType: LearningTaskType
  dueAt?: string
}

export type TeacherTaskFeedbackReceivedEvidenceResult = LearningEvidenceBaseResult & {
  status: 'observed'
  taskRef: string
}

export type RetestScheduledEvidenceResult = LearningEvidenceBaseResult & {
  status: 'completed' | 'observed'
  earliestAt: string
  latestAt: string
}

export type LessonCompletedEvidenceResult = LearningEvidenceBaseResult & {
  status: 'completed' | 'observed'
  completion: 'created' | 'updated'
  durationMinutes: number
  lessonSourceVersion?: string
  progressVersion?: string
  completedLessons: number
  totalLessons: number
  nextLessonRef?: string
}

/** Public event payload is intentionally aggregate-only: no OCR, item text, or answers. */
export type PaperAssessmentSubmittedEvidenceResult = {
  status: 'completed'
  stateVersion?: number
  itemCount: number
  totalMaxPointsCenti: number
  totalEarnedPointsCenti: number
  followUpItemCount: number
}

export type LearningEvidenceDetails = {
  refs?: string[]
  summary?: string
  inputHash?: string
  assessment?: {
    items: Array<{
      questionRef: string
      correct: boolean
      title?: string
      type?: string
      userAnswer?: string
      correctAnswer?: string
      analysis?: string | null
    }>
  }
  teachback?: {
    conceptCorrect: boolean
    evidenceUsed: boolean
    logicalSteps: boolean
    followUpHandled: boolean
    feedback: string
    explanation?: string
    followUpPrompt?: string
    followUpQuestion?: string
    followUpAnswer?: string
  }
}

type LearningEvidenceFactBase = {
  idempotencyKey: string
  learnerRef: string
  contentRefs: string[]
  knowledgePointRefs: string[]
  occurredAt: string
  evidence?: LearningEvidenceDetails
}

export type LearningEvidenceFact = LearningEvidenceFactBase & (
  | {
      behaviorType: 'tutor_answered'
      source: LearningEvidenceSource & { type: 'learning_unit' }
      result: TutorAnsweredEvidenceResult
    }
  | {
      behaviorType: 'practice_submitted'
      source: LearningEvidenceSource & { type: 'practice' }
      result: AssessedEvidenceResult
    }
  | {
      behaviorType: 'reinforcement_practice_submitted'
      source: LearningEvidenceSource & { type: 'reinforcement_cycle' }
      result: AssessedEvidenceResult
    }
  | {
      behaviorType: 'reinforcement_recheck_submitted'
      source: LearningEvidenceSource & { type: 'reinforcement_cycle' }
      result: AssessedEvidenceResult
    }
  | {
      behaviorType: 'correction_completed'
      source: LearningEvidenceSource & { type: 'wrong_question' }
      result: CorrectionEvidenceResult
    }
  | {
      behaviorType: 'lesson_completed'
      source: LearningEvidenceSource & { type: 'lesson' }
      result: LessonCompletedEvidenceResult
    }
  | {
      behaviorType: 'task_completed'
      source: LearningEvidenceSource & { type: 'task' }
      result: TaskCompletedEvidenceResult
    }
  | {
      behaviorType: 'plan_item_committed'
      source: LearningEvidenceSource & { type: 'plan_item' }
      result: PlanItemCommittedEvidenceResult
    }
  | {
      behaviorType: 'teacher_task_assigned'
      source: LearningEvidenceSource & { type: 'teacher_task' }
      result: TeacherTaskAssignedEvidenceResult
    }
  | {
      behaviorType: 'teacher_task_feedback_received'
      source: LearningEvidenceSource & { type: 'teacher_task' }
      result: TeacherTaskFeedbackReceivedEvidenceResult
    }
  | {
      behaviorType: 'teachback_submitted'
      source: LearningEvidenceSource & { type: 'teachback' }
      result: AssessedEvidenceResult
    }
  | {
      behaviorType: 'retest_submitted'
      source: LearningEvidenceSource & { type: 'task' }
      result: AssessedEvidenceResult
    }
  | {
      behaviorType: 'retest_scheduled'
      source: LearningEvidenceSource & { type: 'task' }
      result: RetestScheduledEvidenceResult
    }
  | {
      behaviorType: 'paper_assessment_submitted'
      source: LearningEvidenceSource & { type: 'reviewed_whole_paper' }
      result: PaperAssessmentSubmittedEvidenceResult
      evidence?: never
    }
  | {
      behaviorType: 'legacy_imported'
      source: LearningEvidenceSource & { type: 'legacy_import' }
      result: LearningEvidenceBaseResult & { score?: number; correct?: boolean }
    }
)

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
  /** Canonical refs only; projection indexers use this to rehydrate an intent without Prisma access. */
  evidenceRefs?: string[]
  behaviorTypes?: LearningEvidenceBehaviorType[]
  sourceRef?: string
  /** Inclusive lower UTC instant for a stable evidence snapshot. */
  occurredFrom?: string
  /** Exclusive upper UTC instant for a stable evidence snapshot. */
  occurredBefore?: string
  /** Opaque, learner-bound fence returned by a prior query. */
  throughSourceVersion?: string
  cursor?: string
  limit?: number
}

export type LearningEvidenceQueryResult = {
  records: LearningEvidenceRecord[]
  /** Opaque committed learner stream fence for range/snapshot queries. */
  sourceVersion?: string
  nextCursor?: string
}

export type LearningEvidenceSourceVersionOrder = 'older' | 'same' | 'newer'

export interface LearningEvidenceWriter {
  record(
    facts: LearningEvidenceFact[],
    context: LearningEvidenceRecordContext,
  ): Promise<LearningEvidenceReceipt>
}

export interface LearningEvidenceReader {
  query(query: LearningEvidenceQuery): Promise<LearningEvidenceQueryResult>
  /**
   * Reads a range from one committed source-version fence.  Consumers that
   * materialize durable projections must use this name rather than relying on
   * an incidental range query.
   */
  querySnapshot(query: LearningEvidenceQuery): Promise<LearningEvidenceQueryResult>
  compareSourceVersions(input: {
    learnerRef: string
    candidate: string
    reference: string
  }): Promise<LearningEvidenceSourceVersionOrder>
}

export interface LearningEvidence extends LearningEvidenceWriter, LearningEvidenceReader {}
