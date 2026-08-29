import type { ActorContext, CommandContext } from '../../../public/v1/learning-unit.interface'

export type SummaryGenerationStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled_ineligible'

export type RequestStageSummaryCommand = {
  type: 'request_stage_summary'
  actor: ActorContext
  learnerRef: string
  startDate: string
  endDate: string
  context: CommandContext
}

export type SummaryJobQuery = {
  actor: ActorContext
  jobRef: string
  context: Pick<CommandContext, 'requestId' | 'correlationId' | 'occurredAt'>
}

export type SummaryGenerationReceipt = {
  jobRef: string
  status: SummaryGenerationStatus
  correlationId: string
  summaryRef?: string
  retryCode?: 'new_idempotency_key_required'
}

/**
 * The public surface intentionally owns only a student's request and its
 * receipt. Persistence, job claims, snapshots and event writing remain
 * internal to the periodic-summary module.
 */
export interface PeriodicLearningSummary {
  dispatch(command: RequestStageSummaryCommand): Promise<SummaryGenerationReceipt>
  readJob(query: SummaryJobQuery): Promise<SummaryGenerationReceipt>
}
