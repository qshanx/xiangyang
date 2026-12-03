/** The student's private correction source. It is never a published textbook/bank question. */
export const PRIVATE_COACH_CARD_ORIGIN = 'private_coach_card'
export const COACH_CARD_WRONG_QUESTION_OWNER = Symbol('COACH_CARD_WRONG_QUESTION_OWNER')

export type IncorrectCoachCardAnswer = {
  userId: number
  sessionId: number
  sourceMessageId: number
  sourceMessageDigest: string
  answerMessageId: number
  answerMessageDigest: string
  stem: string
  options: Array<{ label: string; content: string }>
  selectedLabel: string
  correctLabel: string
  hint: string
}

export interface CoachCardWrongQuestionOwner {
  /** Only the ordinary chat owner may call with the verified grading result inside its final transaction. */
  record(input: IncorrectCoachCardAnswer, transaction: unknown): Promise<void>
}
