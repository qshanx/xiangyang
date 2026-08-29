import type { PeriodicSummary, PeriodicSummaryGeneratedEvent } from './periodic-summary-ports'

/** The Events adapter owns durable Outbox persistence; this module only creates the safe payload. */
export function periodicSummaryGeneratedEvent(summary: PeriodicSummary): PeriodicSummaryGeneratedEvent {
  return {
    type: 'periodic-learning-summary.generated.v1',
    summaryRef: summary.summaryRef,
    learnerRef: summary.learnerRef,
    typeName: summary.type,
    periodStart: summary.startDate,
    periodEnd: summary.endDate,
    timezone: summary.timezone,
    sourceVersion: summary.sourceVersion,
    revision: summary.revision,
    status: summary.snapshots[0]?.status ?? 'insufficient_data',
    correlationId: summary.correlationId || `periodic-summary:${summary.summaryRef}`,
  }
}
