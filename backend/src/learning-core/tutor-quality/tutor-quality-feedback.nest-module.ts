import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { PrismaTutorQualityFeedbackStore } from './adapters/prisma-tutor-quality-feedback-store'
import { TutorQualityFeedbackHandler } from './implementation/tutor-quality-feedback-handler'
import {
  TUTOR_QUALITY_FEEDBACK_DELETION_PARTICIPANT,
  TutorQualityFeedbackDeletionParticipant,
} from './implementation/tutor-quality-feedback-deletion-participant'
import { TUTOR_QUALITY_FEEDBACK } from './public/tokens'
import type { TutorQualityFeedback } from './public/v1/tutor-quality-feedback.interface'
import { TutorAnswerIdentityNestModule } from '../tutor-answer-identity.nest-module'
import { TutorAnswerIdentityOwner } from '../implementation/tutor-answer-identity-owner'
import {
  TUTOR_QUALITY_FEEDBACK_V2_COMPATIBILITY,
  TutorQualityFeedbackV2Compatibility,
} from './adapters/tutor-quality-feedback-v2-compatibility'

@Module({
  imports: [TutorAnswerIdentityNestModule],
  providers: [{
    provide: TUTOR_QUALITY_FEEDBACK,
    useFactory: (prisma: PrismaClient, answerIdentity: TutorAnswerIdentityOwner) => (
      new TutorQualityFeedbackHandler(new PrismaTutorQualityFeedbackStore(prisma as any), answerIdentity)
    ),
    inject: ['PRISMA', TutorAnswerIdentityOwner],
  }, {
    provide: TUTOR_QUALITY_FEEDBACK_V2_COMPATIBILITY,
    useFactory: (answerIdentity: TutorAnswerIdentityOwner, feedback: TutorQualityFeedback) => (
      new TutorQualityFeedbackV2Compatibility(answerIdentity, feedback)
    ),
    inject: [TutorAnswerIdentityOwner, TUTOR_QUALITY_FEEDBACK],
  }, {
    provide: TUTOR_QUALITY_FEEDBACK_DELETION_PARTICIPANT,
    useClass: TutorQualityFeedbackDeletionParticipant,
  }],
  exports: [TUTOR_QUALITY_FEEDBACK, TUTOR_QUALITY_FEEDBACK_V2_COMPATIBILITY, TUTOR_QUALITY_FEEDBACK_DELETION_PARTICIPANT],
})
export class TutorQualityFeedbackNestModule {}
