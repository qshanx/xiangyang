import { LearningCoreError } from '../public/v1/errors'
import type {
  CloseTutorConversationCommand,
  RenameTutorConversationCommand,
  TutorConversationCloseOutcome,
  TutorConversationsProjection,
  TutorConversationsQuery,
  TutorConversationRenameOutcome,
} from '../public/v1/learning-unit.interface'
import type { LearningRoundStreamParticipant } from '../round/implementation/learning-round-stream-participant'
import { isCanonicalNumericLearningRef } from './canonical-learning-ref'

type TutorConversationRow = {
  id: number
  projectId: number | null
  title: string | null
  subjectId: number | null
  subject: string | null
  grade: string | null
  selectedKbIds: string | null
  selectedModelId: number | null
  totalMessages: number
  totalTokens: number
  status: number
  startedAt: Date
  endedAt: Date | null
  createdAt: Date
  updatedAt: Date
}

type TutorConversationTransaction = {
  chatSession: {
    findFirst(args: unknown): Promise<TutorConversationRow | null>
    update(args: unknown): Promise<TutorConversationRow>
  }
  learningRoundStreamAttempt: {
    updateMany(args: unknown): Promise<{ count: number }>
  }
}

type TutorConversationListRow = TutorConversationRow & {
  _count: { messages: number }
  selectedModel: { id: number; name: string; displayName: string | null; usageTag: string | null } | null
}

type TutorConversationStore = {
  $transaction?<T>(work: (transaction: TutorConversationTransaction) => Promise<T>): Promise<T>
  chatSession: TutorConversationTransaction['chatSession'] & {
    findMany?(args: unknown): Promise<TutorConversationListRow[]>
  }
}

/** Private LearningUnit participant for the V1 conversation aggregate. */
export class TutorConversationHandler {
  constructor(
    private readonly store: TutorConversationStore,
    private readonly streamParticipant?: LearningRoundStreamParticipant,
  ) {}

  async rename(command: RenameTutorConversationCommand): Promise<TutorConversationRenameOutcome> {
    this.requireCommand(command)
    const learnerId = Number(command.actor.actorId.slice('student:'.length))
    const conversationId = Number(command.conversationRef.slice('student-v1:'.length))
    const existing = await this.store.chatSession.findFirst({ where: { id: conversationId, userId: learnerId } })
    if (!existing) throw new LearningCoreError('not_found', '对话不存在')
    const updated = await this.store.chatSession.update({ where: { id: conversationId }, data: { title: command.title } })
    return this.toOutcome(updated)
  }

  async close(command: CloseTutorConversationCommand): Promise<TutorConversationCloseOutcome> {
    this.requireCloseCommand(command)
    if (!this.store.$transaction || !this.streamParticipant) {
      throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
    }
    const learnerId = Number(command.actor.actorId.slice('student:'.length))
    const conversationId = Number(command.conversationRef.slice('student-v1:'.length))
    await this.store.$transaction(async transaction => {
      const existing = await transaction.chatSession.findFirst({ where: { id: conversationId, userId: learnerId } })
      if (!existing) throw new LearningCoreError('not_found', '对话不存在')
      // Keep the V1 close order: session update, durable stream invalidation, then soft close.
      await transaction.chatSession.update({ where: { id: conversationId }, data: { updatedAt: new Date() } })
      await this.streamParticipant!.invalidateConversation(transaction as any, {
        chatSessionId: conversationId,
        conversationRef: command.conversationRef,
      })
      await transaction.chatSession.update({ where: { id: conversationId }, data: { status: 0 } })
    })
    return { conversationRef: command.conversationRef, message: '删除成功' }
  }

  async list(query: TutorConversationsQuery): Promise<TutorConversationsProjection> {
    this.requireListQuery(query)
    const chatSession = this.store.chatSession
    if (!chatSession.findMany) {
      throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
    }
    const learnerId = Number(query.actor.actorId.slice('student:'.length))
    const where: { userId: number; status: 1; subject?: string } = { userId: learnerId, status: 1 }
    // Preserve V1's empty-subject behavior: only a truthy subject narrows the list.
    if (query.subject) where.subject = query.subject
    const rows = await chatSession.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { messages: true } },
        selectedModel: { select: { id: true, name: true, displayName: true, usageTag: true } },
      },
    })
    return { view: 'tutor_conversations', conversations: rows.map(row => this.toListItem(row)) }
  }

  private requireCommand(command: RenameTutorConversationCommand): void {
    if (command.type !== 'rename_tutor_conversation'
      || typeof command.title !== 'string' || command.title.length < 1 || command.title.length > 200) {
      throw new LearningCoreError('invalid_command', '会话重命名命令无效')
    }
    this.requireConversationCommand(command)
  }

  private requireCloseCommand(command: CloseTutorConversationCommand): void {
    if (command.type !== 'close_tutor_conversation') {
      throw new LearningCoreError('invalid_command', '会话关闭命令无效')
    }
    this.requireConversationCommand(command)
  }

  private requireListQuery(query: TutorConversationsQuery): void {
    if (query.view !== 'tutor_conversations'
      || query.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'student')
      || (query.subject !== undefined && typeof query.subject !== 'string')
      || !this.hasReadContext(query.context)) {
      throw new LearningCoreError('invalid_command', '会话读取请求无效')
    }
  }

  private requireConversationCommand(command: Pick<RenameTutorConversationCommand, 'actor' | 'context' | 'conversationRef'>): void {
    if (
      command.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')
      || !isCanonicalNumericLearningRef(command.conversationRef, 'student-v1')
      || !this.hasCommandContext(command.context)) {
      throw new LearningCoreError('invalid_command', '会话命令无效')
    }
  }

  private hasCommandContext(context: RenameTutorConversationCommand['context']): boolean {
    return this.hasReadContext(context)
      && typeof context.idempotencyKey === 'string' && context.idempotencyKey.trim().length > 0
  }

  private hasReadContext(context: Pick<RenameTutorConversationCommand['context'], 'requestId' | 'correlationId' | 'occurredAt'>): boolean {
    return typeof context?.requestId === 'string' && context.requestId.trim().length > 0
      && typeof context.correlationId === 'string' && context.correlationId.trim().length > 0
      && typeof context.occurredAt === 'string' && Number.isFinite(Date.parse(context.occurredAt))
  }

  private toOutcome(row: TutorConversationRow): TutorConversationRenameOutcome {
    if (!Number.isSafeInteger(row.id) || row.id < 1
      || !Number.isSafeInteger(row.totalMessages) || row.totalMessages < 0
      || !Number.isSafeInteger(row.totalTokens) || row.totalTokens < 0
      || !Number.isSafeInteger(row.status)
      || !Number.isFinite(row.startedAt.getTime())
      || !Number.isFinite(row.createdAt.getTime())
      || !Number.isFinite(row.updatedAt.getTime())
      || (row.endedAt !== null && !Number.isFinite(row.endedAt.getTime()))) {
      throw new LearningCoreError('invalid_state', '会话状态无效')
    }
    return {
      conversationRef: `student-v1:${row.id}`,
      projectId: row.projectId,
      title: row.title,
      subjectId: row.subjectId,
      subject: row.subject,
      grade: row.grade,
      selectedKbIds: row.selectedKbIds,
      selectedModelId: row.selectedModelId,
      totalMessages: row.totalMessages,
      totalTokens: row.totalTokens,
      status: row.status,
      startedAt: row.startedAt.toISOString(),
      endedAt: row.endedAt?.toISOString() || null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }
  }

  private toListItem(row: TutorConversationListRow): TutorConversationsProjection['conversations'][number] {
    if (!Number.isSafeInteger(row._count.messages) || row._count.messages < 0
      || (row.selectedModel !== null && (!Number.isSafeInteger(row.selectedModel.id) || row.selectedModel.id < 1
        || typeof row.selectedModel.name !== 'string'
        || (row.selectedModel.displayName !== null && typeof row.selectedModel.displayName !== 'string')
        || (row.selectedModel.usageTag !== null && typeof row.selectedModel.usageTag !== 'string')))) {
      throw new LearningCoreError('invalid_state', '会话状态无效')
    }
    return {
      ...this.toOutcome(row),
      selectedModel: row.selectedModel ? {
        id: row.selectedModel.id,
        name: row.selectedModel.name,
        displayName: row.selectedModel.displayName,
        usageTag: row.selectedModel.usageTag,
      } : null,
      messageCount: row._count.messages,
    }
  }
}
