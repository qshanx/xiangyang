import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { PrismaLearningAccessAudit } from './adapters/prisma/prisma-learning-access-audit'
import { PrismaLearningAccessRelations } from './adapters/prisma/prisma-learning-access-relations'
import { PrismaGuardianRelationChanges } from './adapters/prisma/prisma-guardian-relation-changes'
import type { GuardianRelationChanges } from './implementation/guardian-relation-changes'
import type { LearningAccessAudit } from './implementation/learning-access-audit'
import { LearningAccessHandler } from './implementation/learning-access-handler'
import { LEARNING_ACCESS_TEACHING_REVIEW_ROSTER_SOURCE, TeachingReviewRosterCaptureHandler, type TeachingReviewRosterRelations } from './implementation/teaching-review-roster-source'
import { LEARNING_ACCESS_SYSTEM_TEACHING_REVIEW_ROSTER_ELIGIBILITY } from './implementation/system-teaching-review-roster-eligibility'
import { PrismaSystemTeachingReviewRosterEligibility } from './adapters/prisma/prisma-system-teaching-review-roster-eligibility'
import { PrismaClassReviewAutomationEligibilitySource } from './adapters/prisma/prisma-class-review-automation-eligibility-source'
import { LEARNING_ACCESS_CLASS_REVIEW_AUTOMATION_ELIGIBILITY_SOURCE } from './implementation/class-review-automation-eligibility-source'
import type { LearningAccessRelations } from './implementation/learning-access-relations'
import { LEARNING_ACCESS } from './public/v1'
import { PrismaTeacherPaperBatchPermitStore } from './adapters/prisma/prisma-teacher-paper-batch-permit-store'
import { TeacherPaperBatchPermitOwner } from './implementation/teacher-paper-batch-permit-owner'

const LEARNING_ACCESS_RELATIONS = Symbol('LEARNING_ACCESS_RELATIONS')
const LEARNING_ACCESS_AUDIT = Symbol('LEARNING_ACCESS_AUDIT')
const GUARDIAN_RELATION_CHANGES = Symbol('GUARDIAN_RELATION_CHANGES')

@Module({
  providers: [
    {
      provide: LEARNING_ACCESS_RELATIONS,
      useFactory: (prisma: PrismaClient) => new PrismaLearningAccessRelations(prisma as any),
      inject: ['PRISMA'],
    },
    {
      provide: LEARNING_ACCESS_AUDIT,
      useFactory: (prisma: PrismaClient) => new PrismaLearningAccessAudit(prisma as any),
      inject: ['PRISMA'],
    },
    {
      provide: GUARDIAN_RELATION_CHANGES,
      useFactory: (prisma: PrismaClient) => new PrismaGuardianRelationChanges(prisma as any),
      inject: ['PRISMA'],
    },
    {
      provide: LEARNING_ACCESS,
      useFactory: (
        relations: LearningAccessRelations,
        audit: LearningAccessAudit,
        relationChanges: GuardianRelationChanges,
      ) => new LearningAccessHandler(relations, audit, relationChanges),
      inject: [LEARNING_ACCESS_RELATIONS, LEARNING_ACCESS_AUDIT, GUARDIAN_RELATION_CHANGES],
    },
    {
      provide: LEARNING_ACCESS_TEACHING_REVIEW_ROSTER_SOURCE,
      useFactory: (relations: TeachingReviewRosterRelations, audit: LearningAccessAudit) => new TeachingReviewRosterCaptureHandler(relations, audit),
      inject: [LEARNING_ACCESS_RELATIONS, LEARNING_ACCESS_AUDIT],
    },
    {
      provide: LEARNING_ACCESS_SYSTEM_TEACHING_REVIEW_ROSTER_ELIGIBILITY,
      useFactory: (prisma: PrismaClient) => new PrismaSystemTeachingReviewRosterEligibility(prisma),
      inject: ['PRISMA'],
    },
    {
      provide: LEARNING_ACCESS_CLASS_REVIEW_AUTOMATION_ELIGIBILITY_SOURCE,
      useFactory: (prisma: PrismaClient) => new PrismaClassReviewAutomationEligibilitySource(prisma),
      inject: ['PRISMA'],
    },
    {
      provide: PrismaTeacherPaperBatchPermitStore,
      useFactory: (prisma: PrismaClient) => new PrismaTeacherPaperBatchPermitStore(prisma as any),
      inject: ['PRISMA'],
    },
    {
      provide: TeacherPaperBatchPermitOwner,
      useFactory: (store: PrismaTeacherPaperBatchPermitStore) => new TeacherPaperBatchPermitOwner(store),
      inject: [PrismaTeacherPaperBatchPermitStore],
    },
  ],
  exports: [LEARNING_ACCESS, LEARNING_ACCESS_TEACHING_REVIEW_ROSTER_SOURCE, LEARNING_ACCESS_SYSTEM_TEACHING_REVIEW_ROSTER_ELIGIBILITY, LEARNING_ACCESS_CLASS_REVIEW_AUTOMATION_ELIGIBILITY_SOURCE, TeacherPaperBatchPermitOwner],
})
export class LearningAccessNestModule {}
