export type GuardianWrongQuestionSummary =
  | {
      child: { displayName: string }
      generatedAt: string
      freshness: 'current'
      subjects: Array<{
        subject: string
        totalWrong: number
        pendingCorrection: number
        corrected: number
        unclassifiedWrong: number
        updatedAt: string
        knowledgePoints: Array<{ name: string; totalWrong: number; pendingCorrection: number; corrected: number; updatedAt: string }>
      }>
    }
  | { freshness: 'unavailable'; subjects: [] }
