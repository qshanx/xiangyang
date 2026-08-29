import { LearningCoreError } from '../../public/v1'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'

export type LearningRoundStreamJournalEvent = {
  eventId: number
  roundRef: string
  idempotencyKey: string
  roundVersion: number
  correlationId: string
  type: 'text_delta' | 'completed' | 'failed'
  text?: string
}

type JournalTransaction = {
  learningRoundStreamJournal: {
    findMany(args: unknown): Promise<Array<{ eventId: number; roundVersion: number; correlationId: string; eventType: string; safeText: string | null }>>
    aggregate(args: unknown): Promise<{ _max: { eventId: number | null } }>
    create(args: unknown): Promise<unknown>
  }
  learningRoundStreamAttempt: {
    findFirst(args: unknown): Promise<{ id: number; conversationRef: string; idempotencyKey: string; requestFingerprint: string; roundVersion: number; correlationId: string; state: string; replayStatus: string } | null>
    create(args: unknown): Promise<{ id: number }>
    updateMany(args: unknown): Promise<{ count: number }>
  }
  chatSession: {
    findFirst(args: unknown): Promise<{ id: number } | null>
    updateMany(args: unknown): Promise<{ count: number }>
  }
}
type JournalStore = JournalTransaction & {
  $transaction<T>(run: (transaction: JournalTransaction) => Promise<T>): Promise<T>
}

export type LearningRoundStreamClaim = 'new' | 'replay' | 'busy' | 'missing'

/** Private persistence seam; authorization remains with LearningRound before it is called. */
export class PrismaLearningRoundStreamJournal {
  constructor(private readonly store: JournalStore) {}

  async replay(input: { roundRef: string; idempotencyKey: string; afterEventId?: number }): Promise<LearningRoundStreamJournalEvent[]> {
    if (input.afterEventId !== undefined && (!Number.isSafeInteger(input.afterEventId) || input.afterEventId < 0)) {
      throw new LearningCoreError('invalid_command', '无效的流式续播游标')
    }
    return this.store.$transaction(async transaction => {
      const roundId = this.roundId(input.roundRef)
      const attempt = await this.lockAttempt(transaction, { roundId, idempotencyKey: input.idempotencyKey, replayStatus: 'replayable' })
      const rows = await transaction.learningRoundStreamJournal.findMany({
        where: { roundId, attemptId: attempt.id, idempotencyKey: input.idempotencyKey, ...(input.afterEventId === undefined ? {} : { eventId: { gt: input.afterEventId } }) },
        orderBy: { eventId: 'asc' }, take: 200,
        select: { eventId: true, roundVersion: true, correlationId: true, eventType: true, safeText: true },
      })
      return rows.map(row => this.event(input.roundRef, input.idempotencyKey, row))
    })
  }

  async latestEventId(input: { roundRef: string }): Promise<number> {
    const result = await this.store.learningRoundStreamJournal.aggregate({
      where: { roundId: this.roundId(input.roundRef) }, _max: { eventId: true },
    })
    return result._max.eventId ?? 0
  }

  /**
   * Receipt-first admission. The partial unique index on `claimed` is the
   * cross-process fence: only its winner may invoke the model.
   */
  async claim(input: { roundRef: string; conversationRef: string; actorRef: string; idempotencyKey: string; requestFingerprint: string; roundVersion: number; correlationId: string; replayOnly?: boolean }): Promise<LearningRoundStreamClaim> {
    const roundId = this.roundId(input.roundRef)
    this.validateAttempt(input)
    try {
      return await this.store.$transaction(async transaction => {
        const existing = await transaction.learningRoundStreamAttempt.findFirst({
          where: { roundId, idempotencyKey: input.idempotencyKey },
          select: { id: true, conversationRef: true, idempotencyKey: true, requestFingerprint: true, roundVersion: true, correlationId: true, state: true, replayStatus: true },
        })
        if (existing) return this.existingClaim(input, existing)
        if (input.replayOnly) return 'missing'
        const chatSessionId = await this.chatSessionId(transaction, input)
        await transaction.learningRoundStreamAttempt.create({ data: {
          roundId, idempotencyKey: input.idempotencyKey, roundVersion: input.roundVersion,
          conversationRef: input.conversationRef, chatSessionId, replayStatus: 'replayable',
          correlationId: input.correlationId, requestFingerprint: input.requestFingerprint, state: 'claimed',
        } })
        return 'new'
      })
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      const raced = await this.store.learningRoundStreamAttempt.findFirst({
        where: { roundId, idempotencyKey: input.idempotencyKey },
        select: { id: true, conversationRef: true, idempotencyKey: true, requestFingerprint: true, roundVersion: true, correlationId: true, state: true, replayStatus: true },
      })
      if (raced) return this.existingClaim(input, raced)
      // A different idempotency key owns the live model invocation.
      return 'busy'
    }
  }

  async settle(input: { roundRef: string; idempotencyKey: string; state: 'completed' | 'failed' }): Promise<void> {
    const result = await this.store.learningRoundStreamAttempt.updateMany({
      where: { roundId: this.roundId(input.roundRef), idempotencyKey: input.idempotencyKey, state: 'claimed', replayStatus: 'replayable' },
      data: { state: input.state },
    })
    if (result.count !== 1) throw new LearningCoreError('invalid_state', '流式请求已不再由当前执行者持有')
  }

  async append(input: Omit<LearningRoundStreamJournalEvent, 'eventId'> & { eventId: number }): Promise<void> {
    if (!Number.isSafeInteger(input.eventId) || input.eventId < 1 || !Number.isSafeInteger(input.roundVersion) || input.roundVersion < 1
      || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(input.idempotencyKey)
      || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(input.correlationId)
      || (input.text !== undefined && input.text.length > 12000)) {
      throw new LearningCoreError('invalid_command', '学习轮次流事件无效')
    }
    await this.store.$transaction(async transaction => {
      const roundId = this.roundId(input.roundRef)
      const attempt = await this.lockAttempt(transaction, { roundId, idempotencyKey: input.idempotencyKey, state: 'claimed', replayStatus: 'replayable' })
      await transaction.learningRoundStreamJournal.create({
        data: {
          roundId, attemptId: attempt.id, idempotencyKey: input.idempotencyKey, eventId: input.eventId, roundVersion: input.roundVersion,
          correlationId: input.correlationId, eventType: input.type, safeText: input.text ?? null,
        },
      })
    })
  }

  private event(roundRef: string, idempotencyKey: string, row: { eventId: number; roundVersion: number; correlationId: string; eventType: string; safeText: string | null }): LearningRoundStreamJournalEvent {
    if (!Number.isSafeInteger(row.eventId) || row.eventId < 1 || !Number.isSafeInteger(row.roundVersion) || row.roundVersion < 1
      || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(row.correlationId)
      || !['text_delta', 'completed', 'failed'].includes(row.eventType)) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次流事件无效')
    }
    return { eventId: row.eventId, roundRef, idempotencyKey, roundVersion: row.roundVersion, correlationId: row.correlationId,
      type: row.eventType as LearningRoundStreamJournalEvent['type'], ...(row.safeText ? { text: row.safeText } : {}) }
  }

  private existingClaim(input: { conversationRef: string; idempotencyKey: string; requestFingerprint: string; roundVersion: number; correlationId: string }, existing: { conversationRef: string; idempotencyKey: string; requestFingerprint: string; roundVersion: number; correlationId: string; state: string; replayStatus: string }): LearningRoundStreamClaim {
    if (existing.replayStatus !== 'replayable') throw new LearningCoreError('invalid_state', '学习轮次流已失效')
    if (existing.conversationRef !== input.conversationRef || existing.roundVersion !== input.roundVersion || existing.requestFingerprint !== input.requestFingerprint) {
      throw new LearningCoreError('idempotency_conflict', '幂等键已用于不同的流式学习请求')
    }
    if (existing.state === 'claimed') return 'busy'
    if (existing.state === 'completed' || existing.state === 'failed') return 'replay'
    throw new LearningCoreError('dependency_unavailable', '流式请求收据不可用')
  }

  private validateAttempt(input: { conversationRef: string; actorRef: string; idempotencyKey: string; requestFingerprint: string; roundVersion: number; correlationId: string }): void {
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(input.idempotencyKey)
      || !Number.isSafeInteger(input.roundVersion) || input.roundVersion < 1
      || !/^[a-f0-9]{64}$/.test(input.requestFingerprint)
      || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(input.correlationId)) {
      throw new LearningCoreError('invalid_command', '无效的流式请求标识')
    }
  }

  private async chatSessionId(transaction: JournalTransaction, input: { conversationRef: string; actorRef: string }): Promise<number> {
    const match = /^student-v1:([1-9][0-9]*)$/.exec(input.conversationRef)
    const actor = /^student:([1-9][0-9]*)$/.exec(input.actorRef)
    if (!match || !actor) throw new LearningCoreError('invalid_command', '学习轮次流只能绑定学生 V1 会话')
    const chatSessionId = Number(match[1])
    const lock = await transaction.chatSession.updateMany({ where: { id: chatSessionId, userId: Number(actor[1]), status: 1 }, data: { updatedAt: new Date() } })
    if (lock.count !== 1) throw new LearningCoreError('invalid_state', '学习会话已不可用')
    return chatSessionId
  }

  private async lockAttempt(transaction: JournalTransaction, where: Record<string, unknown>) {
    const lock = await transaction.learningRoundStreamAttempt.updateMany({ where, data: { updatedAt: new Date() } })
    if (lock.count !== 1) throw new LearningCoreError('invalid_state', '学习轮次流已失效')
    const attempt = await transaction.learningRoundStreamAttempt.findFirst({
      where,
      select: { id: true, conversationRef: true, idempotencyKey: true, requestFingerprint: true, roundVersion: true, correlationId: true, state: true, replayStatus: true },
    })
    if (!attempt) throw new LearningCoreError('invalid_state', '学习轮次流已失效')
    return attempt
  }

  private roundId(roundRef: string): number {
    if (!isCanonicalNumericLearningRef(roundRef, 'learning-round')) throw new LearningCoreError('invalid_command', '无效的学习轮次引用')
    return Number(roundRef.slice('learning-round:'.length))
  }
}
