import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import {
  createPrismaTaskCompletionStore,
  PrismaTaskCompletionProcessor,
} from '../adapters/prisma/prisma-task-completion-processor'
import {
  createPrismaPlanItemMaterializationStore,
  PrismaPlanItemMaterializationProcessor,
} from '../adapters/prisma/prisma-plan-item-materialization-processor'
import { LearningEvidenceNestModule } from '../evidence/learning-evidence.nest-module'
import { PrismaLearningEvidenceAdapter } from '../evidence/adapters/prisma-learning-evidence'
import { LEARNING_EVIDENCE } from '../evidence/public/v1'
import { LearningAccessNestModule } from '../access/learning-access.nest-module'
import { LearningCalendarPolicyNestModule } from '../plan/learning-calendar-policy.nest-module'
import { LEARNING_CALENDAR_POLICY, type LearningCalendarPolicy } from '../plan/public/v1'
import { LEARNING_ACCESS, type LearningAccess } from '../access/public/v1'
import { InterventionHandler } from '../implementation/intervention-handler'
import { INTERVENTION } from '../public/v1'
import {
  createPrismaParentSupportStore,
  PrismaParentSupportProcessor,
} from '../adapters/prisma/prisma-parent-support-processor'
import {
  createPrismaLearnerTodayTaskStore,
  PrismaLearnerTodayTaskReader,
} from '../adapters/prisma/prisma-learner-today-task-reader'
import { createPrismaTeacherTaskStore } from '../teacher-task/adapters/prisma-teacher-task-store'
import { TeacherTaskAssignmentHandler } from '../teacher-task/implementation/teacher-task-assignment-handler'
import { PrismaTeacherTaskContentScopeValidator } from '../teacher-task/adapters/prisma-teacher-task-content-scope-validator'
import { PrismaContentAccessAdapter } from '../content/adapters/prisma-content-access'
import {
  PARENT_TASK_SUMMARY_REMINDER_READER,
  PARENT_TASK_SUMMARY_TASK_READER,
  PARENT_TASK_CALENDAR_READER,
} from './public/v1'
import {
  PrismaParentTaskSummaryReminderReader,
  PrismaParentTaskSummaryTaskReader,
  PrismaParentTaskCalendarReader,
} from './adapters/prisma/prisma-parent-task-summary-readers'

@Module({
  imports: [LearningEvidenceNestModule, LearningAccessNestModule, LearningCalendarPolicyNestModule],
  providers: [{
    provide: INTERVENTION,
    useFactory: (
      prisma: PrismaClient,
      evidence: PrismaLearningEvidenceAdapter,
      access: LearningAccess,
      calendarPolicy: LearningCalendarPolicy,
    ) => (
      new InterventionHandler(new PrismaTaskCompletionProcessor(
        createPrismaTaskCompletionStore(prisma),
        evidence,
        transaction => evidence.inTransaction(transaction),
      ), access, new PrismaParentSupportProcessor(createPrismaParentSupportStore(prisma)),
      new PrismaLearnerTodayTaskReader(createPrismaLearnerTodayTaskStore(prisma)),
      new TeacherTaskAssignmentHandler(
        access,
        createPrismaTeacherTaskStore(prisma, evidence),
        new PrismaTeacherTaskContentScopeValidator(
          prisma as any,
          new PrismaContentAccessAdapter(prisma as any),
        ),
        calendarPolicy,
      ),
      new PrismaPlanItemMaterializationProcessor(
        createPrismaPlanItemMaterializationStore(prisma),
        evidence,
        transaction => evidence.inTransaction(transaction),
        calendarPolicy,
      ))
    ),
    inject: ['PRISMA', LEARNING_EVIDENCE, LEARNING_ACCESS, LEARNING_CALENDAR_POLICY],
  }, {
    provide: PARENT_TASK_SUMMARY_REMINDER_READER,
    useFactory: (prisma: PrismaClient) => new PrismaParentTaskSummaryReminderReader(prisma),
    inject: ['PRISMA'],
  }, {
    provide: PARENT_TASK_SUMMARY_TASK_READER,
    useFactory: (prisma: PrismaClient) => new PrismaParentTaskSummaryTaskReader(prisma),
    inject: ['PRISMA'],
  }, {
    provide: PARENT_TASK_CALENDAR_READER,
    useFactory: (prisma: PrismaClient) => new PrismaParentTaskCalendarReader(prisma),
    inject: ['PRISMA'],
  }],
  exports: [INTERVENTION, PARENT_TASK_SUMMARY_REMINDER_READER, PARENT_TASK_SUMMARY_TASK_READER, PARENT_TASK_CALENDAR_READER],
})
export class InterventionNestModule {}
