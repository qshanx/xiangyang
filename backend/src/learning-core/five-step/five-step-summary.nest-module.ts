import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { LessonFiveStepProgressHandler } from './implementation/lesson-five-step-progress-handler'
import { PrismaLessonFiveStepStore } from './adapters/prisma-lesson-five-step-store'
import { FIVE_STEP_SUMMARY, type FiveStepSummary } from './public/v1/five-step-summary'
@Module({
  providers: [{ provide: FIVE_STEP_SUMMARY, inject: ['PRISMA'], useFactory: (prisma: PrismaClient): FiveStepSummary => {
    const handler = new LessonFiveStepProgressHandler(new PrismaLessonFiveStepStore(prisma))
    return { readSafeProjection: input => handler.readSafeProjection(input) }
  } }],
  exports: [FIVE_STEP_SUMMARY],
})
export class FiveStepSummaryNestModule {}
