import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { ContentSupplyNestModule } from '../content/content-supply.nest-module'
import { LearningAccessNestModule } from '../access/learning-access.nest-module'
import { CONTENT_CATALOG, LEARNING_ACCESS, QUESTION_SUPPLY, type ContentCatalog, type LearningAccess } from '../public/v1'
import type { TeacherTaskQuestionSelectionOwner } from '../content/implementation/teacher-task-question-selection-owner'
import { TEACHER_TASK_QUESTIONS } from './public/v1/teacher-task-questions'
import { TeacherTaskQuestionsHandler } from './implementation/teacher-task-questions-handler'
@Module({
  imports: [ContentSupplyNestModule, LearningAccessNestModule],
  providers: [{ provide: TEACHER_TASK_QUESTIONS, inject: ['PRISMA', CONTENT_CATALOG, LEARNING_ACCESS, QUESTION_SUPPLY],
    useFactory: (prisma: PrismaClient, catalog: ContentCatalog, access: LearningAccess, selection: TeacherTaskQuestionSelectionOwner) =>
      new TeacherTaskQuestionsHandler(prisma, catalog, access, selection),
  }],
  exports: [TEACHER_TASK_QUESTIONS],
})
export class TeacherTaskQuestionsNestModule {}
