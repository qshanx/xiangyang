export type GuardianReportDates = { from: string; to: string }
export type GuardianProgressStage = 'not_started' | 'guide' | 'explain' | 'practice' | 'review' | 'complete' | 'unknown'
export type GuardianProgressItem = {
  key: string; subject: string; knowledgePoint: string | null
  stage: GuardianProgressStage; uploadedInPeriod: boolean; processedInPeriod: boolean
  practiceResult: 'passed' | 'needs_review' | 'unverified'
  completedInPeriod: boolean; lastActivityAt: string | null
}
export type GuardianProgressReport = {
  period: GuardianReportDates & { asOf: string; timezone: 'Asia/Shanghai' }
  generatedAt: string; coverage: 'complete' | 'partial'
  summary: { uploaded: number; processed: number | null; completed: number | null; unfinished: number | null }
  items: GuardianProgressItem[]; backlog: GuardianProgressItem[]; unclassified: GuardianProgressItem[]
}
