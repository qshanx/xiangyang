export type GuardianReportDates = { from: string; to: string }
export type GuardianProgressStage = 'not_started' | 'guide' | 'explain' | 'practice' | 'review' | 'complete' | 'unknown'
export type GuardianProgressItem = {
  key: string; subject: string; knowledgePoint: string | null
  knowledgePointSource: 'curriculum' | 'ai' | 'unavailable'
  stage: GuardianProgressStage; uploadedInPeriod: boolean; processedInPeriod: boolean
  practiceResult: 'passed' | 'needs_review' | 'unverified'
  practiceBasis: 'variant_passed' | 'variant_failed' | 'dialogue_passed' | 'dialogue_needs_review' | null
  completedInPeriod: boolean; lastActivityAt: string | null
}
export type GuardianProgressReport = {
  period: GuardianReportDates & { asOf: string; timezone: 'Asia/Shanghai' }
  generatedAt: string; coverage: 'complete' | 'partial'
  summary: { uploaded: number; processed: number | null; completed: number | null; unfinished: number | null }
  items: GuardianProgressItem[]; backlog: GuardianProgressItem[]; unclassified: GuardianProgressItem[]
  confirmedSummary?: { processed: number; completed: number; unfinished: number }
  /** Current snapshots only; never counts of actions in the requested period. */
  legacyItems?: Pick<GuardianProgressItem, 'key' | 'subject' | 'knowledgePoint' | 'knowledgePointSource' | 'stage' | 'practiceResult' | 'practiceBasis'>[]
}
