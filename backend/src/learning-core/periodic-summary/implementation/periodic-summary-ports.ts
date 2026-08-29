import type { LearningEvidenceRecord } from '../../public/v1'
import type { LearningCalendarPolicy } from '../../plan/public/v1'
import type { SummaryGenerationStatus } from '../public/v1'

export type PeriodicSummaryType = 'stage' | 'week' | 'month'

export type PeriodicSummaryCalendarRange = {
  timezone: string
  localStart: string
  localEnd: string
  periodStart: string
  periodEnd: string
  localDayCount: number
  policyVersion?: number
}
export type PeriodicSummaryCalendarPolicy = Pick<LearningCalendarPolicy, 'normalizeClosedPeriod'> & Partial<Pick<LearningCalendarPolicy, 'nextClosedPeriod'>>

export type EvidenceSnapshotPage = {
  records: LearningEvidenceRecord[]
  sourceVersion?: string
  nextCursor?: string
}

/** Private extension of the root Evidence reader required by Summary. */
export interface PeriodicSummaryEvidenceReader {
  querySnapshot(query: {
    learnerRef: string
    occurredFrom: string
    occurredBefore: string
    throughSourceVersion?: string
    cursor?: string
  }): Promise<EvidenceSnapshotPage>
  compareSourceVersions(input: {
    learnerRef: string
    candidate: string
    reference: string
  }): Promise<'older' | 'same' | 'newer'>
}

export type PeriodicSummaryJob = {
  jobRef: string
  learnerRef: string
  idempotencyKey: string
  trigger?: 'student_request' | 'automatic_period' | 'late_evidence'
  businessKey?: string
  summaryType: PeriodicSummaryType
  fingerprint: string
  startDate: string
  endDate: string
  range: PeriodicSummaryCalendarRange
  correlationId: string
  status: SummaryGenerationStatus
  sourceVersion?: string
  attempts: number
  leaseUntil?: string
  summaryRef?: string
}

export type PeriodicSummaryRefreshIntent = {
  rangeRef: string
  learnerRef: string
  type: PeriodicSummaryType
  range: PeriodicSummaryCalendarRange
  requestedGeneration: number
  appliedGeneration: number
  claimedGeneration?: number
}

export type ClaimedPeriodicSummaryRefresh = {
  intent: PeriodicSummaryRefreshIntent
  job: PeriodicSummaryJob
}

export type PeriodicSummaryAutomationCursor = {
  learnerRef: string
  type: 'week' | 'month'
  timezone: string
  /** Canonical UTC marker consumed only by Calendar.nextClosedPeriod(). */
  cursorAfter: string
  /** Opaque lease identity for the private atomic cursor advance/release. */
  leaseUntil: string
}

export interface LearnerAutomationEligibilitySource {
  listEligible(input: { afterLearnerRef?: string; limit: number }): Promise<{ learnerRefs: string[]; nextLearnerRef?: string }>
  isEligible(learnerRef: string): Promise<boolean>
}

export type PeriodicSummarySnapshot = {
  audience: 'student' | 'guardian' | 'teacher'
  status: 'completed' | 'insufficient_data'
  payload: Record<string, unknown>
}

export type PeriodicSummary = {
  summaryRef: string
  learnerRef: string
  startDate: string
  endDate: string
  timezone: string
  type: PeriodicSummaryType
  sourceVersion: string
  evidenceSetHash: string
  revision: number
  revisionOfRef?: string
  generatedAt: string
  correlationId?: string
  snapshots: PeriodicSummarySnapshot[]
}

export type PeriodicSummaryGeneratedEvent = {
  type: 'periodic-learning-summary.generated.v1'
  summaryRef: string
  learnerRef: string
  typeName: PeriodicSummaryType
  periodStart: string
  periodEnd: string
  timezone: string
  sourceVersion: string
  revision: number
  status: 'completed' | 'insufficient_data'
  correlationId: string
}

export interface PeriodicSummaryStore {
  findJobByIdempotency(learnerRef: string, idempotencyKey: string): Promise<PeriodicSummaryJob | null>
  findJob(jobRef: string): Promise<PeriodicSummaryJob | null>
  createJob(job: PeriodicSummaryJob): Promise<void>
  claim(jobRef: string, now: string, leaseUntil: string): Promise<PeriodicSummaryJob | null>
  complete(jobRef: string, summary: PeriodicSummary, expectedAttempts: number): Promise<void>
  fail(jobRef: string, expectedAttempts: number): Promise<void>
  latest(learnerRef: string, type: PeriodicSummaryType, range: PeriodicSummaryCalendarRange): Promise<PeriodicSummary | null>
  allocateSummaryRef(): Promise<string>
  finalize(jobRef: string, summary: PeriodicSummary, event: PeriodicSummaryGeneratedEvent, expectedAttempts: number): Promise<void>
  listRecoverable(now: string): Promise<PeriodicSummaryJob[]>
  /** Existing closed range only; Event replay does not manufacture a period. */
  requestRefresh(eventId: string, learnerRef: string, occurredAt: string): Promise<void>
  /** Claims one intent and persists its generation-specific job in the same transaction. */
  claimRefresh(now: string, leaseUntil: string, correlationId: string): Promise<ClaimedPeriodicSummaryRefresh | null>
  cancelIneligible(jobRef: string): Promise<void>
  reconcileAutomation(input: { now: string; timezone: string; policyVersion: number; eligibleLearnerRefs: string[] }): Promise<void>
  claimAutomation(now: string, leaseUntil: string): Promise<PeriodicSummaryAutomationCursor | null>
  /** Persists the deduplicated automatic job and cursor advancement atomically. */
  createAutomaticPeriodJob(input: { cursor: PeriodicSummaryAutomationCursor; job: PeriodicSummaryJob }): Promise<PeriodicSummaryJob>
  /** Releases only the claim that still has this pre-advance cursor marker. */
  releaseAutomation(input: PeriodicSummaryAutomationCursor): Promise<void>
}
