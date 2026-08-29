export type ParentPeriodicSummaryNotification = {
  sourceIdentity: `periodic-report-range:${string}`
  title: '阶段学习总结' | '自然周学习总结' | '自然月学习总结'
  range: {
    type: 'stage' | 'week' | 'month'
    localStart: string
    localEnd: string
    timezone: 'Asia/Shanghai'
  }
  occurredAt: string
  destination: {
    kind: 'parent_periodic_report'
    summaryRef: string
  }
}

export interface PeriodicSummaryParentNotificationReader {
  list(input: {
    actor: { actorId: `parent:${number}`; role: 'parent' }
    learnerRef: `student:${number}`
    asOf: string
    cursor?: string
    context: { requestId: string; correlationId: string; occurredAt: string }
  }): Promise<{ items: ParentPeriodicSummaryNotification[]; nextCursor: string | null }>
}
