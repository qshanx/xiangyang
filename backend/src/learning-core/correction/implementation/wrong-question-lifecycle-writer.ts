import type { WrongQuestionLifecycleView } from '../public/v1'

/** Private only: callers must be an already-authorized LearningUnit grader. */
export interface WrongQuestionLifecycleReader {
  read(input: { actorRef: string; wrongQuestionRef: string }): Promise<WrongQuestionLifecycleView>
}

export interface WrongQuestionLifecycleWriter extends WrongQuestionLifecycleReader {
  recordOccurrence(input: TrustedWrongQuestionLifecycleResult): Promise<WrongQuestionLifecycleView>
  recordCorrection(
    input: TrustedWrongQuestionLifecycleResult,
    options?: { replayReceipt: true },
  ): Promise<WrongQuestionLifecycleView>
}

export type TrustedWrongQuestionLifecycleResult = {
  learnerRef: string
  wrongQuestionRef: string
  expectedSourceVersion: string
  expectedStateVersion: number
  correct: boolean
  reviewRef: string
  idempotencyKey: string
  occurredAt: string
}
