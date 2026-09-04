import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { CoursesAdminLearningRoundOwnerNestModule } from '../../courses-admin/courses-admin-learning-round-owner.nest-module'
import { TEACHING_LEARNING_ROUND_GOAL_CATALOG, type TeachingLearningRoundGoalCatalog } from '../../courses-admin/learning-round-goal-catalog'
import { ContentSupplyNestModule } from '../content/content-supply.nest-module'
import { LEARNING_ROUND_CONTENT, type LearningRoundContentSupply } from '../content/implementation/learning-round-content'
import { LEARNING_ROUND_QUESTION_SELECTION_OWNER, type LearningRoundQuestionSelectionOwner } from '../content/implementation/learning-round-question-selection-owner'
import { LearnerCourseJourneyNestModule } from '../journey/learner-course-journey.nest-module'
import { InterventionNestModule } from '../intervention/intervention.nest-module'
import { WrongQuestionBookNestModule } from '../correction/wrong-question-book.nest-module'
import { WRONG_QUESTION_BOOK, type WrongQuestionBook } from '../correction/public/v1'
import { LearningCalendarPolicyNestModule } from '../plan/learning-calendar-policy.nest-module'
import { LEARNING_CALENDAR_POLICY, type LearningCalendarPolicy } from '../plan/public/v1'
import { INTERVENTION_LEARNING_ROUND_TASK_SOURCE, type InterventionLearningRoundTaskSource } from '../intervention/implementation/task-learning-round-source'
import { LEARNER_COURSE_GOAL_SOURCE, type LearnerCourseGoalSource } from '../journey/implementation/learner-course-goal-source'
import { PrismaLearningRoundStore } from './adapters/prisma-learning-round-store'
import { LearningRoundHandler } from './implementation/learning-round-handler'
import { LEARNING_ROUND_STREAM_PARTICIPANT, PrismaLearningRoundStreamParticipant } from './implementation/learning-round-stream-participant'

@Module({
  imports: [LearnerCourseJourneyNestModule, ContentSupplyNestModule, CoursesAdminLearningRoundOwnerNestModule, InterventionNestModule, WrongQuestionBookNestModule, LearningCalendarPolicyNestModule],
  providers: [
    { provide: LEARNING_ROUND_STREAM_PARTICIPANT, useFactory: () => new PrismaLearningRoundStreamParticipant() },
    {
      provide: PrismaLearningRoundStore,
      useFactory: (prisma: PrismaClient) => new PrismaLearningRoundStore(prisma as any),
      inject: ['PRISMA'],
    },
    {
      provide: LearningRoundHandler,
      useFactory: (
        store: PrismaLearningRoundStore,
        taskSource: InterventionLearningRoundTaskSource,
        lessonSource: LearnerCourseGoalSource,
        content: LearningRoundContentSupply,
        catalog: TeachingLearningRoundGoalCatalog,
        questions: LearningRoundQuestionSelectionOwner,
        wrongQuestionBook: WrongQuestionBook,
        calendar: LearningCalendarPolicy,
      ) => new LearningRoundHandler({
        store,
        taskSource,
        lessonSource,
        content,
        catalog,
        questions,
        wrongQuestionBook,
        calendar,
        isEnabled: () => process.env.AI_LEARNING_ROUND_ENABLED === 'true',
      }),
      inject: [
        PrismaLearningRoundStore,
        INTERVENTION_LEARNING_ROUND_TASK_SOURCE,
        LEARNER_COURSE_GOAL_SOURCE,
        LEARNING_ROUND_CONTENT,
        TEACHING_LEARNING_ROUND_GOAL_CATALOG,
        LEARNING_ROUND_QUESTION_SELECTION_OWNER,
        WRONG_QUESTION_BOOK,
        LEARNING_CALENDAR_POLICY,
      ],
    },
  ],
  exports: [LearningRoundHandler, LEARNING_ROUND_STREAM_PARTICIPANT, CoursesAdminLearningRoundOwnerNestModule],
})
export class LearningRoundNestModule {}
