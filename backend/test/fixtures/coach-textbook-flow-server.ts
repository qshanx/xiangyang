import 'reflect-metadata'
import { Global, Module, ValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { PrismaClient } from '@prisma/client'
import { join, resolve } from 'node:path'
import { mkdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import express = require('express')
import { AppController } from '../../src/app.controller'
import { ProductAnalyticsModule } from '../../src/product-analytics/product-analytics.module'
import { StudentSelfAccountController } from '../../src/student/student-self-account.controller'
import { StudentVoiceInputController } from '../../src/student/student-voice-input.controller'
import { StudentVoiceInputService } from '../../src/student/student-voice-input.service'
import type { ChatCompletionPort } from '../../src/learning-core/ports/chat-completion.port'
import { AiRouterService } from '../../src/ai/ai-router.service'
import { CommonModule } from '../../src/common/common.module'
import { IdentitySelfAccountService } from '../../src/identity-self-account/identity-self-account.service'
import { IDENTITY_SELF_ACCOUNT } from '../../src/identity-self-account/identity-self-account'
import { LEGACY_STUDENT_PROFILE_COMPATIBILITY } from '../../src/identity-self-account/legacy-student-profile-compatibility'
import { DocumentParserService } from '../../src/document-parser/document-parser.service'
import { DocumentImportService } from '../../src/knowledge-admin/document-import.service'
import { DocumentVersionArtifactCompiler } from '../../src/knowledge-admin/document-version-artifact-compiler'
import { DocumentVersionQualityReviewService } from '../../src/knowledge-admin/document-version-quality-review.service'
import { DocumentVersionReaderService } from '../../src/knowledge-admin/document-version-reader.service'
import { DocumentVersionWriteCutover } from '../../src/knowledge-admin/document-version-write-cutover.service'
import { DocumentVersioningService } from '../../src/knowledge-admin/document-versioning.service'
import { KnowledgeAdminController } from '../../src/knowledge-admin/knowledge-admin.controller'
import { KnowledgeAdminService } from '../../src/knowledge-admin/knowledge-admin.service'
import { CurriculumSourceBundleService } from '../../src/knowledge-admin/curriculum-source-bundle.service'
import { TextbooksModule } from '../../src/textbooks/textbooks.module'
import { SubjectsModule } from '../../src/subjects/subjects.module'
import { GradesModule } from '../../src/grades/grades.module'
import { PromptAdminController } from '../../src/prompt-admin/prompt-admin.controller'
import { PromptAdminService } from '../../src/prompt-admin/prompt-admin.service'
import { KnowledgeDocumentProcessingService } from '../../src/knowledge-admin/knowledge-document-processing.service'
import { LocalDocumentVersionSourceStorage } from '../../src/knowledge-admin/local-document-version-source-storage'
import { PrismaTutorAnswerIdentityOwner } from '../../src/learning-core/adapters/prisma-tutor-answer-identity-owner'
import { PrismaTutorConversationKnowledgeBaseAccess } from '../../src/learning-core/adapters/prisma/prisma-tutor-conversation-knowledge-base-access'
import { ChatGatewayRouting } from '../../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { LegacyTutorLearningUnit } from '../../src/learning-core/adapters/legacy/legacy-tutor-learning-unit'
import { PrismaContentAccessAdapter } from '../../src/learning-core/content/adapters/prisma-content-access'
import { PrismaContentCatalog } from '../../src/learning-core/content/adapters/prisma-content-catalog'
import { PrismaLearningEvidenceAdapter } from '../../src/learning-core/evidence/adapters/prisma-learning-evidence'
import { PrismaLearningProjects } from '../../src/learning-core/implementation/learning-projects'
import { RoutedLearningUnit } from '../../src/learning-core/implementation/routed-learning-unit'
import { TutorAnswerIdentityOwner } from '../../src/learning-core/implementation/tutor-answer-identity-owner'
import { TutorAnswerIdentityTransactionParticipant } from '../../src/learning-core/implementation/tutor-answer-identity-transaction-participant'
import { TutorConversationHandler } from '../../src/learning-core/implementation/tutor-conversation-handler'
import { CONTENT_CATALOG, INTERVENTION, LEARNING_PROJECTS, LEARNING_PROJECTION, LEARNING_UNIT, TUTOR_QUALITY_FEEDBACK } from '../../src/learning-core/public/v1'
import { TutorQualityFeedbackHandler } from '../../src/learning-core/tutor-quality/implementation/tutor-quality-feedback-handler'
import { PrismaTutorQualityFeedbackStore } from '../../src/learning-core/tutor-quality/adapters/prisma-tutor-quality-feedback-store'
import { OutlineService } from '../../src/outline/outline.service'
import { EmbeddingService } from '../../src/rag/embedding.service'
import { PrismaLearnerMaterialReadiness } from '../../src/rag/learner-material-readiness'
import { RetrievalService } from '../../src/rag/retrieval.service'
import { SourceCitationService } from '../../src/rag/source-citation.service'
import { SourceFileTicketService } from '../../src/student/source-file-ticket.service'
import { StudentCoachImageController } from '../../src/student/student-coach-image.controller'
import { StudentCoachImageService } from '../../src/student/student-coach-image.service'
import { StudentService } from '../../src/student/student.service'
import { StudentController } from '../../src/student/student.controller'
import { StudentChatSessionService } from '../../src/student/student-chat-session.service'
import { StudentLearningMaterialCatalogController } from '../../src/student/student-learning-material-catalog.controller'
import { StudentLearningProjectsController } from '../../src/student/student-learning-projects.controller'
import { StudentWrongQuestionAiAnalysisService } from '../../src/student/student-wrong-question-ai-analysis.service'
import { StudentReadAloudService } from '../../src/student/student-read-aloud.service'

// The Nest JWT strategy is loaded once per test process, including a second model session.
const fixtureSecret = randomUUID()
export async function startTextbookBrowserFixture(db: PrismaClient, root: string, model: object, vector: (text: string) => number[], citationReader = db,
    agent?: { routing: ChatGatewayRouting; port: ChatCompletionPort }) {
  const [incomingRoot, stagingRoot, sourceRoot] = ['incoming', 'staging', 'sources'].map(name => join(root, name))
  process.env.LEARNING_ASSET_STORAGE_ROOT = join(root, 'private-files')
  await Promise.all([incomingRoot, stagingRoot, sourceRoot, process.env.LEARNING_ASSET_STORAGE_ROOT].map(path => mkdir(path, { recursive: true })))
  process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT = incomingRoot
  process.env.DOCUMENT_VERSION_QUALITY_MODEL_ALIAS = 'synthetic-review'
  process.env.JWT_SECRET = fixtureSecret
  process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET = randomUUID()
  const { AuthModule } = await import('../../src/auth/auth.module')
  const storage = new LocalDocumentVersionSourceStorage({ incomingRoot, stagingRoot, sourceRoot })
  const embedder = new EmbeddingService(db, undefined, { provider: 'gateway', model: 'synthetic-flow', dimension: 16 }, {
    embed: async request => request.texts.map(vector),
  })
  const versioning = new DocumentVersioningService(db, storage)
  const parser = new DocumentParserService(db, {} as any, {} as any, {} as any)
  const quality = new DocumentVersionQualityReviewService(db, { complete: async () => ({
    content: JSON.stringify({ approved: true, lowConfidence: false, reasons: [] }),
  }) } as any)
  const importer = new DocumentImportService(db, parser, {} as any, versioning, new DocumentVersionArtifactCompiler({} as any), embedder, quality)
  const cutover = new DocumentVersionWriteCutover(db, storage, importer, versioning)
  const processing = new KnowledgeDocumentProcessingService(db, importer, embedder, cutover)
  const reader = new DocumentVersionReaderService(db, {} as any)
  const admin = new KnowledgeAdminService(db, parser, {} as any, embedder, new OutlineService(db), importer, reader, cutover, storage, processing)
  const instructions = new PromptAdminService(db, agent?.port ?? {} as ChatCompletionPort)
  const sessions = new StudentChatSessionService(db, {} as any, undefined, instructions)
  const retrieval = new RetrievalService(db, embedder, new OutlineService(db))
  const catalog = new PrismaContentCatalog(db as any, new PrismaContentAccessAdapter(db as any), undefined, undefined, undefined,
    undefined, undefined, undefined, new PrismaLearnerMaterialReadiness(db, embedder))
  const service = new StudentService(db, retrieval, model as any, embedder, new AiRouterService(model as any), new SourceCitationService(citationReader),
    agent?.routing ?? ChatGatewayRouting.disabled(), undefined, sessions, undefined, new TutorAnswerIdentityTransactionParticipant(), storage,
    undefined, agent?.port, undefined, catalog)
  const projects = new PrismaLearningProjects(db, {} as any)
  const conversations = new TutorConversationHandler(db as any, undefined, 'test-only-textbook-cursor-with-sufficient-length',
    new PrismaTutorConversationKnowledgeBaseAccess(db as any), projects, catalog)
  const evidence = new PrismaLearningEvidenceAdapter(db as any)
  const legacy = new LegacyTutorLearningUnit(service, {} as any, evidence, tx => evidence.inTransaction(tx))
  const unit = new RoutedLearningUnit(legacy, {} as any, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined, conversations)
  const feedback = new TutorQualityFeedbackHandler(new PrismaTutorQualityFeedbackStore(db as any), new TutorAnswerIdentityOwner(new PrismaTutorAnswerIdentityOwner(db as any)))
  const jwt = new JwtService({ secret: process.env.JWT_SECRET })
  const account = new IdentitySelfAccountService(db)
  @Global()
  @Module({ providers: [{ provide: 'PRISMA', useValue: db }], exports: ['PRISMA'] })
  class FixtureDatabase {}
  @Module({ imports: [FixtureDatabase, AuthModule, CommonModule, ProductAnalyticsModule, TextbooksModule, GradesModule, SubjectsModule],
    controllers: [AppController, PromptAdminController, StudentSelfAccountController, StudentVoiceInputController, StudentCoachImageController, KnowledgeAdminController, StudentController, StudentLearningMaterialCatalogController, StudentLearningProjectsController],
    providers: [
      { provide: KnowledgeDocumentProcessingService, useValue: processing }, { provide: DocumentVersionReaderService, useValue: reader },
      { provide: KnowledgeAdminService, useValue: admin },
      { provide: PromptAdminService, useValue: instructions },
      { provide: CurriculumSourceBundleService, useValue: new CurriculumSourceBundleService(db, admin, importer) },
      { provide: StudentReadAloudService, useValue: new StudentReadAloudService(db, {} as any) },
      { provide: StudentCoachImageService, useValue: { availability: () => ({ enabled: false }) } },
      { provide: StudentVoiceInputService, useValue: new StudentVoiceInputService(db, {} as any) },
      { provide: StudentService, useValue: service }, { provide: StudentChatSessionService, useValue: sessions },
      { provide: SourceFileTicketService, useValue: new SourceFileTicketService(jwt) },
      { provide: LEARNING_PROJECTS, useValue: projects }, { provide: LEARNING_UNIT, useValue: unit },
      { provide: CONTENT_CATALOG, useValue: catalog }, { provide: TUTOR_QUALITY_FEEDBACK, useValue: feedback },
      { provide: IDENTITY_SELF_ACCOUNT, useValue: account }, { provide: LEGACY_STUDENT_PROFILE_COMPATIBILITY, useValue: account },
      ...[INTERVENTION, LEARNING_PROJECTION, AiRouterService, StudentWrongQuestionAiAnalysisService]
        .map(provide => ({ provide, useValue: Object.freeze({}) })),
    ] })
  class TextbookFlowModule {}
  const app = await NestFactory.create(TextbookFlowModule, { logger: ['error'], abortOnError: false })
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: true } }))
  // Scope main.ts's BigInt serialization to this fixture instead of mutating global prototypes.
  app.getHttpAdapter().getInstance().set('json replacer', (_key: string, value: unknown) => typeof value === 'bigint' ? Number(value) : value)
  app.setGlobalPrefix('api')
  const wireFailures: string[] = []
  const doneStreams: { text: string; pdfReadPage?: number; timing: [string, number][] }[] = []
  app.use((request: any, response: any, next: () => void) => {
    if (request.path.endsWith('/messages/stream')) {
      const write = response.write.bind(response)
      let text = ''
      response.write = (chunk: unknown, ...args: unknown[]) => {
        if (typeof chunk === 'string' && chunk.includes('event: error')) wireFailures.push(chunk)
        if (typeof chunk === 'string' && chunk.startsWith('data: ')) text += JSON.parse(chunk.slice(6)).t ?? ''
        // The client stops reading after done and may abort the connection before
        // Chrome archives the body. Observe the actual outgoing event on the
        // existing test wire tap, without cloning or replaying the browser request.
        if (typeof chunk === 'string' && chunk.startsWith('event: done\ndata: ')) {
          const { timing, pdfReadPage } = JSON.parse(chunk.split('\n')[1].slice(6))
          doneStreams.push({ text, pdfReadPage, timing: timing ?? [] })
        }
        return write(chunk, ...args)
      }
    }
    next()
  })
  const frontend = process.env.CORE_CI_FRONTEND_DIST || resolve(__dirname, '../../../frontend/dist')
  app.use(express.static(frontend))
  app.use((req: any, res: any, next: () => void) => {
    if (req.method === 'GET' && !req.path.startsWith('/api/')) res.sendFile(join(frontend, 'index.html'))
    else next()
  })
  await app.listen(0, '127.0.0.1')
  const token = (user: { id: number; username: string; tokenVersion: number }, role: string) => jwt.sign({
    sub: user.id, username: user.username, tver: user.tokenVersion, type: 'access', activeRole: role,
  }, { expiresIn: agent ? '45m' : '10m' })
  return { app, token, wireFailures, doneStreams }
}
