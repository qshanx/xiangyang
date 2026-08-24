import { Injectable, Inject, NotFoundException, BadRequestException, ConflictException, Logger } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { createHash } from 'crypto'
import { CreateChatSessionDto, UpdateChatSessionDto, SendMessageDto } from './dto/chat-session.dto'
import { UpdateProfileDto } from './dto/profile.dto'
import { ChunkResult, RetrievalService } from '../rag/retrieval.service'
import { LlmService } from '../rag/llm.service'
import { EmbeddingService } from '../rag/embedding.service'
import { AiRouterService } from '../ai/ai-router.service'
import type { AttachmentInfo } from '../ai/ai-router.service'
import { SourceCitation, SourceCitationService } from '../rag/source-citation.service'
import { getStudentAccessibleKbIds } from './student-kb-access'
import { buildStudentGreetingReply, isStudentGreeting } from './student-greeting'
import {
  ChatGatewayRouting,
  STUDENT_V1_SSE_CHAT_GATEWAY_ROUTING,
} from '../learning-core/adapters/ai-gateway/chat-gateway-routing'
import type { LearningUnitEvidenceContext } from '../learning-core/compatibility/learning-unit-evidence-context'

class LearningEvidenceReplayRequired extends Error {}

type StudentV1LearningUnitMessage = {
  id: number
  sessionId: number
  role: string
  content: string
  sequence: number
  createdAt: Date | string
}

type StudentV1SendMessageResponse = {
  role: 'assistant'
  content: string
  sources: SourceCitation[]
  modelName: string
  debug?: Record<string, unknown>
  evidenceRefs?: string[]
  evidenceCorrelationId?: string
  stateVersion?: number
  userMessage?: StudentV1LearningUnitMessage
  assistantMessage?: StudentV1LearningUnitMessage & { sources?: SourceCitation[] }
}

type StudentV1RecordedTurn = {
  userMessage: StudentV1LearningUnitMessage
  assistantMessage: StudentV1LearningUnitMessage
  evidenceRefs: string[]
}

type StudentV1TurnPersistence =
  | { kind: 'recorded'; turn: StudentV1RecordedTurn }
  | { kind: 'replay'; response: StudentV1SendMessageResponse }

type StudentMessageStreamEvent =
  | { type: 'text_delta'; text: string }
  | {
      type: 'completed'
      content: string
      sources: SourceCitation[]
      stateVersion: number
      evidenceRefs?: string[]
      evidenceCorrelationId?: string
      userMessage?: StudentV1LearningUnitMessage
      assistantMessage?: StudentV1LearningUnitMessage & { sources?: SourceCitation[] }
    }

class StudentMessageStreamError extends Error {
  constructor(readonly code: string, message: string) {
    super(message)
    this.name = 'StudentMessageStreamError'
  }
}

/**
 * 学生端服务
 *
 * ═══ Phase24-F: 学生端模型选择器 ═══
 *   createSession() 自动选择第一个可用模型
 *   sendMessage() 按 selectedModelId 调用模型
 *   getAvailableModels() 返回学生端可见模型（无技术字段）
 */

@Injectable()
export class StudentService {
  private readonly logger = new Logger(StudentService.name)
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly retrieval: RetrievalService,
    private readonly llm: LlmService,
    private readonly embedder: EmbeddingService,
    private readonly aiRouter: AiRouterService,
    private readonly sourceCitations: SourceCitationService,
    @Inject(STUDENT_V1_SSE_CHAT_GATEWAY_ROUTING)
    private readonly streamGatewayRouting: ChatGatewayRouting = ChatGatewayRouting.disabled(),
  ) {}

  private async findGatewayStreamModel(modelId?: number): Promise<{
    id: number
    modelAlias: string
    maxTokens: number
  } | null> {
    const models: Array<{
      id: number
      provider: string
      modelCode: string
      maxTokensLimit: number | null
    }> = await this.prisma.aiModel.findMany({
      where: {
        ...(modelId ? { id: modelId } : {}),
        isActive: 1,
        allowStudentSelect: 1,
      },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        provider: true,
        modelCode: true,
        maxTokensLimit: true,
      },
    })
    for (const model of models) {
      const modelAlias = this.streamGatewayRouting.resolve(model)
      if (modelAlias) {
        return {
          id: model.id,
          modelAlias,
          maxTokens: model.maxTokensLimit || 65536,
        }
      }
    }
    return null
  }

  private normalizeKbIds(kbIds: number[]): number[] {
    return [...new Set(kbIds.filter(id => Number.isInteger(id) && id > 0))].sort((a, b) => a - b)
  }

  private parseSessionKbIds(value: string | null | undefined): number[] {
    try {
      const parsed = value ? JSON.parse(value) : []
      return Array.isArray(parsed) ? this.normalizeKbIds(parsed) : []
    } catch {
      return []
    }
  }

  private sameKbIds(left: number[], right: number[]): boolean {
    return left.length === right.length && left.every((id, index) => id === right[index])
  }

  private assertRequestKbIdsMatch(sessionKbIds: string | null | undefined, requestKbIds?: number[]) {
    if (requestKbIds === undefined) return
    const stored = this.parseSessionKbIds(sessionKbIds)
    const requested = this.normalizeKbIds(requestKbIds)
    if (!this.sameKbIds(stored, requested)) {
      throw new ConflictException({
        code: 'KB_CONTEXT_MISMATCH',
        message: '当前对话的知识库状态已变化，请刷新页面或新建对话',
      })
    }
  }

  private async persistUserMessage(
    sessionId: number,
    userId: number,
    expectedSessionKbIds: string | null,
    content: string,
    attachments?: unknown,
  ): Promise<number> {
    return this.prisma.$transaction(async tx => {
      const nextSeq = (await tx.chatMessage.count({ where: { sessionId } })) + 1
      const claimed = await tx.chatSession.updateMany({
        where: { id: sessionId, userId, selectedKbIds: expectedSessionKbIds },
        data: { totalMessages: nextSeq, updatedAt: new Date() },
      })
      if (claimed.count !== 1) {
        throw new ConflictException({
          code: 'KB_CONTEXT_MISMATCH',
          message: '当前对话的知识库状态已变化，请刷新页面或新建对话',
        })
      }
      await tx.chatMessage.create({
        data: {
          sessionId,
          role: 'user',
          content,
          sequence: nextSeq,
          attachments: attachments as any,
        },
      })
      return nextSeq
    })
  }

  // ─── 学生端可用AI模型 ───
  async getAvailableModels() {
    const models = await this.prisma.aiModel.findMany({
      where: {
        isActive: 1,
        allowStudentSelect: 1,
        connectionStatus: 1,
      },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        name: true,
        displayName: true,
        usageTag: true,
      },
    })

    return models.map(m => ({
      id: m.id,
      displayName: m.displayName || m.name,
      usageTag: m.usageTag || null,
      label: m.usageTag
        ? `${m.displayName || m.name} - ${m.usageTag}`
        : (m.displayName || m.name),
    }))
  }

  /** 获取第一个可用模型（用于会话默认） */
  private async getFirstAvailableModel(): Promise<number | null> {
    const model = await this.prisma.aiModel.findFirst({
      where: { isActive: 1, allowStudentSelect: 1, connectionStatus: 1 },
      orderBy: { sortOrder: 'asc' },
      select: { id: true },
    })
    return model?.id ?? null
  }

  /** 检查模型是否对学生可用 */
  private async isModelAvailableForStudent(modelId: number): Promise<boolean> {
    const model = await this.prisma.aiModel.findFirst({
      where: {
        id: modelId,
        isActive: 1,
        allowStudentSelect: 1,
        connectionStatus: 1,
      },
    })
    return !!model
  }

  /** 获取可用的降级模型ID */
  private async getFallbackModel(modelId: number): Promise<number | null> {
    const model = await this.prisma.aiModel.findUnique({
      where: { id: modelId },
      select: { fallbackModelId: true },
    })
    if (model?.fallbackModelId) {
      const available = await this.isModelAvailableForStudent(model.fallbackModelId)
      if (available) return model.fallbackModelId
    }
    return this.getFirstAvailableModel()
  }

  // ─── Chat Sessions ───
  async getSessions(userId: number, subject?: string) {
    const where: any = { userId, status: 1 }
    if (subject) where.subject = subject
    return this.prisma.chatSession.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { messages: true } },
        selectedModel: { select: { id: true, name: true, displayName: true, usageTag: true } },
      },
    })
  }

  async createSession(userId: number, dto: CreateChatSessionDto) {
    let modelId = dto.modelId ?? null
    if (modelId) {
      const available = await this.isModelAvailableForStudent(modelId)
      if (!available) modelId = null
    }
    if (!modelId) {
      modelId = await this.getFirstAvailableModel()
    }

    const data: any = {
      userId,
      title: dto.title || `关于${dto.subject}的对话`,
      subject: dto.subject,
      grade: dto.grade,
      selectedModelId: modelId,
    }
    if (dto.kbIds && dto.kbIds.length > 0) {
      const validIds = await this.filterAccessibleKbIds(userId, dto.kbIds)
      if (validIds.length !== dto.kbIds.length) {
        this.logger.log(`[createSession] 过滤无效KB: 传入=${JSON.stringify(dto.kbIds)} 有效=${JSON.stringify(validIds)}`)
      }
      if (validIds.length > 0) {
        data.selectedKbIds = JSON.stringify(validIds)
      }
    }
    return this.prisma.chatSession.create({
      data,
      include: {
        selectedModel: { select: { id: true, name: true, displayName: true, usageTag: true } },
      },
    })
  }

  async updateSession(id: number, userId: number, dto: UpdateChatSessionDto) {
    const session = await this.prisma.chatSession.findFirst({
      where: { id, userId },
      include: { _count: { select: { messages: true } } },
    })
    if (!session) throw new NotFoundException('对话不存在')

    const data: any = {}
    if (dto.title !== undefined) data.title = dto.title
    if (dto.kbIds !== undefined) {
      const nextKbIds = this.normalizeKbIds(await this.filterAccessibleKbIds(userId, dto.kbIds))
      const currentKbIds = this.parseSessionKbIds(session.selectedKbIds)
      const kbChanged = !this.sameKbIds(currentKbIds, nextKbIds)
      const messageCount = Math.max(session.totalMessages, session._count.messages)
      if (messageCount > 0 && kbChanged) {
        throw new ConflictException({
          code: 'KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION',
          message: '切换知识库需要新建对话，旧对话记录将保留',
        })
      }
      data.selectedKbIds = JSON.stringify(nextKbIds)
      if (kbChanged) {
        const updated = await this.prisma.chatSession.updateMany({
          where: {
            id,
            userId,
            totalMessages: 0,
            selectedKbIds: session.selectedKbIds,
          },
          data,
        })
        if (updated.count !== 1) {
          throw new ConflictException({
            code: 'KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION',
            message: '切换知识库需要新建对话，旧对话记录将保留',
          })
        }
        return this.prisma.chatSession.findUnique({ where: { id } })
      }
    }

    return this.prisma.chatSession.update({ where: { id }, data })
  }

  async deleteSession(id: number, userId: number) {
    const session = await this.prisma.chatSession.findFirst({ where: { id, userId } })
    if (!session) throw new NotFoundException('对话不存在')
    await this.prisma.chatSession.update({ where: { id }, data: { status: 0 } })
    return { message: '删除成功' }
  }

  /**
   * 清空当前用户的所有AI会话记录（包括消息、记忆）
   */
  async clearAllSessions(userId: number) {
    const sessions = await this.prisma.chatSession.findMany({
      where: { userId },
      select: { id: true },
    })
    const sessionIds = sessions.map(s => s.id)
    if (sessionIds.length === 0) {
      return { message: '当前没有对话记录', deletedCount: 0 }
    }

    // 删除所有消息（ChatMessage onDelete Cascade 可能已生效，但显式删除更安全）
    await this.prisma.chatMessage.deleteMany({
      where: { sessionId: { in: sessionIds } },
    })

    // 删除所有会话
    await this.prisma.chatSession.deleteMany({
      where: { id: { in: sessionIds } },
    })

    this.logger.log(`用户 ${userId} 已清空所有AI会话记录，共 ${sessionIds.length} 条会话`)
    return { message: `已清空所有AI历史对话，共清除 ${sessionIds.length} 条会话`, deletedCount: sessionIds.length }
  }

  // ─── 切换会话模型 ───
  async setSessionModel(sessionId: number, userId: number, modelId: number) {
    const session = await this.prisma.chatSession.findFirst({ where: { id: sessionId, userId } })
    if (!session) throw new NotFoundException('对话不存在')

    const available = await this.isModelAvailableForStudent(modelId)
    if (!available) throw new BadRequestException('该模型不可用')

    return this.prisma.chatSession.update({
      where: { id: sessionId },
      data: { selectedModelId: modelId },
      select: { id: true, selectedModelId: true },
    })
  }

  // ─── 消息 ───
  async getMessages(sessionId: number, userId: number) {
    const session = await this.prisma.chatSession.findFirst({ where: { id: sessionId, userId } })
    if (!session) throw new NotFoundException('对话不存在')
    return this.prisma.chatMessage.findMany({
      where: { sessionId },
      orderBy: { sequence: 'asc' },
    })
  }

  private async filterAccessibleKbIds(userId: number, kbIds: number[]): Promise<number[]> {
    const uniqueIds = [...new Set(kbIds.filter(id => Number.isInteger(id) && id > 0))]
    if (uniqueIds.length === 0) return []
    const accessibleIds = await getStudentAccessibleKbIds(this.prisma, userId)
    const activeKbs = await this.prisma.knowledgeBase.findMany({
      where: { id: { in: uniqueIds.filter(id => accessibleIds.has(id)) }, isActive: 1 },
      select: { id: true },
    })
    const activeIds = new Set(activeKbs.map(kb => kb.id))
    return uniqueIds.filter(id => activeIds.has(id))
  }

  private async getAuthorizedSourceDocument(userId: number, documentId: number, expectedFileHash?: string) {
    const document = await this.prisma.knowledgeDocument.findUnique({
      where: { id: documentId },
      include: { knowledgeBase: { select: { id: true, name: true, isActive: true } } },
    })
    if (!document || document.knowledgeBase.isActive !== 1) throw new NotFoundException('来源不存在')
    const accessibleIds = await getStudentAccessibleKbIds(this.prisma, userId)
    if (!accessibleIds.has(document.knowledgeBaseId)) throw new NotFoundException('来源不存在')
    if (expectedFileHash && document.fileHash !== expectedFileHash) throw new NotFoundException('该来源对应的教材版本已更新')
    return document
  }

  async getSourcePreview(userId: number, documentId: number, chunkId: number, expectedFileHash?: string) {
    const document = await this.getAuthorizedSourceDocument(userId, documentId, expectedFileHash)
    const chunk = chunkId > 0
      ? await this.prisma.knowledgeChunk.findFirst({ where: { id: chunkId, documentId } })
      : null
    if (chunkId > 0 && !chunk) throw new NotFoundException('来源不存在')

    const blockIndices = Array.isArray((chunk?.blockIdRange as any)?.blockIndices)
      ? (chunk?.blockIdRange as any).blockIndices.filter((index: unknown) => Number.isInteger(index))
      : []
    const blocks = await this.prisma.documentBlock.findMany({
      where: {
        documentId,
        isPreviewVisible: true,
        ...(blockIndices.length > 0 ? { blockIndex: { in: blockIndices } } : {}),
      },
      orderBy: { blockIndex: 'asc' },
      take: blockIndices.length > 0 ? blockIndices.length : 20,
      select: { content: true },
    })
    const content = blocks.length > 0
      ? blocks.map(block => block.content).join('\n\n')
      : (chunk?.content || '该来源暂无可预览的原文块。')
    const result: ChunkResult = {
      chunkId,
      documentId,
      fileName: document.fileName,
      content,
      score: 1,
      knowledgeBaseId: document.knowledgeBaseId,
    }
    const [citation] = await this.sourceCitations.resolve([result])
    return { source: citation || null, content }
  }

  async getSourceFileDocument(userId: number, documentId: number, expectedFileHash?: string) {
    const document = await this.getAuthorizedSourceDocument(userId, documentId, expectedFileHash)
    return {
      filePath: document.filePath,
      fileName: document.fileName,
      fileType: document.fileType,
      fileSizeBytes: document.fileSizeBytes,
      fileHash: document.fileHash,
    }
  }

  // ─── Send Message with selected model ───
  async sendMessage(
    sessionId: number,
    userId: number,
    dto: SendMessageDto,
    studentName?: string,
    evidenceContext?: LearningUnitEvidenceContext,
  ): Promise<StudentV1SendMessageResponse> {
    const session = await this.prisma.chatSession.findFirst({
      where: { id: sessionId, userId },
      include: { selectedModel: { select: { id: true, displayName: true, usageTag: true } } },
    })
    if (!session) throw new NotFoundException('对话不存在')
    this.assertRequestKbIdsMatch(session.selectedKbIds, dto.kbIds)

    const replay = await this.findLearningUnitEvidenceReplay(
      sessionId,
      userId,
      dto,
      studentName,
      evidenceContext,
    )
    if (replay) return replay

    let answer: string
    let llmCalled = false
    let fallbackUsed = false
    let llmError = ''
    let retrievedChunkCount = 0
    let llmLatencyMs = 0
    let responseLength = 0
    let candidateSources: SourceCitation[] = []

    const subjectInfo = session.subject || '数学'

    // Get selected KBs
    let selectedKbIds = this.parseSessionKbIds(session.selectedKbIds)
    selectedKbIds = await this.filterAccessibleKbIds(userId, selectedKbIds)
    this.logger.log('[STUDENT_RAG_TRACE] sessionId=' + sessionId + ' raw_selectedKbIds=' + JSON.stringify(selectedKbIds) + ' subject=' + (session.subject || '') + ' grade=' + (session.grade || ''))

    let kbList: any[] = []
    let kbNames: string[] = []

    if (selectedKbIds.length > 0) {
      kbList = await this.prisma.knowledgeBase.findMany({
        where: { id: { in: selectedKbIds }, isActive: 1 },
      })
      kbNames = kbList.map(kb => kb.name)
      this.logger.log(`[KB_SELECTED_DEBUG] sessionId=${sessionId} selectedKbIds=${JSON.stringify(selectedKbIds)} kbNames=${JSON.stringify(kbNames)}`)
      this.logger.log('[STUDENT_RAG_TRACE] kb_details=' + JSON.stringify(kbList.map(k => ({ id: k.id, name: k.name, subjectId: k.subjectId, gradeId: k.gradeId }))))

      const validIds = kbList.map(kb => kb.id)
      const invalidIds = selectedKbIds.filter(id => !validIds.includes(id))
      if (invalidIds.length > 0) {
        this.logger.warn('[STUDENT_RAG_TRACE] invalid_kb_ids_removed old=' + JSON.stringify(selectedKbIds) + ' new=' + JSON.stringify(validIds))
        await this.prisma.chatSession.update({
          where: { id: sessionId },
          data: { selectedKbIds: JSON.stringify(validIds) },
        })
      }
    }

    // instructionPrompts, instructionNames, instructionPromptSource from KB bindings
    let instructionPrompts: string[] = []
    let instructionNames: string[] = []
    let instructionPromptSource = 'none'

    if (selectedKbIds.length > 0) {
      const bindings = await this.prisma.knowledgeBaseInstruction.findMany({
        where: {
          knowledgeBaseId: { in: selectedKbIds },
          isDefault: 1,
        },
        include: {
          instruction: { select: { id: true, name: true, systemPrompt: true, status: true } },
        },
      })
      const seenInsIds = new Set<number>()
      for (const b of bindings) {
        if (b.instruction.status === 1 && !seenInsIds.has(b.instruction.id)) {
          seenInsIds.add(b.instruction.id)
          if (b.instruction.systemPrompt && b.instruction.systemPrompt.length > 5) {
            instructionPrompts.push(b.instruction.systemPrompt)
            instructionNames.push(b.instruction.name)
          }
        }
      }
      if (instructionPrompts.length > 0) {
        instructionPromptSource = 'KnowledgeBaseInstruction'
      } else {
        instructionPromptSource = 'safeDefaultInstruction'
      }
    } else {
      instructionPromptSource = 'safeDefaultInstruction'
    }

    this.logger.log(`[STUDENT_INSTRUCTION_DEBUG] sessionId=${sessionId}`)
    this.logger.log(`[STUDENT_INSTRUCTION_DEBUG] selectedKbIds=${JSON.stringify(selectedKbIds)}`)
    this.logger.log(`[STUDENT_INSTRUCTION_DEBUG] instructionPromptCount=${instructionPrompts.length}`)
    this.logger.log(`[STUDENT_INSTRUCTION_DEBUG] instructionPromptNames=${JSON.stringify(instructionNames)}`)
    this.logger.log(`[STUDENT_INSTRUCTION_DEBUG] instructionPromptSource=${instructionPromptSource}`)
    this.logger.log(`[STUDENT_INSTRUCTION_DEBUG]
.substring(0, 1000)})`)


    // ═══ Phase24-G.3: 读取对话历史上下文 ═══
    const historyMessages = await this.buildConversationHistory(sessionId)

    // Phase26-B: 非流式路径也解析附件内容
    let llmQuestion = dto.content
    if (dto.attachments && dto.attachments.length > 0) {
      try {
        const result = await this.aiRouter.parseAttachments(dto.attachments as AttachmentInfo[])
        llmQuestion = this.aiRouter.buildEnrichedQuestion(dto.content, result.parsed, result.textSections)
      } catch (e: any) {
        this.logger.warn(`[sendMessage] 附件解析失败: ${e.message}`)
      }
    }
    // Phase24-F: 确定使用的模型
    let activeModelId = session.selectedModelId
    let activeModel = session.selectedModel
    if (activeModelId) {
      const available = await this.isModelAvailableForStudent(activeModelId)
      if (!available) {
        this.logger.warn(`[sendMessage] 会话 ${sessionId} 模型 ${activeModelId} 不可用，自动降级`)
        activeModelId = null
        activeModel = null
      }
    }
    if (!activeModelId) {
      activeModelId = await this.getFirstAvailableModel()
      if (activeModelId) {
        await this.prisma.chatSession.update({ where: { id: sessionId }, data: { selectedModelId: activeModelId } })
        const freshModel = await this.prisma.aiModel.findUnique({ where: { id: activeModelId }, select: { id: true, displayName: true, usageTag: true } })
        activeModel = freshModel
      }
    }


    const logStartTime = Date.now()
    this.logger.log(`[sendMessage] sessionId=${sessionId} userId=${userId}`)
    this.logger.log(`[sendMessage] question=${dto.content}`)
    this.logger.log(`[sendMessage] selectedModelId=${activeModelId}`)
    if (activeModelId) {
      const modelInfo = await this.prisma.aiModel.findUnique({
        where: { id: activeModelId },
        select: { displayName: true, usageTag: true, provider: true, modelCode: true },
      })
      if (modelInfo) {
        this.logger.log(`[sendMessage] selectedModelName=${modelInfo.displayName}`)
        this.logger.log(`[sendMessage] provider=${modelInfo.provider}`)
        this.logger.log(`[sendMessage] modelCode=${modelInfo.modelCode}`)
        ;(session as any)._modelProvider = modelInfo.provider
        ;(session as any)._modelCode = modelInfo.modelCode
      }
    }
    this.logger.log(`[sendMessage] selectedKbIds=${JSON.stringify(selectedKbIds)}`)

    if (!dto.attachments?.length && isStudentGreeting(dto.content)) {
      answer = buildStudentGreetingReply()
      responseLength = answer.length
      this.logger.log('[sendMessage] 本地问候语回复')
    } else if (selectedKbIds.length === 0) {
      // ★ 重构：未选择知识库时，禁止AI回答
      answer = '请先选择知识库。当前没有可引用资料，无法回答。'
      this.logger.warn('[sendMessage] 未选择知识库，拒绝回答')
    } else {
      if (!(await this.embedder.areKnowledgeBasesReady(selectedKbIds))) {
        answer = '当前知识库的语义索引尚未就绪，请稍后再试或联系老师重建索引。'
        this.logger.warn(`[sendMessage] KB embedding not ready: ${JSON.stringify(selectedKbIds)}`)
      } else {
        const validDocIds = (await this.prisma.knowledgeDocument.findMany({
        where: { knowledgeBaseId: { in: selectedKbIds }, qualityStatus: { not: 3 } },
        select: { id: true, fileName: true },
      }))
      this.logger.log('[STUDENT_RAG_TRACE] rag_entry selectedKbIds=' + JSON.stringify(selectedKbIds) +
        ' validDocIds=' + JSON.stringify(validDocIds.map(d => ({ id: d.id, file: d.fileName?.substring(0, 40) }))) +
        ' question=' + (dto.content || '').substring(0, 100))
      const validIdList = validDocIds.map(d => d.id)
      if (validIdList.length === 0) {
        this.logger.warn(`[sendMessage] 所有文档均为 FAIL，跳过 RAG`)
        answer = '当前选择的知识库未能完整读取，暂时无法准确回答。'
      } else {
        this.logger.log(`[sendMessage] 可用文档 ${validIdList.length} 个（排除 qualityStatus=3）`)
        const chunks = await this.retrieval.retrieve(dto.content, selectedKbIds, 10, validIdList.length > 0 ? validIdList : undefined)
        candidateSources = await this.sourceCitations.resolve(chunks)
        retrievedChunkCount = chunks.length
        this.logger.log(`[sendMessage] retrievedChunkCount=${chunks.length}`)
        for (let _ci = 0; _ci < chunks.length; _ci++) {
          this.logger.log('[STUDENT_RAG_TRACE] matched_chunk idx=' + _ci +
            ' docId=' + chunks[_ci].documentId +
            ' kbId=' + chunks[_ci].knowledgeBaseId +
            ' file=' + (chunks[_ci].fileName || '').substring(0, 50) +
            ' score=' + (chunks[_ci]as any).score?.toFixed(2) +
            ' preview=' + (chunks[_ci].content || '').substring(0, 80).replace(/\n/g, ' '))
        }

        if (chunks.length > 0) {
          if (activeModelId) {
            const modelLabel = activeModel
              ? (activeModel.usageTag ? `${activeModel.displayName} - ${activeModel.usageTag}` : (activeModel.displayName || 'AI老师'))
              : 'AI老师'
            const llmStartTime = Date.now()
            try {
              const answerOptions = { instructionPrompts: instructionPrompts.length > 0 ? instructionPrompts : undefined, instructionNames: instructionNames.length > 0 ? instructionNames : undefined, instructionPromptSource, subject: subjectInfo, teacherName: modelLabel, studentName, historyMessages: historyMessages.length > 0 ? historyMessages : undefined }
              const result = await this.llm.answerWithModel(llmQuestion, chunks, activeModelId, answerOptions)
              answer = result.content
              llmCalled = true
              responseLength = result.content.length
              llmLatencyMs = Date.now() - llmStartTime
            } catch (e: any) {
              llmCalled = false
              llmLatencyMs = Date.now() - llmStartTime
              llmError = e.message || '未知错误'
              this.logger.warn(`[sendMessage] 主模型调用失败，尝试降级: ${llmError}`)
              try {
                const fallbackResult = await this.llm.answer(dto.content, chunks)
                answer = fallbackResult.content
                fallbackUsed = true
                this.logger.log(`[sendMessage] 降级成功，使用answer()回退`)
              } catch (fallbackErr: any) {
                fallbackUsed = false
                this.logger.warn(`[sendMessage] 降级也失败: ${fallbackErr.message}`)
                answer = '当前老师暂时无法回答，请稍后再试。'
              }
            }
          } else {
            this.logger.log(`[sendMessage] 无可用模型，使用默认策略 fallbackUsed=true`)
            const result = await this.llm.answer(dto.content, chunks)
            answer = result.content
            fallbackUsed = true
          }
        } else {
          // ★ 重构：知识库未找到内容，不调用LLM
          const chapterPattern = /第[一二三四五六七八九十]+章|第\s*\d+\s*章/g
          const hasChapterRef = chapterPattern.test(dto.content)
          if (hasChapterRef) {
            answer = '当前选择的知识库中没有找到关于你指定的章节的内容，因此无法回答。'
            this.logger.log(`[sendMessage] retrievedChunkCount=0，用户指定了章节但未检索到相关内容`)
          } else {
            answer = '当前选择的知识库中没有找到支持该问题的内容，因此无法回答。'
            this.logger.log(`[sendMessage] retrievedChunkCount=0，未检索到相关内容`)
          }
        }
      }
      }
    }

    const logEndTime = Date.now()

    const modelLabel = activeModel
      ? (activeModel.usageTag ? `${activeModel.displayName} - ${activeModel.usageTag}` : (activeModel.displayName || 'AI老师'))
      : 'AI老师'

    const responseSources = this.sourceCitations.selectForAnswer(answer, candidateSources)

    // 来源作为结构化字段返回，不拼进正文
    const reply = answer

    // Phase24-G.0: 打印汇总日志
    const totalLatency = logEndTime - logStartTime
    this.logger.log(`[sendMessage] === AI调用检测汇总 ===`)
    this.logger.log(`[sendMessage] llmCalled=${llmCalled}`)
    this.logger.log(`[sendMessage] fallbackUsed=${fallbackUsed}`)
    this.logger.log(`[sendMessage] retrievedChunkCount=${retrievedChunkCount}`)
    this.logger.log(`[sendMessage] llmLatencyMs=${llmLatencyMs}`)
    this.logger.log(`[sendMessage] responseLength=${responseLength}`)
    this.logger.log(`[sendMessage] totalLatencyMs=${totalLatency}`)
    this.logger.log(`[sendMessage] llmError=${llmError || '无'}`)
    this.logger.log(`[sendMessage] ========================`)
    this.logger.log(`[sendMessage] 最终回答前200字: ${answer.substring(0, 200)}`)

    const persistence = await this.persistLearningUnitTurn({
      sessionId,
      userId,
      expectedSessionKbIds: session.selectedKbIds,
      dto,
      studentName,
      assistantContent: reply,
      responseSources,
      evidenceContext,
    })
    if (persistence.kind === 'replay') return persistence.response
    const transactionResult = persistence.turn

    // Phase24-G.0: 返回调试字段
    const response: StudentV1SendMessageResponse = {
      role: 'assistant',
      content: reply,
      sources: responseSources,
      modelName: modelLabel,
      debug: {
        llmCalled,
        fallbackUsed,
        selectedModelId: activeModelId,
        provider: (session as any)._modelProvider || null,
        modelCode: (session as any)._modelCode || null,
        retrievedChunkCount,
        instructionPromptCount: instructionPrompts.length,
        instructionPromptUsed: instructionPrompts.length > 0,
        instructionPromptNames: instructionNames,
        instructionPromptSource,
        llmLatencyMs,
        responseLength,
        error: llmError || undefined,
      },
    }
    return this.attachLearningUnitEvidenceMetadata(response, {
      ...transactionResult,
      evidenceCorrelationId: evidenceContext?.correlationId,
      stateVersion: transactionResult.assistantMessage.sequence,
    })
  }

  private async persistLearningUnitTurn(input: {
    sessionId: number
    userId: number
    expectedSessionKbIds: string | null
    dto: SendMessageDto
    studentName?: string
    assistantContent: string
    responseSources: SourceCitation[]
    evidenceContext?: LearningUnitEvidenceContext
  }): Promise<StudentV1TurnPersistence> {
    const {
      sessionId,
      userId,
      expectedSessionKbIds,
      dto,
      studentName,
      assistantContent,
      responseSources,
      evidenceContext,
    } = input
    try {
      const turn = await this.prisma.$transaction(async tx => {
        const nextSeq = (await tx.chatMessage.count({ where: { sessionId } })) + 1
        const claimed = await tx.chatSession.updateMany({
          where: { id: sessionId, userId, selectedKbIds: expectedSessionKbIds },
          data: { totalMessages: nextSeq + 1, updatedAt: new Date() },
        })
        if (claimed.count !== 1) {
          throw new ConflictException({
            code: 'KB_CONTEXT_MISMATCH',
            message: '当前对话的知识库状态已变化，请刷新页面或新建对话',
          })
        }
        const userMessage = await tx.chatMessage.create({
          data: {
            sessionId,
            role: 'user',
            content: dto.content,
            sequence: nextSeq,
            attachments: dto.attachments as any,
          },
        })
        const assistantMessage = await tx.chatMessage.create({
          data: {
            sessionId,
            role: 'assistant',
            content: assistantContent,
            sequence: nextSeq + 1,
            sources: responseSources as any,
          },
        })
        let evidenceRefs: string[] = []
        if (evidenceContext?.record) {
          const contentRefs = [...new Set(responseSources.flatMap(source => [
            source.knowledgeBaseId ? `knowledge-base:${source.knowledgeBaseId}` : '',
            source.documentId ? `document:${source.documentId}` : '',
            source.chunkId ? `chunk:${source.chunkId}` : '',
          ]).filter(Boolean))]
          const receipt = await evidenceContext.record(tx, [{
            idempotencyKey: evidenceContext.idempotencyKey,
            learnerRef: `student:${userId}`,
            behaviorType: 'tutor_answered',
            source: { type: 'learning_unit', ref: evidenceContext.conversationRef },
            contentRefs,
            knowledgePointRefs: [],
            occurredAt: evidenceContext.occurredAt,
            result: { status: 'completed', stateVersion: nextSeq + 1 },
            evidence: {
              refs: [
                `student-v1-message:${userMessage.id}`,
                `student-v1-message:${assistantMessage.id}`,
              ],
              inputHash: this.hashLearningUnitAskInput(dto, studentName),
            },
          }], {
            requestId: evidenceContext.requestId,
            correlationId: evidenceContext.correlationId,
            ...(evidenceContext.causationId ? { causationId: evidenceContext.causationId } : {}),
          })
          const result = receipt.results[0]
          if (result.status !== 'recorded') throw new LearningEvidenceReplayRequired()
          evidenceRefs = [result.evidenceRef]
        }
        return { userMessage, assistantMessage, evidenceRefs }
      })
      return { kind: 'recorded', turn }
    } catch (error) {
      if (!(error instanceof LearningEvidenceReplayRequired)
        && !this.isPrismaUniqueConflict(error)) throw error
      const replay = await this.findLearningUnitEvidenceReplay(
        sessionId,
        userId,
        dto,
        studentName,
        evidenceContext,
      )
      if (replay) return { kind: 'replay', response: replay }
      if (error instanceof LearningEvidenceReplayRequired) {
        throw new ConflictException({
          code: 'LEARNING_EVIDENCE_IDEMPOTENCY_CONFLICT',
          message: '学习事实幂等键已被不同内容使用',
        })
      }
      throw error
    }
  }

  private async findLearningUnitEvidenceReplay(
    sessionId: number,
    userId: number,
    dto: SendMessageDto,
    studentName: string | undefined,
    evidenceContext: LearningUnitEvidenceContext | undefined,
  ): Promise<StudentV1SendMessageResponse | null> {
    if (!evidenceContext?.query) return null
    const query = await evidenceContext.query({
      learnerRef: `student:${userId}`,
      idempotencyKey: evidenceContext.idempotencyKey,
      limit: 1,
    })
    const record = query.records[0]
    if (!record) return null
    if (record.behaviorType !== 'tutor_answered'
      || record.source.ref !== evidenceContext.conversationRef
      || record.evidence?.inputHash !== this.hashLearningUnitAskInput(dto, studentName)) {
      throw new ConflictException({
        code: 'LEARNING_EVIDENCE_IDEMPOTENCY_CONFLICT',
        message: '学习事实幂等键已被不同内容使用',
      })
    }
    const messageIds = (record.evidence.refs || [])
      .map(ref => this.readLearningUnitEvidenceMessageId(ref))
    if (messageIds.length !== 2) throw new Error('learning_evidence_message_refs_invalid')
    const messages = await this.prisma.chatMessage.findMany({
      where: { sessionId, id: { in: messageIds } },
      orderBy: { sequence: 'asc' },
    })
    const userMessage = messages.find(message => message.role === 'user')
    const assistantMessage = messages.find(message => message.role === 'assistant')
    if (!userMessage || !assistantMessage) throw new Error('learning_evidence_messages_not_found')
    const normalizedAssistantMessage = {
      ...assistantMessage,
      sources: (assistantMessage.sources || []) as unknown as SourceCitation[],
    }
    const response: StudentV1SendMessageResponse = {
      role: 'assistant',
      content: assistantMessage.content,
      sources: normalizedAssistantMessage.sources,
      modelName: 'Seven老师',
    }
    return this.attachLearningUnitEvidenceMetadata(response, {
      userMessage,
      assistantMessage: normalizedAssistantMessage,
      evidenceRefs: [record.evidenceRef],
      evidenceCorrelationId: record.correlationId,
      stateVersion: record.result.stateVersion || assistantMessage.sequence,
    })
  }

  private hashLearningUnitAskInput(dto: SendMessageDto, studentName?: string): string {
    return createHash('sha256').update(JSON.stringify({
      content: dto.content,
      kbIds: dto.kbIds ? this.normalizeKbIds(dto.kbIds) : null,
      attachments: dto.attachments || [],
      studentName: studentName || null,
    })).digest('hex')
  }

  private readLearningUnitEvidenceMessageId(ref: string): number {
    const prefix = 'student-v1-message:'
    const value = Number(ref.slice(prefix.length))
    if (!ref.startsWith(prefix) || !Number.isInteger(value) || value <= 0) {
      throw new Error('learning_evidence_message_ref_invalid')
    }
    return value
  }

  private isPrismaUniqueConflict(error: unknown): boolean {
    return Boolean(error && typeof error === 'object' && 'code' in error && error.code === 'P2002')
  }

  private attachLearningUnitEvidenceMetadata(
    response: StudentV1SendMessageResponse,
    metadata: Pick<
      StudentV1SendMessageResponse,
      'evidenceRefs' | 'evidenceCorrelationId' | 'stateVersion' | 'userMessage' | 'assistantMessage'
    >,
  ): StudentV1SendMessageResponse {
    for (const [key, value] of Object.entries(metadata)) {
      if (value !== undefined) Object.defineProperty(response, key, { value })
    }
    return response
  }


  // ═══ Phase24-G.3: 构建对话历史上下文 ═══
  private async buildConversationHistory(sessionId: number, excludeMessageId?: number) {
    const where: any = { sessionId, role: { in: ['user', 'assistant'] } }
    if (excludeMessageId) {
      where.id = { not: excludeMessageId }
    }

    const recentMessages = await this.prisma.chatMessage.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 12,
    })

    // Reverse to chronological order
    recentMessages.reverse()

    const historyMessages: Array<{ role: 'user' | 'assistant'; content: string }> = []
    for (const msg of recentMessages) {
      let content = msg.content || ''
            // Clean: remove old prefix lines (emoji headers, 引用来源, etc.)
      // Using simple string-based approach to avoid encoding issues
      const lines = content.split('\n')
      const cleanedLines: string[] = []
      let inReferenceSection = false
      for (const line of lines) {
        if (line.includes('━━━ 引用来源') || line.includes('引用来源')) {
          inReferenceSection = true
          break
        }
        if (line.startsWith('📌') || line.startsWith('🧠') || line.startsWith('🗂️') || line.startsWith('📝')) {
          continue
        }
        if (line.startsWith('📄 来源：') || line.startsWith('  [chunkId=') || line.startsWith('  · ')) {
          continue
        }
        if (line.startsWith('⚠️')) continue
        cleanedLines.push(line)
      }
      content = cleanedLines.join('\n').trim()
      // Remove debug JSON at the end if present
      const debugIdx = content.indexOf('{"llmCalled"')
      if (debugIdx > -1) content = content.substring(0, debugIdx).trim()
if (content && content.length > 0) {
        historyMessages.push({
          role: msg.role as 'user' | 'assistant',
          content: content.length > 1500 ? content.substring(0, 1500) : content,
        })
      } else if (msg.role === 'user' && msg.attachments && Array.isArray(msg.attachments) && msg.attachments.length > 0) {
        const att = msg.attachments as any; const attNames = att.map((a) => a.fileName || '文件').join('、');
        historyMessages.push({ role: 'user', content: '[上传了文件：' + attNames + ']' });
      }
    }

    // Total history context cap: 6000 chars
    let totalChars = 0
    const capped: Array<{ role: 'user' | 'assistant'; content: string }> = []
    for (const h of historyMessages) {
      if (totalChars + h.content.length > 6000) {
        const remaining = 6000 - totalChars
        if (remaining > 100) {
          capped.push({ role: h.role, content: h.content.substring(0, remaining) })
        }
        break
      }
      capped.push(h)
      totalChars += h.content.length
    }

    // Log
    const lastRoles = capped.slice(-6).map(m => m.role)
    this.logger.log('[CONTEXT_HISTORY_DEBUG] sessionId=' + sessionId)
    this.logger.log('[CONTEXT_HISTORY_DEBUG] historyMessageCount=' + capped.length)
    this.logger.log('[CONTEXT_HISTORY_DEBUG] historyLastRoles=' + JSON.stringify(lastRoles))
    this.logger.log('[CONTEXT_HISTORY_DEBUG] historyTotalChars=' + totalChars)
    const preview = capped.map(m => '[' + m.role + '] ' + m.content.substring(0, 80)).join('\n').substring(0, 1000)
    this.logger.log('[CONTEXT_HISTORY_DEBUG] historyPreview前1000字: ' + preview)

    return capped
  }

  // ─── Profile ───
  async getProfile(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { studentProfile: true, roles: { include: { role: true } } },
    })
    if (!user) throw new NotFoundException('用户不存在')
    return {
      id: user.id, username: user.username, name: user.name, phone: user.phone,
      grade: user.studentProfile?.gradeId || null, school: user.studentProfile?.schoolName || '',
      learningGoal: user.studentProfile?.learningGoal || '',
      createdAt: user.createdAt, roles: user.roles.map(r => r.role.name),
    }
  }

  async updateProfile(userId: number, dto: UpdateProfileDto) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    if (!user) throw new NotFoundException('用户不存在')
    if (dto.name) await this.prisma.user.update({ where: { id: userId }, data: { name: dto.name } })
    const profileData: any = {}
    if (dto.gradeId !== undefined) profileData.gradeId = dto.gradeId
    if (dto.school !== undefined) profileData.schoolName = dto.school
    if (dto.learningGoal !== undefined) profileData.learningGoal = dto.learningGoal
    const existingProfile = await this.prisma.studentProfile.findUnique({ where: { userId } })
    if (existingProfile && Object.keys(profileData).length > 0) {
      await this.prisma.studentProfile.update({ where: { userId }, data: profileData })
    }
    return { message: '资料更新成功' }
  }

  async getActiveSubjects() {
    return this.prisma.subject.findMany({ where: { isActive: 1 }, orderBy: { sortOrder: 'asc' } })
  }

  async getGrades() {
    const grades = await this.prisma.grade.findMany({
      where: { sortOrder: { lt: 50 } },
      orderBy: { sortOrder: 'asc' },
    })
    return grades.map(g => ({ id: g.id, name: g.name }))
  }

  // ═══ Phase15: 成长报告 Dashboard ═══
  async getReport(userId: number) {
    // ───── 1. 学习画像 ─────
    const allRecords = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'practice' },
      select: { result: true },
    })
    let totalQuestions = 0, totalCorrect = 0
    for (const r of allRecords) {
      const res = r.result as any
      if (res && res.total) { totalQuestions += res.total; totalCorrect += res.correct || 0 }
    }
    const overallAccuracy = totalQuestions > 0 ? Math.round(totalCorrect / totalQuestions * 100) : 0
    let level = 'D'
    if (overallAccuracy >= 90) level = 'A'
    else if (overallAccuracy >= 80) level = 'B'
    else if (overallAccuracy >= 60) level = 'C'

    // 累计课程数
    const projectEntries = await this.prisma.projectStudent.findMany({ where: { studentId: userId, status: 1 }, select: { projectId: true } })
    const projectIds = [...new Set(projectEntries.map(p => p.projectId))]
    const pcRows = projectIds.length > 0 ? await this.prisma.projectCourse.findMany({ where: { projectId: { in: projectIds } }, select: { courseId: true } }) : []
    const totalCourses = [...new Set(pcRows.map(p => p.courseId))].length

    // ───── 2. 学习趋势 ─────
    const thirtyDaysAgo = new Date(); thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
    const trendRecords = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'practice', recordDate: { gte: thirtyDaysAgo } },
      orderBy: { recordDate: 'asc' },
      select: { recordDate: true, result: true },
    })
    const dailyMap = new Map<string, { questions: number; correct: number }>()
    for (const r of trendRecords) {
      const day = r.recordDate.toISOString().slice(0, 10)
      const res = r.result as any
      if (!res || !res.total) continue
      const entry = dailyMap.get(day) || { questions: 0, correct: 0 }
      entry.questions += res.total; entry.correct += res.correct || 0
      dailyMap.set(day, entry)
    }
    const dailyTrend: { date: string; questions: number; accuracy: number }[] = []
    for (let i = 29; i >= 0; i--) {
      const d = new Date(thirtyDaysAgo); d.setDate(d.getDate() + i)
      const key = d.toISOString().slice(0, 10)
      const entry = dailyMap.get(key)
      dailyTrend.push({ date: key.slice(5), questions: entry?.questions || 0, accuracy: entry ? Math.round(entry.correct / entry.questions * 100) : -1 })
    }

    // 连续学习天数
    let streakDays = 0
    const today = new Date(); today.setHours(0, 0, 0, 0)
    for (let i = 0; i < 365; i++) {
      const d = new Date(today); d.setDate(d.getDate() - i)
      const key = d.toISOString().slice(0, 10)
      if (dailyMap.has(key) && dailyMap.get(key)!.questions > 0) streakDays++
      else { if (i === 0) continue; else break }
    }

    // 学科统计
    const subjectData = await this.buildSubjectStats(userId)

    // 知识掌握 — 按课程/课时聚合
    const knowledgeData = await this.buildKnowledgeMastery(userId)

    // 学习习惯
    const lessonRecords = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'lesson_complete' },
      select: { durationMinutes: true, recordDate: true },
    })
    let totalMinutes = 0
    for (const r of lessonRecords) totalMinutes += r.durationMinutes || 0

    const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 7)
    const weeklyCount = await this.prisma.studyRecord.count({
      where: { userId, activityType: 'practice', recordDate: { gte: weekAgo } },
    })

    // 已完成课时数
    const completedLessonCount = await this.prisma.studyRecord.count({
      where: { userId, activityType: 'lesson_complete' },
    })

    const allPracticeSessionsCount = allRecords.length
    const avgQuestionsPerSession = allPracticeSessionsCount > 0 ? Math.round(totalQuestions / allPracticeSessionsCount) : 0

    // 推荐
    const weakItems = await this.getSpecialPractice(userId)
    const recommendation = weakItems.length > 0 ? {
      type: 'weakness',
      lessonId: weakItems[0].lessonId,
      lessonTitle: weakItems[0].lessonTitle,
      courseName: weakItems[0].courseName,
      accuracy: weakItems[0].accuracy,
      reason: '正确率仅 ' + weakItems[0].accuracy + '%，建议优先复习',
    } : null

    // 错题攻克统计
    const masteredCount = await this.prisma.wrongQuestion.count({
      where: { userId, isMastered: 1 },
    })
    return {
      profile: { overallAccuracy, totalQuestions, totalCourses, level, levelLabel: level === 'A' ? '优秀' : level === 'B' ? '良好' : level === 'C' ? '继续努力' : '需要加油' },
      trend: { streakDays, lastStudyDate: trendRecords.length > 0 ? trendRecords[trendRecords.length - 1].recordDate.toISOString() : null, daily: dailyTrend },
      subjects: subjectData,
      knowledge: knowledgeData,
      habits: { streakDays, avgQuestionsPerSession, avgAccuracy: overallAccuracy, completedChapters: completedLessonCount, weeklyStudyCount: weeklyCount, lastStudyTime: trendRecords.length > 0 ? trendRecords[trendRecords.length - 1].recordDate.toISOString() : null, totalStudyMinutes: totalMinutes },
      recommendation,
      archive: await this.buildArchive(userId, totalQuestions, completedLessonCount, streakDays, overallAccuracy, masteredCount),
      abilityChanges: await this.buildAbilityChanges(userId),
      diagnosis: await this.buildDiagnosis(userId),
      overview: await this.buildOverview(userId, level, overallAccuracy),
      growthOverview: await this.buildGrowthOverview(userId, level, overallAccuracy, streakDays, totalQuestions, completedLessonCount),
      dailyTasks: await this.buildDailyTasks(userId, level, overallAccuracy, streakDays, totalQuestions, completedLessonCount),
      growthPrediction: await this.buildGrowthPrediction(userId, level, overallAccuracy, streakDays, totalQuestions),
      timeline: await this.buildTimeline(userId, totalQuestions, completedLessonCount, streakDays, overallAccuracy),
      suggestions: await this.buildSuggestions(userId),
    }
  }

  /**
   * Phase 5-4: 构建成长概览 overview 数据
   */
  private async buildOverview(userId: number, level: string, overallAccuracy: number) {
    // 读取 practice 记录（含日期，用于周对比）
    const records = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'practice' },
      select: { recordDate: true, result: true },
    })

    // 获取统计信息用于升级目标
    const allPracticeRecords = records.filter(r => { const res = r.result as any; return res?.total })
    const totalQuestions = allPracticeRecords.reduce((s, r) => { const res = r.result as any; return s + (res.total || 0) }, 0)
    // 连续学习天数
    const allDateStrs = records.map(r => r.recordDate.toISOString().slice(0, 10))
    const uniqueDateStrs = [...new Set(allDateStrs)].sort()
    let consecutiveDays = 0
    const now = new Date(); now.setHours(0, 0, 0, 0)
    for (let i = uniqueDateStrs.length - 1; i >= 0; i--) {
      const expected = new Date(now); expected.setDate(expected.getDate() - (uniqueDateStrs.length - 1 - i))
      if (uniqueDateStrs[i] === expected.toISOString().slice(0, 10)) consecutiveDays++
      else break
    }

    // 本周 / 上周 时间窗口
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const thisWeekStart = new Date(today); thisWeekStart.setDate(thisWeekStart.getDate() - 6)
    const lastWeekStart = new Date(thisWeekStart); lastWeekStart.setDate(lastWeekStart.getDate() - 7)

    // 按天聚合
    const dayAccuracy = new Map<string, { total: number; correct: number }>()
    const daySetThis = new Set<string>()
    const daySetLast = new Set<string>()
    let thisTotal = 0, thisCorrect = 0
    let lastTotal = 0, lastCorrect = 0

    for (const r of records) {
      const res = r.result as any
      if (!res?.total) continue
      const day = r.recordDate.toISOString().slice(0, 10)
      const e = dayAccuracy.get(day) || { total: 0, correct: 0 }
      e.total += res.total; e.correct += (res.correct || 0)
      dayAccuracy.set(day, e)

      if (r.recordDate >= thisWeekStart) {
        daySetThis.add(day)
        thisTotal += res.total; thisCorrect += (res.correct || 0)
      }
      if (r.recordDate >= lastWeekStart && r.recordDate < thisWeekStart) {
        daySetLast.add(day)
        lastTotal += res.total; lastCorrect += (res.correct || 0)
      }
    }

    // levelText
    const levelTextMap: Record<string, string> = { S: '卓越成长', A: '优秀提升', B: '持续进步', C: '稳步前进', D: '刚刚起步' }
    const levelText = levelTextMap[level] || '刚刚起步'

    // changes
    const thisDays = daySetThis.size
    const lastDays = daySetLast.size
    const thisAcc = thisTotal > 0 ? Math.round(thisCorrect / thisTotal * 100) : 0
    const lastAcc = lastTotal > 0 ? Math.round(lastCorrect / lastTotal * 100) : 0

    const hasThis = thisDays > 0 || thisTotal > 0
    const hasLast = lastDays > 0 || lastTotal > 0

    const changes = {
      studyDays: hasThis && hasLast
        ? (thisDays > lastDays ? `+${thisDays - lastDays} 天` : thisDays < lastDays ? `${thisDays - lastDays} 天` : '持平')
        : '暂无对比',
      accuracy: hasThis && hasLast
        ? (thisAcc > lastAcc ? `+${thisAcc - lastAcc}%` : thisAcc < lastAcc ? `${thisAcc - lastAcc}%` : '持平')
        : '暂无对比',
      weakSubjects: '暂无对比',
    }

    // weakSubjects: 无上周对比基数时显示"暂无对比"，禁止伪造变化量
    // 如需计算，需额外查询上周的薄弱项数据，当前阶段暂不实现
    changes.weakSubjects = '暂无对比'

    // weeklyStory: 规则选择最明显的真实变化
    let weeklyStory = ''
    if (hasThis) {
      if (thisDays >= 3) {
        weeklyStory = `本周学习了 ${thisDays} 天，完成了 ${thisTotal} 道练习题，保持当前节奏有助于持续积累成长数据。`
      } else if (thisAcc >= 80 && thisTotal >= 5) {
        weeklyStory = `本周练习正确率达到 ${thisAcc}%，整体掌握情况良好，各学科发展较为均衡。`
      } else if (thisTotal > 0) {
        weeklyStory = `本周完成了 ${thisTotal} 道练习题，继续学习有助于巩固已学知识。`
      } else {
        weeklyStory = `本周有 ${thisDays} 天学习记录，持续学习有助于积累更多成长数据。`
      }
    } else {
      weeklyStory = '本周暂无学习记录，保持学习连续性有助于更好地积累成长数据。'
    }

    // summary: 基于整体数据的规则总结
    let summary = ''
    if (overallAccuracy >= 80) {
      summary = '整体正确率较高，学习基础扎实，保持当前节奏有助于持续提升。'
    } else if (overallAccuracy >= 60) {
      summary = '整体处于巩固阶段，适当分配各学科学习时间有助于均衡发展。'
    } else if (overallAccuracy > 0) {
      summary = '处于基础巩固期，持续学习有助于逐步提升各项能力。'
    } else {
      summary = '开始学习后，成长档案将自动记录学习数据，帮助你了解自己的成长轨迹。'
    }
    summary += ' 基于当前学习数据生成。'

    // 等级原因 + 下一等级目标
    const levelOrder = ['D', 'C', 'B', 'A', 'S']
    const levelIdx = levelOrder.indexOf(level)
    const nextLevelName = levelIdx >= 0 && levelIdx < levelOrder.length - 1 ? levelOrder[levelIdx + 1] : null

    // 等级原因：基于当前正确率
    const levelReasons: Record<string, string> = {
      S: '你已展现了卓越的学习能力，各学科掌握水平均达到 90% 以上。',
      A: '整体正确率已达到 90% 以上，学习基础扎实。',
      B: '整体正确率在 80%~90% 之间，学习状态良好。',
      C: '整体正确率在 60%~80% 之间，处于稳步提升阶段。',
      D: '你已经开始积累学习数据，目前仍处于基础起步阶段。',
    }
    const levelReason = levelReasons[level] || '继续学习，积累更多数据后将生成更准确的分析。'

    // 下一等级目标
    const nextLevelTargets: { label: string; value: string }[] = []
    if (nextLevelName) {
      const nextAccThresholds: Record<string, number> = { C: 60, B: 80, A: 90, S: 95 }
      const targetAcc = nextAccThresholds[nextLevelName]
      if (targetAcc && overallAccuracy < targetAcc) {
        nextLevelTargets.push({ label: '最近正确率', value: `达到 ${targetAcc}%` })
      }
      if (['C', 'B'].includes(nextLevelName)) {
        nextLevelTargets.push({ label: '累计练习', value: '达到 150 题以上' })
      }
      if (['B', 'A', 'S'].includes(nextLevelName)) {
        nextLevelTargets.push({ label: '连续学习', value: '连续 7 天有学习记录' })
      }
      if (nextLevelTargets.length === 0) {
        nextLevelTargets.push({ label: '持续积累', value: '继续保持学习，系统将自动评估升级条件。' })
      }
    }

    return { level, levelText, levelReason, nextLevel: nextLevelName, nextLevelTargets, changes, weeklyStory, summary }
  }

  /**
   * Phase 7: 构建成长名片 growthOverview 数据
   */
  private async buildGrowthOverview(userId: number, level: string, overallAccuracy: number, streakDays: number, totalQuestions: number, completedLessons: number) {
    const levelOrder = ['D', 'C', 'B', 'A', 'S']
    const levelIdx = levelOrder.indexOf(level)
    const nextLevelName = levelIdx >= 0 && levelIdx < levelOrder.length - 1 ? levelOrder[levelIdx + 1] : null
    const levelNames: Record<string, string> = { S: '卓越成长', A: '优秀提升', B: '持续进步', C: '稳步前进', D: '刚刚起步' }
    const levelName = levelNames[level] || '刚刚起步'
    const growthValue = Math.min(100, Math.round((overallAccuracy * 0.5 + Math.min(totalQuestions / 200, 1) * 25 + Math.min(streakDays / 14, 1) * 15 + Math.min(completedLessons / 10, 1) * 10)))
    const growthToNext = 100 - growthValue
    const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 7)
    const weeklyPractice = await this.prisma.studyRecord.count({ where: { userId, activityType: 'practice', recordDate: { gte: weekAgo } } })
    const weeklyLesson = await this.prisma.studyRecord.count({ where: { userId, activityType: 'lesson_complete', recordDate: { gte: weekAgo } } })
    const wpRecs = await this.prisma.studyRecord.findMany({ where: { userId, activityType: 'practice', recordDate: { gte: weekAgo } }, select: { result: true } })
    let wq = 0, wc = 0
    for (const r of wpRecs) { const res = r.result as any; if (res?.total) { wq += res.total; wc += res.correct || 0 } }
    const weeklyAccuracy = wq > 0 ? Math.round(wc / wq * 100) : 0
    let aiComment = ''
    if (totalQuestions === 0) aiComment = '欢迎来到成长档案！完成首次学习后，我将为你生成个性化成长评价。'
    else if (overallAccuracy >= 80 && streakDays >= 3) aiComment = '这周你的学习状态很棒！各科掌握情况良好，连续学习也保持了稳定节奏。继续保持，升级就在眼前。'
    else if (overallAccuracy >= 60) aiComment = '这周你保持了稳定的学习节奏。建议适当增加薄弱学科的练习时间，均衡发展会让整体成长更快。'
    else if (streakDays >= 3) aiComment = '虽然正确率还有提升空间，但坚持连续学习已经迈出了最重要的一步。建议回顾错题本，巩固基础知识点。'
    else aiComment = '学习是一场马拉松，不在于一次跑多快，而在于持续前进。建议从每天一个小目标开始，逐步建立学习习惯。'
    const targets: { label: string; done: boolean }[] = []
    if (nextLevelName) {
      targets.push({ label: '累计 150 题', done: totalQuestions >= 150 })
      targets.push({ label: '正确率 60%', done: overallAccuracy >= 60 })
      targets.push({ label: '连续学习 5 天', done: streakDays >= 5 })
    }
    return { level, levelName, growthValue, nextLevelGrowth: 100, growthToNext: Math.max(0, growthToNext), nextLevel: nextLevelName, weeklyStats: { practiceSessions: weeklyPractice, totalQuestions: wq, correctQuestions: wc, accuracy: weeklyAccuracy, completedLessons: weeklyLesson }, nextLevelTargets: targets, aiComment }
  }

  /** V5: 今日成长任务 */
  private async buildDailyTasks(userId: number, level: string, overallAccuracy: number, streakDays: number, totalQuestions: number, completedLessons: number) {
    const tasks: { id: string; icon: string; content: string; reward: number; done: boolean }[] = []
    const today = new Date(); today.setHours(0,0,0,0)
    const todayP = await this.prisma.studyRecord.count({ where:{ userId, activityType:"practice", recordDate:{ gte:today } } })
    const todayL = await this.prisma.studyRecord.count({ where:{ userId, activityType:"lesson_complete", recordDate:{ gte:today } } })
    tasks.push({ id:"practice", icon: todayP>0?"✅":"📝", content:"完成一次练习", reward:8, done: todayP>0 })
    tasks.push({ id:"lesson", icon: todayL>0?"✅":"📖", content:"完成一课时学习", reward:6, done: todayL>0 })
    if (overallAccuracy<60) tasks.push({ id:"weak", icon:"🎯", content:"复习薄弱知识点", reward:5, done:false })
    if (overallAccuracy<80) tasks.push({ id:"accuracy", icon:"⭐", content:"保持正确率80%+", reward:4, done:overallAccuracy>=80 })
    return tasks
  }

  /** V5: 成长预测 */
  private async buildGrowthPrediction(userId: number, level: string, overallAccuracy: number, streakDays: number, totalQuestions: number) {
    const levels = ["D","C","B","A","S"]
    const levelEstimate = overallAccuracy >= 90 ? "A" : overallAccuracy >= 80 ? "B" : overallAccuracy >= 60 ? "C" : "D"
    const idx = levels.indexOf(levelEstimate)
    const next = idx>=0&&idx<levels.length-1?levels[idx+1]:null
    const names = { S:"学霸大师",A:"卓越学员",B:"进步学员",C:"成长学员",D:"萌芽学员" }
    const gv = Math.min(100, Math.round(overallAccuracy*0.5+Math.min(totalQuestions/200,1)*25+Math.min(streakDays/14,1)*15+10))
    const remain = 100-gv
    const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate()-7)
    const wd = await this.prisma.studyRecord.groupBy({ by:["recordDate"], where:{ userId, activityType:"practice", recordDate:{ gte:weekAgo } }, _count:true })
    const active = wd.length
    const avgGrowth = active>0?gv/Math.max(active,1):0.5
    const estDays = avgGrowth>0?Math.ceil(remain/avgGrowth):999
    const estDate = new Date(); estDate.setDate(estDate.getDate()+estDays)
    return { nextLevel: next?names[next]||next:null, growthToNext:remain, estimatedDays:Math.min(estDays,999), estimatedDate:estDate.toISOString().slice(0,10), avgDailyGrowth:Math.round(avgGrowth*10)/10, activeDays:active }
  }

  /** V5: 成长时间轴 */
  private async buildTimeline(userId: number, totalQuestions: number, completedLessons: number, streakDays: number, overallAccuracy: number) {
    const items: { date: string; icon: string; title: string; desc: string; future?: boolean }[] = []
    const first = await this.prisma.studyRecord.findFirst({ where:{ userId }, orderBy:{ recordDate:"asc" }, select:{ recordDate:true } })
    if (first) items.push({ date:first.recordDate.toISOString().slice(0,10), icon:"🏅", title:"第一次学习", desc:"获得：首次学习徽章" })
    if (totalQuestions>=100) items.push({ date:new Date().toISOString().slice(0,10), icon:"📝", title:"累计100题", desc:"获得：学习积累徽章" })
    else if (totalQuestions>=50) items.push({ date:new Date().toISOString().slice(0,10), icon:"📝", title:"累计50题", desc:"获得：学习积累徽章" })
    if (completedLessons>=5) items.push({ date:new Date().toISOString().slice(0,10), icon:"📚", title:"完成5课时", desc:"获得：课时完成徽章" })
    const levels = ["D","C","B","A","S"]
    const computedLevel = overallAccuracy >= 90 ? "A" : overallAccuracy >= 80 ? "B" : overallAccuracy >= 60 ? "C" : "D"
    const idx = levels.indexOf(computedLevel)
    const next = idx>=0&&idx<levels.length-1?levels[idx+1]:null
    if (next) {
      const gv = Math.min(100, Math.round(overallAccuracy*0.5+Math.min(totalQuestions/200,1)*25+Math.min(streakDays/14,1)*15+10))
      const remain = 100-gv
      const estDays = Math.ceil(remain / 2.5)
      const ed = new Date(); ed.setDate(ed.getDate()+estDays)
      items.push({ date:ed.toISOString().slice(0,10), icon:"🎯", title:"升级"+(next==="C"?"成长学员":"下一等级"), desc:"成长值+"+Math.round(remain*0.3), future:true })
    }
    items.sort((a,b)=>b.date.localeCompare(a.date))
    return items
  }

  /**
   * Phase 5-5v2: 构建成长建议 suggestions 数据 — 行动计划版
   * 每条建议包含：问题来源 | 原因说明 | 行动计划 | 预期结果
   */
  private async buildSuggestions(userId: number) {
    const suggestions: {
      type: string
      title: string
      reason: string
      plan: string[]
      expectedResult: string
      path?: string
      lessonId?: number
    }[] = []

    const diag = await this.buildDiagnosis(userId)
    if (diag.weakPoints.length > 0) {
      // 去重：同一 subject + knowledgePoint 只保留一条（保留 errorCount 最高的）
      const seen = new Map<string, any>()
      for (const wp of diag.weakPoints) {
        const key = `${wp.subject}|${wp.knowledgePoint}`
        const existing = seen.get(key)
        if (!existing || wp.errorCount > existing.errorCount) {
          seen.set(key, wp)
        }
      }
      const uniqueWp = [...seen.values()]

      for (const wp of uniqueWp.slice(0, 3)) {
        const rateDesc = wp.errorRate !== null
          ? `错误率 ${wp.errorRate}%`
          : `${wp.errorCount} 次错误`

        // 原因说明
        let reason = ''
        if (wp.errorRate !== null && wp.errorRate >= 70) {
          reason = `最近练习 ${rateDesc}，说明你对"${wp.knowledgePoint}"的掌握还不够稳定，这部分是当前需要优先投入精力的地方。`
        } else if (wp.errorRate !== null && wp.errorRate >= 40) {
          reason = `最近练习 ${rateDesc}，${wp.subject}的"${wp.knowledgePoint}"还有提升空间，适当回顾可以进一步巩固。`
        } else {
          reason = `${wp.subject}的"${wp.knowledgePoint}"当前有 ${wp.errorCount} 次错误记录，稍加关注即可减少同类错误。`
        }

        // 行动计划（分步）
        const plan: string[] = []
        if (wp.lessonId) plan.push('回顾对应课时的讲解内容')
        plan.push('到错题本中重新做一遍错题')
        plan.push('完成 3~5 道同类练习题进行巩固')
        plan.push('再次练习后检查正确率是否提升')

        // 预期结果
        let expectedResult = ''
        if (wp.errorRate !== null && wp.errorRate >= 70) {
          expectedResult = '完成上述步骤后，预计该知识点的错误率可降至 40% 以下。'
        } else if (wp.errorRate !== null && wp.errorRate >= 40) {
          expectedResult = '坚持完成上述步骤，有助于将该知识点正确率提升到 80% 以上。'
        } else {
          expectedResult = '及时回顾有助于避免同类错误再次出现。'
        }

        suggestions.push({
          type: 'reminder',
          title: `${wp.subject} · ${wp.knowledgePoint}`,
          reason,
          plan,
          expectedResult,
          path: wp.suggestionPath || undefined,
          lessonId: wp.lessonId || undefined,
        })
      }
    }

    // 保持类建议（无薄弱点时）
    if (suggestions.length === 0) {
      const ac = await this.buildAbilityChanges(userId)
      if (ac.subjects.length > 0) {
        const up = ac.subjects.filter((s: any) => s.status === 'up')
        if (up.length > 0) {
          const firstUp = up[0] as any
          suggestions.push({
            type: 'positive',
            title: `${firstUp.subject} 近期有进步`,
            reason: `${firstUp.subject}的正确率较上周有所提升，说明近期的学习有了效果，继续保持会带来更多进步。`,
            plan: ['保持当前每周的学习节奏和练习量', '每周回顾一次错题本，巩固已掌握内容', '适当分配时间给其他学科，做到均衡发展'],
            expectedResult: '保持规律学习有助于各学科整体稳步提升。',
          })
        } else {
          suggestions.push({
            type: 'info',
            title: '学习状态平稳',
            reason: '目前各学科学习状态较为均衡，没有明显的薄弱项，这是一个不错的基础。',
            plan: ['继续保持规律学习节奏', '每周回顾一次错题本', '完成日常练习保持手感'],
            expectedResult: '持续积累学习数据后，系统将生成更详细的成长建议。',
          })
        }
      }
    }

    return suggestions
  }

  /**
   * Phase 5-1: 构建成长档案 archive 数据
   */
  private async buildArchive(userId: number, totalQuestions: number, completedLessons: number, consecutiveDays: number, overallAccuracy: number, masteredCount: number) {
    const firstRecord = await this.prisma.studyRecord.findFirst({
      where: { userId },
      orderBy: { recordDate: 'asc' },
      select: { recordDate: true },
    })
    const firstStudyDate = firstRecord
      ? firstRecord.recordDate.toISOString().slice(0, 10)
      : ''
    const allDates = await this.prisma.studyRecord.findMany({
      where: { userId },
      select: { recordDate: true },
    })
    const dateSet = new Set<string>()
    for (const r of allDates) {
      if (r.recordDate) dateSet.add(r.recordDate.toISOString().slice(0, 10))
    }
    const totalDays = dateSet.size

    // 推导徽章获得时间
    const achievedAt = new Map<string, string>()

    // 首次学习：最早 study_records.recordDate
    if (firstRecord) achievedAt.set('首次学习', firstStudyDate)

    // 第一次练习：最早 practice 记录
    const firstPractice = await this.prisma.studyRecord.findFirst({
      where: { userId, activityType: 'practice' },
      orderBy: { recordDate: 'asc' },
      select: { recordDate: true },
    })
    if (firstPractice && totalQuestions >= 1) {
      achievedAt.set('第一次练习', firstPractice.recordDate.toISOString().slice(0, 10))
    }

    // 首次课时：最早 lesson_complete 记录
    const firstLesson = await this.prisma.studyRecord.findFirst({
      where: { userId, activityType: 'lesson_complete' },
      orderBy: { recordDate: 'asc' },
      select: { recordDate: true },
    })
    if (firstLesson && completedLessons >= 1) {
      achievedAt.set('首次课时', firstLesson.recordDate.toISOString().slice(0, 10))
    }

    // 首次攻克：最早 masteredAt
    const firstMastered = await this.prisma.wrongQuestion.findFirst({
      where: { userId, isMastered: 1 },
      orderBy: { masteredAt: 'asc' },
      select: { masteredAt: true },
    })
    if (firstMastered?.masteredAt && masteredCount >= 1) {
      achievedAt.set('首次攻克', firstMastered.masteredAt.toISOString().slice(0, 10))
    }

    const badges = this.generateBadges(totalDays, totalQuestions, completedLessons, consecutiveDays, overallAccuracy, masteredCount, achievedAt)
    return { firstStudyDate, totalDays, totalQuestions, completedLessons, consecutiveDays, badges }
  }

  private generateBadges(totalDays: number, totalQuestions: number, completedLessons: number, consecutiveDays: number, overallAccuracy: number, masteredCount: number, achievedAt: Map<string, string>): { icon: string; text: string; achievedAt: string | null }[] {
    const badges: { icon: string; text: string; achievedAt: string | null }[] = []

    // 学习启动类
    if (totalDays >= 1) badges.push({ icon: '🏅', text: '首次学习', achievedAt: achievedAt.get('首次学习') || null })

    // 累计练习 — 递进：高等级覆盖低等级
    if (totalQuestions >= 200) badges.push({ icon: '📝', text: '完成 200 题', achievedAt: null })
    else if (totalQuestions >= 100) badges.push({ icon: '📝', text: '完成 100 题', achievedAt: null })
    else if (totalQuestions >= 50) badges.push({ icon: '📝', text: '完成 50 题', achievedAt: null })
    else if (totalQuestions >= 1) badges.push({ icon: '✍️', text: '第一次练习', achievedAt: achievedAt.get('第一次练习') || null })

    // 连续学习 — 递进
    if (consecutiveDays >= 14) badges.push({ icon: '🔥', text: '连续 14 天', achievedAt: null })
    else if (consecutiveDays >= 7) badges.push({ icon: '🔥', text: '连续 7 天', achievedAt: null })
    else if (consecutiveDays >= 3) badges.push({ icon: '🔥', text: '连续 3 天', achievedAt: null })

    // 课程完成 — 递进
    if (completedLessons >= 10) badges.push({ icon: '📚', text: '完成 10 课时', achievedAt: null })
    else if (completedLessons >= 5) badges.push({ icon: '📚', text: '完成 5 课时', achievedAt: null })
    else if (completedLessons >= 1) badges.push({ icon: '📖', text: '首次课时', achievedAt: achievedAt.get('首次课时') || null })

    // 正确率 — 递进
    if (overallAccuracy >= 80) badges.push({ icon: '⭐', text: '正确率 80%', achievedAt: null })
    else if (overallAccuracy >= 60) badges.push({ icon: '⭐', text: '正确率 60%', achievedAt: null })

    // 错题攻克 — 递进
    if (masteredCount >= 10) badges.push({ icon: '✅', text: '攻克 10 题', achievedAt: null })
    else if (masteredCount >= 1) badges.push({ icon: '✅', text: '首次攻克', achievedAt: achievedAt.get('首次攻克') || null })

    return badges
  }

  /**
   * Phase 6-1: 构建学习能力画像 abilityChanges
   * 按学科维度计算能力值，分 current(近7天) 和 history(30天-7天) 两个口径
   */
  private async buildAbilityChanges(userId: number) {
    const allRecords = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'practice' },
      select: { contentId: true, result: true, recordDate: true },
    })

    // 无数据时的默认返回
    const emptyResult = () => ({
      subjects: [], radarData: null,
      title: '学习能力画像',
      subtitle: '持续记录各学科成长趋势，帮助你发现优势与短板。',
      hasEnoughData: false, hasHistory: false,
      summary: { text: '', overallChange: 0, bestSubject: null, weakestSubject: null, improvedMost: null, declineMost: null },
      radarCurrent: [], radarHistory: [],
      highlights: { bestSubject: null, weakestSubject: null, improvedMost: null, declineMost: null },
    })

    if (allRecords.length < 2) return emptyResult()

    // 学科映射
    const chapterIds = [...new Set(allRecords.map(r => r.contentId).filter(Boolean))] as number[]
    const [chapters, subjects] = await Promise.all([
      chapterIds.length > 0
        ? this.prisma.chapter.findMany({ where: { id: { in: chapterIds } }, select: { id: true, courseId: true } })
        : Promise.resolve([]),
      this.prisma.subject.findMany({ select: { id: true, name: true } }),
    ])
    const courseIds = [...new Set(chapters.map(c => c.courseId))]
    const courses = courseIds.length > 0
      ? await this.prisma.course.findMany({ where: { id: { in: courseIds } }, select: { id: true, subjectId: true } })
      : []
    const subjMap = new Map(subjects.map((s: any) => [s.id, s.name] as [number, string]))
    const courseSubjMap = new Map(courses.map((c: any) => [c.id, c.subjectId] as [number, number | null]))
    const chCourseMap = new Map(chapters.map((c: any) => [c.id, c.courseId] as [number, number | null]))

    function getSubjectName(r: any): string {
      const chId = r.contentId
      const cId = chId ? chCourseMap.get(chId) : undefined
      const subjId = cId ? courseSubjMap.get(cId) : undefined
      return subjId ? (subjMap.get(subjId) || '其他') : '其他'
    }

    // 时间窗口
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const sevenDaysAgo = new Date(today); sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    const thirtyDaysAgo = new Date(today); thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

    // 按学科和时段聚合
    const stats = new Map<string, {
      cur: { totalQ: number; correctQ: number; sessionCount: number }
      his: { totalQ: number; correctQ: number; sessionCount: number }
      lastDate: Date
    }>()

    for (const r of allRecords) {
      const res = r.result as any; if (!res?.total) continue
      const name = getSubjectName(r)
      if (!stats.has(name)) {
        stats.set(name, { cur: { totalQ: 0, correctQ: 0, sessionCount: 0 }, his: { totalQ: 0, correctQ: 0, sessionCount: 0 }, lastDate: r.recordDate })
      }
      const s = stats.get(name)!
      if (r.recordDate > s.lastDate) s.lastDate = r.recordDate
      if (r.recordDate >= sevenDaysAgo) {
        s.cur.totalQ += res.total; s.cur.correctQ += res.correct || 0; s.cur.sessionCount++
      } else if (r.recordDate >= thirtyDaysAgo) {
        s.his.totalQ += res.total; s.his.correctQ += res.correct || 0; s.his.sessionCount++
      }
    }

    // 计算能力值
    const subjectsResult: any[] = []
    const hasHistoryVar = [...stats.values()].some((s: any) => s.his.totalQ > 0)

    for (const [subject, s] of stats) {
      const curAcc = s.cur.totalQ > 0 ? s.cur.correctQ / s.cur.totalQ : 0
      const curActivity = Math.min(s.cur.sessionCount / 7, 1)
      const curVolume = Math.min(s.cur.totalQ / 50, 1)
      const currentScore = Math.round(curAcc * 70 + curActivity * 20 + curVolume * 10)

      let historyScore = 0
      if (s.his.totalQ > 0) {
        const hisAcc = s.his.correctQ / s.his.totalQ
        const hisActivity = Math.min(s.his.sessionCount / 23, 1)
        const hisVolume = Math.min(s.his.totalQ / 50, 1)
        historyScore = Math.round(hisAcc * 70 + hisActivity * 20 + hisVolume * 10)
      }

      const change = s.his.totalQ > 0 ? currentScore - historyScore : 0
      const overallAcc = (s.cur.totalQ + s.his.totalQ) > 0
        ? Math.round((s.cur.correctQ + s.his.correctQ) / (s.cur.totalQ + s.his.totalQ) * 100) : 0
      const totalQ = s.cur.totalQ + s.his.totalQ

      let levelLabel = ''
      if (currentScore >= 90) levelLabel = '优秀'
      else if (currentScore >= 80) levelLabel = '良好'
      else if (currentScore >= 60) levelLabel = '一般'
      else if (currentScore >= 40) levelLabel = '待加强'
      else levelLabel = '薄弱'

      let suggestion = ''
      if (currentScore >= 80) suggestion = subject + '掌握情况良好，保持当前学习节奏即可。'
      else if (currentScore >= 60) suggestion = subject + '还有提升空间，建议适当增加练习量。'
      else if (currentScore >= 40) suggestion = subject + '需要加强，建议优先回顾基础知识点。'
      else suggestion = subject + '当前较为薄弱，建议从基础课时开始重新学习。'

      subjectsResult.push({
        subject, currentScore,
        historyScore: s.his.totalQ > 0 ? historyScore : null,
        change: s.his.totalQ > 0 ? change : null,
        practiceCount: totalQ, accuracy: overallAcc,
        lastStudyDate: s.lastDate.toISOString().slice(0, 10),
        levelLabel, suggestion,
        // 向后兼容能力变化字段
        metricLabel: '练习正确率',


      })
    }

    subjectsResult.sort((a: any, b: any) => b.currentScore - a.currentScore)

    // 雷达图
    const radarCurrent = subjectsResult.map(s => ({ subject: s.subject, score: s.currentScore }))
    const radarHistory = subjectsResult.map(s => ({ subject: s.subject, score: s.historyScore ?? 0 }))
    let radarData: any = null
    if (radarCurrent.length >= 3) {
      radarData = { labels: radarCurrent.map(r => r.subject), recent: radarCurrent.map(r => r.score), early: radarHistory.map(r => r.score) }
    }

    // 总结
    const sByScore = [...subjectsResult].sort((a, b) => b.currentScore - a.currentScore)
    const sByChange = [...subjectsResult].filter(s => s.change !== null).sort((a, b) => b.change - a.change)
    const changes = sByChange.map((s: any) => s.change)
    const avgChange = changes.length > 0 ? Math.round(changes.reduce((a, b) => a + b, 0) / changes.length) : 0

    let summaryText = ''
    if (subjectsResult.length === 1) {
      summaryText = subjectsResult[0].subject + '当前能力值 ' + subjectsResult[0].currentScore + ' 分，' + subjectsResult[0].levelLabel + '。'
    } else {
      summaryText = '最强学科：' + sByScore[0].subject + '（' + sByScore[0].currentScore + '分），需要关注：' + sByScore[sByScore.length - 1].subject + '（' + sByScore[sByScore.length - 1].currentScore + '分）。'
    }
    if (avgChange > 0) summaryText += ' 整体较历史提升 ' + avgChange + ' 分。'
    else if (avgChange < 0) summaryText += ' 整体较历史下降 ' + Math.abs(avgChange) + ' 分。'

    const highlights = {
      bestSubject: sByScore[0]?.subject || null,
      weakestSubject: sByScore[sByScore.length - 1]?.subject || null,
      improvedMost: sByChange.length > 0 && sByChange[0].change > 0 ? sByChange[0].subject : null,
      declineMost: sByChange.length > 0 && sByChange[sByChange.length - 1].change < 0 ? sByChange[sByChange.length - 1].subject : null,
    }

    return {
      title: '学习能力画像',
      subtitle: '持续记录各学科成长趋势，帮助你发现优势与短板。',
      hasEnoughData: true, hasHistory: hasHistoryVar,
      summary: { text: summaryText, overallChange: avgChange, bestSubject: highlights.bestSubject, weakestSubject: highlights.weakestSubject, improvedMost: highlights.improvedMost, declineMost: highlights.declineMost },
      subjects: subjectsResult,
      radarCurrent, radarHistory, radarData,
      highlights,
    }
  }

  /**
   * Phase 5-3: 构建知识诊断 diagnosis 数据
   * 基于 wrong_questions + questions 关联，获取薄弱知识点
   */
  private async buildDiagnosis(userId: number) {
    // 查询未掌握的错题，按 questionId 去重并汇总 wrongCount
    const wqRows = await this.prisma.wrongQuestion.groupBy({
      by: ['questionId'],
      where: { userId, isMastered: 0 },
      _sum: { wrongCount: true },
    })
    if (wqRows.length === 0) return { weakPoints: [] }

    const qIds = wqRows.map(r => r.questionId)
    const questions = await this.prisma.question.findMany({
      where: { id: { in: qIds } },
      include: {
        subject: { select: { name: true } },
        chapter: { select: { id: true, title: true, courseId: true } },
        knowledgePoints: { include: { knowledgePoint: { select: { name: true } } } },
      },
    })
    const qMap = new Map(questions.map(q => [q.id, q]))

    // 课程名映射：用于构建建议巩固路径
    const courseIds = [...new Set(questions.map(q => q.chapter?.courseId).filter(Boolean) as number[])]
    const courses = courseIds.length > 0
      ? await this.prisma.course.findMany({ where: { id: { in: courseIds } }, select: { id: true, name: true } })
      : []
    const courseMap = new Map(courses.map(c => [c.id, c.name]))

    // 统计各知识点总练习次数（用于计算 errorRate）
    const practiceRecords = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'practice' },
      select: { contentId: true, result: true },
    })
    const practiceCountByChapter = new Map<number, { total: number }>()
    for (const r of practiceRecords) {
      if (!r.contentId) continue
      const res = r.result as any
      if (!res?.total) continue
      const entry = practiceCountByChapter.get(r.contentId) || { total: 0 }
      entry.total += res.total
      practiceCountByChapter.set(r.contentId, entry)
    }

    // 构建薄弱知识点列表
    const weakPoints: any[] = []
    for (const wq of wqRows) {
      const q = qMap.get(wq.questionId)
      if (!q) continue

      const errorCount = wq._sum.wrongCount || 1
      const subject = q.subject?.name || ''
      const chapter = q.chapter
      const lessonId = chapter?.id || null

      // 知识点名：优先 knowledgePoints.name，降级到 chapter.title
      let knowledgePoint = ''
      let isChapterLevel = false
      if (q.knowledgePoints && q.knowledgePoints.length > 0) {
        const kpNames = q.knowledgePoints.map(kp => kp.knowledgePoint.name).filter(Boolean)
        knowledgePoint = kpNames.join('、')
      }
      if (!knowledgePoint && chapter) {
        knowledgePoint = chapter.title
        isChapterLevel = true
      }
      if (!knowledgePoint) knowledgePoint = '未分类知识点'

      // 错误率：错误次数 / 该课时总练习次数
      let errorRate: number | null = null
      if (lessonId && practiceCountByChapter.has(lessonId)) {
        const total = practiceCountByChapter.get(lessonId)!.total
        errorRate = Math.round((errorCount / total) * 100)
      }

      // 分析文案
      const analysis = this.generateWeakPointAnalysis(errorRate, errorCount, subject, knowledgePoint)

      // 建议巩固路径
      let suggestionPath = ''
      if (chapter) {
        const courseName = courseMap.get(chapter.courseId) || ''
        if (isChapterLevel) {
          suggestionPath = chapter.title
        } else {
          suggestionPath = courseName ? `${courseName} · ${chapter.title}` : chapter.title
        }
      }

      weakPoints.push({
        subject,
        knowledgePoint: isChapterLevel ? chapter!.title : knowledgePoint,
        diagnosisLevel: isChapterLevel ? 'chapter' : 'knowledgePoint',
        errorCount,
        errorRate,
        analysis,
        suggestionPath,
        lessonId,
      })
    }

    // 按 errorRate * errorCount 降序排列，取 Top 3
    weakPoints.sort((a: any, b: any) => {
      const scoreA = (a.errorRate ?? 50) * a.errorCount
      const scoreB = (b.errorRate ?? 50) * b.errorCount
      return scoreB - scoreA
    })

    return { weakPoints: weakPoints.slice(0, 3) }
  }

  /**
   * Phase 5-3: 基于错误率/错误次数生成诊断分析文案
   */
  private generateWeakPointAnalysis(errorRate: number | null, errorCount: number, subject: string, knowledgePoint: string): string {
    if (errorRate !== null && errorRate >= 70) {
      return `该知识点错误率较高（${errorRate}%），共出现 ${errorCount} 次错误，建议回顾相关章节加深理解。基于最近学习数据分析。`
    }
    if (errorRate !== null && errorRate >= 40) {
      return `该知识点存在 ${errorCount} 次错误（错误率 ${errorRate}%），适当回顾有助于掌握。基于最近学习数据分析。`
    }
    if (errorCount >= 5) {
      return `该知识点错误次数较多（${errorCount} 次），建议适当回顾相关章节。基于最近学习数据分析。`
    }
    return `该知识点有 ${errorCount} 次错误记录，建议在后续学习中适当关注。基于最近学习数据分析。`
  }

  /** 构建学科统计数据 */
  private async buildSubjectStats(userId: number) {
    const records = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'practice' },
      select: { contentId: true, result: true },
    })
    const chapterIds = [...new Set(records.map(r => r.contentId).filter(Boolean))] as number[]
    const chapters = chapterIds.length > 0 ? await this.prisma.chapter.findMany({ where: { id: { in: chapterIds } }, select: { id: true, courseId: true } }) : []
    const courseIds = [...new Set(chapters.map(c => c.courseId))]
    const courses = courseIds.length > 0 ? await this.prisma.course.findMany({ where: { id: { in: courseIds } }, select: { id: true, subjectId: true } }) : []
    const subjects = await this.prisma.subject.findMany({ select: { id: true, name: true } })
    const subjMap = new Map(subjects.map(s => [s.id, s.name]))
    const courseSubjMap = new Map(courses.map(c => [c.id, c.subjectId]))
    const chCourseMap = new Map(chapters.map(c => [c.id, c.courseId]))

    const stats = new Map<string, { total: number; correct: number }>()
    for (const r of records) {
      const res = r.result as any; if (!res?.total) continue
      const chId = r.contentId; const cId = chId ? chCourseMap.get(chId) : undefined
      const subjId = cId ? courseSubjMap.get(cId) : undefined; const name = subjId ? (subjMap.get(subjId) || '其他') : '其他'
      const entry = stats.get(name) || { total: 0, correct: 0 }
      entry.total += res.total; entry.correct += res.correct || 0; stats.set(name, entry)
    }
    return [...stats.entries()].map(([name, s]) => ({
      name, totalQuestions: s.total, accuracy: s.total > 0 ? Math.round(s.correct / s.total * 100) : 0, correct: s.correct, wrong: s.total - s.correct,
    })).sort((a, b) => b.totalQuestions - a.totalQuestions)
  }


  async getPracticeRecommendation(userId: number) {
    return []
  }

  async toggleWrongQuestionMaster(wrongQuestionId: number, userId: number, isMastered: boolean) {
    // 验证记录存在且属于当前用户
    const wq = await this.prisma.wrongQuestion.findFirst({
      where: { id: wrongQuestionId, userId },
    })
    if (!wq) throw new NotFoundException('错题记录不存在')

    const updated = await this.prisma.wrongQuestion.update({
      where: { id: wrongQuestionId },
      data: {
        isMastered: isMastered ? 1 : 0,
        masteredAt: isMastered ? new Date() : null,
      },
      select: { id: true, isMastered: true, wrongCount: true },
    })

    return { id: updated.id, isMastered: updated.isMastered === 1, wrongCount: updated.wrongCount }
  }

  
  /** AI 深度分析 — 使用 AI 为学生生成个性化错题解析 */
  async aiAnalysis(wrongQuestionId: number, userId: number, data: any) {
    const wrongQ = await this.prisma.wrongQuestion.findUnique({ where: { id: wrongQuestionId } })
    if (!wrongQ) throw new NotFoundException('错题记录不存在')

    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { name: true } })
    const studentName = user?.name || '同学'

    const typeLabels: Record<string, string> = { choice: '选择题', multiple_choice: '多选题', true_false: '判断题', fill: '填空题', essay: '简答题', short_answer: '简答题' }
    const qType = typeLabels[data.questionType] || data.questionType || '题目'

    let prompt = '你是一个耐心的初中学科老师。请为' + studentName + '同学做这道' + qType + '的个性化错题分析。\n\n'
    prompt += '【题目】' + (data.questionTitle || '') + '\n'
    if (data.options && data.options.length > 0) {
      prompt += '【选项】\n'
      data.options.forEach((o: any) => { prompt += o.label + '. ' + o.content + '\n' })
    }
    prompt += '【学生答案】' + (data.userAnswer || '未作答') + '\n'
    prompt += '【正确答案】' + (data.correctAnswer || '') + '\n'
    if (data.analysis) prompt += '【标准解析】' + data.analysis + '\n'
    prompt += '\n请按以下格式输出分析：\n'
    prompt += '1. 【错因分析】指出学生的答案错在哪里，为什么错。\n'
    prompt += '2. 【正确思路】讲解这道题应该怎么思考，正确解法是什么。\n'
    prompt += '3. 【知识联结】跟本错题相关的知识点是什么，帮助学生巩固。\n'
    prompt += '4. 【避坑指南】这类题容易在什么地方出错，以后怎么避免。\n'
    prompt += '\n语气亲切、有针对性，就像一对一辅导一样。300-500字。'

    try {
      const model = await this.prisma.aiModel.findFirst({ where: { isActive: 1 }, orderBy: { sortOrder: 'asc' } })
      if (!model) return { analysis: 'AI 分析暂时不可用（无可用模型）' }
      const { decrypt } = require('../common/crypto.util')
      const apiKey = decrypt(model.encryptedApiKey)
      if (!apiKey || apiKey.length < 10) return { analysis: 'AI 分析暂时不可用（模型未配置）' }

      const response = await fetch(model.apiEndpoint || 'https://api.deepseek.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
        body: JSON.stringify({
          model: model.modelCode,
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 2048,
          temperature: 0.7,
        }),
      })
      if (!response.ok) return { analysis: 'AI 分析暂时不可用（API错误）' }
      const result = await response.json()
      const text = result.choices?.[0]?.message?.content || ''
      return { analysis: text.trim() || 'AI 分析生成失败' }
    } catch (e: any) {
      return { analysis: 'AI 分析暂时不可用：' + e.message }
    }
  }

  // ─── 每日任务 ───

async getDailyTasks(userId: number) {
    return []
  }

  async completeDailyTask(taskId: number, userId: number) {
    return { message: 'ok' }
  }

  async createTaskFeedback(userId: number, body: any) {
    return { message: 'ok' }
  }

    /** 构建知识掌握情况 */
  private async buildKnowledgeMastery(userId: number) {
    const records = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'practice' },
      select: { contentId: true, result: true },
    })
    const lessonMap = new Map<number, { total: number; correct: number }>()
    for (const r of records) {
      if (!r.contentId) continue; const res = r.result as any; if (!res?.total) continue
      const entry = lessonMap.get(r.contentId) || { total: 0, correct: 0 }
      entry.total += res.total; entry.correct += res.correct || 0; lessonMap.set(r.contentId, entry)
    }
    if (lessonMap.size === 0) return []

    const lessonIds = [...lessonMap.keys()]
    const chapters = await this.prisma.chapter.findMany({
      where: { id: { in: lessonIds }, type: 'lesson' },
      include: { course: { select: { id: true, name: true } } },
      orderBy: [{ courseId: 'asc' }, { sortOrder: 'asc' }],
    })

    const courseMap = new Map<string, { courseId: number; courseName: string; lessons: any[] }>()
    for (const ch of chapters) {
      const stats = lessonMap.get(ch.id); if (!stats) continue
      const key = ch.course?.name || '其他'
      if (!courseMap.has(key)) courseMap.set(key, { courseId: ch.course?.id || 0, courseName: key, lessons: [] })
      courseMap.get(key)!.lessons.push({
        lessonId: ch.id, lessonTitle: ch.title,
        total: stats.total, correct: stats.correct,
        accuracy: stats.total > 0 ? Math.round(stats.correct / stats.total * 100) : 0,
      })
    }
    // 每个课程内按正确率升序
    for (const [, c] of courseMap) c.lessons.sort((a: any, b: any) => a.accuracy - b.accuracy)
    const result = [...courseMap.values()]
    result.sort((a, b) => Math.min(...a.lessons.map((l: any) => l.accuracy)) - Math.min(...b.lessons.map((l: any) => l.accuracy)))
    return result
  }

  // ═══ Phase26-B-3: 学习中心 Dashboard ═══
  async getDashboard(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        studentProfile: { include: { grade: { select: { name: true } } } },
      },
    })

    const name = user?.name || '同学'
    const grade = user?.studentProfile?.grade?.name || null
    const learningGoal = user?.studentProfile?.learningGoal || null

    // 学习统计 — study_records 表存在但可能为空
    const weekAgo = new Date(Date.now() - 7 * 86400000)
    const weeklyAgg = await this.prisma.studyRecord.aggregate({
      where: { userId, recordDate: { gte: weekAgo } },
      _sum: { durationMinutes: true },
    })
    const weeklyMinutes = weeklyAgg._sum.durationMinutes || 0

    const totalPractices = await this.prisma.studyRecord.count({
      where: { userId, activityType: 'practice' },
    })

    // 从 practice 记录的 result JSON 中累加正确率和总题数
    const practiceRecords = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'practice' },
      select: { result: true },
    })
    let totalCorrect = 0
    let totalQuestions = 0
    for (const r of practiceRecords) {
      const res = r.result as any
      if (res && res.correct !== undefined) {
        totalCorrect += res.correct
        totalQuestions += res.total
      }
    }
    const accuracy = totalQuestions > 0 ? Math.round(totalCorrect / totalQuestions * 100) : 0

    // 连续学习天数
    let streakDays = 0
    const d = new Date()
    while (true) {
      const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate())
      const dayEnd = new Date(dayStart.getTime() + 86400000)
      const count = await this.prisma.studyRecord.count({
        where: { userId, recordDate: { gte: dayStart, lt: dayEnd } },
      })
      if (count === 0) break
      streakDays++
      d.setDate(d.getDate() - 1)
    }

    // 薄弱知识 — 按学科统计未掌握的错题数
    const weakRows = await this.prisma.wrongQuestion.groupBy({
      by: ['questionId'],
      where: { userId, isMastered: 0 },
      _count: true,
    })
    const weakKnowledgeList: { subject: string; count: number }[] = []
    if (weakRows.length > 0) {
      const qIds = weakRows.map(r => r.questionId)
      const questions = await this.prisma.question.findMany({
        where: { id: { in: qIds } },
        select: { id: true, subjectId: true },
      })
      const subjIds = [...new Set(questions.map(q => q.subjectId).filter(Boolean))]
      const subjects = subjIds.length > 0
        ? await this.prisma.subject.findMany({ where: { id: { in: subjIds as number[] } }, select: { id: true, name: true } })
        : []
      const subjMap = new Map(subjects.map(s => [s.id, s.name]))
      const subjectCount = new Map<string, number>()
      for (const q of questions) {
        const name = q.subjectId ? (subjMap.get(q.subjectId) || '未知') : '未知'
        subjectCount.set(name, (subjectCount.get(name) || 0) + 1)
      }
      for (const [subject, count] of subjectCount) {
        weakKnowledgeList.push({ subject, count })
      }
    }

    // 最近课程 — 从学习记录中取有进度的课程
    const lessonRecords = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'lesson_complete' },
      select: { contentId: true, recordDate: true },
      orderBy: { recordDate: 'desc' },
    })
    const recentCourseList: any[] = []
    if (lessonRecords.length > 0) {
      const lessonIds = lessonRecords.map(r => r.contentId).filter(Boolean) as number[]
      const lessons = await this.prisma.chapter.findMany({
        where: { id: { in: lessonIds } },
        select: { id: true, courseId: true },
      })
      const courseIds = [...new Set(lessons.map(l => l.courseId))]
      if (courseIds.length > 0) {
        const courseData = await this.prisma.course.findMany({
          where: { id: { in: courseIds } },
          include: { grade: { select: { name: true } }, subject: { select: { name: true } } },
        })
        const lastDateByCourse = new Map<number, string>()
        for (const r of lessonRecords) {
          if (!r.contentId) continue
          const l = lessons.find(le => le.id === r.contentId)
          if (l && !lastDateByCourse.has(l.courseId)) {
            lastDateByCourse.set(l.courseId, r.recordDate.toISOString().slice(0, 10))
          }
        }
        // 计算每个课程的进度
        const allLessonsInCourses = await this.prisma.chapter.findMany({
          where: { type: 'lesson', courseId: { in: courseIds } },
          select: { id: true, courseId: true },
        })
        const totalByCourse = new Map<number, number>()
        for (const l of allLessonsInCourses) {
          totalByCourse.set(l.courseId, (totalByCourse.get(l.courseId) || 0) + 1)
        }
        const completedLessonIds = new Set(lessonIds)
        const completedByCourse = new Map<number, number>()
        for (const l of allLessonsInCourses) {
          if (completedLessonIds.has(l.id)) {
            completedByCourse.set(l.courseId, (completedByCourse.get(l.courseId) || 0) + 1)
          }
        }
        for (const c of courseData) {
          const total = totalByCourse.get(c.id) || 0
          const completed = completedByCourse.get(c.id) || 0
          recentCourseList.push({
            id: c.id,
            name: c.name,
            subject: c.subject?.name || '',
            progress: total > 0 ? Math.round(completed / total * 100) : 0,
            lastStudy: lastDateByCourse.get(c.id) || null,
            completedLessons: completed,
            totalLessons: total,
          })
        }
      }
    }

    // 今日学习计划
    const todayPlanItems = weakKnowledgeList.slice(0, 2).map(w => ({
      type: 'review',
      title: `复习 ${w.subject} 错题`,
      desc: `${w.count} 道待复习`,
      route: '/student/wrong-book',
    }))
    if (todayPlanItems.length === 0 && recentCourseList.length > 0) {
      todayPlanItems.push({ type: 'course', title: `继续学习：${recentCourseList[0].name}`, desc: `已完成 ${recentCourseList[0].completedLessons}/${recentCourseList[0].totalLessons} 课`, route: '/student/courses/' + recentCourseList[0].id })
    }

    const hour = new Date().getHours()
    const greeting = hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好'

    const learningIndex = Math.min(100, Math.round(50 + accuracy * 0.3 + streakDays * 3))
    let learningIndexText = ''
    if (learningIndex >= 85) learningIndexText = '非常适合学习'
    else if (learningIndex >= 70) learningIndexText = '学习状态良好'
    else if (learningIndex >= 60) learningIndexText = '需要继续稳定'
    else learningIndexText = '需要加强学习'

    return {
      profile: { greeting, name, gradeName: grade, learningGoal, userId, avatar: user?.avatar || '' },
      summary: { learningIndex, learningIndexText, weekStudyMinutes: weeklyMinutes, totalPracticeQuestions: totalQuestions, accuracy, streakDays },
      today: { studyMinutes: weeklyMinutes, completedLessons: lessonRecords.length, practiceQuestions: totalQuestions, correctQuestions: totalCorrect, wrongQuestions: totalQuestions - totalCorrect, aiChats: 0 },
      quickEntries: {
        courses: { label: '我的课程', badge: '去选课', count: recentCourseList.length },
        practice: { label: '练习中心', badge: '今日' + totalQuestions + '题', count: totalQuestions },
        teacherChat: { label: '老师对话', badge: '今日0次', count: 0 },
        wrongBook: { label: '错题本', badge: weakKnowledgeList.length + '道待复习', count: weakKnowledgeList.length },
        report: { label: '成长档案', badge: '查看数据', count: 0 },
        profile: { label: '个人中心', badge: '查看资料', completionRate: 50 },
      },
      todayPlan: { items: todayPlanItems, emptyText: '暂无学习计划' },
      recentCourses: recentCourseList,
      weakPoints: weakKnowledgeList.map(w => ({ subject: w.subject, knowledgePoint: '', wrongCount: w.count, badgeText: w.count + '道待复习', route: '/student/wrong-book' })),
      trends: { last7Days: [] },
    }
  }

  async getSubjectKbs(subjectName: string, userId: number) {
    const subject = await this.prisma.subject.findFirst({
      where: { name: subjectName, isActive: 1 },
    })
    if (!subject) return []

    const accessibleIds = await getStudentAccessibleKbIds(this.prisma, userId)
    if (accessibleIds.size === 0) return []

    const kbs = await this.prisma.knowledgeBase.findMany({
      where: { id: { in: [...accessibleIds] }, subjectId: subject.id, isActive: 1 },
      select: {
        id: true, name: true, description: true,
        subjectId: true, gradeId: true, textbookId: true,
        isActive: true, status: true, createdAt: true,
        subject: { select: { name: true } },
        grade: { select: { name: true, sortOrder: true } },
        textbook: { select: { name: true } },
        prompt: { select: { name: true } },
      },
    })

    kbs.sort((a, b) => {
      const tbA = a.textbookId ?? Number.MAX_SAFE_INTEGER
      const tbB = b.textbookId ?? Number.MAX_SAFE_INTEGER
      if (tbA !== tbB) return tbA - tbB
      const gA = a.grade?.sortOrder ?? Number.MAX_SAFE_INTEGER
      const gB = b.grade?.sortOrder ?? Number.MAX_SAFE_INTEGER
      if (gA !== gB) return gA - gB
      return b.createdAt.getTime() - a.createdAt.getTime()
    })

    // Add document quality stats for each KB
    const kbMap = new Map(kbs.map(kb => [kb.id, kb]))
    const docAgg = await this.prisma.knowledgeDocument.groupBy({
      by: ['knowledgeBaseId', 'qualityStatus'],
      where: { knowledgeBaseId: { in: kbs.map(k => k.id) } },
      _count: { id: true },
    })
    const chunkAgg = await this.prisma.knowledgeDocument.groupBy({
      by: ['knowledgeBaseId'],
      where: { knowledgeBaseId: { in: kbs.map(k => k.id) } },
      _sum: { totalChunks: true },
    })
    const kbDocStats = new Map<number, { total: number; pass: number; warn: number; fail: number; unassessed: number }>()
    for (const d of docAgg) {
      if (!kbDocStats.has(d.knowledgeBaseId)) {
        kbDocStats.set(d.knowledgeBaseId, { total: 0, pass: 0, warn: 0, fail: 0, unassessed: 0 })
      }
      const stats = kbDocStats.get(d.knowledgeBaseId)!
      const qs = d.qualityStatus ?? 0
      stats.total += d._count.id
      if (qs === 1) stats.pass += d._count.id
      else if (qs === 2) stats.warn += d._count.id
      else if (qs === 3) stats.fail += d._count.id
      else stats.unassessed += d._count.id
    }
    const kbChunkStats = new Map<number, { total: number }>()
    for (const item of chunkAgg) {
      kbChunkStats.set(item.knowledgeBaseId, { total: item._sum.totalChunks || 0 })
    }

    return kbs.map(kb => {
      const stats = kbDocStats.get(kb.id) || { total: 0, pass: 0, warn: 0, fail: 0, unassessed: 0 }
      const chunkStats = kbChunkStats.get(kb.id) || { total: 0 }
      // Student-usable: allow already chunked textbook data even when older quality flags are stale.
      const studentUsable = stats.total > 0 && (
        chunkStats.total > 0 ||
        stats.pass > 0 ||
        (stats.warn > 0 && stats.fail === 0) ||
        (stats.unassessed > 0 && stats.fail === 0)
      )
      return {
        id: kb.id, name: kb.name, description: kb.description,
        subjectId: kb.subjectId, subjectName: kb.subject?.name || null,
        gradeId: kb.gradeId, gradeName: kb.grade?.name || null,
        textbookId: kb.textbookId, textbookName: kb.textbook?.name || null,
        isActive: kb.isActive, status: kb.status,
        promptName: kb.prompt?.name || null,
        documentStats: stats,
        chunkStats,
        studentUsable,
      }
    })
  }

  async changePassword(userId: number, oldPassword: string, newPassword: string) {
    const bcrypt = require('bcryptjs')
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    if (!user) throw new NotFoundException('用户不存在')
    const valid = bcrypt.compareSync(oldPassword, user.password)
    if (!valid) throw new BadRequestException('原密码错误')
    const hashed = bcrypt.hashSync(newPassword, 10)
    // tokenVersion+1 使旧token失效，用户需重新登录
    await this.prisma.user.update({ where: { id: userId }, data: { password: hashed, tokenVersion: { increment: 1 } } })
    this.logger.log(`✅ 密码修改成功: userId=${userId} tokenVersion=${user.tokenVersion + 1}`)
    return { message: '密码修改成功' }
  }

  // ═══ Phase24-G.2E: SSE 流式输出 ═══
  // ═══ Phase26: 支持 attachments（图片/文档/表格） ═══
  async *streamMessage(
    sessionId: number,
    userId: number,
    studentName: string | undefined,
    dto: SendMessageDto,
    evidenceContext?: LearningUnitEvidenceContext,
  ): AsyncIterable<StudentMessageStreamEvent> {
    const session = await this.prisma.chatSession.findFirst({ where: { id: sessionId, userId } })
    if (!session) {
      throw new StudentMessageStreamError('CHAT_SESSION_NOT_FOUND', '对话不存在或无权访问')
    }
    this.assertRequestKbIdsMatch(session.selectedKbIds, dto.kbIds)

    const replay = await this.findLearningUnitEvidenceReplay(
      sessionId,
      userId,
      dto,
      studentName,
      evidenceContext,
    )
    if (replay) {
      yield { type: 'text_delta', text: replay.content }
      yield {
        type: 'completed',
        content: replay.content,
        sources: replay.sources,
        stateVersion: replay.stateVersion || replay.assistantMessage?.sequence || 0,
        evidenceRefs: replay.evidenceRefs || [],
        evidenceCorrelationId: replay.evidenceCorrelationId,
        userMessage: replay.userMessage,
        assistantMessage: replay.assistantMessage,
      }
      return
    }

    // Phase26: 处理附件——解析文档/表格内容，构建富文本问题
    const hasAttachments = dto.attachments && dto.attachments.length > 0
    let llmQuestion = dto.content
    let attachmentParsedContents: any[] = []
    let attachmentTextSections: string[] = []

    if (hasAttachments) {
      try {
        const result = await this.aiRouter.parseAttachments(dto.attachments as AttachmentInfo[])
        attachmentParsedContents = result.parsed
        attachmentTextSections = result.textSections
        llmQuestion = this.aiRouter.buildEnrichedQuestion(dto.content, result.parsed, result.textSections)
      } catch (e: any) {
        this.logger.warn(`[sendMessageStream] 附件解析失败: ${e.message}`)
        llmQuestion = dto.content
      }
    }

    let selectedKbIds = this.parseSessionKbIds(session.selectedKbIds)
    selectedKbIds = await this.filterAccessibleKbIds(userId, selectedKbIds)

    let activeModelId = session.selectedModelId
    let gatewayModel: Awaited<ReturnType<StudentService['findGatewayStreamModel']>> = null
    if (this.streamGatewayRouting.enabled) {
      gatewayModel = activeModelId ? await this.findGatewayStreamModel(activeModelId) : null
      if (!gatewayModel) gatewayModel = await this.findGatewayStreamModel()
      activeModelId = gatewayModel?.id || null
    } else {
      if (activeModelId) {
        const available = await this.isModelAvailableForStudent(activeModelId)
        if (!available) activeModelId = null
      }
      if (!activeModelId) activeModelId = await this.getFirstAvailableModel()
    }
    if (activeModelId && activeModelId !== session.selectedModelId) {
      await this.prisma.chatSession.update({ where: { id: sessionId }, data: { selectedModelId: activeModelId } })
    }

    let instructionPrompts: string[] = []
    let instructionNames: string[] = []
    if (selectedKbIds.length > 0) {
      const bindings = await this.prisma.knowledgeBaseInstruction.findMany({
        where: { knowledgeBaseId: { in: selectedKbIds }, isDefault: 1 },
        include: { instruction: { select: { id: true, name: true, systemPrompt: true, status: true } } },
      })
      const seen = new Set<number>()
      for (const b of bindings) {
        if (b.instruction.status === 1 && !seen.has(b.instruction.id)) {
          seen.add(b.instruction.id)
          if (b.instruction.systemPrompt && b.instruction.systemPrompt.length > 5) {
            instructionPrompts.push(b.instruction.systemPrompt)
            instructionNames.push(b.instruction.name)
          }
        }
      }
    }

    let chunks: ChunkResult[] = []
    let candidateSources: SourceCitation[] = []
    let indexNotReady = false
    if (selectedKbIds.length > 0) {
      indexNotReady = !(await this.embedder.areKnowledgeBasesReady(selectedKbIds))
      if (!indexNotReady) {
        // ─── 拦截 FAIL 文档 ───
        const validDocIds = (await this.prisma.knowledgeDocument.findMany({
          where: { knowledgeBaseId: { in: selectedKbIds }, qualityStatus: { not: 3 } },
          select: { id: true, fileName: true },
        }))
        this.logger.log('[STUDENT_RAG_TRACE_STREAM] selectedKbIds=' + JSON.stringify(selectedKbIds) +
          ' validDocs=' + JSON.stringify(validDocIds.map(d => ({ id: d.id, file: d.fileName?.substring(0, 40) }))) +
          ' question=' + (dto.content || '').substring(0, 100))
        const validIdList = validDocIds.map(d => d.id)
        chunks = await this.retrieval.retrieve(dto.content, selectedKbIds, 5, validIdList.length > 0 ? validIdList : undefined)
        candidateSources = await this.sourceCitations.resolve(chunks)
        for (let _ci = 0; _ci < chunks.length; _ci++) {
          this.logger.log('[STUDENT_RAG_TRACE_STREAM] matched_chunk idx=' + _ci +
            ' docId=' + chunks[_ci].documentId +
            ' kbId=' + chunks[_ci].knowledgeBaseId +
            ' file=' + (chunks[_ci].fileName || '').substring(0, 50))
        }
      }
    }

    // ═══ Phase24-G.3: 读取对话历史上下文 ═══
    const streamHistoryMessages = await this.buildConversationHistory(sessionId)

    const subjectInfo = session.subject || '数学'
    const options = {
      historyMessages: streamHistoryMessages.length > 0 ? streamHistoryMessages : undefined,
      instructionPrompts: instructionPrompts.length > 0 ? instructionPrompts : undefined,
      instructionNames: instructionNames.length > 0 ? instructionNames : undefined,
      subject: subjectInfo,
      studentName,
    }

    let fullAnswer = ''
    // Phase26-B: 只要有可用模型就调用LLM（无论是否有KB/附件）
    // 无KB时传空context，AI作为通用聊天回答；有KB时带RAG context回答
    // Phase26-Fix: chunks 为0但用户指定了章节时，直接提示无章节内容
    if (!hasAttachments && isStudentGreeting(dto.content)) {
      fullAnswer = buildStudentGreetingReply()
      yield { type: 'text_delta', text: fullAnswer }
      this.logger.log('[sendMessageStream] 本地问候语回复')
    } else if (selectedKbIds.length === 0) {
      fullAnswer = '请先选择知识库。当前没有可引用资料，无法回答。'
      yield { type: 'text_delta', text: fullAnswer }
      this.logger.warn('[sendMessageStream] 未选择知识库，拒绝回答')
    } else if (indexNotReady) {
      fullAnswer = '当前知识库的语义索引尚未就绪，请稍后再试或联系老师重建索引。'
      yield { type: 'text_delta', text: fullAnswer }
    } else if (chunks.length === 0) {
      const chapterPattern = /第[一二三四五六七八九十]+章|第\s*\d+\s*章/g
      if (chapterPattern.test(dto.content)) {
        fullAnswer = '当前选择的知识库中没有找到关于你指定的章节的内容，因此无法回答。'
      } else {
        fullAnswer = '当前选择的知识库中没有找到支持该问题的内容，因此无法回答。'
      }
      yield { type: 'text_delta', text: fullAnswer }
    } else if (activeModelId) {
      try {
        const { stream } = gatewayModel
          ? await this.llm.answerWithGatewayModelStream(
              llmQuestion,
              chunks,
              gatewayModel.modelAlias,
              gatewayModel.maxTokens,
              options,
            )
          : await this.llm.answerWithModelStream(llmQuestion, chunks, activeModelId, options)
        for await (const token of stream) {
          fullAnswer += token
          yield { type: 'text_delta', text: token }
        }
        this.logger.log('[sendMessageStream] 完成: ' + fullAnswer.length + ' 字符')
      } catch (e: any) {
        this.logger.warn('[sendMessageStream] 流式失败, 回退: ' + e.message)
        try {
          const result = gatewayModel
            ? await this.llm.answerWithGatewayModel(
                llmQuestion,
                chunks,
                gatewayModel.modelAlias,
                gatewayModel.maxTokens,
                options,
              )
            : await this.llm.answerWithModel(llmQuestion, chunks, activeModelId, options)
          fullAnswer = result.content
        } catch (e2: any) {
          this.logger.error('[sendMessageStream] 非流式回退也失败: ' + e2.message)
          if (gatewayModel) {
            fullAnswer = '抱歉，我暂时无法回答，请稍后再试。'
          } else {
            // Phase26-Fix: 最终降级 — 使用answer()至少返回chunk内容
            try {
              const result = await this.llm.answer(llmQuestion, chunks)
              fullAnswer = result.content
            } catch {
              fullAnswer = '抱歉，我暂时无法回答，请稍后再试。'
            }
          }
        }
        yield { type: 'text_delta', text: fullAnswer }
      }
    } else {
      fullAnswer = '暂无可用老师，请联系老师配置AI模型。'
      yield { type: 'text_delta', text: fullAnswer }
    }

    const responseSources = this.sourceCitations.selectForAnswer(fullAnswer, candidateSources)
    const persistence = await this.persistLearningUnitTurn({
      sessionId,
      userId,
      expectedSessionKbIds: session.selectedKbIds,
      dto,
      studentName,
      assistantContent: fullAnswer,
      responseSources,
      evidenceContext,
    })
    if (persistence.kind === 'replay') {
      const replayAfterConflict = persistence.response
      yield {
        type: 'completed',
        content: replayAfterConflict.content,
        sources: replayAfterConflict.sources,
        stateVersion: replayAfterConflict.stateVersion || replayAfterConflict.assistantMessage?.sequence || 0,
        evidenceRefs: replayAfterConflict.evidenceRefs || [],
        evidenceCorrelationId: replayAfterConflict.evidenceCorrelationId,
        userMessage: replayAfterConflict.userMessage,
        assistantMessage: replayAfterConflict.assistantMessage,
      }
      return
    }
    const transactionResult = persistence.turn

    yield {
      type: 'completed',
      content: fullAnswer,
      sources: responseSources,
      stateVersion: transactionResult.assistantMessage.sequence,
      evidenceRefs: transactionResult.evidenceRefs,
      evidenceCorrelationId: evidenceContext?.correlationId,
      userMessage: transactionResult.userMessage,
      assistantMessage: { ...transactionResult.assistantMessage, sources: responseSources },
    }
  }

  // ═══ Phase26-B-3: 我的课程 V1 ═══

  private readonly DEFAULT_LESSON_DURATION = 15

  async getLessonDetail(lessonId: number, userId: number) {
    const lesson = await this.prisma.chapter.findUnique({
      where: { id: lessonId },
      include: {
        parent: true,
        course: { select: { id: true, name: true, subjectId: true, gradeId: true } },
      },
    })
    if (!lesson) throw new NotFoundException('课时不存在')

    // 获取同课程的所有课时（按单元顺序+课时顺序排序，cross-unit 正确排序）
    const allLessons = await this.prisma.chapter.findMany({
      where: { courseId: lesson.courseId, type: 'lesson' },
      orderBy: [{ parentId: 'asc' }, { sortOrder: 'asc' }],
    })
    const currentIdx = allLessons.findIndex(l => l.id === lessonId)
    const prevLesson = currentIdx > 0 ? { id: allLessons[currentIdx - 1].id, title: allLessons[currentIdx - 1].title, index: currentIdx } : null
    const nextLesson = currentIdx < allLessons.length - 1 ? { id: allLessons[currentIdx + 1].id, title: allLessons[currentIdx + 1].title, index: currentIdx + 2 } : null

    // 完成状态
    const record = await this.prisma.studyRecord.findFirst({
      where: { userId, contentId: lessonId, activityType: 'lesson_complete' },
      select: { durationMinutes: true, recordDate: true },
    })

    // 课程进度
    const completedRecords = await this.prisma.studyRecord.findMany({
      where: { userId, contentId: { in: allLessons.map(l => l.id) }, activityType: 'lesson_complete' },
      select: { contentId: true },
    })
    const completedIds = new Set(completedRecords.map(r => r.contentId))
    const totalLessons = allLessons.length
    const completedLessons = completedRecords.length
    const chapters = await this.prisma.chapter.findMany({
      where: { courseId: lesson.courseId, parentId: null },
      orderBy: { sortOrder: 'asc' },
    })

    // 如果有 lessonContent，从中拼接 markdown 内容（学生端无需修改前端）
    const displayContent = lesson.lessonContent
      ? this.buildLessonDisplayContent(lesson.lessonContent)
      : (lesson.content || '')

    return {
      id: lesson.id,
      title: lesson.title,
      content: displayContent,
      durationMinutes: lesson.durationMinutes || 15,
      courseId: lesson.courseId,
      courseName: lesson.course?.name || '',
      chapterTitle: lesson.parent?.title || '',
      completed: !!record,
      completedAt: record?.recordDate || null,
      progress: { totalLessons, completedLessons, percent: totalLessons > 0 ? Math.round(completedLessons / totalLessons * 100) : 0 },
      prevLesson,
      nextLesson,
    }
  }

  async getCourses(userId: number) {
    // 获取该学生所有 active 的 ProjectStudent（按 projectId 维度，不去重）
    const projectEntries = await this.prisma.projectStudent.findMany({
      where: { studentId: userId, status: 1 },
      select: { projectId: true, assignedAt: true },
    })
    const activeProjectIds = [...new Set(projectEntries.map(p => p.projectId))]
    // 按 projectId 取最早的 assignedAt（接收时间）
    const receivedAtMap = new Map<number, string>()
    for (const pe of projectEntries) {
      if (pe.assignedAt && !receivedAtMap.has(pe.projectId)) {
        receivedAtMap.set(pe.projectId, pe.assignedAt.toISOString())
      }
    }
    if (activeProjectIds.length === 0) return []

    // 按 projectId 查询每个项目的课程（保留 project 维度）
    const pcRows = await this.prisma.projectCourse.findMany({
      where: { projectId: { in: activeProjectIds } },
      select: { projectId: true, courseId: true },
    })

    // 获取课程信息
    const uniqueCourseIds = [...new Set(pcRows.map(r => r.courseId))]
    const courses = uniqueCourseIds.length > 0 ? await this.prisma.course.findMany({
      where: { id: { in: uniqueCourseIds }, status: 1 },
      include: {
        grade: { select: { name: true } },
        subject: { select: { name: true } },
        _count: { select: { chapters: { where: { type: 'lesson' } } } },
      },
      orderBy: { sortOrder: 'asc' },
    }) : []
    const courseMap = new Map(courses.map(c => [c.id, c]))

    // 学习记录统计
    const lessonRecords = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'lesson_complete', contentType: 'lesson' },
      select: { contentId: true },
    })
    const completedLessonIds = new Set(lessonRecords.map(r => r.contentId))

    const allLessonIds = await this.prisma.chapter.findMany({
      where: { type: 'lesson', courseId: { in: uniqueCourseIds } },
      select: { id: true, courseId: true },
    })
    const totalByCourse = new Map<number, number>()
    const completedByCourse = new Map<number, number>()
    for (const l of allLessonIds) {
      totalByCourse.set(l.courseId, (totalByCourse.get(l.courseId) || 0) + 1)
      if (completedLessonIds.has(l.id)) {
        completedByCourse.set(l.courseId, (completedByCourse.get(l.courseId) || 0) + 1)
      }
    }

    const recentRecords = await this.prisma.studyRecord.findMany({
      where: { userId },
      orderBy: { recordDate: 'desc' },
      take: 10,
    })
    const lastStudyByCourse = new Map<number, string>()
    for (const r of recentRecords) {
      if (r.contentId) {
        const ch = allLessonIds.find(l => l.id === r.contentId)
        if (ch && !lastStudyByCourse.has(ch.courseId)) {
          lastStudyByCourse.set(ch.courseId, r.recordDate.toISOString().slice(0, 10))
        }
      }
    }

    // 按 project-course 对返回（不去重），每条带 projectId
    const result: any[] = []
    for (const pc of pcRows) {
      const c = courseMap.get(pc.courseId)
      if (!c || c.status !== 1) continue
      const total = totalByCourse.get(c.id) || 0
      const completed = completedByCourse.get(c.id) || 0
      result.push({
        id: c.id,
        projectId: pc.projectId,
        name: c.name,
        subject: c.subject?.name || '',
        grade: c.grade?.name || '',
        totalLessons: total,
        completedLessons: completed,
        progress: total > 0 ? Math.round(completed / total * 100) : 0,
        lastStudy: lastStudyByCourse.get(c.id) || null,
        receivedAt: receivedAtMap.get(pc.projectId) || null,
      })
    }
    return result
  }

  async getCourseDetail(courseId: number, userId: number) {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      include: {
        grade: { select: { name: true } },
        subject: { select: { name: true } },
        chapters: { where: { parentId: null }, orderBy: { sortOrder: 'asc' } },
      },
    })
    if (!course) throw new NotFoundException('课程不存在')

    // 获取子章节
    const unitIds = course.chapters.map(ch => ch.id)
    const children = await this.prisma.chapter.findMany({
      where: { parentId: { in: unitIds } },
      orderBy: { sortOrder: 'asc' },
    })
    const childrenByParent = new Map<number, typeof children>()
    for (const ch of children) {
      const list = childrenByParent.get(ch.parentId!) || []
      list.push(ch)
      childrenByParent.set(ch.parentId!, list)
    }

    // 学习记录
    const childIds = children.map(ch => ch.id)
    const records = childIds.length > 0 ? await this.prisma.studyRecord.findMany({
      where: { userId, contentId: { in: childIds }, activityType: 'lesson_complete' },
      select: { contentId: true },
    }) : []
    const completedIds = new Set(records.map(r => r.contentId))

    const totalLessons = childIds.length
    const completedLessons = records.length

    const chapters = course.chapters.map(unit => {
      const unitChildren = childrenByParent.get(unit.id) || []
      const totalDuration = unitChildren.reduce((sum, l) => sum + (l.durationMinutes || 0), 0)
      return {
        id: unit.id,
        title: unit.title,
        type: unit.type,
        duration: (totalDuration || 0) + "min",
        isFree: unit.isFree,
        children: unitChildren.map(lesson => ({
          id: lesson.id,
          title: lesson.title,
          type: lesson.type,
          duration: (lesson.durationMinutes || 0) + "min",
          isFree: lesson.isFree,
          completed: completedIds.has(lesson.id),
          hasContent: !!lesson.content,
        })),
      }
    })

    return {
      id: course.id,
      name: course.name,
      subject: course.subject?.name || '',
      grade: course.grade?.name || '',
      totalLessons,
      completedLessons,
      progress: totalLessons > 0 ? Math.round(completedLessons / totalLessons * 100) : 0,
      chapters,
    }
  }

  /** 计算课程进度 + 下一课时 */
  private async getCourseProgress(courseId: number, userId: number, currentLessonId: number) {
    const allLessons = await this.prisma.chapter.findMany({
      where: { courseId, type: 'lesson' },
      orderBy: { sortOrder: 'asc' },
      select: { id: true },
    })
    const lessonIds = allLessons.map(l => l.id)
    const completedCount = await this.prisma.studyRecord.count({
      where: { userId, contentId: { in: lessonIds }, activityType: 'lesson_complete' },
    })
    const totalLessons = lessonIds.length
    const currentIdx = allLessons.findIndex(l => l.id === currentLessonId)
    const nextLesson = currentIdx < allLessons.length - 1 ? allLessons[currentIdx + 1].id : null
    return {
      progress: {
        completedLessons: completedCount,
        totalLessons,
        percent: totalLessons > 0 ? Math.round(completedCount / totalLessons * 100) : 0,
      },
      nextLessonId: nextLesson,
    }
  }

  async createStudyRecord(userId: number, body: { courseId: number; lessonId: number; durationMinutes: number }) {
    // 检查是否已有记录（去重：同一课时不重复计数）
    const existing = await this.prisma.studyRecord.findFirst({
      where: { userId, contentId: body.lessonId, activityType: 'lesson_complete' },
    })
    if (existing) {
      // 已存在则只更新时长和时间
      await this.prisma.studyRecord.update({
        where: { id: existing.id },
        data: { durationMinutes: body.durationMinutes || 15, recordDate: new Date() },
      })
      this.logger.log(`🔄 学习记录已更新: userId=${userId} lessonId=${body.lessonId}`)
      // 仍然返回进度
      const stats = await this.getCourseProgress(body.courseId, userId, body.lessonId)
      return { message: '学习记录已更新', existing: true, ...stats }
    }

    await this.prisma.studyRecord.create({
      data: {
        userId,
        activityType: 'lesson_complete',
        contentType: 'lesson',
        contentId: body.lessonId,
        durationMinutes: body.durationMinutes || 15,
        recordDate: new Date(),
      },
    })
    this.logger.log(`✅ 学习记录: userId=${userId} courseId=${body.courseId} lessonId=${body.lessonId}`)

    const stats = await this.getCourseProgress(body.courseId, userId, body.lessonId)
    return { message: '学习记录已保存', ...stats }
  }

  // ═══ Phase C: 学习记录查询 ═══

  async getStudyRecords(userId: number, days: number, period?: string) {
    const since = new Date()
    since.setDate(since.getDate() - days)

    const where: any = { userId, recordDate: { gte: since } }

    const records = await this.prisma.studyRecord.findMany({
      where,
      orderBy: { recordDate: 'desc' },
    })

    // 过滤无效练习记录
    const filtered = records.filter(r => {
      if (r.activityType !== 'practice') return true
      const res = r.result as any
      return res && res.total > 0 && res.results && res.results.length > 0
    })

    // 获取所有相关的课时和课程信息
    const chapterIds = filtered.map(r => r.contentId).filter(Boolean) as number[]
    const chapters = chapterIds.length > 0
      ? await this.prisma.chapter.findMany({ where: { id: { in: chapterIds } }, select: { id: true, title: true, courseId: true } })
      : []
    const courseIds = [...new Set(chapters.map(c => c.courseId))]
    const courses = courseIds.length > 0
      ? await this.prisma.course.findMany({ where: { id: { in: courseIds } }, select: { id: true, name: true } })
      : []
    const courseMap = new Map(courses.map(c => [c.id, c.name]))
    const chapterMap = new Map(chapters.map(c => [c.id, c]))

    let totalMinutes = 0
    let lessonActualCount = 0
    let practiceActualCount = 0

    const mappedRecords = filtered.map(r => {
      const ch = r.contentId ? chapterMap.get(r.contentId) : null
      const courseName = ch ? (courseMap.get(ch.courseId) || '') : ''
      const lessonTitle = ch ? ch.title : ''
      if (r.activityType === 'lesson_complete') {
        totalMinutes += r.durationMinutes || 0
        lessonActualCount++
      } else if (r.activityType === 'practice') {
        practiceActualCount++
      }

      // 时间字段：优先 recordDate 中的时间，回退到 createdAt
      const srcDate = r.recordDate || r.createdAt
      const hh = String(srcDate.getHours()).padStart(2, '0')
      const mm = String(srcDate.getMinutes()).padStart(2, '0')

      const base: any = {
        id: r.id,
        activityType: r.activityType,
        durationMinutes: r.durationMinutes || 0,
        recordDate: r.recordDate.toISOString().slice(0, 10),
        recordTime: hh + ':' + mm,
        courseName,
        lessonTitle,
      }

      if (r.activityType === 'practice' && r.result) {
        const res = r.result as any
        base.total = res.total || 0
        base.correct = res.correct || 0
        base.accuracy = res.accuracy || 0
      }

      return base
    })

    return {
      totalMinutes,
      lessonCount: lessonActualCount,
      practiceCount: practiceActualCount,
      records: mappedRecords,
    }
  }

  // ═══ Phase D: 练习历史 ═══

  async getPracticeHistory(userId: number) {
    const records = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'practice' },
      orderBy: { recordDate: 'desc' },
    })

    // 关联课时和课程
    const chapterIds = records.map(r => r.contentId).filter(Boolean) as number[]
    const chapters = chapterIds.length > 0
      ? await this.prisma.chapter.findMany({ where: { id: { in: chapterIds } }, select: { id: true, title: true, courseId: true } })
      : []
    const courseIds = [...new Set(chapters.map(c => c.courseId))]
    const courses = courseIds.length > 0
      ? await this.prisma.course.findMany({ where: { id: { in: courseIds } }, select: { id: true, name: true } })
      : []
    const courseMap = new Map(courses.map(c => [c.id, c.name]))
    const chapterMap = new Map(chapters.map(c => [c.id, c]))

    let totalQuestions = 0
    let totalCorrect = 0

    // 过滤：只保留有实际答题的记录（total > 0 且有 results）
    const validRecords = records.filter(r => {
      const res = r.result as any
      return res && res.total > 0 && res.results && res.results.length > 0
    })

    const mapped = validRecords.map(r => {
      const ch = r.contentId ? chapterMap.get(r.contentId) : null
      const courseName = ch ? (courseMap.get(ch.courseId) || '') : ''
      const lessonTitle = ch ? ch.title : ''
      const result = r.result as any || {}
      const t = result.total || 0
      const c = result.correct || 0
      totalQuestions += t
      totalCorrect += c

      // 生成 HH:mm 时间
      const d = r.recordDate
      const hh = String(d.getHours()).padStart(2, '0')
      const mm = String(d.getMinutes()).padStart(2, '0')

      return {
        id: r.id,
        recordDate: d.toISOString().slice(0, 10),
        recordTime: hh + ':' + mm,
        courseName,
        lessonTitle,
        total: t,
        correct: c,
        accuracy: t > 0 ? Math.round(c / t * 100) : 0,
        results: result.results || [],
      }
    })

    return {
      totalPractices: validRecords.length,
      totalQuestions,
      totalCorrect,
      accuracy: totalQuestions > 0 ? Math.round(totalCorrect / totalQuestions * 100) : 0,
      records: mapped,
    }
  }

  // ═══ Phase E: 学习分析 ═══

  async getStudyAnalysis(userId: number) {
    // 1. 总体统计
    const allRecords = await this.prisma.studyRecord.findMany({
      where: { userId },
      orderBy: { recordDate: 'desc' },
    })

    let totalMinutes = 0
    let lessonCount = 0
    let practiceCount = 0
    let practiceTotalQ = 0
    let practiceCorrect = 0

    for (const r of allRecords) {
      if (r.activityType === 'lesson_complete') { totalMinutes += r.durationMinutes || 0; lessonCount++ }
      else if (r.activityType === 'practice') {
        practiceCount++
        const res = r.result as any
        if (res) { practiceTotalQ += res.total || 0; practiceCorrect += res.correct || 0 }
      }
    }

    // 课程完成率
    const courseIds = await this.getUserCourseIds(userId)
    const courses = courseIds.length > 0
      ? await this.prisma.course.findMany({ where: { id: { in: courseIds }, status: 1 }, include: { _count: { select: { chapters: { where: { type: 'lesson' } } } } } })
      : []
    const allLessons = courseIds.length > 0
      ? await this.prisma.chapter.findMany({ where: { type: 'lesson', courseId: { in: courseIds } }, select: { id: true, courseId: true } })
      : []
    const totalByCourse = new Map<number, number>()
    for (const l of allLessons) { totalByCourse.set(l.courseId, (totalByCourse.get(l.courseId) || 0) + 1) }

    const lessonRecords = await this.prisma.studyRecord.findMany({ where: { userId, activityType: 'lesson_complete' }, select: { contentId: true } })
    const completedIds = new Set(lessonRecords.map(r => r.contentId))
    const completedByCourse = new Map<number, number>()
    for (const l of allLessons) { if (completedIds.has(l.id)) { completedByCourse.set(l.courseId, (completedByCourse.get(l.courseId) || 0) + 1) } }

    let totalCompleted = 0
    let totalAvailable = 0
    const courseProgressList: any[] = []
    for (const c of courses) {
      const total = totalByCourse.get(c.id) || 0
      const completed = completedByCourse.get(c.id) || 0
      totalCompleted += completed
      totalAvailable += total
      courseProgressList.push({
        courseId: c.id, courseName: c.name,
        completed, total, percent: total > 0 ? Math.round(completed / total * 100) : 0,
      })
    }
    const completionRate = totalAvailable > 0 ? Math.round(totalCompleted / totalAvailable * 100) : 0

    // 2. 近期正确率趋势
    const sevenDaysAgo = new Date(); sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    const recentPractices = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'practice', recordDate: { gte: sevenDaysAgo } },
      orderBy: { recordDate: 'asc' },
    })
    const dayMap = new Map<string, { total: number; correct: number }>()
    for (const r of recentPractices) {
      const day = r.recordDate.toISOString().slice(0, 10)
      const res = r.result as any
      if (res && res.total > 0) {
        const entry = dayMap.get(day) || { total: 0, correct: 0 }
        entry.total += res.total || 0
        entry.correct += res.correct || 0
        dayMap.set(day, entry)
      }
    }
    const accuracyTrend: { date: string; accuracy: number }[] = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i)
      const key = d.toISOString().slice(0, 10)
      const entry = dayMap.get(key)
      accuracyTrend.push({
        date: key.slice(5),
        accuracy: entry && entry.total > 0 ? Math.round(entry.correct / entry.total * 100) : -1,
      })
    }

    // 3. 薄弱知识
    const wqs = await this.prisma.wrongQuestion.findMany({ where: { userId, isMastered: 0 } })
    const qIds = [...new Set(wqs.map(w => w.questionId))]
    const questions = qIds.length > 0
      ? await this.prisma.question.findMany({ where: { id: { in: qIds } }, select: { id: true, subjectId: true, title: true } })
      : []
    const qMap = new Map(questions.map(q => [q.id, q]))
    const subjIds = [...new Set(questions.map(q => q.subjectId).filter(Boolean))] as number[]
    const subjects = subjIds.length > 0
      ? await this.prisma.subject.findMany({ where: { id: { in: subjIds } }, select: { id: true, name: true } })
      : []
    const subjMap = new Map(subjects.map(s => [s.id, s.name]))
    const weakMap = new Map<string, number>()
    for (const w of wqs) {
      const q = qMap.get(w.questionId)
      const subj = q?.subjectId ? (subjMap.get(q.subjectId) || '未知') : '未知'
      weakMap.set(subj, (weakMap.get(subj) || 0) + 1)
    }
    const weakKnowledge = [...weakMap.entries()].map(([subject, count]) => ({ subject, count }))

    // 4. 学习建议
    const suggestions: string[] = []
    const avgAccuracy = practiceTotalQ > 0 ? Math.round(practiceCorrect / practiceTotalQ * 100) : 0
    if (avgAccuracy > 0 && avgAccuracy < 60) suggestions.push('近期正确率偏低，建议重新学习错误较多的课时，巩固基础后再做练习。')
    const lastRecord = allRecords.length > 0 ? allRecords[0].recordDate : null
    if (lastRecord) {
      const daysSinceLast = Math.floor((Date.now() - lastRecord.getTime()) / 86400000)
      if (daysSinceLast >= 3) suggestions.push('已连续 ' + daysSinceLast + ' 天未学习，保持学习连续性有助于知识巩固。')
    }
    if (weakKnowledge.length > 0) {
      const worst = weakKnowledge.sort((a, b) => b.count - a.count)[0]
      if (worst.count >= 2) suggestions.push(worst.subject + ' 错误较多（' + worst.count + '次），建议优先复习该科目。')
    }
    if (lessonCount === 0) suggestions.push('还没有完成过课时学习，去课程页选一门课开始吧！')
    if (suggestions.length === 0) suggestions.push('学习情况良好，继续保持当前节奏！')

    return {
      stats: { totalMinutes, lessonCount, completionRate, accuracy: avgAccuracy },
      accuracyTrend,
      courseProgress: courseProgressList,
      weakKnowledge,
      suggestions,
    }
  }

  // ═══ Phase F: 学习日历 ═══

  async getStudyCalendar(userId: number, days: number) {
    const since = new Date()
    since.setDate(since.getDate() - days)
    since.setHours(0, 0, 0, 0)

    const records = await this.prisma.studyRecord.findMany({
      where: { userId, recordDate: { gte: since } },
      orderBy: { recordDate: 'asc' },
    })

    // 构建 天数映射（统一用 YYYY-MM-DD UTC 格式）
    function toDateKey(d: Date): string {
      const y = d.getFullYear()
      const m = String(d.getMonth() + 1).padStart(2, '0')
      const day = String(d.getDate()).padStart(2, '0')
      return y + '-' + m + '-' + day
    }

    const dayMap = new Map<string, { hasLesson: boolean; hasPractice: boolean; totalMinutes: number; lessonCount: number; practiceCount: number }>()

    for (const r of records) {
      const key = toDateKey(r.recordDate)
      if (!dayMap.has(key)) {
        dayMap.set(key, { hasLesson: false, hasPractice: false, totalMinutes: 0, lessonCount: 0, practiceCount: 0 })
      }
      const entry = dayMap.get(key)!

      if (r.activityType === 'lesson_complete') {
        entry.hasLesson = true
        entry.lessonCount++
        entry.totalMinutes += r.durationMinutes || 0
      } else if (r.activityType === 'practice') {
        const res = r.result as any
        if (res && res.total > 0) {
          entry.hasPractice = true
          entry.practiceCount++
        }
      }
    }

    // 生成 days 数组
    const resultDays: any[] = []
    let streakDays = 0
    const today = new Date()

    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today)
      d.setDate(d.getDate() - i)
      const key = toDateKey(d)
      const entry = dayMap.get(key) || { hasLesson: false, hasPractice: false, totalMinutes: 0, lessonCount: 0, practiceCount: 0 }

      resultDays.push({ date: key, ...entry })

      // streak: 从今天往回数连续有效天数
      if (i === 0) {
        for (let j = resultDays.length - 1; j >= 0; j--) {
          const day = resultDays[j]
          if (day.hasLesson || day.hasPractice) streakDays++
          else break
        }
      }
    }

    const totalLearningDays = resultDays.filter(d => d.hasLesson || d.hasPractice).length
    const totalMinutes = resultDays.reduce((s, d) => s + d.totalMinutes, 0)

    return {
      streakDays,
      totalLearningDays,
      totalMinutes,
      days: resultDays,
    }
  }

  // ═══ Phase26: 课时练习 V1 ═══

  async getLessonPractice(lessonId: number, userId: number) {
    const questions = await this.prisma.question.findMany({
      where: { chapterId: lessonId, status: 1 },
      include: {
        options: { orderBy: { sortOrder: 'asc' } },
      },
    })
    // 不返回正确答案
    return questions.map(q => ({
      id: q.id,
      type: q.type,
      title: q.title,
      difficulty: q.difficulty,
      options: q.options.map(o => ({ label: o.label, content: o.content })),
    }))
  }

  async submitPractice(userId: number, body: { lessonId: number; answers: { questionId: number; answer: string }[] }) {
    const questionIds = body.answers.map(a => a.questionId)
    const questions = await this.prisma.question.findMany({
      where: { id: { in: questionIds } },
      select: { id: true, correctAnswer: true, analysis: true, type: true, title: true, chapterId: true },
    })
    const qMap = new Map(questions.map(q => [q.id, q]))

    const results: any[] = []
    const wrongEntries: { questionId: number; userAnswer: string; correctAnswer: string; courseId: number }[] = []

    for (const ans of body.answers) {
      const q = qMap.get(ans.questionId)
      if (!q) continue
      const isCorrect = ans.answer.trim().toUpperCase() === q.correctAnswer.trim().toUpperCase()
      results.push({
        questionId: q.id,
        title: q.title,
        type: q.type,
        userAnswer: ans.answer,
        correctAnswer: isCorrect ? undefined : q.correctAnswer,
        isCorrect,
        analysis: q.analysis,
      })
      if (!isCorrect) {
        wrongEntries.push({
          questionId: q.id,
          userAnswer: ans.answer,
          correctAnswer: q.correctAnswer,
          courseId: body.lessonId,
        })
      }
    }

    const total = results.length
    const correct = results.filter(r => r.isCorrect).length
    const accuracy = total > 0 ? Math.round(correct / total * 100) : 0

    // 记录到 study_records
    await this.prisma.studyRecord.create({
      data: {
        userId,
        activityType: 'practice',
        contentType: 'lesson',
        contentId: body.lessonId,
        durationMinutes: 0,
        recordDate: new Date(),
        result: { total, correct, accuracy, results },
      },
    })

    // 写入 wrong_questions
    for (const w of wrongEntries) {
      const existing = await this.prisma.wrongQuestion.findFirst({
        where: { userId, questionId: w.questionId },
      })
      if (existing) {
        await this.prisma.wrongQuestion.update({
          where: { id: existing.id },
          data: { wrongCount: { increment: 1 }, userAnswer: w.userAnswer, isMastered: 0, lastWrongAt: new Date() },
        })
      } else {
        await this.prisma.wrongQuestion.create({
          data: {
            userId, questionId: w.questionId,
            sourceType: 'practice', sourceId: body.lessonId,
            userAnswer: w.userAnswer, correctAnswer: w.correctAnswer,
            errorReason: '练习错误',
            wrongCount: 1, isMastered: 0,
          },
        })
      }
    }

    return { total, correct, wrong: total - correct, accuracy, results }
  }

  /**
   * Phase XX: 获取当前用户可访问的课程ID列表
   * 通过 学生 → 项目 → 课程 链路查询
   */
  async getWrongQuestions(userId: number) {
    const wqs = await this.prisma.wrongQuestion.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    })
    // 批量获取题目信息以关联学科、章节、课程、知识点
    const qIds = wqs.map(w => w.questionId)
    const questions = await this.prisma.question.findMany({
      where: { id: { in: qIds } },
      select: {
        id: true, type: true, subjectId: true, title: true, analysis: true, chapterId: true,
        chapter: { select: { title: true, courseId: true, course: { select: { name: true } } } },
        knowledgePoints: { select: { knowledgePoint: { select: { name: true } } } },
        options: { select: { label: true, content: true }, orderBy: { sortOrder: 'asc' } },
      },
    })
    const qMap = new Map(questions.map(q => [q.id, q]))
    // 获取学科名称
    const subjIds = [...new Set(questions.map(q => q.subjectId).filter(Boolean))] as number[]
    const subjects = subjIds.length > 0
      ? await this.prisma.subject.findMany({ where: { id: { in: subjIds } }, select: { id: true, name: true } })
      : []
    const subjMap = new Map(subjects.map(s => [s.id, s.name]))

    return wqs.map(w => {
      const q = qMap.get(w.questionId)
      return {
        id: w.id,
        questionId: w.questionId,
        subject: q?.subjectId ? (subjMap.get(q.subjectId) || null) : null,
        title: q?.title || '',
        questionType: q?.type || null,
        sourceCourseName: q?.chapter?.course?.name || null,
        sourceLessonTitle: q?.chapter?.title || null,
        knowledgePoints: q?.knowledgePoints?.map((kp: any) => kp.knowledgePoint?.name).filter(Boolean) || [],
        options: q?.options || [],
        userAnswer: w.userAnswer,
        correctAnswer: w.correctAnswer,
        analysis: q?.analysis || null,
        errorReason: w.errorReason || '练习错误',
        wrongCount: w.wrongCount,
        isMastered: w.isMastered,
        createdAt: w.createdAt,
      }
    })
  }

  // ─── 同步练习课程列表 ───

  async getSyncPractice(userId: number) {
    // 获取学生所有 active 的 ProjectStudent
    const projectEntries = await this.prisma.projectStudent.findMany({
      where: { studentId: userId, status: 1 },
      select: { projectId: true },
    })
    const activeProjectIds = [...new Set(projectEntries.map(p => p.projectId))]
    if (activeProjectIds.length === 0) return []

    // 查项目绑定的课程
    const pcRows = await this.prisma.projectCourse.findMany({
      where: { projectId: { in: activeProjectIds } },
      include: {
        project: { select: { id: true, name: true } },
        course: {
          select: { id: true, name: true, gradeId: true, subjectId: true, status: true, grade: { select: { name: true } }, subject: { select: { name: true } } },
        },
      },
    })

    // 按课程聚合（同一个课程可能被多个项目绑定，去重 + 保留一个项目来源）
    const courseMap = new Map<number, any>()
    for (const pc of pcRows) {
      if (!pc.course || pc.course.status !== 1) continue
      if (courseMap.has(pc.courseId)) continue
      courseMap.set(pc.courseId, {
        courseId: pc.courseId,
        courseName: pc.course.name,
        subjectName: pc.course.subject?.name || '',
        gradeName: pc.course.grade?.name || '',
        projectId: pc.projectId,
        projectName: pc.project.name,
      })
    }

    // 获取每个课程下的课时及练习统计
    const result: any[] = []
    for (const [courseId, info] of courseMap) {
      const units = await this.prisma.chapter.findMany({
        where: { courseId, parentId: null },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, title: true },
      })
      const unitIds = units.map(u => u.id)
      const lessons = await this.prisma.chapter.findMany({
        where: { parentId: { in: unitIds }, type: 'lesson' },
        orderBy: [{ parentId: 'asc' }, { sortOrder: 'asc' }],
        select: { id: true, title: true, parentId: true },
      })
      const lessonIds = lessons.map(l => l.id)

      // 查每个课时的练习题数量
      const qCounts = lessonIds.length > 0
        ? await this.prisma.question.groupBy({ by: ['chapterId'], where: { chapterId: { in: lessonIds }, status: 1 }, _count: true })
        : []
      const qCountMap = new Map(qCounts.map(q => [q.chapterId, q._count]))

      // 查练习记录
      const records = await this.prisma.studyRecord.findMany({
        where: { userId, activityType: 'practice', contentId: { in: lessonIds } },
        select: { contentId: true, recordDate: true, result: true },
      })
      const lessonPracticeMap = new Map<number, { completed: number; total: number; lastDate: Date | null }>()
      for (const r of records) {
        if (!r.contentId) continue
        const res = r.result as any
        if (!res || !res.total) continue
        const existing = lessonPracticeMap.get(r.contentId)
        if (existing) {
          existing.completed += res.correct || 0
          existing.total += res.total || 0
        } else {
          lessonPracticeMap.set(r.contentId, { completed: res.correct || 0, total: res.total || 0, lastDate: r.recordDate })
        }
      }

      const lessonList = lessons.map(l => {
        const practice = lessonPracticeMap.get(l.id)
        const hasQuestions = (qCountMap.get(l.id) || 0) > 0
        return {
          lessonId: l.id,
          title: l.title,
          unitId: l.parentId,
          unitTitle: units.find(u => u.id === l.parentId)?.title || '',
          hasQuestions,
          questionCount: qCountMap.get(l.id) || 0,
          completedCount: practice?.completed || 0,
          totalAnswered: practice?.total || 0,
          accuracy: practice && practice.total > 0 ? Math.round(practice.completed / practice.total * 100) : 0,
          lastPractice: practice?.lastDate || null,
        }
      })

      result.push({ ...info, units, lessons: lessonList })
    }

    return result
  }

  // ─── 智能练习 ───

  async getSmartPractice(userId: number) {
    // 与专项突破相同的聚合逻辑
    const records = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'practice' },
      select: { contentId: true, recordDate: true, result: true },
    })

    const lessonMap = new Map<number, { total: number; correct: number; lastDate: Date | null }>()
    for (const r of records) {
      if (!r.contentId) continue
      const res = r.result as any
      if (!res || !res.total) continue
      const entry = lessonMap.get(r.contentId) || { total: 0, correct: 0, lastDate: null }
      entry.total += res.total || 0
      entry.correct += res.correct || 0
      if (!entry.lastDate || (r.recordDate && r.recordDate > entry.lastDate)) entry.lastDate = r.recordDate
      lessonMap.set(r.contentId, entry)
    }

    if (lessonMap.size === 0) return []

    const lessonIds = [...lessonMap.keys()]
    const chapters = await this.prisma.chapter.findMany({
      where: { id: { in: lessonIds }, type: 'lesson' },
      include: { parent: { select: { title: true } }, course: { select: { id: true, name: true, subjectId: true, grade: { select: { name: true } }, subject: { select: { name: true } } } } },
    })

    const qCounts = await this.prisma.question.groupBy({ by: ['chapterId'], where: { chapterId: { in: lessonIds }, status: 1 }, _count: true })
    const qCountMap = new Map(qCounts.map(q => [q.chapterId, q._count]))
    const hasQuestions = new Set(qCounts.filter(q => q._count > 0).map(q => q.chapterId))

    const items: any[] = []
    for (const ch of chapters) {
      const stats = lessonMap.get(ch.id)
      if (!stats || stats.total === 0 || !hasQuestions.has(ch.id)) continue
      items.push({
        lessonId: ch.id,
        lessonTitle: ch.title,
        unitTitle: ch.parent?.title || '',
        courseName: ch.course?.name || '',
        subjectName: ch.course?.subject?.name || '',
        totalQuestions: stats.total,
        wrongCount: stats.total - stats.correct,
        correctCount: stats.correct,
        accuracy: Math.round(stats.correct / stats.total * 100),
        availableQuestions: qCountMap.get(ch.id) || 0,
        lastPractice: stats.lastDate,
      })
    }

    if (items.length === 0) return []

    // 分两组：薄弱项 + 巩固项
    const weak = items.filter(i => i.accuracy < 60).sort((a, b) => a.accuracy - b.accuracy || b.wrongCount - a.wrongCount)
    const review = items.filter(i => i.accuracy >= 60).sort((a, b) => (b.lastPractice?.getTime() || 0) - (a.lastPractice?.getTime() || 0))

    // 推荐理由
    const result: any[] = []
    for (const i of weak.slice(0, 10)) {
      result.push({ ...i, reason: '薄弱项优先推荐 — 正确率仅 ' + i.accuracy + '%' })
    }
    for (const i of review.slice(0, 5)) {
      result.push({ ...i, reason: '巩固练习 — 正确率 ' + i.accuracy + '%' })
    }

    return result
  }

  // ─── 专项突破 ───

  async getSpecialPractice(userId: number) {
    // 获取所有练习记录，按课时聚合统计正确率
    const records = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'practice' },
      select: { contentId: true, recordDate: true, result: true },
    })

    // 按 contentId (lessonId) 聚合
    const lessonMap = new Map<number, { total: number; correct: number; lastDate: Date | null }>()
    for (const r of records) {
      if (!r.contentId) continue
      const res = r.result as any
      if (!res || !res.total) continue
      const entry = lessonMap.get(r.contentId) || { total: 0, correct: 0, lastDate: null }
      entry.total += res.total || 0
      entry.correct += res.correct || 0
      if (!entry.lastDate || (r.recordDate && r.recordDate > entry.lastDate)) entry.lastDate = r.recordDate
      lessonMap.set(r.contentId, entry)
    }

    if (lessonMap.size === 0) return []

    // 获取课时相关课程信息
    const lessonIds = [...lessonMap.keys()]
    const chapters = await this.prisma.chapter.findMany({
      where: { id: { in: lessonIds }, type: 'lesson' },
      include: { parent: { select: { title: true } }, course: { select: { id: true, name: true, subjectId: true, grade: { select: { name: true } }, subject: { select: { name: true } } } } },
    })

    // 获取每课时的题目数
    const qCounts = await this.prisma.question.groupBy({ by: ['chapterId'], where: { chapterId: { in: lessonIds }, status: 1 }, _count: true })
    const qCountMap = new Map(qCounts.map(q => [q.chapterId, q._count]))
    const hasQuestions = new Set(qCounts.filter(q => q._count > 0).map(q => q.chapterId))

    const result: any[] = []
    for (const ch of chapters) {
      const stats = lessonMap.get(ch.id)
      if (!stats || stats.total === 0) continue
      const accuracy = Math.round(stats.correct / stats.total * 100)
      if (!hasQuestions.has(ch.id)) continue

      result.push({
        lessonId: ch.id,
        lessonTitle: ch.title,
        unitTitle: ch.parent?.title || '',
        courseId: ch.course?.id,
        courseName: ch.course?.name || '',
        subjectName: ch.course?.subject?.name || '',
        gradeName: ch.course?.grade?.name || '',
        totalQuestions: stats.total,
        wrongCount: stats.total - stats.correct,
        correctCount: stats.correct,
        accuracy,
        availableQuestions: qCountMap.get(ch.id) || 0,
        lastPractice: stats.lastDate,
      })
    }

    // 按正确率升序（最薄弱在最前面）
    result.sort((a, b) => a.accuracy - b.accuracy)
    return result
  }

  // ─── 练习统计 ───

  async getPracticeStats(userId: number) {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const tomorrow = new Date(today)
    tomorrow.setDate(tomorrow.getDate() + 1)

    // 今日完成的题目数量（累加每条记录的 result.total）
    const todayRecords = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'practice', recordDate: { gte: today, lt: tomorrow } },
      select: { result: true },
    })
    let todayCount = 0
    for (const r of todayRecords) {
      const res = r.result as any
      if (res && res.total) todayCount += res.total
    }

    // 所有练习记录，按学科分组
    const records = await this.prisma.studyRecord.findMany({
      where: { userId, activityType: 'practice' },
      orderBy: { recordDate: 'desc' },
    })

    // 获取课程 → 学科映射
    const chapterIds = records.map(r => r.contentId).filter(Boolean) as number[]
    const chapters = chapterIds.length > 0
      ? await this.prisma.chapter.findMany({ where: { id: { in: chapterIds } }, select: { id: true, courseId: true } })
      : []
    const courseIds = [...new Set(chapters.map(c => c.courseId))]
    const courses = courseIds.length > 0
      ? await this.prisma.course.findMany({ where: { id: { in: courseIds } }, select: { id: true, subjectId: true } })
      : []
    const subjects = await this.prisma.subject.findMany({ select: { id: true, name: true } })
    const subjMap = new Map(subjects.map(s => [s.id, s.name]))
    const courseSubjMap = new Map(courses.map(c => [c.id, c.subjectId]))
    const chapterCourseMap = new Map(chapters.map(c => [c.id, c.courseId]))

    const subjectStats = new Map<string, { count: number; correct: number; total: number }>()
    for (const r of records) {
      const res = r.result as any
      if (!res || !res.total || !res.results) continue
      const chId = r.contentId
      const cId = chId ? chapterCourseMap.get(chId) : undefined
      const subjId = cId ? courseSubjMap.get(cId) : undefined
      const subjName = subjId ? subjMap.get(subjId) : '其他'
      const key = subjName || '其他'
      if (!subjectStats.has(key)) subjectStats.set(key, { count: 0, correct: 0, total: 0 })
      const stat = subjectStats.get(key)!
      stat.count++
      stat.correct += res.correct || 0
      stat.total += res.total || 0
    }

    const subjectsArr = [...subjectStats.entries()].map(([name, s]) => ({
      subject: name,
      count: s.count,
      totalQuestions: s.total,
      correct: s.correct,
      accuracy: s.total > 0 ? Math.round(s.correct / s.total * 100) : 0,
    }))

    return { todayCount, dailyGoal: 20, subjects: subjectsArr }
  }

  // ═══ Phase B: 错题本重新练习 ═══

  async getQuestion(questionId: number) {
    const q = await this.prisma.question.findUnique({
      where: { id: questionId },
      include: {
        options: { orderBy: { sortOrder: 'asc' } },
      },
    })
    if (!q) throw new NotFoundException('题目不存在')

    // 不返回正确答案和解析
    return {
      id: q.id,
      type: q.type,
      title: q.title,
      options: q.options.map(o => ({ label: o.label, content: o.content })),
    }
  }

  private async getUserCourseIds(userId: number): Promise<number[]> {
    // 1) 通过直接项目授权
    const projectIds: number[] = (
      await this.prisma.projectStudent.findMany({
        where: { studentId: userId, status: 1 },
        select: { projectId: true },
      })
    ).map(p => p.projectId)

    // 2) 通过班级授权（学生所属班级 → 项目）
    const classes = await this.prisma.classStudent.findMany({
      where: { studentId: userId, status: 1 },
      select: { classId: true },
    })
    if (classes.length > 0) {
      const classProjectIds = (
        await this.prisma.projectClass.findMany({
          where: { classId: { in: classes.map(c => c.classId) }, status: 1 },
          select: { projectId: true },
        })
      ).map(p => p.projectId)
      projectIds.push(...classProjectIds)
    }

    const uniqueProjectIds = [...new Set(projectIds)]
    if (uniqueProjectIds.length === 0) return []

    // 查询项目关联课程
    const pcRows = await this.prisma.projectCourse.findMany({
      where: { projectId: { in: uniqueProjectIds } },
      select: { courseId: true },
    })
    return [...new Set(pcRows.map(r => r.courseId))]
  }

  /** 从 lessonContent 拼接 markdown 显示内容 */
  private buildLessonDisplayContent(lessonContent: any): string {
    const parts: string[] = []
    const lc = lessonContent

    if (lc.introduction) parts.push('📌 ' + lc.introduction)

    if (lc.learningGoals?.length) {
      parts.push('\n---\n🎯 学习目标')
      for (const g of lc.learningGoals) parts.push('- ' + g)
    }

    if (lc.knowledgePoints?.length) {
      parts.push('\n---\n📖 知识讲解')
      for (const kp of lc.knowledgePoints) {
        parts.push('\n### ' + kp.title)
        parts.push(kp.content)
      }
    }

    if (lc.examples?.length) {
      parts.push('\n---\n💡 示例/案例')
      for (const ex of lc.examples) {
        parts.push('\n**' + ex.title + '**')
        parts.push(ex.content)
        if (ex.analysis) parts.push('> 💡 ' + ex.analysis)
      }
    }

    if (lc.aiInteraction?.question) {
      parts.push('\n---\n🤔 思考与互动')
      parts.push(lc.aiInteraction.question)
    }

    if (lc.summary) {
      parts.push('\n---\n📌 本课总结')
      parts.push(lc.summary)
    }

    if (lc.nextLessonGuide) {
      parts.push('\n---\n👉 下一课预告')
      parts.push(lc.nextLessonGuide)
    }

    return parts.join('\n\n')
  }
}
