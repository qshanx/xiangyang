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
import { InterventionLearningTaskScheduler } from '../learning-core/intervention/adapters/learning-task-scheduler-to-intervention'
import { LlmTeachbackEvaluator } from '../learning-core/adapters/llm/llm-teachback-evaluator'
import {
  TEACHBACK_CHAT_GATEWAY_ROUTING,
  type ChatGatewayRouting,
} from '../learning-core/adapters/ai-gateway/chat-gateway-routing'
import {
  CHAT_COMPLETION_PORT,
  type ChatCompletionPort,
} from '../learning-core/ports/chat-completion.port'
import { PrismaCorrectionAttemptProcessor } from '../learning-core/adapters/prisma/prisma-correction-attempt-processor'
import { PrismaVariantPracticeAttemptProcessor } from '../learning-core/adapters/prisma/prisma-variant-practice-attempt-processor'
import { PrismaSpacedRetestRecorder } from '../learning-core/adapters/prisma/prisma-spaced-retest-recorder'
import { MicroAssessmentHandler } from '../learning-core/implementation/micro-assessment-handler'
import { TeachbackHandler } from '../learning-core/implementation/teachback-handler'
import { CorrectionHandler } from '../learning-core/implementation/correction-handler'
import { VariantPracticeHandler } from '../learning-core/implementation/variant-practice-handler'
import { SpacedRetestHandler } from '../learning-core/implementation/spaced-retest-handler'
import { SpacedRetestQuestionHandler } from '../learning-core/implementation/spaced-retest-question-handler'
import { createPrismaSpacedRetestQuestionSource } from '../learning-core/adapters/prisma/prisma-spaced-retest-question-source'
import { createPrismaReinforcementPracticeSource } from '../learning-core/adapters/prisma/prisma-reinforcement-practice-source'
import { ReinforcementPracticeHandler } from '../learning-core/implementation/reinforcement-practice-handler'
import { ReinforcementCycleHandler } from '../learning-core/implementation/reinforcement-cycle-handler'
import { PaperAssessmentHandler } from '../learning-core/implementation/paper-assessment-handler'
import { PaperAssessmentRecoveryPump } from '../learning-core/implementation/paper-assessment-recovery-pump'
import { PaperAssessmentConfirmationEvidenceReader } from '../learning-core/implementation/paper-assessment-confirmation-receipt-reader'
import { PaperAssessmentRecoveryNestPump } from '../learning-core/adapters/nest/paper-assessment-recovery-pump'
import { PrismaPaperAssessmentAttemptStore } from '../learning-core/adapters/prisma/prisma-paper-assessment-attempt-store'
import { PrismaPaperAssessmentAccess } from '../learning-core/adapters/prisma/prisma-paper-assessment-access'
import { UnavailablePaperAssessmentOcr } from '../learning-core/adapters/ocr/unavailable-paper-assessment-ocr'
import {
  isLocalPaperAssessmentOcrEnabled,
  LocalPaperAssessmentOcr,
} from '../learning-core/adapters/ocr/local-paper-assessment-ocr'
import { PrivatePaperAssessmentUpload } from '../learning-core/adapters/upload/private-paper-assessment-upload'
import { PAPER_INTAKE_ASSET_OWNER } from '../learning-core/learning-asset/learning-asset.nest-module'
import type { PaperIntakeAssetOwner } from '../learning-core/learning-asset/paper-intake-asset-owner'
import { QUESTION_SELECTION_GRADER, type QuestionSelectionGrader } from '../learning-core/content/implementation/question-selection-grader'
import { PAPER_QUESTION_SELECTION_OWNER, type PaperQuestionSelectionOwner } from '../learning-core/content/implementation/paper-question-selection-owner'
import { RoutedLearningUnit } from '../learning-core/implementation/routed-learning-unit'
import { LearningRoundHandler } from '../learning-core/round/implementation/learning-round-handler'
import { PrismaLearningRoundStreamJournal } from '../learning-core/round/implementation/learning-round-stream-journal'
import { PrismaTaskLearningContextResolver } from '../learning-core/teacher-task/adapters/prisma-task-learning-context-resolver'
import { LEARNING_EVIDENCE } from '../learning-core/evidence/public/v1'
import { PrismaLearningEvidenceAdapter } from '../learning-core/evidence/adapters/prisma-learning-evidence'
import { INTERVENTION, LEARNING_UNIT, LearningCoreError, QUESTION_SUPPLY, type Intervention, type QuestionSupply } from '../learning-core/public/v1'

@Global()
@Module({
  imports: [StudentModule, StudentV2Module, LearningCoreNestModule, RagModule],
  providers: [
    {
      provide: PaperAssessmentRecoveryPump,
      useFactory: (
        evidence: PrismaLearningEvidenceAdapter,
        prisma: PrismaClient,
      ) => {
        const attempts = new PrismaPaperAssessmentAttemptStore(prisma as any)
        return new PaperAssessmentRecoveryPump(attempts, new PaperAssessmentConfirmationEvidenceReader(evidence))
      },
      inject: [LEARNING_EVIDENCE, 'PRISMA'],
    },
    {
      provide: PaperAssessmentRecoveryNestPump,
      useFactory: (recovery: PaperAssessmentRecoveryPump) => new PaperAssessmentRecoveryNestPump(recovery),
      inject: [PaperAssessmentRecoveryPump],
    },
    {
      provide: LEARNING_UNIT,
      useFactory: (
        v1Tutor: StudentService,
        v2Tutor: StudentV2Service,
        evidence: PrismaLearningEvidenceAdapter,
        intervention: Intervention,
        prisma: PrismaClient,
        llm: LlmService,
        chatCompletion: ChatCompletionPort,
        teachbackGatewayRouting: ChatGatewayRouting,
        learningRound: LearningRoundHandler,
        questionSupply: QuestionSupply,
        paperQuestionSelection: PaperQuestionSelectionOwner,
        questionSelectionGrader: QuestionSelectionGrader,
        paperIntakeAssets: PaperIntakeAssetOwner,
      ) => {
        const ask = new LegacyTutorLearningUnit(
          v1Tutor,
          v2Tutor,
          evidence,
          transaction => evidence.inTransaction(transaction),
        )
        const microAssessment = new MicroAssessmentHandler(
          new PrismaMicroAssessmentGrader(prisma),
          evidence,
          new PrismaMicroAssessmentRecorder(
            prisma as any,
            transaction => evidence.inTransaction(transaction),
          ),
        )
        const paperAssessmentOcr = isLocalPaperAssessmentOcrEnabled(process.env.OCR_SERVICE_URL)
          ? new LocalPaperAssessmentOcr({}, paperIntakeAssets)
          : new UnavailablePaperAssessmentOcr(paperIntakeAssets)
        return new RoutedLearningUnit(
          ask,
          microAssessment,
          new TeachbackHandler(
            new LlmTeachbackEvaluator(prisma, llm, chatCompletion, teachbackGatewayRouting),
            evidence,
            new InterventionLearningTaskScheduler(intervention, evidence),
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
          new SpacedRetestHandler(
            new PrismaMicroAssessmentGrader(prisma),
            evidence,
            new PrismaSpacedRetestRecorder(
              prisma as any,
              evidence,
              transaction => evidence.inTransaction(transaction),
            ),
            intervention,
          ),
          new PrismaTaskLearningContextResolver(prisma as any),
          new PaperAssessmentHandler(
            new PrismaPaperAssessmentAttemptStore(prisma as any),
            paperAssessmentOcr,
            microAssessment,
            new PrismaPaperAssessmentAccess(prisma as any),
            new PrivatePaperAssessmentUpload(),
            questionSupply,
            paperQuestionSelection,
            questionSelectionGrader,
          ),
          new SpacedRetestQuestionHandler(
            evidence,
            createPrismaSpacedRetestQuestionSource(prisma),
          ),
          new ReinforcementPracticeHandler(
            createPrismaReinforcementPracticeSource(prisma),
            new PrismaMicroAssessmentGrader(prisma),
            new PrismaMicroAssessmentRecorder(
              prisma as any,
              transaction => evidence.inTransaction(transaction),
            ),
            intervention,
            {
              findReplay: async ({ learnerRef, taskRef, idempotencyKey, inputHash }) => {
                const records = await evidence.query({ learnerRef, idempotencyKey, limit: 2 })
                const record = records.records.find(item => item.behaviorType === 'practice_submitted'
                  && item.source.ref === taskRef)
                if (!record) return undefined
                if (record.evidence?.inputHash !== inputHash) {
                  throw new LearningCoreError('idempotency_conflict', '强化练习幂等键与已有提交不一致')
                }
                const assessment = record.evidence?.assessment
                const result = record.result
                if (!assessment || !('score' in result) || !('correct' in result)
                  || typeof result.score !== 'number' || typeof result.correct !== 'boolean') {
                  throw new LearningCoreError('dependency_unavailable', '强化练习重放记录不完整')
                }
                const correct = assessment.items.filter(item => item.correct).length
                if (assessment.items.length !== 3 || result.score !== Math.round(correct / 3 * 100)
                  || result.correct !== (correct === 3)) {
                  throw new LearningCoreError('dependency_unavailable', '强化练习重放记录不一致')
                }
                return {
                  stateVersion: result.stateVersion || 1,
                  correlationId: record.correlationId,
                  grade: { items: assessment.items, knowledgePointRefs: record.knowledgePointRefs },
                  score: result.score,
                  allCorrect: result.correct,
                  wrongQuestionRefs: (record.evidence?.refs || []).filter(ref => /^wrong-question:[1-9]\\d*$/.test(ref)),
                  evidenceRefs: [record.evidenceRef],
                }
              },
            },
          ),
          learningRound,
          new PrismaLearningRoundStreamJournal(prisma as any),
          new ReinforcementCycleHandler(questionSupply, questionSelectionGrader, evidence, intervention),
        )
      },
      inject: [
        StudentService,
        StudentV2Service,
        LEARNING_EVIDENCE,
        INTERVENTION,
        'PRISMA',
        LlmService,
        CHAT_COMPLETION_PORT,
        TEACHBACK_CHAT_GATEWAY_ROUTING,
        LearningRoundHandler,
        QUESTION_SUPPLY,
        PAPER_QUESTION_SELECTION_OWNER,
        QUESTION_SELECTION_GRADER,
        PAPER_INTAKE_ASSET_OWNER,
      ],
    },
  ],
  exports: [LEARNING_UNIT, LearningCoreNestModule],
})
export class LearningRuntimeNestModule {}
