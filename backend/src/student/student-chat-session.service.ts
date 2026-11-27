import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { CreateChatSessionDto, UpdateChatSessionDto } from './dto/chat-session.dto'
import { publicCoachAgentMessage } from './coach-agent-state'
import { getStudentAccessibleKbIds } from './student-kb-access'
import { TEACHING_INSTRUCTIONS, type TeachingInstructions } from '../prompt-admin/public'
import { LEARNING_ROUND_STREAM_PARTICIPANT, type LearningRoundStreamParticipant } from '../learning-core/round/implementation/learning-round-stream-participant'
import {
  TUTOR_QUALITY_FEEDBACK_DELETION_PARTICIPANT,
  type TutorQualityFeedbackDeletionParticipant,
} from '../learning-core/tutor-quality/implementation/tutor-quality-feedback-deletion-participant'

/**
 * Student V1 会话生命周期的私有深模块。
 *
 * 它拥有会话归属、模型可用性和知识库上下文不变量；Controller 只传入学生和 DTO。
 * 问答/RAG 编排仍留在 StudentService，后续可在不改变 HTTP 形状的情况下继续迁移。
 */
@Injectable()
export class StudentChatSessionService {
  private readonly logger = new Logger(StudentChatSessionService.name)

  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    @Inject(LEARNING_ROUND_STREAM_PARTICIPANT) private readonly streamParticipant: LearningRoundStreamParticipant,
    @Inject(TUTOR_QUALITY_FEEDBACK_DELETION_PARTICIPANT)
    private readonly feedbackDeletionParticipant?: TutorQualityFeedbackDeletionParticipant,
    @Inject(TEACHING_INSTRUCTIONS) private readonly teachingInstructions?: TeachingInstructions,
  ) {}

  async resolveTeachingInstruction(
    sessionId: number,
    userId: number,
    input: Omit<Parameters<TeachingInstructions['resolve']>[0], 'currentVersionId'>,
    options?: NonNullable<Parameters<TeachingInstructions['resolve']>[1]> & { observedSelectedKbIds?: string | null },
  ) {
    if (!this.teachingInstructions) throw new Error('TeachingInstructions is unavailable')
    const session = await this.prisma.chatSession.findFirst({ where: { id: sessionId, userId, status: 1 } })
    if (!session) throw new NotFoundException('对话不存在')
    const { signal, observedSelectedKbIds = session.selectedKbIds } = options ?? {}
    signal?.throwIfAborted()
    if (observedSelectedKbIds !== session.selectedKbIds) throw new ConflictException('学习目标已在其他页面变化，请重试')
    const result = await this.teachingInstructions.resolve(
      { ...input, currentVersionId: session.instructionVersionId }, signal ? { signal } : undefined,
    )
    if (result.kind === 'selected' && result.instruction.versionId !== session.instructionVersionId) {
      const changed = await this.prisma.chatSession.updateMany({
        where: { id: sessionId, userId, status: 1, instructionVersionId: session.instructionVersionId, selectedKbIds: observedSelectedKbIds },
        data: { instructionVersionId: result.instruction.versionId },
      })
      if (changed.count !== 1) throw new ConflictException('学习目标已在其他页面变化，请重试')
    }
    return result
  }

  async list(userId: number, subject?: string) {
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

  async create(userId: number, dto: CreateChatSessionDto) {
    let modelId = dto.modelId ?? null
    if (modelId && !(await this.isModelAvailableForStudent(modelId))) modelId = null
    if (!modelId) modelId = await this.getFirstAvailableModel()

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
        this.logger.log(`[create] 过滤无效KB: 传入=${JSON.stringify(dto.kbIds)} 有效=${JSON.stringify(validIds)}`)
      }
      if (validIds.length > 0) data.selectedKbIds = JSON.stringify(validIds)
    }
    return this.prisma.chatSession.create({
      data,
      include: { selectedModel: { select: { id: true, name: true, displayName: true, usageTag: true } } },
    })
  }

  async update(id: number, userId: number, dto: UpdateChatSessionDto) {
    const session = await this.prisma.chatSession.findFirst({
      where: { id, userId },
      include: { _count: { select: { messages: true } } },
    })
    if (!session) throw new NotFoundException('对话不存在')

    const data: any = {}
    if (dto.title !== undefined) data.title = dto.title
    if (dto.kbIds !== undefined) {
      const nextKbIds = this.normalizeKbIds(await this.filterAccessibleKbIds(userId, dto.kbIds))
      const currentKbIds = this.parseKbIds(session.selectedKbIds)
      const kbChanged = !this.sameKbIds(currentKbIds, nextKbIds)
      const messageCount = Math.max(session.totalMessages, session._count.messages)
      if (messageCount > 0 && kbChanged) throw this.kbSwitchRequiresNewSession()

      const selectedKbIds = JSON.stringify(nextKbIds)
      if (kbChanged || session.selectedKbIds !== selectedKbIds) {
        const updated = await this.prisma.chatSession.updateMany({
          where: { id, userId, selectedKbIds: session.selectedKbIds, ...(kbChanged ? { totalMessages: 0 } : {}) },
          data: { ...data, selectedKbIds, ...(kbChanged ? { instructionVersionId: null } : {}) },
        })
        if (updated.count === 1) return this.prisma.chatSession.findUnique({ where: { id } })
        if (kbChanged) throw this.kbSwitchRequiresNewSession()
      }
    }

    return this.prisma.chatSession.update({ where: { id }, data })
  }

  async delete(id: number, userId: number) {
    await this.prisma.$transaction(async transaction => {
      const session = await transaction.chatSession.findFirst({ where: { id, userId } })
      if (!session) throw new NotFoundException('对话不存在')
      // Lock order is ChatSession → stream attempt → journal, matching claim.
      await transaction.chatSession.update({ where: { id }, data: { updatedAt: new Date() } })
      await this.streamParticipant.invalidateConversation(transaction as any, {
        chatSessionId: id, conversationRef: `student-v1:${id}`,
      })
      await this.requireFeedbackDeletionParticipant().softDeleteV1Session(transaction as any, { learnerId: userId, sessionId: id })
      await transaction.chatSession.update({ where: { id }, data: { status: 0 } })
    })
    return { message: '删除成功' }
  }

  async clearAll(userId: number) {
    let deletedCount = 0
    await this.prisma.$transaction(async transaction => {
      const sessions = await transaction.chatSession.findMany({ where: { userId }, select: { id: true } })
      const sessionIds = sessions.map(session => session.id)
      if (sessionIds.length === 0) return
      await this.streamParticipant.assertClearAllSupported(transaction as any, { chatSessionIds: sessionIds })
      await this.requireFeedbackDeletionParticipant().hardDeleteV1Sessions(transaction as any, { learnerId: userId, sessionIds })
      await transaction.chatMessage.deleteMany({ where: { sessionId: { in: sessionIds } } })
      await transaction.chatSession.deleteMany({ where: { id: { in: sessionIds }, userId } })
      deletedCount = sessionIds.length
    })
    if (deletedCount === 0) return { message: '当前没有对话记录', deletedCount: 0 }
    this.logger.log(`用户 ${userId} 已清空所有AI会话记录，共 ${deletedCount} 条会话`)
    return { message: `已清空所有AI历史对话，共清除 ${deletedCount} 条会话`, deletedCount }
  }

  async setModel(sessionId: number, userId: number, modelId: number) {
    const session = await this.prisma.chatSession.findFirst({ where: { id: sessionId, userId } })
    if (!session) throw new NotFoundException('对话不存在')
    if (!(await this.isModelAvailableForStudent(modelId))) throw new BadRequestException('该模型不可用')
    return this.prisma.chatSession.update({
      where: { id: sessionId },
      data: { selectedModelId: modelId },
      select: { id: true, selectedModelId: true },
    })
  }

  async listMessages(sessionId: number, userId: number) {
    const session = await this.prisma.chatSession.findFirst({ where: { id: sessionId, userId } })
    if (!session) throw new NotFoundException('对话不存在')
    const rows = await this.prisma.chatMessage.findMany({ where: { sessionId }, orderBy: { sequence: 'asc' } })
    return rows.map(row => publicCoachAgentMessage(row))
  }

  private requireFeedbackDeletionParticipant(): TutorQualityFeedbackDeletionParticipant {
    if (!this.feedbackDeletionParticipant) throw new Error('TutorQualityFeedback deletion participant is unavailable')
    return this.feedbackDeletionParticipant
  }

  private async getFirstAvailableModel(): Promise<number | null> {
    const model = await this.prisma.aiModel.findFirst({
      where: { isActive: 1, allowStudentSelect: 1, connectionStatus: 1 },
      orderBy: [{ isDefault: 'desc' }, { sortOrder: 'asc' }],
      select: { id: true },
    })
    return model?.id ?? null
  }

  private async isModelAvailableForStudent(modelId: number): Promise<boolean> {
    return !!await this.prisma.aiModel.findFirst({
      where: { id: modelId, isActive: 1, allowStudentSelect: 1, connectionStatus: 1 },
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

  private normalizeKbIds(kbIds: number[]): number[] {
    return [...new Set(kbIds.filter(id => Number.isInteger(id) && id > 0))].sort((left, right) => left - right)
  }

  private parseKbIds(value: string | null | undefined): number[] {
    try {
      const parsed = value ? JSON.parse(value) : []
      return Array.isArray(parsed) ? this.normalizeKbIds(parsed) : []
    } catch {
      return []
    }
  }

  private sameKbIds(left: number[], right: number[]) {
    return left.length === right.length && left.every((id, index) => id === right[index])
  }

  private kbSwitchRequiresNewSession() {
    return new ConflictException({
      code: 'KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION',
      message: '切换知识库需要新建对话，旧对话记录将保留',
    })
  }
}
