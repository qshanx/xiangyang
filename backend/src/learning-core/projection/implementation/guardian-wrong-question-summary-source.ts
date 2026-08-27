import type { GuardianWrongQuestionSummary } from '../public/v1/guardian-wrong-question-summary-projection'
export type { GuardianWrongQuestionSummary } from '../public/v1/guardian-wrong-question-summary-projection'

export type GuardianWrongQuestionSummarySourceResult = GuardianWrongQuestionSummary & { learnerRef: string }

export interface GuardianWrongQuestionSummarySource {
  read(query: { learnerRef: string }): Promise<GuardianWrongQuestionSummarySourceResult>
}
