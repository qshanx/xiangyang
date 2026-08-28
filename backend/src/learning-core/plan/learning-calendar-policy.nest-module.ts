import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { createPrismaLearningPlanStore } from './adapters/prisma/prisma-learning-plan-store'
import { LearningCalendarPolicyHandler } from './implementation/learning-calendar-policy-handler'
import { LEARNING_CALENDAR_POLICY } from './public/v1'

@Module({
  providers: [{
    provide: LEARNING_CALENDAR_POLICY,
    useFactory: (prisma: PrismaClient) => new LearningCalendarPolicyHandler(createPrismaLearningPlanStore(prisma)),
    inject: ['PRISMA'],
  }],
  exports: [LEARNING_CALENDAR_POLICY],
})
export class LearningCalendarPolicyNestModule {}
