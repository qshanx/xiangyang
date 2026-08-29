import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { PrismaTutorQualityFeedbackStore } from './adapters/prisma-tutor-quality-feedback-store'
import { TutorQualityFeedbackHandler } from './implementation/tutor-quality-feedback-handler'
import { TUTOR_QUALITY_FEEDBACK } from './public/tokens'

@Module({
  providers: [{
    provide: TUTOR_QUALITY_FEEDBACK,
    useFactory: (prisma: PrismaClient) => new TutorQualityFeedbackHandler(new PrismaTutorQualityFeedbackStore(prisma as any)),
    inject: ['PRISMA'],
  }],
  exports: [TUTOR_QUALITY_FEEDBACK],
})
export class TutorQualityFeedbackNestModule {}
