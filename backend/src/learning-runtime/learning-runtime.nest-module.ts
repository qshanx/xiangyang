import { Global, Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { StudentModule } from '../student/student.module'
import { StudentService } from '../student/student.service'
import { StudentV2Module } from '../student-v2/student-v2.module'
import { StudentV2Service } from '../student-v2/student-v2.service'
import { RagModule } from '../rag/rag.module'
import { LlmService } from '../rag/llm.service'
import { LearningCoreNestModule } from '../learning-core/learning-core.nest-module'
import { LegacyTutorLearningUnit } from '../learning-core/adapters/legacy/legacy-tutor-learning-unit'
import { PrismaMicroAssessmentGrader } from '../learning-core/adapters/prisma/prisma-micro-assessment-grader'
import { PrismaMicroAssessmentRecorder } from '../learning-core/adapters/prisma/prisma-micro-assessment-recorder'
import { PrismaLearningTaskScheduler } from '../learning-core/adapters/prisma/prisma-learning-task-scheduler'
import { PrismaTaskCompletionProcessor } from '../learning-core/adapters/prisma/prisma-task-completion-processor'
import { LlmTeachbackEvaluator } from '../learning-core/adapters/llm/llm-teachback-evaluator'
import { PrismaCorrectionAttemptProcessor } from '../learning-core/adapters/prisma/prisma-correction-attempt-processor'
import { PrismaVariantPracticeAttemptProcessor } from '../learning-core/adapters/prisma/prisma-variant-practice-attempt-processor'
import { MicroAssessmentHandler } from '../learning-core/implementation/micro-assessment-handler'
import { TeachbackHandler } from '../learning-core/implementation/teachback-handler'
import { CorrectionHandler } from '../learning-core/implementation/correction-handler'
import { VariantPracticeHandler } from '../learning-core/implementation/variant-practice-handler'
import { InterventionHandler } from '../learning-core/implementation/intervention-handler'
import { RoutedLearningUnit } from '../learning-core/implementation/routed-learning-unit'
import { LEARNING_EVIDENCE } from '../learning-core/evidence/public/v1'
import { PrismaLearningEvidenceAdapter } from '../learning-core/evidence/adapters/prisma-learning-evidence'
import { INTERVENTION, LEARNING_UNIT } from '../learning-core/public/v1'

@Global()
@Module({
  imports: [StudentModule, StudentV2Module, LearningCoreNestModule, RagModule],
  providers: [
    {
      provide: LEARNING_UNIT,
      useFactory: (
        v1Tutor: StudentService,
        v2Tutor: StudentV2Service,
        evidence: PrismaLearningEvidenceAdapter,
        prisma: PrismaClient,
        llm: LlmService,
      ) => {
        const ask = new LegacyTutorLearningUnit(
          v1Tutor,
          v2Tutor,
          evidence,
          transaction => evidence.inTransaction(transaction),
        )
        return new RoutedLearningUnit(
          ask,
          new MicroAssessmentHandler(
            new PrismaMicroAssessmentGrader(prisma),
            evidence,
            new PrismaMicroAssessmentRecorder(
              prisma as any,
              transaction => evidence.inTransaction(transaction),
            ),
          ),
          new TeachbackHandler(
            new LlmTeachbackEvaluator(prisma, llm),
            evidence,
            new PrismaLearningTaskScheduler(prisma),
          ),
          new CorrectionHandler(new PrismaCorrectionAttemptProcessor(
            prisma as any,
            evidence,
            transaction => evidence.inTransaction(transaction),
          )),
          new VariantPracticeHandler(new PrismaVariantPracticeAttemptProcessor(
            prisma as any,
            evidence,
            transaction => evidence.inTransaction(transaction),
          )),
        )
      },
      inject: [StudentService, StudentV2Service, LEARNING_EVIDENCE, 'PRISMA', LlmService],
    },
    {
      provide: INTERVENTION,
      useFactory: (prisma: PrismaClient, evidence: PrismaLearningEvidenceAdapter) => (
        new InterventionHandler(new PrismaTaskCompletionProcessor(
          prisma as any,
          evidence,
          transaction => evidence.inTransaction(transaction),
        ))
      ),
      inject: ['PRISMA', LEARNING_EVIDENCE],
    },
  ],
  exports: [INTERVENTION, LEARNING_UNIT],
})
export class LearningRuntimeNestModule {}
