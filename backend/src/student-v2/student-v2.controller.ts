import { Controller, Get, Post, Patch, Delete, Param, Body, ParseIntPipe, Req, Query, Inject, BadRequestException, ConflictException, GoneException, Header, HttpException } from '@nestjs/common'
import { randomUUID } from 'crypto'
import { StudentV2Service } from './student-v2.service'
import { CreateSessionV2Dto, UpdateSessionV2Dto, SendMessageV2Dto, SelectKnowledgeBaseV2Dto, QueryKnowledgeBaseV2Dto, SubmitMessageFeedbackV2Dto } from './dto/student-v2.dto'
import { CONTENT_CATALOG, LEARNING_UNIT, LearningCoreError } from '../learning-core/public/v1'
import type { ContentCatalog, LearningMessage, LearningSourceCitation, LearningUnit } from '../learning-core/public/v1'
import {
  TUTOR_QUALITY_FEEDBACK_V2_COMPATIBILITY,
  type TutorQualityFeedbackV2CompatibilityPort,
} from '../learning-core/tutor-quality/adapters/tutor-quality-feedback-v2-compatibility'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { learningCoreCommandHttpContext, requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'

/**
 * 新版AI对话 V2 API — 完全独立于旧版 student controller
 */
@ActiveRole('student')
@Controller('student-v2')
export class StudentV2Controller {
  constructor(
    private readonly service: StudentV2Service,
    @Inject(LEARNING_UNIT) private readonly learningUnit: LearningUnit,
    @Inject(CONTENT_CATALOG) private readonly contentCatalog?: ContentCatalog,
    @Inject(TUTOR_QUALITY_FEEDBACK_V2_COMPATIBILITY)
    private readonly tutorQualityFeedbackV2?: TutorQualityFeedbackV2CompatibilityPort,
  ) {}

  @Get('models')
  @Header('Cache-Control', 'private, no-store')
  getAvailableModels(@Req() req: any, @Query() query: unknown) {
    this.assertLegacyRequest(req, query, 'none')
    return this.service.getAvailableModels()
  }

  // ─── 会话 ───

  @Get('sessions')
  @Header('Cache-Control', 'private, no-store')
  getSessions(@Req() req: any, @Query() query: unknown) {
    this.assertLegacyRequest(req, query, 'none')
    return this.service.getSessions(req.user.id)
  }

  @Post('sessions')
  @Header('Cache-Control', 'private, no-store')
  createSession(@Body() dto: CreateSessionV2Dto, @Req() req: any, @Query() query: unknown) {
    this.assertLegacyRequest(req, query, 'record', dto)
    return this.service.createSession(req.user.id, dto)
  }

  @Patch('sessions/:id')
  @Header('Cache-Control', 'private, no-store')
  updateSession(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSessionV2Dto, @Req() req: any, @Query() query: unknown) {
    this.assertLegacyRequest(req, query, 'record', dto)
    return this.service.updateSession(id, req.user.id, dto)
  }

  @Delete('sessions/:id')
  @Header('Cache-Control', 'private, no-store')
  deleteSession(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Query() query: unknown) {
    this.assertLegacyRequest(req, query, 'none')
    return this.service.deleteSession(id, req.user.id)
  }

  @Delete('sessions')
  @Header('Cache-Control', 'private, no-store')
  clearAllSessions(@Req() req: any, @Query() query: unknown) {
    this.assertLegacyRequest(req, query, 'none')
    return this.service.clearAllSessions(req.user.id)
  }

  // ─── 消息 ───

  @Get('sessions/:id/messages')
  @Header('Cache-Control', 'private, no-store')
  getMessages(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Query() query: unknown) {
    this.assertLegacyRequest(req, query, 'none')
    return this.service.getMessages(id, req.user.id)
  }

  @Post('sessions/:id/messages')
  @Header('Cache-Control', 'private, no-store')
  async sendMessage(@Param('id', ParseIntPipe) id: number, @Body() dto: SendMessageV2Dto, @Req() req: any, @Query() query: unknown) {
    this.assertLegacyRequest(req, query, 'record', dto)
    const requestId = this.readHeader(req, 'x-request-id') || randomUUID()
    const contentScope = this.readContentScope(dto)
    const idempotencyKey = this.readHeader(req, 'idempotency-key') || requestId
    const outcome = await this.learningUnit.execute({
      type: 'ask',
      actor: { actorId: `student:${req.user.id}`, role: 'student' },
      context: {
        requestId,
        idempotencyKey,
        correlationId: this.readHeader(req, 'x-correlation-id') || idempotencyKey,
        occurredAt: new Date().toISOString(),
      },
      conversationRef: `student-v2:${id}`,
      content: dto.content,
      ...(dto.modelId ? { modelRef: `model:${dto.modelId}` } : {}),
      ...(contentScope ? { contentScope } : {}),
      ...(dto.taskId !== undefined ? { taskRef: `daily-task:${dto.taskId}` } : {}),
    })
    if (!outcome.messages) throw new Error('LearningUnit did not return V2 message references')
    return {
      userMessage: this.toLegacyMessage(outcome.messages.learner),
      assistantMessage: {
        ...this.toLegacyMessage(outcome.messages.tutor),
        sources: outcome.answer.sources.map(source => this.toLegacySource(source)),
      },
      queryDetail: outcome.retrieval
        ? {
            queryPerformed: true,
            knowledgeBaseId: this.readNumericRef(outcome.retrieval.knowledgeBaseRef, 'knowledge-base'),
            totalFound: outcome.retrieval.totalFound,
            retrievalMode: outcome.retrieval.mode,
          }
        : null,
    }
  }

  private readHeader(req: any, name: string): string | undefined {
    const value = req?.headers?.[name]
    return Array.isArray(value) ? value[0] : value
  }

  private readContentScope(dto: SendMessageV2Dto) {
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

  private toLegacyMessage(message: LearningMessage) {
    return {
      id: this.readNumericRef(message.messageRef, 'student-v2-message'),
      sessionId: this.readNumericRef(message.conversationRef, 'student-v2'),
      role: message.role,
      content: message.content,
      sequence: message.sequence,
      createdAt: message.occurredAt,
      ...(message.answerRef ? { answerRef: message.answerRef } : {}),
    }
  }

  private toLegacySource(source: LearningSourceCitation) {
    return {
      citationLabel: source.citationLabel,
      knowledgeBaseId: this.readNumericRef(source.knowledgeBaseRef || '', 'knowledge-base'),
      knowledgeBaseName: source.knowledgeBaseName,
      documentId: this.readNumericRef(source.documentRef, 'document'),
      chunkId: source.chunkRef ? this.readNumericRef(source.chunkRef, 'chunk') : 0,
      ...(source.documentVersionId ? { documentVersionId: source.documentVersionId } : {}),
      ...(source.documentVersionRef ? { documentVersionRef: source.documentVersionRef } : {}),
      documentName: source.documentName,
      fileType: source.fileType,
      fileHash: source.fileHash,
      ...(source.chapter ? { chapter: source.chapter } : {}),
      ...(source.section ? { section: source.section } : {}),
      ...(source.sectionCode ? { sectionCode: source.sectionCode } : {}),
      ...(source.pageStart !== undefined ? { pageStart: source.pageStart } : {}),
      ...(source.pageEnd !== undefined ? { pageEnd: source.pageEnd } : {}),
      snippet: source.snippet,
    }
  }

  private readNumericRef(ref: string, prefix: string): number {
    const value = Number(ref.slice(prefix.length + 1))
    if (!ref.startsWith(`${prefix}:`) || !Number.isInteger(value) || value <= 0) {
      throw new Error(`Invalid ${prefix} reference`)
    }
    return value
  }

  @Post('messages/:messageId/feedback')
  @Header('Cache-Control', 'private, no-store')
  async submitMessageFeedback(
    @Param('messageId', ParseIntPipe) messageId: number,
    @Body() dto: SubmitMessageFeedbackV2Dto,
    @Req() req: any,
    @Query() query: unknown,
  ) {
    this.assertLegacyRequest(req, query, 'record', dto)
    try {
      if (!this.tutorQualityFeedbackV2) throw new LearningCoreError('dependency_unavailable', 'AI 回答反馈服务暂不可用')
      const outcome = await this.tutorQualityFeedbackV2.submit({
        type: 'submit_tutor_quality_feedback',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: requiredLearningCoreCommandHttpContext(req),
        messageRef: `student-v2-message:${messageId}`,
        rating: dto.rating,
        ...(dto.category ? { category: dto.category } : {}),
        ...(dto.detail !== undefined ? { detail: dto.detail } : {}),
        ...(dto.correction !== undefined ? { correction: dto.correction } : {}),
        ...(dto.expectedStateVersion !== undefined ? { expectedStateVersion: dto.expectedStateVersion } : {}),
      })
      return {
        id: outcome.compatibilityId,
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

  // ─── 知识库（完全独立，不复用旧版逻辑） ───

  /** 获取当前学科下可用的知识库列表 */
  @Get('knowledge-bases')
  @Header('Cache-Control', 'private, no-store')
  async getAvailableKnowledgeBases(@Req() req: any, @Query('subject') subject: string, @Query() query: unknown) {
    this.assertLegacyRequest(req, query, 'none', undefined, 'subject')
    if (!this.contentCatalog) throw new Error('ContentCatalog is unavailable')
    const materials = await this.contentCatalog.listAvailable({
      requesterRef: `student:${req.user.id}`,
      subject,
    })
    return materials.map(material => ({
      id: this.readNumericRef(material.contentRef, 'knowledge-base'),
      name: material.title,
      description: material.description,
      grade: material.grade,
      textbook: material.textbook,
      version: material.version,
      availableDocs: material.availableDocumentCount,
      available: true,
    }))
  }

  @Get('knowledge-bases/:id/outline')
  @Header('Cache-Control', 'private, no-store')
  async getKnowledgeBaseOutline(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Query() query: unknown) {
    this.assertLegacyRequest(req, query, 'none')
    if (!this.contentCatalog) throw new Error('ContentCatalog is unavailable')
    const documents = await this.contentCatalog.readOutline({
      requesterRef: `student:${req.user.id}`,
      contentRef: `knowledge-base:${id}`,
    })
    return documents.map(document => ({
      documentId: this.readNumericRef(document.documentRef, 'document'),
      title: document.title,
      chapters: document.chapters.map(chapter => ({
        id: this.readNumericRef(chapter.chapterRef, 'document-outline'),
        label: chapter.label,
        title: chapter.title,
        pageStart: chapter.pageStart,
        pageEnd: chapter.pageEnd,
        sections: chapter.sections.map(section => ({
          id: this.readNumericRef(section.sectionRef, 'document-section'),
          label: section.label,
          title: section.title,
          page: section.page,
        })),
      })),
    }))
  }

  /** 为会话选择知识库 */
  @Patch('sessions/:id/knowledge-base')
  @Header('Cache-Control', 'private, no-store')
  selectKnowledgeBase(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SelectKnowledgeBaseV2Dto,
    @Req() req: any,
    @Query() query: unknown,
  ) {
    this.assertLegacyRequest(req, query, 'record', dto)
    return this.service.selectKnowledgeBase(id, req.user.id, dto)
  }

  /** 查询当前会话知识库（返回原始资料，不调用AI） */
  @Post('sessions/:id/query')
  @Header('Cache-Control', 'private, no-store')
  queryKnowledgeBase(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: QueryKnowledgeBaseV2Dto,
    @Req() req: any,
    @Query() query: unknown,
  ) {
    this.assertLegacyRequest(req, query, 'record', dto)
    return this.service.queryKnowledgeBase(id, req.user.id, dto)
  }

  private assertLegacyRequest(
    req: any,
    query: unknown,
    body: 'none' | 'record',
    value?: unknown,
    allowedQuery?: 'subject',
  ) {
    if (!req?.user?.roles?.includes('student') || req.user.activeRole !== 'student' || !Number.isSafeInteger(req.user.id) || req.user.id < 1) {
      throw new HttpException({ code: 'forbidden', message: '仅当前学生身份可访问 V2 对话兼容接口' }, 403)
    }
    if (!query || typeof query !== 'object' || Array.isArray(query)) {
      throw new BadRequestException({ code: 'invalid_command', message: 'V2 对话兼容接口查询无效' })
    }
    const queryKeys = Object.keys(query)
    if (allowedQuery === 'subject'
      ? queryKeys.length !== 1 || queryKeys[0] !== 'subject' || typeof (query as Record<string, unknown>).subject !== 'string' || !(query as Record<string, string>).subject.trim()
      : queryKeys.length !== 0) {
      throw new BadRequestException({ code: 'invalid_command', message: 'V2 对话兼容接口查询无效' })
    }
    const mode = process.env.STUDENT_V2_LEGACY_MODE
    if (mode === 'off') {
      throw new GoneException({ code: 'student_v2_gone', message: 'V2 对话接口已停用' })
    }
    if (mode === 'read_only' && req.method !== 'GET') {
      throw new ConflictException({ code: 'v2_archive_read_only', message: 'V2 历史对话仅供查看' })
    }
    if (body === 'none') {
      const contentLength = req?.headers?.['content-length']
      if (req?.headers?.['transfer-encoding'] !== undefined || (contentLength !== undefined && contentLength !== '0')) {
        throw new BadRequestException({ code: 'invalid_command', message: 'V2 对话只读请求不能携带 body' })
      }
    } else if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BadRequestException({ code: 'invalid_command', message: 'V2 对话命令 body 无效' })
    }
  }
}
