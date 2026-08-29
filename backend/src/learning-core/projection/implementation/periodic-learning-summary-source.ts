export type PeriodicSummaryAudience = 'student' | 'guardian' | 'teacher'

export type PeriodicSummaryHistoryItem = {
  summaryRef: string
  generatedAt: string
  revision: number
  status: 'completed' | 'insufficient_data'
  localStart: string
  localEnd: string
  timezone: string
  revised: boolean
  revisionCount: number
  payload: Record<string, unknown>
}

/** Narrow read-only source. Summary never imports Projection or Access. */
export interface PeriodicLearningSummarySource {
  history(input: { learnerRef: string; audience: PeriodicSummaryAudience; cursor?: string; limit: number }): Promise<{ items: PeriodicSummaryHistoryItem[]; nextCursor: string | null }>
  detail(input: { learnerRef: string; audience: PeriodicSummaryAudience; summaryRef: string }): Promise<PeriodicSummaryHistoryItem | null>
  revisions(input: { learnerRef: string; audience: PeriodicSummaryAudience; summaryRef: string }): Promise<Array<Pick<PeriodicSummaryHistoryItem, 'summaryRef' | 'generatedAt' | 'revision' | 'status' | 'localStart' | 'localEnd' | 'timezone' | 'revised' | 'revisionCount'>> | null>
}
