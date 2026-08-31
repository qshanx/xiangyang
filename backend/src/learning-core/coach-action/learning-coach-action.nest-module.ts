import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { LearningCoachActionHandler } from './implementation/learning-coach-action-handler'
import { PrismaLearningCoachActionStore } from './adapters/prisma-learning-coach-action-store'
import { LEARNING_COACH_ACTION } from './public/v1'

@Module({
  providers: [
    {
      provide: LearningCoachActionHandler,
      useFactory: (prisma: PrismaClient) => new LearningCoachActionHandler(
        new PrismaLearningCoachActionStore(prisma as any),
      ),
      inject: ['PRISMA'],
    },
    { provide: LEARNING_COACH_ACTION, useExisting: LearningCoachActionHandler },
  ],
  exports: [LEARNING_COACH_ACTION],
})
export class LearningCoachActionNestModule {}
