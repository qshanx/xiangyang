export type GuardianPracticeReport = {
  period: { from: string; until: string }
  generatedAt: string
  coverage: 'complete' | 'partial'
  summary: { practiced: number; corrected: number; needsPractice: number; variantOnly: number }
  items: Array<{
    subject: string
    knowledgePoint: string | null
    correction: 'correct' | 'incorrect' | 'unrecorded'
    variant: { answered: number; correct: number }
    lastPracticedAt: string
  }>
}
