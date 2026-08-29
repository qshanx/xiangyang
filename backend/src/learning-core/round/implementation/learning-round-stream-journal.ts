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

type JournalStore = {
  learningRoundStreamJournal: {
    findMany(args: unknown): Promise<Array<{ eventId: number; roundVersion: number; correlationId: string; eventType: string; safeText: string | null }>>
    aggregate(args: unknown): Promise<{ _max: { eventId: number | null } }>
    create(args: unknown): Promise<unknown>
  }
  learningRoundStreamAttempt: {
    findFirst(args: unknown): Promise<{ idempotencyKey: string; requestFingerprint: string; roundVersion: number; correlationId: string; state: string } | null>
    create(args: unknown): Promise<unknown>
    updateMany(args: unknown): Promise<{ count: number }>
  }
}

export type LearningRoundStreamClaim = 'new' | 'replay' | 'busy' | 'missing'

/** Private persistence seam; authorization remains with LearningRound before it is called. */
export class PrismaLearningRoundStreamJournal {
  constructor(private readonly store: JournalStore) {}

  async replay(input: { roundRef: string; idempotencyKey: string; afterEventId?: number }): Promise<LearningRoundStreamJournalEvent[]> {
    if (input.afterEventId !== undefined && (!Number.isSafeInteger(input.afterEventId) || input.afterEventId < 0)) {
      throw new LearningCoreError('invalid_command', '无效的流式续播游标')
    }
    const roundId = this.roundId(input.roundRef)
    const rows = await this.store.learningRoundStreamJournal.findMany({
      where: { roundId, idempotencyKey: input.idempotencyKey, ...(input.afterEventId === undefined ? {} : { eventId: { gt: input.afterEventId } }) },
      orderBy: { eventId: 'asc' }, take: 200,
      select: { eventId: true, roundVersion: true, correlationId: true, eventType: true, safeText: true },
    })
    return rows.map(row => this.event(input.roundRef, input.idempotencyKey, row))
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
  async claim(input: { roundRef: string; idempotencyKey: string; requestFingerprint: string; roundVersion: number; correlationId: string; replayOnly?: boolean }): Promise<LearningRoundStreamClaim> {
    const roundId = this.roundId(input.roundRef)
    this.validateAttempt(input)
    const existing = await this.store.learningRoundStreamAttempt.findFirst({
      where: { roundId, idempotencyKey: input.idempotencyKey },
      select: { idempotencyKey: true, requestFingerprint: true, roundVersion: true, correlationId: true, state: true },
    })
    if (existing) return this.existingClaim(input, existing)
    if (input.replayOnly) return 'missing'
    try {
      await this.store.learningRoundStreamAttempt.create({ data: {
        roundId, idempotencyKey: input.idempotencyKey, roundVersion: input.roundVersion,
        correlationId: input.correlationId, requestFingerprint: input.requestFingerprint, state: 'claimed',
      } })
      return 'new'
    } catch {
      const raced = await this.store.learningRoundStreamAttempt.findFirst({
        where: { roundId, idempotencyKey: input.idempotencyKey },
        select: { idempotencyKey: true, requestFingerprint: true, roundVersion: true, correlationId: true, state: true },
      })
      if (raced) return this.existingClaim(input, raced)
      // A different idempotency key owns the live model invocation.
      return 'busy'
    }
  }

  async settle(input: { roundRef: string; idempotencyKey: string; state: 'completed' | 'failed' }): Promise<void> {
    const result = await this.store.learningRoundStreamAttempt.updateMany({
      where: { roundId: this.roundId(input.roundRef), idempotencyKey: input.idempotencyKey, state: 'claimed' },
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
    await this.store.learningRoundStreamJournal.create({ data: {
      roundId: this.roundId(input.roundRef), idempotencyKey: input.idempotencyKey, eventId: input.eventId, roundVersion: input.roundVersion,
      correlationId: input.correlationId, eventType: input.type, safeText: input.text ?? null,
    } })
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

  private existingClaim(input: { idempotencyKey: string; requestFingerprint: string; roundVersion: number; correlationId: string }, existing: { idempotencyKey: string; requestFingerprint: string; roundVersion: number; correlationId: string; state: string }): LearningRoundStreamClaim {
    if (existing.roundVersion !== input.roundVersion || existing.requestFingerprint !== input.requestFingerprint) {
      throw new LearningCoreError('idempotency_conflict', '幂等键已用于不同的流式学习请求')
    }
    if (existing.state === 'claimed') return 'busy'
    if (existing.state === 'completed' || existing.state === 'failed') return 'replay'
    throw new LearningCoreError('dependency_unavailable', '流式请求收据不可用')
  }

  private validateAttempt(input: { idempotencyKey: string; requestFingerprint: string; roundVersion: number; correlationId: string }): void {
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(input.idempotencyKey)
      || !Number.isSafeInteger(input.roundVersion) || input.roundVersion < 1
      || !/^[a-f0-9]{64}$/.test(input.requestFingerprint)
      || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(input.correlationId)) {
      throw new LearningCoreError('invalid_command', '无效的流式请求标识')
    }
  }

  private roundId(roundRef: string): number {
    if (!isCanonicalNumericLearningRef(roundRef, 'learning-round')) throw new LearningCoreError('invalid_command', '无效的学习轮次引用')
    return Number(roundRef.slice('learning-round:'.length))
  }
}
