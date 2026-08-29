import type { LearningEvidenceRecord } from '../../public/v1'
import type { SummaryGenerationStatus } from '../public/v1'

export type PeriodicSummaryCalendarRange = {
  timezone: string
  localStart: string
  localEnd: string
  periodStart: string
  periodEnd: string
  localDayCount: number
}

export interface PeriodicSummaryCalendarPolicy {
  range(input: { startDate: string; endDate: string }): Promise<PeriodicSummaryCalendarRange>
}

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
  typeName: 'stage'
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
  latest(learnerRef: string, range: PeriodicSummaryCalendarRange): Promise<PeriodicSummary | null>
  allocateSummaryRef(): Promise<string>
  finalize(jobRef: string, summary: PeriodicSummary, event: PeriodicSummaryGeneratedEvent, expectedAttempts: number): Promise<void>
  listRecoverable(now: string): Promise<PeriodicSummaryJob[]>
}
