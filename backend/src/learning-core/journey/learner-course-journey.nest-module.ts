import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { PrismaLearnerCourseJourneyReader } from './adapters/prisma-learner-course-journey-reader'
import { LearnerCourseJourneyHandler } from './implementation/learner-course-journey-handler'
import { LEARNER_COURSE_JOURNEY } from './public/v1'
import { LEARNER_COURSE_GOAL_SOURCE } from './implementation/learner-course-goal-source'

@Module({
  providers: [
    {
      provide: PrismaLearnerCourseJourneyReader,
      useFactory: (prisma: PrismaClient) => new PrismaLearnerCourseJourneyReader(prisma),
      inject: ['PRISMA'],
    },
    {
      provide: LearnerCourseJourneyHandler,
      useFactory: (reader: PrismaLearnerCourseJourneyReader) => (
        new LearnerCourseJourneyHandler(reader)
      ),
      inject: [PrismaLearnerCourseJourneyReader],
    },
    {
      provide: LEARNER_COURSE_JOURNEY,
      useExisting: LearnerCourseJourneyHandler,
    },
    { provide: LEARNER_COURSE_GOAL_SOURCE, useExisting: LearnerCourseJourneyHandler },
  ],
  exports: [LEARNER_COURSE_JOURNEY, LEARNER_COURSE_GOAL_SOURCE],
})
export class LearnerCourseJourneyNestModule {}
