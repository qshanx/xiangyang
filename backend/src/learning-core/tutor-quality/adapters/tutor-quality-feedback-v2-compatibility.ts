import type { SubmitTutorQualityFeedbackCommand, TutorQualityFeedback, TutorQualityFeedbackOutcome } from '../public/v1/tutor-quality-feedback.interface'
import { TutorAnswerIdentityOwner } from '../../implementation/tutor-answer-identity-owner'

export const TUTOR_QUALITY_FEEDBACK_V2_COMPATIBILITY = Symbol('TUTOR_QUALITY_FEEDBACK_V2_COMPATIBILITY')

/** Keeps the numeric V2 route at the HTTP edge while the feedback owner sees only a canonical answer ref. */
export interface TutorQualityFeedbackV2CompatibilityPort {
  submit(command: Omit<SubmitTutorQualityFeedbackCommand, 'answerRef'> & { messageRef: string }): Promise<TutorQualityFeedbackOutcome>
}

export class TutorQualityFeedbackV2Compatibility implements TutorQualityFeedbackV2CompatibilityPort {
  constructor(
    private readonly answerIdentity: TutorAnswerIdentityOwner,
    private readonly feedback: TutorQualityFeedback,
  ) {}

  async submit(command: Omit<SubmitTutorQualityFeedbackCommand, 'answerRef'> & { messageRef: string }): Promise<TutorQualityFeedbackOutcome> {
    const answer = await this.answerIdentity.findV2({
      learnerRef: command.actor.actorId,
      messageRef: command.messageRef,
    })
    return this.feedback.submit({ ...command, answerRef: answer.answerRef })
  }
}
