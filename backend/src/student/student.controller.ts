import { Controller, Optional, Get, Post, Put, Patch, Delete, Param, Body, ParseIntPipe, Req, Query, Res, UseInterceptors, UploadedFile, BadRequestException, ConflictException, GoneException, Header, Headers, HttpException, Inject, Logger, ServiceUnavailableException } from '@nestjs/common'
import { createHash, randomUUID } from 'crypto'
import { Public } from '../auth/decorators/public.decorator'
import { Response } from 'express'
import { FileInterceptor } from '@nestjs/platform-express'
import { diskStorage } from 'multer'
import { chatAttachmentStorage, isChatImageMimeType, readPrivateChatImage, savePrivateChatImage } from './chat-attachment-upload'
import { extname, join } from 'path'
import { existsSync, mkdirSync } from 'fs'
import { StudentService } from './student.service'
import { OcrService } from '../ocr/ocr.service'
import { coachAgentText, supportsCoachAgentUi } from './coach-agent-state'
import { coachComponentAccess, coachComponentRequest } from './coach-component-request'
import { coachLatencyTrace } from './ai-coach-client-latency'
import { StudentChatSessionService } from './student-chat-session.service'
import { StudentReadAloudService } from './student-read-aloud.service'
import { SpeechSynthesisError } from '../learning-core/ports/speech-synthesis.port'
import { StudentWrongQuestionAiAnalysisService } from './student-wrong-question-ai-analysis.service'
import { AiRouterService } from '../ai/ai-router.service'
import { CreateChatSessionDto, UpdateChatSessionDto, SendMessageDto, SetSessionModelDto } from './dto/chat-session.dto'
import { SourceFileTicketService } from './source-file-ticket.service'
import { assertSourceFileIntegrity, SourceFileIntegrityError } from './source-file-integrity'
import { bookKey, finishPdfUpload, maxCoachPdfBytes, pdfDisplayPage, pdfQuoteBox } from './coach-pdf'
import { pdfScanStatus } from './coach-pdf-index'
import { renderPdfPagePng } from '../common/render-pdf-page'
import { CONTENT_CATALOG, INTERVENTION, LEARNING_PROJECTION, LEARNING_UNIT, TUTOR_QUALITY_FEEDBACK } from '../learning-core/public/v1'
import type {
  AskLearningCommand,
  CoachLearningCommand,
  CoachActionProposal,
  CompleteTaskCommand,
  ExplainReasoningCommand,
  Intervention,
  ContentCatalog,
  LearningAttachment,
  LearningOutcome,
  LearningProjection,
  LearningSourceCitation,
  LearningUnit,
  SubmitMicroAssessmentCommand,
  SubmitCorrectionCommand,
  SubmitVariantPracticeCommand,
  SubmitSpacedRetestCommand,
  SpacedRetestQuestionsQuery,
  SubmitReinforcementPracticeCommand,
  ReinforcementPracticeQuestionsQuery,
  TutorConversationRenameOutcome,
  TutorConversationCreateOutcome,
  TutorConversationMessagesProjection,
  TutorConversationsProjection,
  TutorQualityFeedback,
  TutorQualityCategory,
  TutorQualityRating,
} from '../learning-core/public/v1'
import { readLegacyV1Response } from '../learning-core/adapters/http/v1-legacy-response'
import { learningCoreCommandHttpContext, learningCoreHttpContext, requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { LearningCoreError } from '../learning-core/public/v1/errors'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { IDENTITY_SELF_ACCOUNT, type IdentitySelfAccount, type StudentSelfAccountActor } from '../identity-self-account/identity-self-account'
import { LEGACY_STUDENT_PROFILE_COMPATIBILITY, type LegacyStudentProfileCompatibility } from '../identity-self-account/legacy-student-profile-compatibility'
import { SelfAccountError } from '../identity-self-account/identity-self-account.service'

// 确保上传目录存在
const chatUploadDir = join(__dirname, '../../uploads/chat')
const sseProxyFlushPadding = `:${' '.repeat(8192)}\n\n`
if (!existsSync(chatUploadDir)) mkdirSync(chatUploadDir, { recursive: true })

const chatFileFilter = (_req: any, file: Express.Multer.File, cb: (error: Error | null, accept: boolean) => void) => {
  const allowedDocuments = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv']
  if (isChatImageMimeType(file.mimetype) || allowedDocuments.includes(file.mimetype)) {
    cb(null, true)
  } else {
    cb(new BadRequestException(`不支持的文件类型: ${file.mimetype}`), false)
  }
}

const chatStorage = chatAttachmentStorage(diskStorage({
  destination: chatUploadDir,
  filename: (_req, file, cb) => {
    const name = Date.now() + '-' + Math.round(Math.random() * 1E9) + extname(file.originalname)
    cb(null, name)
  },
}))

function readAloudHttpFailure(error: SpeechSynthesisError) {
  if (error.code === 'upstream_timeout') {
    return { status: 504, body: { code: 'read_aloud_timeout', message: '英文朗读生成超时，请重试', retryable: true } }
  }
  if (error.code === 'upstream_rate_limited') {
    return {
      status: 429,
      retryAfterSeconds: error.retryAfterSeconds,
      body: {
        code: 'read_aloud_rate_limited',
        message: error.retryAfterSeconds ? `朗读请求较多，请 ${error.retryAfterSeconds} 秒后重试` : '朗读请求较多，请稍后重试',
        retryable: true,
        ...(error.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
      },
    }
  }
  if (error.code === 'speech_not_configured') {
    return { status: 503, body: { code: 'read_aloud_not_configured', message: '英文朗读服务正在维护，请稍后再试', retryable: false } }
  }
  if (error.code === 'unsupported_audio_format') {
    return { status: 503, body: { code: 'read_aloud_unsupported_format', message: '当前音频格式暂不支持播放', retryable: false } }
  }
  return { status: 503, body: { code: 'read_aloud_unavailable', message: '英文朗读暂时不可用，请稍后重试', retryable: true } }
}

@ActiveRole('student')
@Controller('student')
export class StudentController {
  private readonly logger = new Logger(StudentController.name)
  constructor(
    private readonly service: StudentService,
    private readonly wrongQuestionAiAnalysis: StudentWrongQuestionAiAnalysisService,
    private readonly aiRouter: AiRouterService,
    private readonly sourceTickets: SourceFileTicketService,
    @Inject(LEARNING_UNIT) private readonly learningUnit: LearningUnit,
    @Inject(INTERVENTION) private readonly intervention: Intervention,
    @Inject(CONTENT_CATALOG) private readonly contentCatalog?: ContentCatalog,
    private readonly chatSessions?: StudentChatSessionService,
    @Inject(LEARNING_PROJECTION) private readonly learningProjection?: LearningProjection,
    @Inject(IDENTITY_SELF_ACCOUNT) private readonly accounts?: IdentitySelfAccount,
    @Inject(LEGACY_STUDENT_PROFILE_COMPATIBILITY) private readonly legacyProfiles?: LegacyStudentProfileCompatibility,
    @Inject(TUTOR_QUALITY_FEEDBACK) private readonly tutorQualityFeedback?: TutorQualityFeedback,
    private readonly readAloudService?: StudentReadAloudService,
    @Optional() private readonly pageLayout?: OcrService,
  ) {}

  @Get('coach-components')
  @Header('Cache-Control', 'private, no-store')
  coachComponents(@Req() req: { user: { id: number } }) {
    return coachComponentAccess(req.user.id)
  }

  @Get('available-ai-models')
  async getAvailableModels(@Req() req: any) {
    try {
      const projection = await this.learningUnit.read({
        view: 'tutor_conversation_models',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: learningCoreHttpContext(req),
      })
      return projection.models.map(model => ({
        id: Number(model.modelRef.slice('model:'.length)),
        displayName: model.displayName,
        usageTag: model.usageTag,
        label: model.label,
      }))
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('chat-sessions')
  async getSessions(@Req() req: any, @Query('subject') subject?: string) {
    try {
      const projection = await this.learningUnit.read({
        view: 'tutor_conversations',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: learningCoreHttpContext(req),
        ...(subject !== undefined ? { subject } : {}),
      })
      return projection.conversations.map(conversation => this.toLegacyListedSession(req.user.id, conversation))
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('chat-sessions')
  async createSession(@Body() dto: CreateChatSessionDto, @Req() req: any) {
    try {
      const outcome = await this.learningUnit.execute({
        type: 'create_tutor_conversation',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: requiredLearningCoreCommandHttpContext(req),
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        subject: dto.subject,
        grade: dto.grade,
        ...(dto.initialTextbookQuestion !== undefined ? { initialTextbookQuestion: dto.initialTextbookQuestion } : {}),
        ...(dto.learningProjectId !== undefined ? { learningProjectId: dto.learningProjectId, learningProjectVersion: dto.learningProjectVersion } : {}),
        ...(dto.learningRequirements !== undefined ? { learningRequirements: dto.learningRequirements?.trim() || null } : {}),
        ...(dto.kbIds ? { knowledgeBaseRefs: dto.kbIds.filter(id => id > 0).map(id => `knowledge-base:${id}`) } : {}),
        ...(dto.modelId && dto.modelId > 0 ? { modelRef: `model:${dto.modelId}` } : {}),
      })
      return this.toLegacyCreatedSession(req.user.id, outcome)
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private toLegacyCreatedSession(userId: number, outcome: TutorConversationCreateOutcome) {
    return {
      ...this.toLegacyRenamedSession(Number(outcome.conversationRef.slice('student-v1:'.length)), userId, outcome),
      selectedModel: outcome.selectedModel,
    }
  }

  @Patch('chat-sessions/:id')
  async updateSession(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateChatSessionDto, @Req() req: any) {
    try {
      if (dto.kbIds !== undefined || dto.learningRequirements !== undefined || dto.title === undefined) {
        const outcome = await this.learningUnit.execute({
          type: 'update_tutor_conversation_context',
          actor: { actorId: `student:${req.user.id}`, role: 'student' },
          context: learningCoreCommandHttpContext(req),
          conversationRef: `student-v1:${id}`,
          ...(dto.title !== undefined ? { title: dto.title } : {}),
          ...(dto.kbIds !== undefined ? { knowledgeBaseRefs: dto.kbIds.filter(kbId => kbId > 0).map(kbId => `knowledge-base:${kbId}`) } : {}),
          ...(dto.learningRequirements !== undefined ? { learningRequirements: dto.learningRequirements?.trim() || null } : {}),
        })
        return this.toLegacyRenamedSession(id, req.user.id, outcome)
      }
      const outcome = await this.learningUnit.execute({
        type: 'rename_tutor_conversation',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: learningCoreCommandHttpContext(req),
        conversationRef: `student-v1:${id}`,
        title: dto.title,
      })
      return this.toLegacyRenamedSession(id, req.user.id, outcome)
    } catch (error) {
      if (error instanceof LearningCoreError
        && error.code === 'invalid_state'
        && error.details?.compatibilityCode === 'KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION') {
        throw new ConflictException({
          code: 'KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION',
          message: error.message,
        })
      }
      throwLearningCoreHttpException(error)
    }
  }

  private toLegacyRenamedSession(id: number, userId: number, outcome: TutorConversationRenameOutcome) {
    return {
      ...(outcome.learningProjectId !== undefined ? { learningProjectId: outcome.learningProjectId } : {}),
      ...(outcome.learningRequirements !== undefined ? { learningRequirements: outcome.learningRequirements ?? null } : {}),
      id,
      userId,
      projectId: outcome.projectId,
      title: outcome.title,
      subjectId: outcome.subjectId,
      subject: outcome.subject,
      grade: outcome.grade,
      selectedKbIds: outcome.selectedKbIds,
      selectedModelId: outcome.selectedModelId,
      totalMessages: outcome.totalMessages,
      totalTokens: outcome.totalTokens,
      status: outcome.status,
      startedAt: outcome.startedAt,
      endedAt: outcome.endedAt,
      createdAt: outcome.createdAt,
      updatedAt: outcome.updatedAt,
    }
  }

  private toLegacyListedSession(userId: number, outcome: TutorConversationsProjection['conversations'][number]) {
    return {
      ...(outcome.learningProjectId !== undefined ? { learningProjectId: outcome.learningProjectId } : {}),
      ...(outcome.learningRequirements !== undefined ? { learningRequirements: outcome.learningRequirements ?? null } : {}),
      id: Number(outcome.conversationRef.slice('student-v1:'.length)),
      userId,
      projectId: outcome.projectId,
      title: outcome.title,
      subjectId: outcome.subjectId,
      subject: outcome.subject,
      grade: outcome.grade,
      selectedKbIds: outcome.selectedKbIds,
      selectedModelId: outcome.selectedModelId,
      totalMessages: outcome.totalMessages,
      totalTokens: outcome.totalTokens,
      status: outcome.status,
      startedAt: outcome.startedAt,
      endedAt: outcome.endedAt,
      createdAt: outcome.createdAt,
      updatedAt: outcome.updatedAt,
      selectedModel: outcome.selectedModel,
      _count: { messages: outcome.messageCount },
    }
  }

  @Delete('chat-sessions/:id')
  async deleteSession(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    try {
      const outcome = await this.learningUnit.execute({
        type: 'close_tutor_conversation',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: learningCoreCommandHttpContext(req),
        conversationRef: `student-v1:${id}`,
      })
      return { message: outcome.message }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Delete('chat-sessions')
  async clearAllSessions(@Req() req: any) {
    try {
      const outcome = await this.learningUnit.execute({
        type: 'close_all_tutor_conversations',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: learningCoreCommandHttpContext(req),
      })
      return outcome.closedCount === 0
        ? { message: '当前没有对话记录', deletedCount: 0 }
        : { message: `已关闭所有AI会话，共关闭 ${outcome.closedCount} 条会话`, deletedCount: outcome.closedCount }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Put('chat-sessions/:id/model')
  async setSessionModel(@Param('id', ParseIntPipe) id: number, @Body() dto: SetSessionModelDto, @Req() req: any) {
    try {
      const outcome = await this.learningUnit.execute({
        type: 'set_tutor_conversation_model',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: learningCoreCommandHttpContext(req),
        conversationRef: `student-v1:${id}`,
        modelRef: `model:${dto.modelId}`,
      })
      return {
        id: Number(outcome.conversationRef.slice('student-v1:'.length)),
        selectedModelId: Number(outcome.modelRef.slice('model:'.length)),
      }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('chat-sessions/:id/messages')
  async getMessages(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Query() rawQuery: unknown) {
    try {
      const query = this.readMessageQuery(rawQuery)
      const agentUiVersion = (rawQuery as any)?.agentUiVersion === '2' ? 2 : (rawQuery as any)?.agentUiVersion === '1' ? 1 : undefined
      const base = {
        view: 'tutor_conversation_messages' as const,
        actor: { actorId: `student:${req.user.id}`, role: 'student' as const },
        context: learningCoreHttpContext(req),
        conversationRef: `student-v1:${id}`,
      }
      if (query.paginated) {
        const page = await this.learningUnit.read({ ...base, limit: query.limit, ...(query.direction ? { direction: query.direction } : {}), ...(query.cursor ? { cursor: query.cursor } : {}) })
        return { items: await this.overlayTutorFeedback(id, req.user.id, page.messages, agentUiVersion), nextCursor: page.nextCursor }
      }
      const messages: TutorConversationMessagesProjection['messages'] = []
      const seen = new Set<string>()
      let cursor: string | undefined
      do {
        const page = await this.learningUnit.read({ ...base, limit: 100, ...(cursor ? { cursor } : {}) })
        messages.push(...page.messages)
        if (!page.nextCursor) return this.overlayTutorFeedback(id, req.user.id, messages, agentUiVersion)
        if (seen.has(page.nextCursor)) throw new LearningCoreError('dependency_unavailable', '会话消息分页不可用')
        seen.add(page.nextCursor)
        cursor = page.nextCursor
      } while (true)
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('tutor-answers/feedback')
  @Header('Cache-Control', 'private, no-store')
  async submitTutorAnswerFeedback(@Body() body: unknown, @Req() req: any) {
    try {
      if (!this.tutorQualityFeedback) throw new Error('TutorQualityFeedback is unavailable')
      const feedback = this.readTutorAnswerFeedback(body)
      const outcome = await this.tutorQualityFeedback.submit({
        type: 'submit_tutor_quality_feedback',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: requiredLearningCoreCommandHttpContext(req),
        ...feedback,
      })
      return {
        feedbackRef: outcome.feedbackRef,
        answerRef: outcome.answerRef,
        rating: outcome.rating,
        category: outcome.category,
        detail: outcome.detail,
        correction: outcome.correction,
        reviewStatus: outcome.reviewStatus,
        revisionRef: outcome.revisionRef,
        stateVersion: outcome.stateVersion,
        updatedAt: outcome.updatedAt,
      }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private readTutorAnswerFeedback(body: unknown): {
    answerRef: string
    rating: TutorQualityRating
    category?: TutorQualityCategory
    detail?: string
    correction?: string
    expectedStateVersion?: number
  } {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('AI 回答反馈输入无效')
    const value = body as Record<string, unknown>
    const allowed = ['answerRef', 'rating', 'category', 'detail', 'correction', 'expectedStateVersion']
    if (Object.keys(value).some(key => !allowed.includes(key))
      || typeof value.answerRef !== 'string'
      || !/^tutor-answer:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.answerRef)
      || (value.rating !== 'HELPFUL' && value.rating !== 'NOT_HELPFUL')) {
      throw new BadRequestException('AI 回答反馈输入无效')
    }
    if (value.rating === 'HELPFUL' && (value.category !== undefined || value.detail !== undefined || value.correction !== undefined)) throw new BadRequestException('AI 回答反馈输入无效')
    if (value.rating === 'NOT_HELPFUL' && !['ANSWER_INCORRECT', 'CHAPTER_PAGE_WRONG', 'SOURCE_WRONG', 'INCOMPLETE', 'IRRELEVANT', 'OTHER'].includes(value.category as string)) {
      throw new BadRequestException('请选择不满意的原因')
    }
    if (value.expectedStateVersion !== undefined && (!Number.isSafeInteger(value.expectedStateVersion) || (value.expectedStateVersion as number) < 1)) throw new BadRequestException('AI 回答反馈输入无效')
    return {
      answerRef: value.answerRef,
      rating: value.rating,
      ...(value.rating === 'NOT_HELPFUL' ? { category: value.category as TutorQualityCategory } : {}),
      ...(typeof value.detail === 'string' ? { detail: value.detail } : {}),
      ...(typeof value.correction === 'string' ? { correction: value.correction } : {}),
      ...(Number.isSafeInteger(value.expectedStateVersion) && (value.expectedStateVersion as number) > 0 ? { expectedStateVersion: value.expectedStateVersion as number } : {}),
    }
  }

  private readMessageQuery(raw: unknown): { paginated: false } | { paginated: true; limit: number; cursor?: string; direction?: 'older' } {
    if (raw === undefined) return { paginated: false }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) this.invalidMessageQuery()
    const query = raw as Record<string, unknown>
    if (query.agentUiVersion !== undefined && query.agentUiVersion !== '1' && query.agentUiVersion !== '2') this.invalidMessageQuery()
    const keys = Object.keys(query).filter(key => key !== 'agentUiVersion')
    if (keys.length === 0) return { paginated: false }
    if (keys.some(key => key !== 'cursor' && key !== 'limit' && key !== 'direction')) this.invalidMessageQuery()
    if (query.cursor !== undefined && (typeof query.cursor !== 'string' || query.cursor.length < 1 || query.cursor.length > 4096)) this.invalidMessageQuery()
    if (query.direction !== undefined && query.direction !== 'older') this.invalidMessageQuery()
    const limit = query.limit === undefined ? 30 : this.readMessageLimit(query.limit)
    return { paginated: true, limit, ...(query.direction === 'older' ? { direction: 'older' as const } : {}), ...(typeof query.cursor === 'string' ? { cursor: query.cursor } : {}) }
  }

  private readMessageLimit(value: unknown): number {
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) this.invalidMessageQuery()
    const limit = Number(value)
    if (!Number.isSafeInteger(limit) || limit > 100) this.invalidMessageQuery()
    return limit
  }

  private invalidMessageQuery(): never {
    throw new LearningCoreError('invalid_command', '会话消息查询无效')
  }

  private toLegacyMessage(sessionId: number, message: TutorConversationMessagesProjection['messages'][number], agentUiVersion?: 1 | 2) {
    return {
      id: Number(message.messageRef.slice('student-v1-message:'.length)),
      sessionId,
      role: message.role,
      content: supportsCoachAgentUi(message.agentUi, agentUiVersion) || !message.agentUi ? message.content : coachAgentText(message.content, message.agentUi),
      ...(supportsCoachAgentUi(message.agentUi, agentUiVersion) && message.agentUi ? { agentUi: message.agentUi } : {}),
      ...(message.pdfReadPage ? { pdfReadPage: message.pdfReadPage } : {}),
      ...(message.agentRetry && (agentUiVersion === 2 || agentUiVersion === 1 && message.agentRetry.version === 1) ? { agentRetry: message.agentRetry } : {}),
      attachments: message.attachments,
      sources: message.sources,
      contentType: message.contentType,
      inputTokens: message.inputTokens,
      outputTokens: message.outputTokens,
      latencyMs: message.latencyMs,
      sequence: message.sequence,
      createdAt: message.createdAt,
      ...(message.answerRef ? { answerRef: message.answerRef } : {}),
    }
  }

  private async overlayTutorFeedback(sessionId: number, learnerId: number, messages: TutorConversationMessagesProjection['messages'], agentUiVersion?: 1 | 2) {
    const answerRefs = messages.flatMap(message => message.answerRef ? [message.answerRef] : [])
    let overlay: Map<string, any> | null = null
    try { overlay = this.tutorQualityFeedback ? await this.tutorQualityFeedback.history({ learnerRef: `student:${learnerId}`, answerRefs }) : null } catch { overlay = null }
    return messages.map(message => {
      const feedback = message.answerRef && overlay ? overlay.get(message.answerRef) : null
      return {
        ...this.toLegacyMessage(sessionId, message, agentUiVersion),
        feedback: feedback || null,
        ...(message.role === 'assistant' && (!message.answerRef || !overlay) ? { feedbackUnavailable: true } : {}),
      }
    })
  }

  @Get('chat-sessions/:id/read-aloud-blocks/:messageId')
  async getReadAloudBlocks(
    @Param('id', ParseIntPipe) id: number,
    @Param('messageId', ParseIntPipe) messageId: number,
    @Query('contentVersion') contentVersion: string | undefined,
    @Req() req: any,
  ) {
    if (!this.readAloudService) throw new Error('Read-aloud service is unavailable')
    return this.readAloudService.readableBlocks(req.user.id, id, 'chat-message:' + String(messageId), contentVersion)
  }

  @Post('chat-sessions/:id/read-aloud')
  async readAloud(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: any, @Res() res: Response) {
    if (!this.readAloudService) throw new Error('Read-aloud service is unavailable')
    return this.deliverReadAloud(req, res, options => this.readAloudService!.synthesize(req.user.id, id, body as any, options))
  }

  @Get('wrong-questions/:id/read-aloud-blocks')
  async getWrongQuestionReadAloudBlocks(@Param('id', ParseIntPipe) id: number, @Query('sourceRef') sourceRef: string, @Req() req: any) {
    if (!this.readAloudService) throw new Error('Read-aloud service is unavailable')
    return this.readAloudService.wrongQuestionBlocks(req.user.id, id, sourceRef)
  }

  @Post('wrong-questions/:id/read-aloud')
  async wrongQuestionReadAloud(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: any, @Res() res: Response) {
    if (!this.readAloudService) throw new Error('Read-aloud service is unavailable')
    return this.deliverReadAloud(req, res, options => this.readAloudService!.synthesizeWrongQuestion(req.user.id, id, body as any, options))
  }

  private async deliverReadAloud(req: any, res: Response, synthesize: (options: { signal: AbortSignal; requestId: string }) => Promise<{ audio: Uint8Array; contentType: string; etag: string }>) {
    const requestId = this.readAloudRequestId(req)
    const waiter = new AbortController()
    const onAborted = () => waiter.abort()
    const onClosed = () => { if (!res.writableEnded) waiter.abort() }
    req.once?.('aborted', onAborted)
    res.once?.('close', onClosed)
    res.setHeader('X-Request-ID', requestId)
    let audio
    try {
      audio = await synthesize({ signal: waiter.signal, requestId })
    } catch (error) {
      if (waiter.signal.aborted && error instanceof Error && error.name === 'AbortError') return
      if (error instanceof SpeechSynthesisError) {
        const failure = readAloudHttpFailure(error)
        if (failure.retryAfterSeconds) res.setHeader('Retry-After', String(failure.retryAfterSeconds))
        throw new HttpException(failure.body, failure.status)
      }
      throw error
    } finally {
      req.off?.('aborted', onAborted)
      res.off?.('close', onClosed)
    }
    res.setHeader('Content-Type', audio.contentType)
    res.setHeader('Content-Length', String(audio.audio.byteLength))
    res.setHeader('Cache-Control', 'private, max-age=300')
    res.setHeader('ETag', '"' + audio.etag + '"')
    res.end(Buffer.from(audio.audio))
  }

  @Post('chat-sessions/:id/messages')
  async sendMessage(@Param('id', ParseIntPipe) id: number, @Body() dto: SendMessageDto, @Req() req: any) {
    try {
      const command = this.buildLearningCommand(id, dto, req)
      const coaching = this.readCoaching(dto, true)
      const outcome = coaching
        ? await this.learningUnit.execute({ ...command, coaching })
        : await this.learningUnit.execute(command)
      if (this.isCoachActionProposal(outcome)) return outcome
      const legacyResponse = readLegacyV1Response(outcome)
      if (!legacyResponse) throw new Error('LearningUnit did not return V1 compatibility response')
      return {
        ...legacyResponse,
        ...this.toLegacyReplyIdentity(outcome),
        ...(outcome.coachAction ? { coachAction: outcome.coachAction } : {}),
        ...(outcome.goalSuggestion ? { goalSuggestion: outcome.goalSuggestion } : {}),
      }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private toLegacyReplyIdentity(outcome: LearningOutcome) {
    const message = outcome.messages?.tutor
    if (!message) return {}
    return {
      id: this.readNumericLearningRef(message.messageRef, 'student-v1-message'),
      createdAt: message.occurredAt,
    }
  }

  private buildLearningCommand(id: number, dto: SendMessageDto, req: any): AskLearningCommand {
    const requestId = this.readLearningHeader(req, 'x-request-id') || randomUUID()
    const contentScope = this.readContentScope(dto)
    return {
      type: 'ask',
      actor: { actorId: `student:${req.user.id}`, role: 'student' },
      context: {
        requestId,
        idempotencyKey: this.readLearningHeader(req, 'idempotency-key') || requestId,
        correlationId: this.readLearningHeader(req, 'x-correlation-id') || requestId,
        occurredAt: new Date().toISOString(),
      },
      conversationRef: `student-v1:${id}`,
      content: dto.content,
      ...coachComponentRequest(req.user.id, req.headers?.['x-coach-components'], req.headers?.['x-coach-figures']),
      ...(dto.agentUiVersion ? { agentUiVersion: dto.agentUiVersion } : {}),
      ...(dto.agentSubmission ? { agentSubmission: dto.agentSubmission } : {}),
      studentName: req.user.name,
      ...(dto.attachments
        ? {
            attachments: dto.attachments.map(attachment => ({
              ...attachment,
              type: attachment.type as LearningAttachment['type'],
            })),
          }
        : {}),
      ...(dto.kbIds ? { knowledgeBaseRefs: dto.kbIds.map(kbId => `knowledge-base:${kbId}`) } : {}),
      ...(contentScope ? { contentScope } : {}),
      ...(dto.taskId !== undefined ? { taskRef: `daily-task:${dto.taskId}` } : {}),
    }
  }

  private readCoaching(dto: SendMessageDto, allowCoaching: boolean): CoachLearningCommand['coaching'] | undefined {
    const supplied = dto.roundId !== undefined || dto.expectedRoundVersion !== undefined || dto.coachIntent !== undefined
    if (!supplied) return undefined
    if (!allowCoaching) throw new BadRequestException('学习教练轮次仅支持非流式问答')
    if (dto.roundId === undefined || dto.expectedRoundVersion === undefined || dto.coachIntent === undefined) {
      throw new BadRequestException('学习教练请求必须包含轮次、版本和动作')
    }
    return {
      roundRef: `learning-round:${dto.roundId}`,
      expectedRoundVersion: dto.expectedRoundVersion,
      intent: dto.coachIntent,
    }
  }

  private isCoachActionProposal(value: unknown): value is CoachActionProposal {
    return Boolean(value && typeof value === 'object'
      && (value as CoachActionProposal).contract === 'coach-action.v1')
  }

  private readContentScope(dto: SendMessageDto): AskLearningCommand['contentScope'] | undefined {
    if (dto.documentId === undefined) {
      if (dto.chapterId !== undefined || dto.sectionId !== undefined) {
        throw new BadRequestException('选择章节或小节时必须同时提供教材文档')
      }
      return undefined
    }
    return {
      documentRef: `document:${dto.documentId}`,
      ...(dto.chapterId !== undefined ? { chapterRef: `document-outline:${dto.chapterId}` } : {}),
      ...(dto.sectionId !== undefined ? { sectionRef: `document-section:${dto.sectionId}` } : {}),
    }
  }

  private readLearningHeader(req: any, name: string): string | undefined {
    const value = req?.headers?.[name]
    return Array.isArray(value) ? value[0] : value
  }

  private readAloudRequestId(req: any) {
    const value = this.readLearningHeader(req, 'x-request-id')
    return typeof value === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(value) ? value : randomUUID()
  }

  private writeStreamError(res: Response, error: unknown) {
    const responseBody = error instanceof HttpException ? error.getResponse() : undefined
    const details = responseBody && typeof responseBody === 'object'
      ? responseBody as { code?: unknown; errorCode?: unknown; message?: unknown }
      : undefined
    const errorCode = typeof details?.errorCode === 'string'
      ? details.errorCode
      : typeof details?.code === 'string'
        ? details.code
        : error instanceof HttpException
          ? `HTTP_${error.getStatus()}`
          : 'STREAM_REQUEST_FAILED'
    const message = typeof details?.message === 'string'
      ? details.message
      : typeof responseBody === 'string'
        ? responseBody
        : error instanceof Error
          ? error.message
          : '流式问答请求失败'
    this.writeStreamFailure(res, errorCode, message)
  }

  private writeStreamFailure(res: Response, errorCode: string, message: string, eventId?: number, reason?: 'upstream_timeout') {
    res.write(`${eventId === undefined ? '' : `id: ${eventId}\n`}event: error\ndata: ${JSON.stringify({ errorCode, message, ...(reason ? { reason } : {}) })}\n\n`)
    res.end()
  }

  private toLegacyStreamSource(source: LearningSourceCitation) {
    return {
      citationLabel: source.citationLabel,
      ...(source.knowledgeBaseRef
        ? { knowledgeBaseId: this.readNumericLearningRef(source.knowledgeBaseRef, 'knowledge-base') }
        : {}),
      ...(source.knowledgeBaseName ? { knowledgeBaseName: source.knowledgeBaseName } : {}),
      documentId: this.readNumericLearningRef(source.documentRef, 'document'),
      ...(source.chunkRef ? { chunkId: this.readNumericLearningRef(source.chunkRef, 'chunk') } : {}),
      ...(source.documentVersionId ? { documentVersionId: source.documentVersionId } : {}),
      ...(source.documentVersionRef ? { documentVersionRef: source.documentVersionRef } : {}),
      ...(source.documentName ? { documentName: source.documentName } : {}),
      ...(source.fileType ? { fileType: source.fileType } : {}),
      ...(source.fileHash ? { fileHash: source.fileHash } : {}),
      ...(source.chapter ? { chapter: source.chapter } : {}),
      ...(source.section ? { section: source.section } : {}),
      ...(source.sectionCode ? { sectionCode: source.sectionCode } : {}),
      ...(source.pageStart !== undefined ? { pageStart: source.pageStart } : {}),
      ...(source.pageEnd !== undefined ? { pageEnd: source.pageEnd } : {}),
      snippet: source.snippet,
    }
  }

  private readNumericLearningRef(ref: string, prefix: string): number {
    const value = Number(ref.slice(prefix.length + 1))
    if (!ref.startsWith(`${prefix}:`) || !Number.isInteger(value) || value <= 0) {
      throw new Error(`Invalid ${prefix} reference`)
    }
    return value
  }

  @Post('chat-sessions/:id/messages/stream')
  async sendMessageStream(@Param('id', ParseIntPipe) id: number, @Body() dto: SendMessageDto, @Req() req: any, @Res() res: Response) {
    const started = performance.now()
    const traceId = this.readLearningHeader(req, 'x-request-id')
    let firstContentMs: number | null = null
    let outcome: 'success' | 'failed' | 'cancelled' = 'failed'
    let mode: 'ordinary' | 'learning' = 'ordinary'
    const markContent = (text: string) => { if (text.trim() && firstContentMs === null) firstContentMs = Math.round(performance.now() - started) }
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('X-Accel-Buffering', 'no')
    const abort = new AbortController()
    const onClose = () => abort.abort()
    try {
      const coaching = this.readCoaching(dto, true)
      if (coaching) mode = 'learning'
      if (coaching) {
        res.setHeader('Cache-Control', 'private, no-store')
        if (!this.readLearningHeader(req, 'idempotency-key')?.trim()) {
          throw new BadRequestException('学习教练流式请求必须提供 Idempotency-Key')
        }
        const lastEventId = this.readLearningHeader(req, 'last-event-id')
        const streamAfterEventId = lastEventId === undefined ? undefined : Number(lastEventId)
        if (streamAfterEventId !== undefined && (!Number.isSafeInteger(streamAfterEventId) || streamAfterEventId < 0)) {
          throw new BadRequestException('Last-Event-ID 无效')
        }
        for await (const event of this.learningUnit.stream({
          ...this.buildLearningCommand(id, dto, req), coaching,
          ...(streamAfterEventId === undefined ? {} : { streamAfterEventId }),
        })) {
          if (event.type === 'agent_ui') throw new BadRequestException('正式学习轮次不支持此互动协议')
          if (event.type === 'text_delta') {
            markContent(event.text)
            res.write((event.eventId === undefined ? '' : `id: ${event.eventId}\n`) + 'data: ' + JSON.stringify({ t: event.text }) + '\n\n')
            continue
          }
          if (event.type === 'failed') {
            this.writeStreamFailure(res, event.code, event.message, event.eventId)
            return
          }
          if (!event.outcome) {
            outcome = 'success'
            res.write((event.eventId === undefined ? '' : `id: ${event.eventId}\n`) + 'event: done\ndata: ' + JSON.stringify({ replayed: true }) + '\n\n')
            res.end()
            return
          }
          const legacyResponse = readLegacyV1Response(event.outcome)
          outcome = 'success'
          const sources = legacyResponse?.sources || event.outcome.answer.sources.map(source => this.toLegacyStreamSource(source))
          res.write((event.eventId === undefined ? '' : `id: ${event.eventId}\n`) + 'event: done\ndata: ' + JSON.stringify({
            sources,
            ...this.toLegacyReplyIdentity(event.outcome),
            ...(event.outcome.messages?.tutor.answerRef ? { answerRef: event.outcome.messages.tutor.answerRef } : {}),
          }) + '\n\n')
          res.end()
          return
        }
        this.writeStreamFailure(res, 'STREAM_INCOMPLETE', '流式问答未正常完成')
        return
      }
      res.on?.('close', onClose)
      let started = false
      const ensureStarted = () => {
        if (!started) {
          res.flushHeaders?.()
          res.write(sseProxyFlushPadding)
          res.write('event: start\ndata: {}\n\n')
          ;(res as Response & { flush?: () => void }).flush?.()
          started = true
        }
      }
      ensureStarted()
      let streamedContent = ''
      let lastStage: string | undefined
      const onProgress = (stage: 'material' | 'coach') => {
        if (abort.signal.aborted || stage === lastStage || streamedContent) return
        lastStage = stage
        res.write('event: progress\ndata: ' + JSON.stringify({ stage }) + '\n\n')
        ;(res as Response & { flush?: () => void }).flush?.()
      }
      const wantsProgress = this.readLearningHeader(req, 'x-coach-progress') === '1'
      const startedAt = performance.now()
      const timing: [string, number][] = []
      // Relative timestamps only. No file names, IDs, prompts, model settings or tool inputs.
      const onTiming = (mark: string) => {
        if (timing.length < 96) timing.push([mark, Math.round(performance.now() - startedAt)])
      }
      for await (const event of this.learningUnit.stream(this.buildLearningCommand(id, dto, req), {
        signal: abort.signal, ...(wantsProgress ? { onProgress, onTiming } : {}),
      })) {
        if (abort.signal.aborted) return
        if (event.type === 'agent_ui') {
          if (!supportsCoachAgentUi(event.agentUi, dto.agentUiVersion)) continue
          const agentUiUpdates = event.agentUiUpdates?.filter(update => supportsCoachAgentUi(update.agentUi, dto.agentUiVersion))
          res.write('event: agent_ui\ndata: ' + JSON.stringify({ agentUi: event.agentUi, ...(agentUiUpdates?.length ? { agentUiUpdates } : {}) }) + '\n\n')
          continue
        }
        if (event.type === 'text_delta') {
          const firstText = wantsProgress && !streamedContent && !!event.text
          if (firstText) onTiming('text')
          streamedContent += event.text
          markContent(event.text)
          ensureStarted()
          res.write('data: ' + JSON.stringify({ t: event.text }) + '\n\n')
          if (firstText) (res as Response & { flush?: () => void }).flush?.()
          continue
        }
        if (event.type === 'failed') {
          this.writeStreamFailure(res, event.code, event.message, undefined, event.reason)
          return
        }
        if (!event.outcome) throw new Error('LearningUnit stream completed without outcome')
        ensureStarted()
        const legacyResponse = readLegacyV1Response(event.outcome)
        outcome = 'success'
        const sources = legacyResponse?.sources
          || event.outcome.answer.sources.map(source => this.toLegacyStreamSource(source))
        const savedContent = legacyResponse?.content ?? event.outcome.answer.content
        res.write('event: done\ndata: ' + JSON.stringify({
          sources,
          ...(wantsProgress && timing.length ? { timing } : {}),
          ...(streamedContent.length > 0 && typeof savedContent === 'string' && savedContent !== streamedContent ? { content: savedContent } : {}),
          ...(supportsCoachAgentUi(legacyResponse?.agentUi, dto.agentUiVersion) ? { agentUi: legacyResponse!.agentUi } : {}),
          ...(Array.isArray(legacyResponse?.agentUiUpdates) ? { agentUiUpdates: legacyResponse.agentUiUpdates.filter(update => supportsCoachAgentUi(update.agentUi, dto.agentUiVersion)) } : {}),
          ...(legacyResponse?.attachments ? { attachments: legacyResponse.attachments } : {}),
          ...(legacyResponse?.pdfReadPage ? { pdfReadPage: legacyResponse.pdfReadPage } : {}),
          ...this.toLegacyReplyIdentity(event.outcome),
          ...(event.outcome.messages?.tutor.answerRef ? { answerRef: event.outcome.messages.tutor.answerRef } : {}),
          ...(event.outcome.goalSuggestion ? { goalSuggestion: event.outcome.goalSuggestion } : {}),
        }) + '\n\n')
        res.end()
        return
      }
      this.writeStreamFailure(res, 'STREAM_INCOMPLETE', '流式问答未正常完成')
    } catch (error: unknown) {
      if (!abort.signal.aborted) this.writeStreamError(res, error)
    } finally {
      if (coachLatencyTrace(traceId)) this.service.recordServerCoachLatency({ traceId, sessionId: id, mode,
        outcome: outcome === 'success' ? 'success' : abort.signal.aborted ? 'cancelled' : outcome,
        firstContentMs, elapsedMs: Math.round(performance.now() - started) })
      res.off?.('close', onClose)
    }
  }

  @Post('chat-sessions/:id/latency')
  recordClientCoachLatency(@Param('id', ParseIntPipe) id: number, @Body() body: unknown, @Req() req: any) {
    return this.service.recordClientCoachLatency(req.user.id, id, body)
  }

  /**
   * Phase26: 学生端附件上传
   * 支持图片(jpg/png/webp)、文档(docx/txt)、表格(xlsx/csv)、PDF
   */
  @Post('upload')
  @UseInterceptors(FileInterceptor('file', {
    storage: chatStorage,
    limits: { fileSize: 100 * 1024 * 1024 }, // 100MB
    fileFilter: chatFileFilter,
  }))
  async uploadFile(@UploadedFile() file: Express.Multer.File, @Req() req: any) {
    if (!file) throw new BadRequestException('请选择要上传的文件')
    // 修复中文文件名乱码（multer Windows latin1 → 原始编码）
    // 浏览器/curl 发送文件名经 multer 按 latin1 解析，需还原原始字节后用正确编码重新解码
    // 优先尝试 UTF-8（现代浏览器），失败则尝试 GBK（Windows curl/IE）
    const rawBytes = Buffer.from(file.originalname, 'latin1')
    let originalName: string
    try {
      originalName = new TextDecoder('utf-8', { fatal: true }).decode(rawBytes)
      if (originalName.includes('�')) throw new Error('invalid utf-8')
    } catch {
      try {
        originalName = new TextDecoder('gbk', { fatal: true }).decode(rawBytes)
        if (originalName.includes('�')) throw new Error('invalid gbk')
      } catch {
        originalName = file.originalname
      }
    }
    if (isChatImageMimeType(file.mimetype)) {
      const image = await savePrivateChatImage(req.user.id, file.mimetype, file.buffer)
      return { ...image, fileName: originalName, type: 'image' }
    }
    if (file.mimetype === 'application/pdf') return finishPdfUpload(file, originalName)
    let type = 'txt'
    if (file.mimetype.includes('word')) type = 'word'
    else if (file.mimetype.includes('spreadsheet') || file.mimetype.includes('csv')) type = file.mimetype.includes('csv') ? 'csv' : 'excel'
    return {
      url: '/uploads/chat/' + file.filename,
      fileName: originalName,
      mimeType: file.mimetype,
      size: file.size,
      type,
    }
  }

  @Get('profile')
  async getProfile(@Req() req: any, @Res({ passthrough: true }) response: Response) {
    const result = await this.callLegacyProfile(() => this.legacyProfiles!.read(this.studentActor(req), this.audit(req)))
    response.setHeader('ETag', result.accountStateVersion)
    response.setHeader('Cache-Control', 'private, no-store')
    return result.profile
  }

  @Patch('profile')
  async updateProfile(@Body() payload: unknown, @Headers('if-match') expectedAccountStateVersion: string | undefined, @Headers('idempotency-key') idempotencyKey: string | undefined, @Req() req: any) {
    if (this.hasRetiredProfileField(payload)) throw new GoneException({ code: 'legacy_student_profile_field_retired', message: '学生资料字段已退役' })
    if (!expectedAccountStateVersion) throw new HttpException({ code: 'account_version_required', message: '请先刷新资料后再保存' }, 428)
    if (!idempotencyKey) throw new BadRequestException({ code: 'account_invalid_request', message: '账户资料请求无效' })
    const name = this.readLegacyProfileName(payload)
    await this.callLegacyProfile(() => this.legacyProfiles!.updateName(
      this.studentActor(req),
      { name, expectedAccountStateVersion },
      idempotencyKey,
      this.audit(req),
    ))
    return { message: '资料更新成功' }
  }

  @Post('change-password')
  async changePassword(@Body() payload: unknown, @Req() req: any) {
    await this.callAccountPassword(req, this.toStudentPasswordV1(payload))
    return { message: '密码修改成功' }
  }

  private toStudentPasswordV1(payload: unknown): unknown {
    if (!payload || Array.isArray(payload) || typeof payload !== 'object' || Object.getPrototypeOf(payload) !== Object.prototype) return payload
    return { schemaVersion: 1, ...payload }
  }

  private studentActor(req: any): StudentSelfAccountActor { return { userId: req.user.id, activeRole: 'student' } }
  private audit(req: any) { return { ipAddress: typeof req?.ip === 'string' ? req.ip : null } }
  private hasRetiredProfileField(payload: unknown): boolean {
    return this.isPlainRecord(payload) && Object.keys(payload).some(key => key !== 'name')
  }
  private readLegacyProfileName(payload: unknown): unknown {
    return this.isPlainRecord(payload) ? payload.name : undefined
  }
  private isPlainRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype
  }

  private async callLegacyProfile<T>(fn: () => Promise<T>): Promise<T> {
    if (!this.legacyProfiles) throw new Error('LegacyStudentProfileCompatibility is not configured')
    try { return await fn() } catch (error) {
      if (!(error instanceof SelfAccountError)) throw error
      if (error.code === 'legacy_student_profile_unavailable') throw new HttpException({ code: 'legacy_student_profile_unavailable', message: '学生资料暂不可用' }, 503)
      if (error.code === 'account_version_conflict') throw new HttpException({ code: 'account_version_conflict', message: '账户状态已变更，请刷新后重试' }, 409)
      if (error.code === 'idempotency_conflict') throw new HttpException({ code: 'idempotency_conflict', message: '幂等请求冲突' }, 409)
      const status = error.code === 'account_invalid_request' ? 400 : error.code === 'account_forbidden' ? 403 : 503
      const message = error.code === 'account_invalid_request' ? '账户资料请求无效' : error.code === 'account_forbidden' ? '当前角色无权管理账户' : '账户服务暂不可用'
      throw new HttpException({ code: error.code, message }, status)
    }
  }

  private async callAccountPassword(req: any, payload: unknown) {
    if (!this.accounts) throw new Error('IdentitySelfAccount is not configured')
    try {
      await this.accounts.changeStudentPassword(
        this.studentActor(req),
        payload,
        this.audit(req),
      )
    } catch (error) {
      if (!(error instanceof SelfAccountError)) throw error
      if (error.code === 'account_invalid_credentials') throw new HttpException({ code: 'current_password_invalid', message: '原密码错误' }, 400)
      const status = error.code === 'account_invalid_request' ? 400 : error.code === 'account_forbidden' ? 403 : 503
      const message = error.code === 'account_invalid_request' ? '账户资料请求无效' : error.code === 'account_forbidden' ? '当前角色无权管理账户' : '账户服务暂不可用'
      throw new HttpException({ code: error.code, message }, status)
    }
  }

  @Get('smart-practice')
  getSmartPractice(@Req() req: any) {
    return this.getPracticeProjection(req, 'smart')
  }

  @Get('special-practice')
  getSpecialPractice(@Req() req: any) {
    return this.getPracticeProjection(req, 'special')
  }

  private async getPracticeProjection(req: any, kind: 'smart' | 'special') {
    try {
      if (!req.user?.roles?.includes('student')) {
        throw new HttpException({ code: 'forbidden', message: '仅学生可读取本人练习推荐' }, 403)
      }
      const result = await this.learningProjection!.read({
        view: 'learner_practice', kind, actor: { actorId: `student:${req.user.id}`, role: 'student' },
        learnerRef: `student:${req.user.id}`, context: learningCoreHttpContext(req),
      })
      if (result.view !== 'learner_practice' || result.kind !== kind) throw new Error('learner_practice_projection_mismatch')
      return result.items
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('sync-practice')
  getSyncPractice(@Req() req: any) {
    return this.getSyncPracticeProjection(req)
  }

  private async getSyncPracticeProjection(req: any) {
    try {
      if (!req.user?.roles?.includes('student')) {
        throw new HttpException({ code: 'forbidden', message: '仅学生可读取本人同步练习' }, 403)
      }
      const result = await this.learningProjection!.read({
        view: 'learner_sync_practice', actor: { actorId: `student:${req.user.id}`, role: 'student' },
        learnerRef: `student:${req.user.id}`, context: learningCoreHttpContext(req),
      })
      if (result.view !== 'learner_sync_practice') throw new Error('learner_sync_practice_projection_mismatch')
      return result.courses.map(course => ({
        courseId: this.toLegacyLearningId(course.courseRef, 'course'),
        courseName: course.courseName,
        subjectName: course.subjectName,
        gradeName: course.gradeName,
        projectId: this.toLegacyLearningId(course.projectRef, 'project'),
        projectName: course.projectName,
        units: course.units.map(unit => ({
          unitId: this.toLegacyLearningId(unit.unitRef, 'chapter'),
          title: unit.title,
        })),
        lessons: course.lessons.map(lesson => ({
          lessonId: this.toLegacyLearningId(lesson.lessonRef, 'lesson'),
          title: lesson.title,
          unitId: this.toLegacyLearningId(lesson.unitRef, 'chapter'),
          unitTitle: lesson.unitTitle,
          hasQuestions: lesson.hasQuestions,
          questionCount: lesson.questionCount,
          completedCount: lesson.completedCount,
          totalAnswered: lesson.totalAnswered,
          accuracy: lesson.accuracy,
          lastPractice: lesson.lastPractice,
        })),
      }))
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private toLegacyLearningId(ref: string, prefix: string): number {
    const id = Number(new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(ref)?.[1])
    if (!Number.isSafeInteger(id)) throw new Error('learning_projection_ref_mismatch')
    return id
  }

  @Get('report')
  @Header('Cache-Control', 'private, no-store')
  getReport(@Query() query: unknown, @Req() req: any) {
    if (!req.user?.roles?.includes('student') || req.user.activeRole !== 'student' || !Number.isSafeInteger(req.user.id) || req.user.id < 1) {
      throw new HttpException({ code: 'forbidden', message: '仅当前学生身份可读取旧成长报告' }, 403)
    }
    if (!query || typeof query !== 'object' || Array.isArray(query) || Object.keys(query).length !== 0) {
      throw new HttpException({ code: 'invalid_command', message: '旧成长报告查询无效' }, 400)
    }
    if (process.env.STUDENT_LEGACY_DYNAMIC_REPORT_MODE === 'off') {
      throw new GoneException({ code: 'legacy_report_gone', message: '旧动态成长报告接口已停用' })
    }
    // Retirement evidence only: no report content or learner identity enters this metric.
    this.logger.log(JSON.stringify({ metric: 'legacy_study_report.read', route: 'student/report' }))
    return this.service.getReport(req.user.id)
  }

  @Get('dashboard')
  async getDashboard(@Req() req: any) {
    try {
      if (!req.user?.roles?.includes('student')) {
        throw new HttpException({ code: 'forbidden', message: '仅学生可读取本人学习看板' }, 403)
      }
      const result = await this.learningProjection!.read({
        view: 'learner_dashboard',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        learnerRef: `student:${req.user.id}`,
        context: learningCoreHttpContext(req),
      })
      if (result.view !== 'learner_dashboard') {
        throw new Error('learner_dashboard_projection_mismatch')
      }
      return result.dashboard
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Public()
  @Get('grades')
  @Header('Cache-Control', 'private, no-store')
  getGrades(@Query() query: unknown, @Req() req: any) {
    if (!query || typeof query !== 'object' || Array.isArray(query) || Object.keys(query).length !== 0 || this.hasLegacyGradeCatalogBody(req)) {
      throw new HttpException({ code: 'invalid_command', message: '旧年级目录查询无效' }, 400)
    }
    if (process.env.STUDENT_LEGACY_GRADE_CATALOG_MODE === 'off') {
      throw new GoneException({ code: 'legacy_grade_catalog_gone', message: '旧匿名年级目录接口已停用' })
    }
    return this.service.getGrades()
  }

  private hasLegacyGradeCatalogBody(req: any) {
    const contentLength = req?.headers?.['content-length']
    return req?.headers?.['transfer-encoding'] !== undefined || (contentLength !== undefined && contentLength !== '0')
  }

  @Get('study-records')
  getStudyRecords(@Req() req: any, @Query('days') days?: string, @Query('period') period?: string) {
    return this.service.getStudyRecords(req.user.id, days ? Number(days) : 7, period)
  }

  @Get('practice-history')
  getPracticeHistory(@Req() req: any) {
    return this.service.getPracticeHistory(req.user.id)
  }

  @Get('study-analysis')
  async getStudyAnalysis(@Req() req: any) {
    try {
      if (!req.user?.roles?.includes('student')) {
        throw new HttpException({ code: 'forbidden', message: '仅学生可读取本人学习分析' }, 403)
      }
      const result = await this.learningProjection!.read({
        view: 'learner_study_analysis',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        learnerRef: `student:${req.user.id}`,
        context: learningCoreHttpContext(req),
      })
      if (result.view !== 'learner_study_analysis') {
        throw new Error('learner_study_analysis_projection_mismatch')
      }
      return result.analysis
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('study-calendar')
  getStudyCalendar(@Req() req: any, @Query('days') days?: string) {
    return this.service.getStudyCalendar(req.user.id, days ? Number(days) : 30)
  }

  @Get('lessons/:id/practice')
  getLessonPractice(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.service.getLessonPractice(id, req.user.id)
  }

  @Get('practice-recommendation')
  getPracticeRecommendation(@Req() req: any) {
    return this.service.getPracticeRecommendation(req.user.id)
  }

  @Get('practice-stats')
  getPracticeStats(@Req() req: any) {
    return this.service.getPracticeStats(req.user.id)
  }

  @Post('practice/submit')
  async submitPractice(@Body() body: { lessonId: number; answers: { questionId: number; answer: string }[]; durationMinutes?: number; practiceType?: string }, @Req() req: any) {
    const outcome = await this.learningUnit.execute(this.buildMicroAssessmentCommand(
      body.lessonId,
      body,
      req,
    ))
    return {
      total: outcome.assessment.total,
      correct: outcome.assessment.correct,
      wrong: outcome.assessment.total - outcome.assessment.correct,
      accuracy: outcome.assessment.score,
      results: outcome.assessment.items.map(item => ({
        questionId: Number(item.questionRef.slice('question:'.length)),
        title: item.title || '',
        type: item.type || '',
        userAnswer: item.userAnswer || '',
        correctAnswer: item.correctAnswer,
        isCorrect: item.correct,
        analysis: item.analysis ?? null,
      })),
    }
  }

  @Post('lessons/:id/micro-assessment')
  submitMicroAssessment(
    @Param('id', ParseIntPipe) lessonId: number,
    @Body() body: {
      answers: { questionId: number; answer: string }[]
      knowledgePointIds?: number[]
    },
    @Req() req: any,
  ) {
    return this.learningUnit.execute(this.buildMicroAssessmentCommand(
      lessonId,
      body,
      req,
    ))
  }

  private buildMicroAssessmentCommand(
    lessonId: number,
    body: {
      answers: { questionId: number; answer: string }[]
      knowledgePointIds?: number[]
    },
    req: any,
  ): SubmitMicroAssessmentCommand {
    const requestId = this.readLearningHeader(req, 'x-request-id') || randomUUID()
    return {
      type: 'submit_micro_assessment',
      actor: { actorId: `student:${req.user.id}`, role: 'student' },
      context: {
        requestId,
        idempotencyKey: this.readLearningHeader(req, 'idempotency-key') || requestId,
        correlationId: this.readLearningHeader(req, 'x-correlation-id') || requestId,
        occurredAt: new Date().toISOString(),
      },
      unitRef: `lesson:${lessonId}`,
      assessmentRef: `micro-assessment:${lessonId}:${requestId}`,
      contentRefs: [`lesson:${lessonId}`],
      knowledgePointRefs: (body.knowledgePointIds || []).map(id => `knowledge-point:${id}`),
      responses: (body.answers || []).map(answer => ({
        questionRef: `question:${answer.questionId}`,
        answer: answer.answer,
      })),
    }
  }

  @Post('lessons/:id/teachback')
  submitTeachback(
    @Param('id', ParseIntPipe) lessonId: number,
    @Body() body: {
      assessmentRef: string
      explanation: string
      followUpQuestion?: string
      followUpAnswer?: string
      knowledgePointIds?: number[]
      modelId?: number
    },
    @Req() req: any,
  ) {
    const requestId = this.readLearningHeader(req, 'x-request-id') || randomUUID()
    const command: ExplainReasoningCommand = {
      type: 'explain_reasoning',
      actor: { actorId: `student:${req.user.id}`, role: 'student' },
      context: {
        requestId,
        idempotencyKey: this.readLearningHeader(req, 'idempotency-key') || requestId,
        correlationId: this.readLearningHeader(req, 'x-correlation-id') || requestId,
        causationId: body.assessmentRef,
        occurredAt: new Date().toISOString(),
      },
      unitRef: `lesson:${lessonId}`,
      assessmentRef: body.assessmentRef,
      contentRefs: [`lesson:${lessonId}`],
      knowledgePointRefs: (body.knowledgePointIds || []).map(id => `knowledge-point:${id}`),
      explanation: body.explanation,
      ...(body.followUpQuestion ? { followUpQuestion: body.followUpQuestion } : {}),
      ...(body.followUpAnswer ? { followUpAnswer: body.followUpAnswer } : {}),
      ...(body.modelId ? { modelRef: `model:${body.modelId}` } : {}),
    }
    return this.learningUnit.execute(command)
  }

  @Post('lessons/:id/spaced-retest')
  submitSpacedRetest(
    @Param('id', ParseIntPipe) lessonId: number,
    @Body() body: {
      taskId: number
      answers: { questionId: number; answer: string }[]
    },
    @Req() req: any,
  ) {
    const requestId = this.readLearningHeader(req, 'x-request-id') || randomUUID()
    const command: SubmitSpacedRetestCommand = {
      type: 'submit_spaced_retest',
      actor: { actorId: `student:${req.user.id}`, role: 'student' },
      context: {
        requestId,
        idempotencyKey: this.readLearningHeader(req, 'idempotency-key') || requestId,
        correlationId: this.readLearningHeader(req, 'x-correlation-id') || requestId,
        occurredAt: new Date().toISOString(),
      },
      unitRef: `lesson:${lessonId}`,
      taskRef: `daily-task:${body.taskId}`,
      responses: (body.answers || []).map(answer => ({
        questionRef: `question:${answer.questionId}`,
        answer: answer.answer,
      })),
    }
    return this.learningUnit.execute(command)
  }

  @Get('lessons/:id/spaced-retest')
  async readSpacedRetestQuestions(
    @Param('id') lessonId: string,
    @Query('taskId') taskId: string,
    @Query('cycleId') cycleId: string,
    @Req() req: any,
  ) {
    const lesson = this.requireCanonicalId(lessonId)
    const task = this.requireCanonicalId(taskId)
    const cycle = this.requireCanonicalId(cycleId)
    const query: SpacedRetestQuestionsQuery = {
      view: 'spaced_retest_questions',
      actor: { actorId: `student:${req.user.id}`, role: 'student' },
      context: learningCoreHttpContext(req),
      lessonRef: `lesson:${lesson}`,
      taskRef: `daily-task:${task}`,
      cycleRef: `learning-evidence:${cycle}`,
    }
    try {
      return await this.learningUnit.read(query)
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('lessons/:id/reinforcement-practice')
  async submitReinforcementPractice(
    @Param('id') lessonId: string,
    @Body() body: unknown,
    @Query() query: Record<string, unknown>,
    @Req() req: any,
    @Res({ passthrough: true }) response: { setHeader(name: string, value: string): void },
  ) {
    const lesson = this.requireCanonicalId(lessonId)
    if (Object.keys(query ?? {}).length) throw new BadRequestException('巩固练习提交不接受查询参数')
    const submission = this.reinforcementPracticeSubmission(body)
    const requestId = this.readLearningHeader(req, 'x-request-id') || randomUUID()
    const command: SubmitReinforcementPracticeCommand = {
      type: 'submit_reinforcement_practice',
      actor: { actorId: `student:${req.user.id}`, role: 'student' },
      context: {
        requestId,
        idempotencyKey: this.requireIdempotencyKey(req),
        correlationId: this.readLearningHeader(req, 'x-correlation-id') || requestId,
        occurredAt: new Date().toISOString(),
      },
      unitRef: `lesson:${lesson}`,
      taskRef: `daily-task:${submission.taskId}`,
      knowledgePointRef: `knowledge-point:${submission.knowledgePointId}`,
      responses: submission.answers,
    }
    response.setHeader('Cache-Control', 'private, no-store')
    try {
      return await this.learningUnit.execute(command)
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('lessons/:id/reinforcement-practice')
  async readReinforcementPracticeQuestions(
    @Param('id') lessonId: string,
    @Query() rawQuery: Record<string, unknown>,
    @Req() req: any,
    @Res({ passthrough: true }) response: { setHeader(name: string, value: string): void },
  ) {
    const lesson = this.requireCanonicalId(lessonId)
    const { taskId, knowledgePointId } = this.reinforcementPracticeQuery(rawQuery)
    if (this.hasRequestBody(req)) throw new BadRequestException('巩固练习读取不接受请求体')
    const task = this.requireCanonicalId(taskId)
    const knowledgePoint = this.requireCanonicalId(knowledgePointId)
    const query: ReinforcementPracticeQuestionsQuery = {
      view: 'reinforcement_practice_questions',
      actor: { actorId: `student:${req.user.id}`, role: 'student' },
      context: learningCoreHttpContext(req),
      lessonRef: `lesson:${lesson}`,
      taskRef: `daily-task:${task}`,
      knowledgePointRef: `knowledge-point:${knowledgePoint}`,
    }
    response.setHeader('Cache-Control', 'private, no-store')
    try {
      return await this.learningUnit.read(query)
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('questions/:id')
  getQuestion(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.service.getQuestion(id, req.user.id)
  }

  private requireCanonicalId(value: string): number {
    if (!/^[1-9]\d*$/.test(value)) throw new BadRequestException('引用必须是规范正整数')
    return Number(value)
  }
  private reinforcementPracticeQuery(query: Record<string, unknown>) {
    if (!query || Object.keys(query).length !== 2 || typeof query.taskId !== 'string' || typeof query.knowledgePointId !== 'string') {
      throw new BadRequestException('巩固练习读取参数无效')
    }
    return { taskId: query.taskId, knowledgePointId: query.knowledgePointId }
  }
  private hasRequestBody(req: { headers?: Record<string, unknown> }) {
    const contentLength = req.headers?.['content-length']
    return req.headers?.['transfer-encoding'] !== undefined || (contentLength !== undefined && contentLength !== '0')
  }
  private reinforcementPracticeSubmission(body: unknown) {
    if (!body || Array.isArray(body) || Object.getPrototypeOf(body) !== Object.prototype) throw new BadRequestException('巩固练习提交参数无效')
    const record = body as Record<string, unknown>
    if (Object.keys(record).length !== 3 || !['taskId', 'knowledgePointId', 'answers'].every(key => Object.prototype.hasOwnProperty.call(record, key))) {
      throw new BadRequestException('巩固练习提交参数无效')
    }
    if (!Array.isArray(record.answers) || record.answers.length !== 3) throw new BadRequestException('巩固练习提交参数无效')
    return {
      taskId: this.bodyCanonicalId(record.taskId),
      knowledgePointId: this.bodyCanonicalId(record.knowledgePointId),
      answers: record.answers.map(answer => {
        if (!answer || Array.isArray(answer) || typeof answer !== 'object' || Object.getPrototypeOf(answer) !== Object.prototype) throw new BadRequestException('巩固练习提交参数无效')
        const item = answer as Record<string, unknown>
        if (Object.keys(item).length !== 2 || !Object.prototype.hasOwnProperty.call(item, 'questionId') || typeof item.answer !== 'string') {
          throw new BadRequestException('巩固练习提交参数无效')
        }
        return { questionRef: `question:${this.bodyCanonicalId(item.questionId)}`, answer: item.answer }
      }),
    }
  }
  private bodyCanonicalId(value: unknown): number {
    if (typeof value === 'number') {
      if (!Number.isSafeInteger(value)) throw new BadRequestException('巩固练习提交参数无效')
      return this.requireCanonicalId(String(value))
    }
    if (typeof value !== 'string') throw new BadRequestException('巩固练习提交参数无效')
    return this.requireCanonicalId(value)
  }
  private requireIdempotencyKey(req: any) {
    const value = this.readLearningHeader(req, 'idempotency-key')?.trim()
    if (!value || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/.test(value)) throw new BadRequestException('必须提供有效的 Idempotency-Key')
    return value
  }

  @Post('wrong-questions/:id/review')
  async reviewWrongQuestion(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: Pick<SubmitCorrectionCommand, 'answer' | 'durationSeconds' | 'review' | 'reflection' | 'testCenter'>,
    @Req() req: any,
  ) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new BadRequestException('请先提交订正答案')
    }
    const requestId = this.readLearningHeader(req, 'x-request-id') || randomUUID()
    const idempotencyKey = body.review === undefined && body.reflection === undefined && body.testCenter === undefined
      ? this.readLearningHeader(req, 'idempotency-key') || requestId
      : this.requireIdempotencyKey(req)
    const command: SubmitCorrectionCommand = {
      type: 'submit_correction',
      actor: { actorId: `student:${req.user.id}`, role: 'student' },
      context: {
        requestId,
        idempotencyKey,
        correlationId: this.readLearningHeader(req, 'x-correlation-id') || requestId,
        occurredAt: new Date().toISOString(),
      },
      wrongQuestionRef: `wrong-question:${id}`,
      answer: body.answer,
      ...(body.durationSeconds === undefined
        ? {}
        : { durationSeconds: body.durationSeconds }),
      ...(body.review === undefined ? {} : { review: body.review }),
      ...(body.reflection === undefined ? {} : { reflection: body.reflection }),
      ...(body.testCenter === undefined ? {} : { testCenter: body.testCenter }),
    }
    try {
      const outcome = await this.learningUnit.execute(command)
      if (outcome.reflection?.status === 'pending') {
        return { isCorrect: null, wrongCount: outcome.correction.wrongCount, resolved: outcome.correction.resolved, reflection: outcome.reflection }
      }
      return {
        ...(outcome.reflection ? { reflection: outcome.reflection } : {}),
        isCorrect: outcome.correction.correct,
        correctAnswer: outcome.correction.correctAnswer,
        analysis: outcome.correction.analysis || '',
        wrongCount: outcome.correction.wrongCount,
        resolved: outcome.correction.resolved,
        isMastered: (outcome.correction.mastered ?? outcome.correction.resolved) ? 1 : 0,
        ...(outcome.variantPractice ? { variantPractice: outcome.variantPractice } : {}),
      }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('wrong-questions/:id/variant-practice')
  submitVariantPractice(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { lessonId: number; questionId: number; answer: string },
    @Req() req: any,
  ) {
    const requestId = this.readLearningHeader(req, 'x-request-id') || randomUUID()
    const command: SubmitVariantPracticeCommand = {
      type: 'submit_variant_practice',
      actor: { actorId: `student:${req.user.id}`, role: 'student' },
      context: {
        requestId,
        idempotencyKey: this.readLearningHeader(req, 'idempotency-key') || requestId,
        correlationId: this.readLearningHeader(req, 'x-correlation-id') || requestId,
        causationId: `wrong-question:${id}`,
        occurredAt: new Date().toISOString(),
      },
      unitRef: `lesson:${body.lessonId}`,
      wrongQuestionRef: `wrong-question:${id}`,
      questionRef: `question:${body.questionId}`,
      answer: body.answer,
    }
    return this.learningUnit.execute(command)
  }

  @Post('wrong-questions/:id/ai-analysis')
  async aiAnalysis(@Param('id', ParseIntPipe) id: number, @Body() body: any, @Req() req: any) {
    return this.wrongQuestionAiAnalysis.analyze(id, req.user.id, body)
  }

  /**
   * Legacy compatibility read. New student surfaces use today-learning;
   * this route remains read-only until its production retirement gate passes.
   */
  @Get('daily-tasks')
  @Header('Cache-Control', 'private, no-store')
  async getDailyTasks(@Req() req: any) {
    this.assertLegacyDailyTaskRequest(req)
    const requestId = this.readLearningHeader(req, 'x-request-id') || randomUUID()
    try {
      const result = await this.intervention.progress({
        view: 'learner_today_tasks',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: {
          requestId,
          correlationId: this.readLearningHeader(req, 'x-correlation-id') || requestId,
          occurredAt: new Date().toISOString(),
        },
      })
      if (result.view !== 'learner_today_tasks') {
        throw new Error('Intervention returned an incompatible today task progress result')
      }
      return result.tasks.map(task => ({
        id: this.readNumericLearningRef(task.taskRef, 'daily-task'),
        taskType: task.taskType,
        title: task.title,
        description: task.description,
        status: task.status,
        taskDate: task.scheduledFor,
        ...(task.correlationId ? { correlationId: task.correlationId } : {}),
        ...(task.contentScope ? { contentScope: task.contentScope } : {}),
        ...(task.taskOrigin ? { taskOrigin: task.taskOrigin } : {}),
        ...(task.guidance ? { guidance: task.guidance } : {}),
        ...(task.teacherFeedback ? { teacherFeedback: task.teacherFeedback } : {}),
      }))
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  /** Legacy ordinary-task completion adapter; Intervention remains the only writer. */
  @Patch('daily-tasks/:id/complete')
  @Header('Cache-Control', 'private, no-store')
  async completeDailyTask(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    this.assertLegacyDailyTaskRequest(req)
    const requestId = this.readLearningHeader(req, 'x-request-id') || randomUUID()
    const command: CompleteTaskCommand = {
      type: 'complete_task',
      actor: { actorId: `student:${req.user.id}`, role: 'student' },
      context: {
        requestId,
        idempotencyKey: this.readLearningHeader(req, 'idempotency-key') || requestId,
        correlationId: this.readLearningHeader(req, 'x-correlation-id') || requestId,
        occurredAt: new Date().toISOString(),
      },
      taskRef: `daily-task:${id}`,
    }
    try {
      const outcome = await this.intervention.dispatch(command)
      return {
        message: '任务已完成',
        taskId: id,
        completedAt: outcome.completedAt,
      }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  /**
   * Legacy no-op compatibility endpoint. It accepts no client data and remains
   * registered only while the external zero-traffic retirement gate is pending.
   */
  @Post('task-feedback')
  @Header('Cache-Control', 'private, no-store')
  createTaskFeedback(@Body() body: any, @Req() req: any) {
    this.assertLegacyDailyTaskRequest(req, body)
    return this.service.createTaskFeedback(req.user.id, body)
  }

  @Get('subjects')
  async getSubjects() {
    return this.service.getActiveSubjects()
  }

  @Get('knowledge-bases')
  async getSubjectKbs(@Query('subject') subject: string, @Req() req: any) {
    if (!this.contentCatalog) throw new Error('ContentCatalog is unavailable')
    const materials = await this.contentCatalog.listAvailable({
      requesterRef: `student:${req.user.id}`,
      subject,
      includePreparing: true,
    })
    return materials.map(material => ({
      id: this.readNumericLearningRef(material.contentRef, 'knowledge-base'),
      name: material.title,
      description: material.description,
      subjectName: material.subject,
      gradeName: material.grade,
      textbookName: material.textbook,
      version: material.version,
      studentUsable: material.studentUsable,
      isTextbook: material.isTextbook,
      isPublished: material.isPublished,
      indexMode: material.indexMode,
      documentStats: material.documentStats,
      chunkStats: material.chunkStats,
      promptName: null,
    }))
  }

  @Get('knowledge-bases/:id/outline')
  async getKnowledgeBaseOutline(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    if (!this.contentCatalog) throw new Error('ContentCatalog is unavailable')
    const documents = await this.contentCatalog.readOutline({
      requesterRef: `student:${req.user.id}`,
      contentRef: `knowledge-base:${id}`,
    })
    return documents.map(document => ({
      documentId: this.readNumericLearningRef(document.documentRef, 'document'),
      title: document.title,
      chapters: document.chapters.map(chapter => ({
        id: this.readNumericLearningRef(chapter.chapterRef, 'document-outline'),
        label: chapter.label,
        title: chapter.title,
        pageStart: chapter.pageStart,
        pageEnd: chapter.pageEnd,
        sections: chapter.sections.map(section => ({
          id: this.readNumericLearningRef(section.sectionRef, 'document-section'),
          label: section.label,
          title: section.title,
          page: section.page,
        })),
      })),
    }))
  }

  /** The coach selects canonical course knowledge points, not PDF heading text. */
  @Get('knowledge-bases/:id/learning-scope')
  async getKnowledgeBaseLearningScope(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    if (!this.contentCatalog) throw new Error('ContentCatalog is unavailable')
    return this.contentCatalog.listLearnerKnowledgeScopes({
      requesterRef: `student:${req.user.id}`,
      contentRef: `knowledge-base:${id}`,
    })
  }

  @Get('sources/:documentId/chunks/:chunkId')
  async getSourcePreview(
    @Param('documentId', ParseIntPipe) documentId: number,
    @Param('chunkId', ParseIntPipe) chunkId: number,
    @Query() query: Record<string, unknown>,
    @Req() req: any,
    @Res({ passthrough: true }) response: { setHeader(name: string, value: string): void },
  ) {
    if (!this.isLegacySourcePreviewQuery(query) || this.hasLegacySourcePreviewBody(req)
      || !Number.isSafeInteger(documentId) || documentId < 1 || !Number.isSafeInteger(chunkId) || chunkId < 1) {
      throw new BadRequestException({ code: 'invalid_command', message: '教材来源请求无效' })
    }
    if (!this.contentCatalog) {
      throwLearningCoreHttpException(new LearningCoreError('dependency_unavailable', '教材来源暂不可用'))
    }
    response.setHeader('Cache-Control', 'private, no-store')
    try {
      const preview = await this.contentCatalog.readSourcePreview({
        requesterRef: `student:${req.user.id}`,
        documentRef: `document:${documentId}`,
        chunkRef: `chunk:${chunkId}`,
        revisionRef: `sha256:${query.fileHash}`,
      })
      return { source: null, content: preview.content }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private isLegacySourcePreviewQuery(query: Record<string, unknown>) {
    return Boolean(query) && Object.keys(query).length === 1
      && typeof query.fileHash === 'string' && /^[a-f0-9]{64}$/.test(query.fileHash)
  }

  private hasLegacySourcePreviewBody(req: any) {
    const contentLength = req?.headers?.['content-length']
    return req?.body !== undefined || req?.headers?.['transfer-encoding'] !== undefined
      || (contentLength !== undefined && contentLength !== '0' && contentLength !== 0)
  }

  @Get('sources/:documentId/file')
  async getSourceFile(
    @Param('documentId', ParseIntPipe) documentId: number,
    @Query('fileHash') fileHash: string | undefined,
    @Query('documentVersionId') documentVersionId: string | undefined,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const file = await this.service.getSourceFileDocument(req.user.id, documentId, fileHash, this.optionalPositiveInteger(documentVersionId))
    return this.sendSourceFile(res, file)
  }

  @Get('sources/:documentId/access-url')
  async getSourceFileAccessUrl(
    @Param('documentId', ParseIntPipe) documentId: number,
    @Query('fileHash') fileHash: string | undefined,
    @Query('documentVersionId') documentVersionId: string | undefined,
    @Req() req: any,
  ) {
    const versionId = this.optionalPositiveInteger(documentVersionId)
    const file = await this.service.getSourceFileDocument(req.user.id, documentId, fileHash, versionId)
    const ticket = await this.sourceTickets.issue({
      userId: req.user.id,
      documentId,
      fileHash: file.fileHash,
      ...(versionId ? { documentVersionId: versionId } : {}),
    })
    return {
      url: `/api/student/source-files/${documentId}?ticket=${encodeURIComponent(ticket)}`,
      expiresInSeconds: 300,
    }
  }

  @Get('sources/:documentId/pages/:page')
  async getSourcePage(
    @Param('documentId', ParseIntPipe) documentId: number,
    @Param('page') page: string | number,
    @Query('fileHash') fileHash: string | undefined,
    @Query('documentVersionId') documentVersionId: string | undefined,
    @Req() req: any,
    @Res() res: Response,
  ) {
    const pageNumber = typeof page === 'number' ? page : this.optionalPositiveInteger(page)
    const versionId = this.optionalPositiveInteger(documentVersionId)
    if (!Number.isSafeInteger(documentId) || documentId < 1
      || pageNumber === undefined || !Number.isSafeInteger(pageNumber) || pageNumber < 1
      || versionId === undefined || typeof fileHash !== 'string' || !/^[a-f0-9]{64}$/i.test(fileHash)) {
      throw new BadRequestException('教材来源请求无效')
    }
    const file = await this.service.getSourceFileDocument(req.user.id, documentId, fileHash.toLowerCase(), versionId)
    if (!['pdf', 'application/pdf'].includes(file.fileType.toLowerCase())) {
      throw new BadRequestException('仅支持查看 PDF 原页')
    }
    try {
      await assertSourceFileIntegrity(file)
    } catch (error) {
      if (error instanceof SourceFileIntegrityError) {
        throw new ConflictException('原文文件已损坏或不是上传时的原始版本，请联系管理员重新上传')
      }
      throw error
    }
    const png = await renderPdfPagePng(file.filePath, pageNumber).catch(() => {
      throw new ServiceUnavailableException('教材原页暂时无法生成，请稍后重试')
    })
    res.type('image/png')
    res.setHeader('Cache-Control', 'private, no-store')
    return res.send(png)
  }

  @Public()
  @Get('source-files/:documentId')
  async getSourceFileByTicket(
    @Param('documentId', ParseIntPipe) documentId: number,
    @Query('ticket') ticket: string | undefined,
    @Res() res: Response,
  ) {
    const payload = await this.sourceTickets.verify(ticket, documentId)
    const file = await this.service.getSourceFileDocument(payload.userId, documentId, payload.fileHash, payload.documentVersionId)
    return this.sendSourceFile(res, file)
  }

  private assertLegacyDailyTaskRequest(req: any, body: unknown = undefined) {
    if (req?.query !== undefined && (typeof req.query !== 'object' || req.query === null || Object.keys(req.query).length > 0)) {
      throw new BadRequestException({ code: 'invalid_command', message: '旧每日任务兼容请求无效' })
    }
    const requestBody = body === undefined ? req?.body : body
    const contentLength = req?.headers?.['content-length']
    if (requestBody !== undefined || req?.headers?.['transfer-encoding'] !== undefined || (contentLength !== undefined && contentLength !== '0' && contentLength !== 0)) {
      throw new BadRequestException({ code: 'invalid_command', message: '旧每日任务兼容请求无效' })
    }
  }

  private async sendSourceFile(
    res: Response,
    file: { filePath: string; fileName: string; fileType: string; fileSizeBytes: number; fileHash: string },
  ) {
    try {
      await assertSourceFileIntegrity(file)
    } catch (error) {
      if (error instanceof SourceFileIntegrityError) {
        throw new ConflictException('原文文件已损坏或不是上传时的原始版本，请联系管理员重新上传')
      }
      throw error
    }
    res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(file.fileName)}`)
    res.setHeader('Accept-Ranges', 'bytes')
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('ETag', `"sha256-${file.fileHash}"`)
    if (file.fileType.toLowerCase() === 'pdf') res.type('application/pdf')
    return res.sendFile(file.filePath)
  }

  private optionalPositiveInteger(value: unknown): number | undefined {
    if (value === undefined) return undefined
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) throw new BadRequestException('教材来源请求无效')
    const parsed = Number(value)
    if (!Number.isSafeInteger(parsed)) throw new BadRequestException('教材来源请求无效')
    return parsed
  }

  @Post('coach-pdfs/reuse')
  @Header('Cache-Control', 'private, no-store')
  async reuseCoachPdf(@Req() req: any, @Body() body: { sha256?: unknown; size?: unknown }) {
    const hash = body?.sha256, size = body?.size
    if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash) || typeof size !== 'number'
      || !Number.isSafeInteger(size) || size < 1 || size > maxCoachPdfBytes) throw new BadRequestException('请检查 PDF 文件。')
    return { attachment: await this.service.reuseCoachPdf(req.user.id, hash, size) }
  }

  @Post('coach-pdfs')
  @UseInterceptors(FileInterceptor('file', {
    storage: chatStorage, limits: { files: 1, fileSize: maxCoachPdfBytes + 1 },
    fileFilter: (_req, file, done) => file.mimetype === 'application/pdf'
      ? done(null, true) : done(new BadRequestException('请选择 PDF 教材或试卷。'), false),
  }))
  uploadCoachPdf(@UploadedFile() file: Express.Multer.File, @Req() req: any) {
    return this.uploadFile(file, req)
  }

  @Get('knowledge-bases/:id/coach-pdfs')
  @Header('Cache-Control', 'private, no-store')
  listCoachPdfs(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Query('selected') selected?: string) {
    return this.service.listCoachPdfs(req.user.id, id, selected === '1')
  }

  @Get('coach-pdfs/:key/info')
  @Header('Cache-Control', 'private, no-store')
  async coachPdfInfo(@Param('key') key: string, @Req() req: any, @Query('outline') outline?: string) {
    if (outline === '1') return this.service.coachPdfOutline(req.user.id, key)
    const pdf = await this.service.openCoachPdf(req.user.id, key)
    return { pages: pdf.pages, fileName: pdf.fileName, ...pdfScanStatus(pdf) }
  }

  @Post('coach-pdfs/:key/pages/:page/locate')
  @Header('Cache-Control', 'private, no-store')
  async locateCoachPdfQuote(@Param('key') key: string, @Param('page', ParseIntPipe) page: number, @Req() req: any,
    @Body('quote') quote: unknown) {
    if (typeof quote !== 'string' || !quote.trim() || quote.length > 1200) throw new BadRequestException('请核对原页引文。')
    const pdf = await this.service.openCoachPdf(req.user.id, key)
    return { box: await pdfQuoteBox(pdf, page, quote, this.pageLayout) }
  }

  @Get('coach-pdfs/:key/pages/:page')
  async coachPdfPage(@Param('key') key: string, @Param('page', ParseIntPipe) page: number, @Req() req: any, @Res() res: Response) {
    const opened = performance.now()
    const timings: string[] = []
    let last = opened
    const pdf = await this.service.openCoachPdf(req.user.id, key, undefined, mark => {
      const now = performance.now()
      timings.push((mark === 'source' ? 'inspect' : mark) + ';dur=' + (now - last).toFixed(1))
      last = now
    })
    // A quick jump can cancel a restored page while both requests are waiting
    // on the same file check. Do not compete with the requested page for CPU.
    if (res.destroyed) return
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    const accepts = String(req.headers?.accept ?? '').split(',').map(part => part.trim())
    const format = accepts.includes('image/jpeg') ? 'jpeg' : accepts.includes('image/webp') ? 'webp' : 'png'
    const start = performance.now()
    const result = await pdfDisplayPage(pdf, page, format)
    // Only versioned platform previews can be revalidated. Express may send
    // 304 only after the same authorization and file checks as a full read.
    if (format !== 'png' && Number(bookKey.exec(key)?.[2]) > 0 && pdf.pageCacheKey) {
      const tag = createHash('sha256').update(JSON.stringify([req.user.id, key, pdf.pageCacheKey, page, format]))
        .update(result.image).digest('hex')
      res.vary('Authorization').vary('Accept')
      res.setHeader('Cache-Control', 'private, no-cache, must-revalidate, no-transform')
      res.setHeader('ETag', '"' + tag + '"')
    }
    res.setHeader('X-Coach-Pdf-Pages', String(pdf.pages))
    timings.push('source;dur=' + (start - opened).toFixed(1), 'raster;dur=' + (performance.now() - start).toFixed(1))
    res.setHeader('Server-Timing', timings.join(', '))
    return res.type('image/' + (result.format ?? 'png')).send(result.image)
  }

  @Get('coach-pdfs/:key')
  async coachPdfFile(@Param('key') key: string, @Req() req: any, @Res() res: Response) {
    const pdf = await this.service.openCoachPdf(req.user.id, key)
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Disposition', 'attachment; filename="material.pdf"')
    return res.type('application/pdf').sendFile(pdf.filePath)
  }

  @Get('chat-images/:filename')
  async readChatImage(@Param('filename') filename: string, @Req() req: any, @Res() res: Response) {
    res.setHeader('Cache-Control', 'private, no-store')
    const image = await readPrivateChatImage(req.user.id, '/student/chat-images/' + filename)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    return res.type(image.mimeType).send(image.data)
  }

  /**
   * Phase26-A: 文档内容预览
   * 支持 TXT 和 DOCX 格式，返回提取的纯文本内容
   */
  @Get('document-preview')
  async documentPreview(@Query('url') url: string) {
    if (!url) throw new BadRequestException('url 参数不能为空')
    const content = await this.aiRouter.previewFile(url)
    return { content }
  }
}
