import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import {
  PrismaTeachingLearningRoundGoalCatalog,
  TEACHING_LEARNING_ROUND_GOAL_CATALOG,
} from './learning-round-goal-catalog'

/**
 * Private teaching-owner capability for LearningUnit composition.
 * Deliberately excludes CoursesAdminController, RAG and course generation.
 */
@Module({
  providers: [
    {
      provide: TEACHING_LEARNING_ROUND_GOAL_CATALOG,
      useFactory: (prisma: PrismaClient) => new PrismaTeachingLearningRoundGoalCatalog(prisma as any),
      inject: ['PRISMA'],
    },
  ],
  exports: [TEACHING_LEARNING_ROUND_GOAL_CATALOG],
})
export class CoursesAdminLearningRoundOwnerNestModule {}
