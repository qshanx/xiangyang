import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { PrismaLearningEvidenceAdapter } from '../evidence/adapters/prisma-learning-evidence'
import { LearningEvidenceNestModule } from '../evidence/learning-evidence.nest-module'
import { LEARNING_EVIDENCE } from '../evidence/public/v1'
import {
  createPrismaLearnerCourseProgressStore,
  PrismaLearnerCourseProgressProcessor,
} from './adapters/prisma-learner-course-progress-processor'
import { LearnerCourseProgressHandler } from './implementation/learner-course-progress-handler'
import { LEARNER_COURSE_PROGRESS } from './public/v1'

@Module({
  imports: [LearningEvidenceNestModule],
  providers: [{
    provide: LEARNER_COURSE_PROGRESS,
    useFactory: (prisma: PrismaClient, evidence: PrismaLearningEvidenceAdapter) => (
      new LearnerCourseProgressHandler(new PrismaLearnerCourseProgressProcessor(
        createPrismaLearnerCourseProgressStore(prisma),
        evidence,
        transaction => evidence.inTransaction(transaction),
      ))
    ),
    inject: ['PRISMA', LEARNING_EVIDENCE],
  }],
  exports: [LEARNER_COURSE_PROGRESS],
})
export class LearnerCourseProgressNestModule {}
