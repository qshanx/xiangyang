import { Module } from '@nestjs/common'
import { ModuleRef } from '@nestjs/core'
import type { PrismaClient } from '@prisma/client'
import { LearningAccessNestModule } from '../access/learning-access.nest-module'
import { LEARNING_ACCESS, type LearningAccess } from '../access/public/v1'
import { LearningEventsNestModule } from '../events/learning-events.nest-module'
import { LEARNING_EVENTS, type LearningEvents } from '../events/public/v1'
import { LearnerInsightNestModule } from '../insight/learner-insight.nest-module'
import { LEARNER_INSIGHT_READER, type LearnerInsightReader } from '../insight/public/v1'
import { InterventionNestModule } from '../intervention/intervention.nest-module'
import { INTERVENTION, LEARNING_UNIT, type Intervention, type LearningUnit } from '../public/v1'
import { LearnerCourseJourneyNestModule } from '../journey/learner-course-journey.nest-module'
import { LEARNER_COURSE_JOURNEY, type LearnerCourseJourney } from '../journey/public/v1'
import { LearningPlanEvidenceSubscriber } from './adapters/nest/learning-plan-evidence-subscriber'
import { GuardianFamilyAgreementSnapshotJanitor } from './adapters/nest/guardian-family-agreement-snapshot-janitor'
import { createPrismaLearningPlanStore } from './adapters/prisma/prisma-learning-plan-store'
import { createPrismaTaskPlanCandidateSource } from './adapters/prisma/prisma-task-plan-candidate'
import { createPrismaStudentChoiceCandidateSource } from './adapters/prisma/prisma-student-choice-plan-candidate'
import {
  createPrismaKnowledgePointNameReader,
  createPrismaReinforcementScopeReader,
  InsightPlanCandidateSource,
} from './adapters/prisma/prisma-insight-plan-candidate'
import { JourneyPlanCandidateSource } from './adapters/journey-plan-candidate'
import { LearningPlanHandler } from './implementation/learning-plan-handler'
import { LEARNING_PLAN } from './public/v1'
import { LearningCalendarPolicyNestModule } from './learning-calendar-policy.nest-module'
import { LearningCoachActionNestModule } from '../coach-action/learning-coach-action.nest-module'
import { LEARNING_COACH_ACTION, type LearningCoachAction } from '../coach-action/public/v1'

@Module({
  imports: [
    LearningAccessNestModule,
    LearningEventsNestModule,
    LearnerInsightNestModule,
    InterventionNestModule,
    LearningCalendarPolicyNestModule,
    LearnerCourseJourneyNestModule,
    LearningCoachActionNestModule,
  ],
  providers: [
    {
      provide: LearningPlanHandler,
      useFactory: (
        prisma: PrismaClient,
        access: LearningAccess,
        intervention: Intervention,
        insight: LearnerInsightReader,
        journey: LearnerCourseJourney,
        moduleRef: ModuleRef,
        coachAction: LearningCoachAction,
      ) => new LearningPlanHandler(
        createPrismaLearningPlanStore(prisma),
        [
          createPrismaTaskPlanCandidateSource(prisma),
          createPrismaStudentChoiceCandidateSource(prisma),
          new InsightPlanCandidateSource(
            insight,
            createPrismaKnowledgePointNameReader(prisma),
            createPrismaReinforcementScopeReader(prisma),
          ),
          new JourneyPlanCandidateSource(journey),
        ],
        intervention,
        access,
        undefined,
        () => {
          try {
            return moduleRef.get<LearningUnit>(LEARNING_UNIT, { strict: false })
          } catch {
            return undefined
          }
        },
        coachAction,
      ),
      inject: [
        'PRISMA',
        LEARNING_ACCESS,
        INTERVENTION,
        LEARNER_INSIGHT_READER,
        LEARNER_COURSE_JOURNEY,
        ModuleRef,
        LEARNING_COACH_ACTION,
      ],
    },
    {
      provide: LEARNING_PLAN,
      useExisting: LearningPlanHandler,
    },
    {
      provide: LearningPlanEvidenceSubscriber,
      useFactory: (events: LearningEvents, plan: LearningPlanHandler) => (
        new LearningPlanEvidenceSubscriber(events, plan)
      ),
      inject: [LEARNING_EVENTS, LearningPlanHandler],
    },
    {
      provide: GuardianFamilyAgreementSnapshotJanitor,
      useFactory: (prisma: PrismaClient) => new GuardianFamilyAgreementSnapshotJanitor(prisma),
      inject: ['PRISMA'],
    },
  ],
  exports: [LEARNING_PLAN, LearningCalendarPolicyNestModule],
})
export class LearningPlanNestModule {}
