import { Global, Module } from '@nestjs/common'
import { PrismaLearningProjects } from '../learning-core/implementation/learning-projects'
import { LEARNING_PROJECTS } from '../learning-core/public/v1'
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
import { LlmTeacherTaskGrader } from '../learning-core/adapters/llm/llm-teacher-task-grader'
import {
  TEACHBACK_CHAT_GATEWAY_ROUTING,
  type ChatGatewayRouting,
} from '../learning-core/adapters/ai-gateway/chat-gateway-routing'
import {
  CHAT_COMPLETION_PORT,
  type ChatCompletionPort,
} from '../learning-core/ports/chat-completion.port'
import { PrismaCorrectionAttemptProcessor } from '../learning-core/adapters/prisma/prisma-correction-attempt-processor'
import { createPrismaWrongQuestionLifecycleStore, PrismaWrongQuestionLifecycleProcessor } from '../learning-core/correction/adapters/prisma-wrong-question-lifecycle-processor'
import { PrismaVariantPracticeAttemptProcessor } from '../learning-core/adapters/prisma/prisma-variant-practice-attempt-processor'
import { PrismaSpacedRetestRecorder } from '../learning-core/adapters/prisma/prisma-spaced-retest-recorder'
import { MicroAssessmentHandler } from '../learning-core/implementation/micro-assessment-handler'
import { TeachbackHandler } from '../learning-core/implementation/teachback-handler'
import { CorrectionHandler } from '../learning-core/implementation/correction-handler'
import { VariantPracticeHandler } from '../learning-core/implementation/variant-practice-handler'
import { SpacedRetestHandler } from '../learning-core/implementation/spaced-retest-handler'
import { SpacedRetestQuestionHandler } from '../learning-core/implementation/spaced-retest-question-handler'
import { createPrismaSpacedRetestQuestionSource } from '../learning-core/adapters/prisma/prisma-spaced-retest-question-source'
import { ReinforcementCycleHandler } from '../learning-core/implementation/reinforcement-cycle-handler'
import { TutorConversationHandler } from '../learning-core/implementation/tutor-conversation-handler'
import { PrismaTutorConversationKnowledgeBaseAccess } from '../learning-core/adapters/prisma/prisma-tutor-conversation-knowledge-base-access'
import { GoalTopicMatcher } from '../learning-core/round/implementation/goal-topic-matcher'
import { LEARNER_COURSE_GOAL_SOURCE, type LearnerCourseGoalSource } from '../learning-core/journey/implementation/learner-course-goal-source'
import { TEACHING_LEARNING_ROUND_GOAL_CATALOG, type TeachingLearningRoundGoalCatalog } from '../courses-admin/learning-round-goal-catalog'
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
import { QUESTION_SELECTION_SNAPSHOT_READER, type QuestionSelectionSnapshotReader } from '../learning-core/content/implementation/question-selection-snapshot-reader'
import { PrismaReinforcementCycleRecoverySource } from '../learning-core/adapters/prisma/prisma-reinforcement-cycle-recovery-source'
import { PAPER_QUESTION_SELECTION_OWNER, type PaperQuestionSelectionOwner } from '../learning-core/content/implementation/paper-question-selection-owner'
import { RoutedLearningUnit } from '../learning-core/implementation/routed-learning-unit'
import { LearningRoundHandler } from '../learning-core/round/implementation/learning-round-handler'
import { PrismaLearningRoundStreamJournal } from '../learning-core/round/implementation/learning-round-stream-journal'
import { LEARNING_ROUND_STREAM_PARTICIPANT, type LearningRoundStreamParticipant } from '../learning-core/round/implementation/learning-round-stream-participant'
import { PrismaTaskLearningContextResolver } from '../learning-core/teacher-task/adapters/prisma-task-learning-context-resolver'
import { LEARNING_EVIDENCE } from '../learning-core/evidence/public/v1'
import { PrismaLearningEvidenceAdapter } from '../learning-core/evidence/adapters/prisma-learning-evidence'
import { CONTENT_CATALOG, INTERVENTION, LEARNING_UNIT, QUESTION_SUPPLY, type ContentCatalog, type Intervention, type QuestionSupply } from '../learning-core/public/v1'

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
      provide: LEARNING_PROJECTS,
      useFactory: (prisma: PrismaClient, catalog: ContentCatalog) => new PrismaLearningProjects(prisma, catalog),
      inject: ['PRISMA', CONTENT_CATALOG],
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
        questionSelectionSnapshots: QuestionSelectionSnapshotReader,
        paperIntakeAssets: PaperIntakeAssetOwner,
        contentCatalog: ContentCatalog,
        streamParticipant: LearningRoundStreamParticipant,
        lessonSource: LearnerCourseGoalSource,
        goalCatalog: TeachingLearningRoundGoalCatalog,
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
            new PrismaWrongQuestionLifecycleProcessor(createPrismaWrongQuestionLifecycleStore(prisma)),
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
            new PrismaPaperAssessmentAccess(prisma as any, contentCatalog),
            new PrivatePaperAssessmentUpload(),
            questionSupply,
            paperQuestionSelection,
            questionSelectionGrader,
          ),
          new SpacedRetestQuestionHandler(
            evidence,
            createPrismaSpacedRetestQuestionSource(prisma),
          ),
          learningRound,
          new PrismaLearningRoundStreamJournal(prisma as any),
          new ReinforcementCycleHandler(questionSupply, questionSelectionGrader, evidence, intervention,
            new PrismaReinforcementCycleRecoverySource(prisma as any, evidence, questionSelectionSnapshots)),
          new TutorConversationHandler(prisma as any, streamParticipant, undefined, new PrismaTutorConversationKnowledgeBaseAccess(prisma as any), new PrismaLearningProjects(prisma, contentCatalog), contentCatalog),
          new GoalTopicMatcher(lessonSource, goalCatalog),
          new LlmTeacherTaskGrader(prisma, llm, chatCompletion, teachbackGatewayRouting),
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
        QUESTION_SELECTION_SNAPSHOT_READER,
        PAPER_INTAKE_ASSET_OWNER,
        CONTENT_CATALOG,
        LEARNING_ROUND_STREAM_PARTICIPANT,
        LEARNER_COURSE_GOAL_SOURCE,
        TEACHING_LEARNING_ROUND_GOAL_CATALOG,
      ],
    },
  ],
  exports: [LEARNING_UNIT, LEARNING_PROJECTS, LearningCoreNestModule],
})
export class LearningRuntimeNestModule {}
