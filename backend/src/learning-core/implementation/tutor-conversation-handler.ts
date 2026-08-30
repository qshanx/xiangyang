import { createHmac, timingSafeEqual } from 'node:crypto'
import { LearningCoreError } from '../public/v1/errors'
import type {
  CloseTutorConversationCommand,
  CloseAllTutorConversationsCommand,
  CreateTutorConversationCommand,
  RenameTutorConversationCommand,
  SetTutorConversationModelCommand,
  UpdateTutorConversationContextCommand,
  TutorConversationCloseOutcome,
  TutorConversationCloseAllOutcome,
  TutorConversationCreateOutcome,
  TutorConversationMessagesProjection,
  TutorConversationMessagesQuery,
  TutorConversationModelOutcome,
  TutorConversationModelsProjection,
  TutorConversationModelsQuery,
  TutorConversationsProjection,
  TutorConversationsQuery,
  TutorConversationRenameOutcome,
} from '../public/v1/learning-unit.interface'
import type { LearningRoundStreamParticipant } from '../round/implementation/learning-round-stream-participant'
import { isCanonicalNumericLearningRef } from './canonical-learning-ref'
import type { TutorConversationKnowledgeBaseAccess } from './tutor-conversation-knowledge-base-access'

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

type TutorConversationClearAllTransaction = TutorConversationTransaction & {
  chatSession: TutorConversationTransaction['chatSession'] & {
    findMany(args: unknown): Promise<Array<{ id: number }>>
  }
}

type TutorConversationListRow = TutorConversationRow & {
  _count: { messages: number }
  selectedModel: { id: number; name: string; displayName: string | null; usageTag: string | null } | null
}

type TutorConversationCreateRow = TutorConversationRow & {
  selectedModel: TutorConversationListRow['selectedModel']
}

type TutorConversationContextRow = TutorConversationRow & {
  _count: { messages: number }
}

type TutorConversationMessageRow = {
  id: number
  role: string
  content: string
  attachments: unknown | null
  sources: unknown | null
  contentType: string | null
  inputTokens: number | null
  outputTokens: number | null
  latencyMs: number | null
  sequence: number
  createdAt: Date
  tutorAnswerIdentity?: { publicId: string; availability: string; deletedAt: Date | null } | null
}

type TutorConversationModelRow = {
  id: number
  name: string
  displayName: string | null
  usageTag: string | null
}

type TutorConversationStore = {
  $transaction?<T>(work: (transaction: TutorConversationTransaction) => Promise<T>): Promise<T>
  chatSession: TutorConversationTransaction['chatSession'] & {
    findMany?(args: unknown): Promise<TutorConversationListRow[]>
    create?(args: unknown): Promise<TutorConversationCreateRow>
    updateMany?(args: unknown): Promise<{ count: number }>
  }
  chatMessage?: {
    findMany(args: unknown): Promise<TutorConversationMessageRow[]>
  }
  aiModel?: {
    findFirst(args: unknown): Promise<{ id: number } | null>
    findMany?(args: unknown): Promise<TutorConversationModelRow[]>
  }
}

/** Private LearningUnit participant for the V1 conversation aggregate. */
export class TutorConversationHandler {
  constructor(
    private readonly store: TutorConversationStore,
    private readonly streamParticipant?: LearningRoundStreamParticipant,
    private readonly messageCursorSecret = process.env.TUTOR_CONVERSATION_MESSAGE_CURSOR_SECRET,
    private readonly knowledgeBaseAccess?: TutorConversationKnowledgeBaseAccess,
  ) {}

  async create(command: CreateTutorConversationCommand): Promise<TutorConversationCreateOutcome> {
    this.requireCreateCommand(command)
    if (!this.store.chatSession.create || !this.store.aiModel || !this.knowledgeBaseAccess) {
      throw new LearningCoreError('dependency_unavailable', '会话创建服务暂不可用')
    }
    const learnerId = Number(command.actor.actorId.slice('student:'.length))
    const requestedModelId = command.modelRef ? Number(command.modelRef.slice('model:'.length)) : null
    let modelId = requestedModelId && await this.isModelAvailable(requestedModelId) ? requestedModelId : null
    if (!modelId) modelId = await this.firstAvailableModel()
    const requestedKnowledgeBases = [...new Set(command.knowledgeBaseRefs || [])] as Array<`knowledge-base:${number}`>
    const availableKnowledgeBases = requestedKnowledgeBases.length > 0
      ? await this.knowledgeBaseAccess.filterActiveAccessible({ actorRef: command.actor.actorId as `student:${number}`, knowledgeBaseRefs: requestedKnowledgeBases })
      : []
    const data = {
      userId: learnerId,
      title: command.title || `关于${command.subject}的对话`,
      subject: command.subject,
      grade: command.grade,
      selectedModelId: modelId,
      ...(availableKnowledgeBases.length > 0 ? {
        selectedKbIds: JSON.stringify(availableKnowledgeBases.map(ref => Number(ref.slice('knowledge-base:'.length)))),
      } : {}),
    }
    const created = await this.store.chatSession.create({
      data,
      include: { selectedModel: { select: { id: true, name: true, displayName: true, usageTag: true } } },
    })
    return { ...this.toOutcome(created), selectedModel: this.toSelectedModel(created.selectedModel) }
  }

  async setModel(command: SetTutorConversationModelCommand): Promise<TutorConversationModelOutcome> {
    this.requireSetModelCommand(command)
    if (!this.store.aiModel) throw new LearningCoreError('dependency_unavailable', '会话模型服务暂不可用')
    const learnerId = Number(command.actor.actorId.slice('student:'.length))
    const conversationId = Number(command.conversationRef.slice('student-v1:'.length))
    const session = await this.store.chatSession.findFirst({ where: { id: conversationId, userId: learnerId } })
    if (!session) throw new LearningCoreError('not_found', '对话不存在')
    if (!isCanonicalNumericLearningRef(command.modelRef, 'model')) throw new LearningCoreError('invalid_command', '该模型不可用')
    const modelId = Number(command.modelRef.slice('model:'.length))
    if (!await this.isModelAvailable(modelId)) throw new LearningCoreError('invalid_command', '该模型不可用')
    const updated = await this.store.chatSession.update({
      where: { id: conversationId },
      data: { selectedModelId: modelId },
      select: { id: true, selectedModelId: true },
    }) as unknown as { id: number; selectedModelId: number | null }
    if (updated.id !== conversationId || updated.selectedModelId !== modelId) {
      throw new LearningCoreError('invalid_state', '会话模型状态无效')
    }
    return { conversationRef: command.conversationRef, modelRef: command.modelRef }
  }

  async listModels(query: TutorConversationModelsQuery): Promise<TutorConversationModelsProjection> {
    this.requireModelsQuery(query)
    if (!this.store.aiModel?.findMany) throw new LearningCoreError('dependency_unavailable', '会话模型服务暂不可用')
    const rows = await this.store.aiModel.findMany({
      where: { isActive: 1, allowStudentSelect: 1, connectionStatus: 1 },
      orderBy: { sortOrder: 'asc' },
      select: { id: true, name: true, displayName: true, usageTag: true },
    })
    return { view: 'tutor_conversation_models', models: rows.map(row => this.toAvailableModel(row)) }
  }

  async rename(command: RenameTutorConversationCommand): Promise<TutorConversationRenameOutcome> {
    this.requireCommand(command)
    const learnerId = Number(command.actor.actorId.slice('student:'.length))
    const conversationId = Number(command.conversationRef.slice('student-v1:'.length))
    const existing = await this.store.chatSession.findFirst({ where: { id: conversationId, userId: learnerId } })
    if (!existing) throw new LearningCoreError('not_found', '对话不存在')
    const updated = await this.store.chatSession.update({ where: { id: conversationId }, data: { title: command.title } })
    return this.toOutcome(updated)
  }

  async updateContext(command: UpdateTutorConversationContextCommand): Promise<TutorConversationRenameOutcome> {
    this.requireUpdateContextCommand(command)
    const learnerId = Number(command.actor.actorId.slice('student:'.length))
    const conversationId = Number(command.conversationRef.slice('student-v1:'.length))
    const session = await this.store.chatSession.findFirst({
      where: { id: conversationId, userId: learnerId },
      include: { _count: { select: { messages: true } } },
    }) as TutorConversationContextRow | null
    if (!session) throw new LearningCoreError('not_found', '对话不存在')
    this.toOutcome(session)
    if (command.knowledgeBaseRefs === undefined) {
      if (command.title === undefined) return this.toOutcome(session)
      if (!Number.isSafeInteger(session._count.messages) || session._count.messages < 0) {
        throw new LearningCoreError('invalid_state', '会话状态无效')
      }
      return this.toOutcome(await this.store.chatSession.update({
        where: { id: conversationId },
        data: { title: command.title },
      }))
    }
    if (!Number.isSafeInteger(session._count.messages) || session._count.messages < 0) {
      throw new LearningCoreError('invalid_state', '会话状态无效')
    }
    const requestedKnowledgeBases = this.normalizeKnowledgeBaseRefs(command.knowledgeBaseRefs)
    const availableKnowledgeBases = requestedKnowledgeBases.length > 0
      ? this.normalizeKnowledgeBaseRefs(await this.requireKnowledgeBaseAccess().filterActiveAccessible({
        actorRef: command.actor.actorId as `student:${number}`,
        knowledgeBaseRefs: requestedKnowledgeBases,
      }))
      : []
    const currentKnowledgeBases = this.parseKnowledgeBaseRefs(session.selectedKbIds)
    const scopeChanged = !this.sameKnowledgeBaseRefs(currentKnowledgeBases, availableKnowledgeBases)
    if (scopeChanged && (session.totalMessages > 0 || session._count.messages > 0)) this.kbContextSwitchRequiresNewSession()
    const data = {
      ...(command.title !== undefined ? { title: command.title } : {}),
      selectedKbIds: JSON.stringify(availableKnowledgeBases.map(ref => Number(ref.slice('knowledge-base:'.length)))),
    }
    if (!scopeChanged) return this.toOutcome(await this.store.chatSession.update({ where: { id: conversationId }, data }))
    if (!this.store.chatSession.updateMany) throw new LearningCoreError('dependency_unavailable', '会话知识库服务暂不可用')
    const updated = await this.store.chatSession.updateMany({
      where: { id: conversationId, userId: learnerId, totalMessages: 0, selectedKbIds: session.selectedKbIds, messages: { none: {} } },
      data,
    })
    if (updated.count !== 1) this.kbContextSwitchRequiresNewSession()
    const refreshed = await this.store.chatSession.findFirst({ where: { id: conversationId, userId: learnerId } })
    if (!refreshed) throw new LearningCoreError('not_found', '对话不存在')
    return this.toOutcome(refreshed)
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

  async closeAll(command: CloseAllTutorConversationsCommand): Promise<TutorConversationCloseAllOutcome> {
    this.requireCloseAllCommand(command)
    if (!this.store.$transaction || !this.streamParticipant) {
      throw new LearningCoreError('dependency_unavailable', '会话服务暂不可用')
    }
    const learnerId = Number(command.actor.actorId.slice('student:'.length))
    let closedCount = 0
    await this.store.$transaction(async transaction => {
      const clearAllTransaction = transaction as TutorConversationClearAllTransaction
      const activeSessions = await clearAllTransaction.chatSession.findMany({
        where: { userId: learnerId, status: 1 },
        select: { id: true },
      })
      for (const session of activeSessions) {
        if (!Number.isSafeInteger(session.id) || session.id < 1) {
          throw new LearningCoreError('invalid_state', '会话状态无效')
        }
        // Match single-close lock order; stream attempts are invalidated before the session becomes inactive.
        await clearAllTransaction.chatSession.update({ where: { id: session.id }, data: { updatedAt: new Date() } })
        await this.streamParticipant!.invalidateConversation(clearAllTransaction as any, {
          chatSessionId: session.id,
          conversationRef: `student-v1:${session.id}`,
        })
        await clearAllTransaction.chatSession.update({ where: { id: session.id }, data: { status: 0 } })
      }
      closedCount = activeSessions.length
    })
    return { closedCount }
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

  async listMessages(query: TutorConversationMessagesQuery): Promise<TutorConversationMessagesProjection> {
    this.requireMessagesQuery(query)
    if (!this.store.chatMessage) throw new LearningCoreError('dependency_unavailable', '会话消息服务暂不可用')
    const learnerId = Number(query.actor.actorId.slice('student:'.length))
    const conversationId = Number(query.conversationRef.slice('student-v1:'.length))
    const conversation = await this.store.chatSession.findFirst({ where: { id: conversationId, userId: learnerId } })
    if (!conversation) throw new LearningCoreError('not_found', '对话不存在')
    const after = query.cursor ? this.openMessageCursor(query.cursor, query.actor.actorId, query.conversationRef) : undefined
    const rows = await this.store.chatMessage.findMany({
      where: {
        sessionId: conversationId,
        ...(after ? {
          OR: [
            { sequence: { gt: after.sequence } },
            { sequence: after.sequence, id: { gt: after.id } },
          ],
        } : {}),
      },
      orderBy: [{ sequence: 'asc' }, { id: 'asc' }],
      take: query.limit + 1,
      include: { tutorAnswerIdentity: { select: { publicId: true, availability: true, deletedAt: true } } },
    })
    const page = rows.slice(0, query.limit)
    const last = page.at(-1)
    return {
      view: 'tutor_conversation_messages',
      messages: page.map(row => this.toMessage(row)),
      nextCursor: rows.length > page.length && last
        ? this.sealMessageCursor(last, query.actor.actorId, query.conversationRef)
        : null,
    }
  }

  private requireCommand(command: RenameTutorConversationCommand): void {
    if (command.type !== 'rename_tutor_conversation'
      || typeof command.title !== 'string' || command.title.length < 1 || command.title.length > 200) {
      throw new LearningCoreError('invalid_command', '会话重命名命令无效')
    }
    this.requireConversationCommand(command)
  }

  private requireCreateCommand(command: CreateTutorConversationCommand): void {
    if (command.type !== 'create_tutor_conversation'
      || typeof command.subject !== 'string' || typeof command.grade !== 'string'
      || (command.title !== undefined && (typeof command.title !== 'string' || command.title.length > 200))
      || (command.modelRef !== undefined && !isCanonicalNumericLearningRef(command.modelRef, 'model'))
      || (command.knowledgeBaseRefs !== undefined && (!Array.isArray(command.knowledgeBaseRefs) || !command.knowledgeBaseRefs.every(ref => isCanonicalNumericLearningRef(ref, 'knowledge-base'))))) {
      throw new LearningCoreError('invalid_command', '会话创建命令无效')
    }
    this.requireActorCommandContext(command)
  }

  private requireSetModelCommand(command: SetTutorConversationModelCommand): void {
    if (command.type !== 'set_tutor_conversation_model') {
      throw new LearningCoreError('invalid_command', '会话模型命令无效')
    }
    this.requireConversationCommand(command)
  }

  private requireUpdateContextCommand(command: UpdateTutorConversationContextCommand): void {
    if (command.type !== 'update_tutor_conversation_context'
      || (command.knowledgeBaseRefs !== undefined && (!Array.isArray(command.knowledgeBaseRefs)
        || !command.knowledgeBaseRefs.every(ref => isCanonicalNumericLearningRef(ref, 'knowledge-base'))))
      || (command.title !== undefined && (typeof command.title !== 'string' || command.title.length < 1 || command.title.length > 200))) {
      throw new LearningCoreError('invalid_command', '会话知识库更新命令无效')
    }
    this.requireConversationCommand(command)
  }

  private requireCloseCommand(command: CloseTutorConversationCommand): void {
    if (command.type !== 'close_tutor_conversation') {
      throw new LearningCoreError('invalid_command', '会话关闭命令无效')
    }
    this.requireConversationCommand(command)
  }

  private requireCloseAllCommand(command: CloseAllTutorConversationsCommand): void {
    if (command.type !== 'close_all_tutor_conversations') {
      throw new LearningCoreError('invalid_command', '会话关闭命令无效')
    }
    this.requireActorCommandContext(command)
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

  private requireMessagesQuery(query: TutorConversationMessagesQuery): void {
    if (query.view !== 'tutor_conversation_messages'
      || query.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'student')
      || !isCanonicalNumericLearningRef(query.conversationRef, 'student-v1')
      || !Number.isSafeInteger(query.limit) || query.limit < 1 || query.limit > 100
      || (query.cursor !== undefined && (typeof query.cursor !== 'string' || query.cursor.length < 1 || query.cursor.length > 4096))
      || !this.hasReadContext(query.context)) {
      throw new LearningCoreError('invalid_command', '会话消息读取请求无效')
    }
  }

  private requireModelsQuery(query: TutorConversationModelsQuery): void {
    if (query.view !== 'tutor_conversation_models'
      || query.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(query.actor.actorId, 'student')
      || !this.hasReadContext(query.context)) {
      throw new LearningCoreError('invalid_command', '会话模型读取请求无效')
    }
  }

  private requireConversationCommand(command: Pick<RenameTutorConversationCommand, 'actor' | 'context' | 'conversationRef'>): void {
    if (
      !isCanonicalNumericLearningRef(command.conversationRef, 'student-v1')) {
      throw new LearningCoreError('invalid_command', '会话命令无效')
    }
    this.requireActorCommandContext(command)
  }

  private requireActorCommandContext(command: Pick<RenameTutorConversationCommand, 'actor' | 'context'>): void {
    if (command.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')
      || !this.hasCommandContext(command.context)) throw new LearningCoreError('invalid_command', '会话命令无效')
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
      selectedModel: this.toSelectedModel(row.selectedModel),
      messageCount: row._count.messages,
    }
  }

  private toSelectedModel(model: TutorConversationListRow['selectedModel']) {
    if (model !== null && (!Number.isSafeInteger(model.id) || model.id < 1
      || typeof model.name !== 'string'
      || (model.displayName !== null && typeof model.displayName !== 'string')
      || (model.usageTag !== null && typeof model.usageTag !== 'string'))) {
      throw new LearningCoreError('invalid_state', '会话状态无效')
    }
    return model ? { id: model.id, name: model.name, displayName: model.displayName, usageTag: model.usageTag } : null
  }

  private async isModelAvailable(modelId: number): Promise<boolean> {
    const model = await this.store.aiModel!.findFirst({
      where: { id: modelId, isActive: 1, allowStudentSelect: 1, connectionStatus: 1 },
    })
    return model !== null
  }

  private async firstAvailableModel(): Promise<number | null> {
    const model = await this.store.aiModel!.findFirst({
      where: { isActive: 1, allowStudentSelect: 1, connectionStatus: 1 },
      orderBy: { sortOrder: 'asc' },
      select: { id: true },
    })
    return model?.id ?? null
  }

  private requireKnowledgeBaseAccess(): TutorConversationKnowledgeBaseAccess {
    if (!this.knowledgeBaseAccess) throw new LearningCoreError('dependency_unavailable', '会话知识库服务暂不可用')
    return this.knowledgeBaseAccess
  }

  private normalizeKnowledgeBaseRefs(refs: string[]): Array<`knowledge-base:${number}`> {
    return [...new Set(refs.filter(ref => isCanonicalNumericLearningRef(ref, 'knowledge-base')))]
      .sort((left, right) => Number(left.slice('knowledge-base:'.length)) - Number(right.slice('knowledge-base:'.length))) as Array<`knowledge-base:${number}`>
  }

  private parseKnowledgeBaseRefs(value: string | null): Array<`knowledge-base:${number}`> {
    try {
      const parsed = value ? JSON.parse(value) : []
      return Array.isArray(parsed)
        ? this.normalizeKnowledgeBaseRefs(parsed
          .filter(item => Number.isSafeInteger(item) && (item as number) > 0)
          .map(item => `knowledge-base:${item}`))
        : []
    } catch {
      return []
    }
  }

  private sameKnowledgeBaseRefs(left: Array<`knowledge-base:${number}`>, right: Array<`knowledge-base:${number}`>): boolean {
    return left.length === right.length && left.every((ref, index) => ref === right[index])
  }

  private kbContextSwitchRequiresNewSession(): never {
    throw new LearningCoreError('invalid_state', '切换知识库需要新建对话，旧对话记录将保留', {
      compatibilityCode: 'KB_CONTEXT_SWITCH_REQUIRES_NEW_SESSION',
    })
  }

  private toAvailableModel(row: TutorConversationModelRow): TutorConversationModelsProjection['models'][number] {
    if (!Number.isSafeInteger(row.id) || row.id < 1
      || typeof row.name !== 'string'
      || (row.displayName !== null && typeof row.displayName !== 'string')
      || (row.usageTag !== null && typeof row.usageTag !== 'string')) {
      throw new LearningCoreError('invalid_state', '会话模型状态无效')
    }
    const displayName = row.displayName || row.name
    return {
      modelRef: `model:${row.id}`,
      displayName,
      usageTag: row.usageTag || null,
      label: row.usageTag ? `${displayName} - ${row.usageTag}` : displayName,
    }
  }

  private toMessage(row: TutorConversationMessageRow): TutorConversationMessagesProjection['messages'][number] {
    if (!Number.isSafeInteger(row.id) || row.id < 1
      || typeof row.role !== 'string' || row.role.length < 1 || row.role.length > 10
      || typeof row.content !== 'string'
      || (row.contentType !== null && typeof row.contentType !== 'string')
      || !Number.isSafeInteger(row.sequence) || row.sequence < 1
      || !Number.isFinite(row.createdAt?.getTime())
      || !this.optionalCount(row.inputTokens) || !this.optionalCount(row.outputTokens) || !this.optionalCount(row.latencyMs)) {
      throw new LearningCoreError('invalid_state', '会话消息状态无效')
    }
    const message = {
      messageRef: `student-v1-message:${row.id}`,
      role: row.role,
      content: row.content,
      attachments: row.attachments,
      sources: row.sources,
      contentType: row.contentType,
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
      latencyMs: row.latencyMs,
      sequence: row.sequence,
      createdAt: row.createdAt.toISOString(),
      ...(row.role === 'assistant' && this.readActiveAnswerRef(row.tutorAnswerIdentity)
        ? { answerRef: this.readActiveAnswerRef(row.tutorAnswerIdentity)! }
        : {}),
    }
    return message
  }

  private readActiveAnswerRef(identity: { publicId: string; availability: string; deletedAt: Date | null } | null | undefined): string | null {
    if (!identity || identity.availability !== 'active' || identity.deletedAt !== null
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(identity.publicId)) {
      return null
    }
    return `tutor-answer:${identity.publicId}`
  }

  private optionalCount(value: number | null): boolean {
    return value === null || (Number.isSafeInteger(value) && value >= 0)
  }

  private sealMessageCursor(row: TutorConversationMessageRow, actorRef: string, conversationRef: string): string {
    const secret = this.requireMessageCursorSecret()
    const payload = Buffer.from(JSON.stringify({ v: 1, actorRef, conversationRef, sequence: row.sequence, messageRef: `student-v1-message:${row.id}` })).toString('base64url')
    return `${payload}.${createHmac('sha256', secret).update(payload).digest('base64url')}`
  }

  private openMessageCursor(value: string, actorRef: string, conversationRef: string): { id: number; sequence: number } {
    const secret = this.requireMessageCursorSecret()
    const [payload, signature, extra] = value.split('.')
    const expected = payload ? createHmac('sha256', secret).update(payload).digest('base64url') : ''
    const actual = signature ? Buffer.from(signature) : Buffer.alloc(0)
    const expectedBuffer = Buffer.from(expected)
    if (!payload || !signature || extra !== undefined || actual.length !== expectedBuffer.length || !timingSafeEqual(actual, expectedBuffer)) this.invalidMessageCursor()
    try {
      const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>
      const expectedKeys = ['actorRef', 'conversationRef', 'messageRef', 'sequence', 'v']
      if (!decoded || Object.keys(decoded).sort().join(',') !== expectedKeys.join(',')
        || decoded.v !== 1 || decoded.actorRef !== actorRef || decoded.conversationRef !== conversationRef
        || !isCanonicalNumericLearningRef(decoded.messageRef, 'student-v1-message')
        || !Number.isSafeInteger(decoded.sequence) || (decoded.sequence as number) < 1) this.invalidMessageCursor()
      return {
        id: Number((decoded.messageRef as string).slice('student-v1-message:'.length)),
        sequence: decoded.sequence as number,
      }
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      this.invalidMessageCursor()
    }
  }

  private requireMessageCursorSecret(): string {
    if (typeof this.messageCursorSecret !== 'string' || Buffer.byteLength(this.messageCursorSecret, 'utf8') < 32) {
      throw new LearningCoreError('dependency_unavailable', '会话消息分页游标密钥未配置')
    }
    return this.messageCursorSecret
  }

  private invalidMessageCursor(): never {
    throw new LearningCoreError('invalid_command', '会话消息分页游标无效')
  }
}
