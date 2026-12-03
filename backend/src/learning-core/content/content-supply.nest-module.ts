import { Module } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { RagModule } from '../../rag/rag.module'
import { EmbeddingService } from '../../rag/embedding.service'
import { RetrievalService } from '../../rag/retrieval.service'
import { SourceCitationService } from '../../rag/source-citation.service'
import { PrismaContentAccessAdapter } from './adapters/prisma-content-access'
import { PrismaContentCatalog } from './adapters/prisma-content-catalog'
import { PrismaLearnerMaterialReadiness } from '../../rag/learner-material-readiness'
import { PrismaTeacherAssignableContentSource } from './adapters/prisma-teacher-assignable-content-source'
import { PrismaTeacherTaskScopeResolver } from './adapters/prisma-teacher-task-scope-resolver'
import { TeacherAssignableCursorCodec } from './implementation/teacher-assignable-cursor'
import { PrismaContentSupplyAdapter } from './adapters/prisma-content-supply'
import { PrismaQuestionReviewOwner, PrismaQuestionSelectionGrader, PrismaQuestionSupply } from './adapters/prisma-question-supply'
import { PrismaQuestionAuthoringScopeGuard } from './adapters/prisma-question-authoring-scope-guard'
import { PrismaQuestionAuthoringDraftStore } from './adapters/prisma-question-authoring-draft-store'
import { PrismaVersionedLessonEvidenceReader } from './adapters/prisma-versioned-lesson-evidence-reader'
import { PrismaGroundedQuestionDraftStore } from './adapters/prisma-grounded-question-draft-store'
import { ChatTextbookQuestionGenerator } from './adapters/chat-textbook-question-generator'
import { QUESTION_SELECTION_GRADER } from './implementation/question-selection-grader'
import { QUESTION_SELECTION_SNAPSHOT_READER } from './implementation/question-selection-snapshot-reader'
import { PrismaQuestionSelectionSnapshotReader } from './adapters/prisma-question-selection-snapshot-reader'
import { QUESTION_REVIEW_OWNER } from './implementation/question-review-owner'
import { QUESTION_AUTHORING_OWNER, QuestionAuthoringOwner } from './implementation/question-authoring-owner'
import { PAPER_QUESTION_SELECTION_OWNER } from './implementation/paper-question-selection-owner'
import { LEARNING_ROUND_QUESTION_SELECTION_OWNER } from './implementation/learning-round-question-selection-owner'
import { LEARNING_ASSESSMENT_QUESTION_SELECTION_OWNER } from './implementation/learning-assessment-question-selection-owner'
import { REVIEWED_WHOLE_PAPER_QUESTION_SNAPSHOT_OWNER } from './implementation/reviewed-whole-paper-question-snapshot-owner'
import { CONTENT_ACCESS, type ContentAccess } from './implementation/content-access'
import {
  LEARNING_ROUND_CONTENT,
  PrismaLearningRoundContentSupply,
} from './implementation/learning-round-content'
import { CONTENT_CATALOG, CONTENT_SUPPLY, QUESTION_SUPPLY } from './public/v1'
import { LearningAccessNestModule } from '../access/learning-access.nest-module'
import { LEARNING_ACCESS, type LearningAccess } from '../access/public/v1'
import { CHAT_COMPLETION_PORT, type ChatCompletionPort } from '../ports/chat-completion.port'
import { LESSON_GROUNDED_QUESTION_SUPPLY, LessonGroundedQuestionSupply } from './implementation/lesson-grounded-question-supply'

@Module({
  imports: [RagModule, LearningAccessNestModule],
  providers: [
    {
      provide: CONTENT_ACCESS,
      useFactory: (prisma: PrismaClient) => new PrismaContentAccessAdapter(prisma as any),
      inject: ['PRISMA'],
    },
    {
      provide: CONTENT_SUPPLY,
      useFactory: (
        prisma: PrismaClient,
        access: ContentAccess,
        embedder: EmbeddingService,
        retrieval: RetrievalService,
        citations: SourceCitationService,
      ) => new PrismaContentSupplyAdapter({
        store: prisma as any,
        canRead: (requesterRef, contentId) => access.canAccess({
          actorRef: requesterRef,
          action: 'content.read',
          targetRef: `knowledge-base:${contentId}`,
        }),
        isReady: (contentIds, snapshot) => embedder.areKnowledgeBasesReady(contentIds, snapshot),
        retrieval,
        citations,
      }),
      inject: ['PRISMA', CONTENT_ACCESS, EmbeddingService, RetrievalService, SourceCitationService],
    },
    {
      provide: CONTENT_CATALOG,
      useFactory: (prisma: PrismaClient, access: ContentAccess, learningAccess: LearningAccess, embedder: EmbeddingService) => new PrismaContentCatalog(
        prisma as any,
        access,
        learningAccess,
        new PrismaTeacherAssignableContentSource(prisma as any),
        new TeacherAssignableCursorCodec(process.env.TEACHER_ASSIGNABLE_CONTENT_CURSOR_SECRET),
        { mode: process.env.TEACHER_ASSIGNABLE_CONTENT_MODE, shadowAllowlist: process.env.TEACHER_ASSIGNABLE_CONTENT_SHADOW_ALLOWLIST },
        new PrismaTeacherTaskScopeResolver(prisma),
        undefined,
        new PrismaLearnerMaterialReadiness(prisma, embedder),
      ),
      inject: ['PRISMA', CONTENT_ACCESS, LEARNING_ACCESS, EmbeddingService],
    },
    { provide: QUESTION_SUPPLY, useFactory: (prisma: PrismaClient) => new PrismaQuestionSupply(prisma as any), inject: ['PRISMA'] },
    { provide: PAPER_QUESTION_SELECTION_OWNER, useFactory: (prisma: PrismaClient) => new PrismaQuestionSupply(prisma as any), inject: ['PRISMA'] },
    { provide: LEARNING_ROUND_QUESTION_SELECTION_OWNER, useFactory: (prisma: PrismaClient) => new PrismaQuestionSupply(prisma as any), inject: ['PRISMA'] },
    { provide: LEARNING_ASSESSMENT_QUESTION_SELECTION_OWNER, useFactory: (prisma: PrismaClient) => new PrismaQuestionSupply(prisma as any), inject: ['PRISMA'] },
    { provide: REVIEWED_WHOLE_PAPER_QUESTION_SNAPSHOT_OWNER, useFactory: (prisma: PrismaClient) => new PrismaQuestionSupply(prisma as any), inject: ['PRISMA'] },
    { provide: QUESTION_SELECTION_GRADER, useFactory: (prisma: PrismaClient) => new PrismaQuestionSelectionGrader(prisma as any), inject: ['PRISMA'] },
    { provide: QUESTION_SELECTION_SNAPSHOT_READER, useFactory: (prisma: PrismaClient) => new PrismaQuestionSelectionSnapshotReader(prisma as any), inject: ['PRISMA'] },
    { provide: QUESTION_REVIEW_OWNER, useFactory: (prisma: PrismaClient) => new PrismaQuestionReviewOwner(new PrismaQuestionSupply(prisma as any)), inject: ['PRISMA'] },
    { provide: 'QUESTION_AUTHORING_SCOPE_GUARD', useFactory: (prisma: PrismaClient) => new PrismaQuestionAuthoringScopeGuard(prisma as any), inject: ['PRISMA'] },
    {
      provide: QUESTION_AUTHORING_OWNER,
      useFactory: (prisma: PrismaClient, scopes: PrismaQuestionAuthoringScopeGuard) => new QuestionAuthoringOwner(
        new PrismaQuestionReviewOwner(new PrismaQuestionSupply(prisma as any)),
        scopes,
        new PrismaQuestionAuthoringDraftStore(prisma as any, scopes),
      ),
      inject: ['PRISMA', 'QUESTION_AUTHORING_SCOPE_GUARD'],
    },
    {
      provide: LEARNING_ROUND_CONTENT,
      useFactory: (prisma: PrismaClient, access: ContentAccess) => new PrismaLearningRoundContentSupply(prisma as any, access),
      inject: ['PRISMA', CONTENT_ACCESS],
    },
    {
      provide: LESSON_GROUNDED_QUESTION_SUPPLY,
      useFactory: (prisma: PrismaClient, chat: ChatCompletionPort) => new LessonGroundedQuestionSupply(
        new PrismaVersionedLessonEvidenceReader(prisma as any),
        new ChatTextbookQuestionGenerator(chat, process.env.LESSON_GROUNDED_QUESTION_MODEL_ALIAS),
        new PrismaGroundedQuestionDraftStore(prisma as any),
      ),
      inject: ['PRISMA', CHAT_COMPLETION_PORT],
    },
  ],
  // Nest-private teacher adapter dependency; it is deliberately absent from content/public/v1.
  exports: [CONTENT_CATALOG, CONTENT_SUPPLY, QUESTION_SUPPLY, PAPER_QUESTION_SELECTION_OWNER, LEARNING_ROUND_QUESTION_SELECTION_OWNER, LEARNING_ASSESSMENT_QUESTION_SELECTION_OWNER, REVIEWED_WHOLE_PAPER_QUESTION_SNAPSHOT_OWNER, QUESTION_SELECTION_GRADER, QUESTION_SELECTION_SNAPSHOT_READER, QUESTION_REVIEW_OWNER, QUESTION_AUTHORING_OWNER, LEARNING_ROUND_CONTENT, LESSON_GROUNDED_QUESTION_SUPPLY],
})
export class ContentSupplyNestModule {}
