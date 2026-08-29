import { LearningCoreError } from '../public/v1/errors'
import type {
  RenameTutorConversationCommand,
  TutorConversationRenameOutcome,
} from '../public/v1/learning-unit.interface'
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

type TutorConversationStore = {
  chatSession: {
    findFirst(args: unknown): Promise<TutorConversationRow | null>
    update(args: unknown): Promise<TutorConversationRow>
  }
}

/** Private LearningUnit participant for the V1 conversation aggregate. */
export class TutorConversationHandler {
  constructor(private readonly store: TutorConversationStore) {}

  async rename(command: RenameTutorConversationCommand): Promise<TutorConversationRenameOutcome> {
    this.requireCommand(command)
    const learnerId = Number(command.actor.actorId.slice('student:'.length))
    const conversationId = Number(command.conversationRef.slice('student-v1:'.length))
    const existing = await this.store.chatSession.findFirst({ where: { id: conversationId, userId: learnerId } })
    if (!existing) throw new LearningCoreError('not_found', '对话不存在')
    const updated = await this.store.chatSession.update({ where: { id: conversationId }, data: { title: command.title } })
    return this.toOutcome(updated)
  }

  private requireCommand(command: RenameTutorConversationCommand): void {
    if (command.type !== 'rename_tutor_conversation'
      || command.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')
      || !isCanonicalNumericLearningRef(command.conversationRef, 'student-v1')
      || typeof command.title !== 'string' || command.title.length < 1 || command.title.length > 200
      || !this.hasCommandContext(command.context)) {
      throw new LearningCoreError('invalid_command', '会话重命名命令无效')
    }
  }

  private hasCommandContext(context: RenameTutorConversationCommand['context']): boolean {
    return typeof context?.requestId === 'string' && context.requestId.trim().length > 0
      && typeof context.idempotencyKey === 'string' && context.idempotencyKey.trim().length > 0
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
}
