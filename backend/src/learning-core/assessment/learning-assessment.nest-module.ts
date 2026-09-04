import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { ContentSupplyNestModule } from '../content/content-supply.nest-module'
import { LEARNING_ASSESSMENT_QUESTION_SELECTION_OWNER, type LearningAssessmentQuestionSelectionOwner } from '../content/implementation/learning-assessment-question-selection-owner'
import { PrismaLearningAssessmentStore } from './adapters/prisma-learning-assessment-store'
import { LearningAssessmentHandler } from './implementation/learning-assessment-handler'

@Module({
  imports: [ContentSupplyNestModule],
  providers: [
    { provide: PrismaLearningAssessmentStore, useFactory: (prisma: PrismaClient) => new PrismaLearningAssessmentStore(prisma), inject: ['PRISMA'] },
    { provide: LearningAssessmentHandler, useFactory: (store: PrismaLearningAssessmentStore, questions: LearningAssessmentQuestionSelectionOwner) => new LearningAssessmentHandler(store, questions), inject: [PrismaLearningAssessmentStore, LEARNING_ASSESSMENT_QUESTION_SELECTION_OWNER] },
  ],
  exports: [LearningAssessmentHandler],
})
export class LearningAssessmentNestModule {}
