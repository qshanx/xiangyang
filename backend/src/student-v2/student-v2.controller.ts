import { Controller, Get, Post, Patch, Delete, Param, Body, ParseIntPipe, Req, Query, Inject, BadRequestException } from '@nestjs/common'
import { randomUUID } from 'crypto'
import { StudentV2Service } from './student-v2.service'
import { CreateSessionV2Dto, UpdateSessionV2Dto, SendMessageV2Dto, SelectKnowledgeBaseV2Dto, QueryKnowledgeBaseV2Dto, SubmitMessageFeedbackV2Dto } from './dto/student-v2.dto'
import { CONTENT_CATALOG, LEARNING_UNIT } from '../learning-core/public/v1'
import type { ContentCatalog, LearningMessage, LearningSourceCitation, LearningUnit } from '../learning-core/public/v1'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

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
  ) {}

  @Get('models')
  getAvailableModels() { return this.service.getAvailableModels() }

  // ─── 会话 ───

  @Get('sessions')
  getSessions(@Req() req: any) { return this.service.getSessions(req.user.id) }

  @Post('sessions')
  createSession(@Body() dto: CreateSessionV2Dto, @Req() req: any) {
    return this.service.createSession(req.user.id, dto)
  }

  @Patch('sessions/:id')
  updateSession(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSessionV2Dto, @Req() req: any) {
    return this.service.updateSession(id, req.user.id, dto)
  }

  @Delete('sessions/:id')
  deleteSession(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.service.deleteSession(id, req.user.id)
  }

  @Delete('sessions')
  clearAllSessions(@Req() req: any) {
    return this.service.clearAllSessions(req.user.id)
  }

  // ─── 消息 ───

  @Get('sessions/:id/messages')
  getMessages(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.service.getMessages(id, req.user.id)
  }

  @Post('sessions/:id/messages')
  async sendMessage(@Param('id', ParseIntPipe) id: number, @Body() dto: SendMessageV2Dto, @Req() req: any) {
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
    }
  }

  private toLegacySource(source: LearningSourceCitation) {
    return {
      citationLabel: source.citationLabel,
      knowledgeBaseId: this.readNumericRef(source.knowledgeBaseRef || '', 'knowledge-base'),
      knowledgeBaseName: source.knowledgeBaseName,
      documentId: this.readNumericRef(source.documentRef, 'document'),
      chunkId: source.chunkRef ? this.readNumericRef(source.chunkRef, 'chunk') : 0,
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
  submitMessageFeedback(
    @Param('messageId', ParseIntPipe) messageId: number,
    @Body() dto: SubmitMessageFeedbackV2Dto,
    @Req() req: any,
  ) {
    return this.service.submitMessageFeedback(messageId, req.user.id, dto)
  }

  // ─── 知识库（完全独立，不复用旧版逻辑） ───

  /** 获取当前学科下可用的知识库列表 */
  @Get('knowledge-bases')
  async getAvailableKnowledgeBases(@Req() req: any, @Query('subject') subject: string) {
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
  async getKnowledgeBaseOutline(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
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
  selectKnowledgeBase(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SelectKnowledgeBaseV2Dto,
    @Req() req: any,
  ) {
    return this.service.selectKnowledgeBase(id, req.user.id, dto)
  }

  /** 查询当前会话知识库（返回原始资料，不调用AI） */
  @Post('sessions/:id/query')
  queryKnowledgeBase(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: QueryKnowledgeBaseV2Dto,
    @Req() req: any,
  ) {
    return this.service.queryKnowledgeBase(id, req.user.id, dto)
  }
}
