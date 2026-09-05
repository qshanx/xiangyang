import type { LearningCoreEvent, LearningEventReplayQuery, LearningEventReplayResult, TeacherTaskFollowUpLifecycleEvent } from '../../public/v1'
import type {
  LearningEventOutbox,
  PendingLearningEvent,
} from '../../implementation/learning-event-outbox'
import { learningEventOutboxData } from '../../implementation/learning-event-outbox'

type StoredOutboxEvent = {
  eventId: string
  eventType: LearningCoreEvent['eventType']
  aggregateRef: string
  stateVersion: number
  correlationId: string
  causationId?: string | null
  occurredAt: Date | string
  payload: LearningCoreEvent['payload']
  attempts: number
  id?: number
}

type OutboxStore = {
  learningEventOutbox: {
    createMany(args: unknown): Promise<{ count: number }>
    findMany(args: unknown): Promise<StoredOutboxEvent[]>
    updateMany(args: unknown): Promise<{ count: number }>
  }
}

export class PrismaLearningEventOutbox implements LearningEventOutbox {
  constructor(private readonly store: OutboxStore) {}

  async append(event: LearningCoreEvent): Promise<void> {
    await this.store.learningEventOutbox.createMany({
      data: [learningEventOutboxData(event)],
      skipDuplicates: true,
    })
  }

  async readPending(now: Date, limit: number): Promise<PendingLearningEvent[]> {
    const rows = await this.store.learningEventOutbox.findMany({
      where: { status: 'pending', availableAt: { lte: now } },
      orderBy: [{ availableAt: 'asc' }, { occurredAt: 'asc' }, { id: 'asc' }],
      take: limit,
    })
    const pending: PendingLearningEvent[] = []
    for (const row of rows) {
      try {
        pending.push({ event: this.toEvent(row), attempts: row.attempts })
      } catch (error) {
        await this.park(row.eventId, error instanceof UnknownLearningEventError ? error.code : 'invalid_event_payload', now)
      }
    }
    return pending
  }

  async markPublished(eventId: string, publishedAt: Date): Promise<void> {
    await this.store.learningEventOutbox.updateMany({
      where: { eventId, status: 'pending' },
      data: {
        status: 'published',
        attempts: { increment: 1 },
        publishedAt,
        lastError: null,
      },
    })
  }

  async markFailed(eventId: string, error: string, availableAt: Date): Promise<void> {
    await this.store.learningEventOutbox.updateMany({
      where: { eventId, status: 'pending' },
      data: {
        attempts: { increment: 1 },
        availableAt,
        lastError: error.slice(0, 1000),
      },
    })
  }

  async unpark(eventId: string, availableAt: Date): Promise<void> {
    await this.store.learningEventOutbox.updateMany({
      where: { eventId, status: 'parked' },
      data: { status: 'pending', availableAt, parkedAt: null, parkReason: null, lastError: null },
    })
  }

  async parkNoSubscriber(eventId: string, parkedAt: Date): Promise<void> {
    await this.store.learningEventOutbox.updateMany({
      where: { eventId, status: 'pending' },
      data: { status: 'parked', parkedAt, parkReason: 'no_subscriber', lastError: null },
    })
  }

  async restoreNoSubscriberEvents(eventType: LearningCoreEvent['eventType'], availableAt: Date): Promise<void> {
    await this.store.learningEventOutbox.updateMany({
      where: { eventType, status: 'parked', parkReason: 'no_subscriber' },
      data: { status: 'pending', availableAt, parkedAt: null, parkReason: null, lastError: null },
    })
  }

  async replay(query: LearningEventReplayQuery): Promise<LearningEventReplayResult> {
    const input = this.replayQuery(query)
    const rows = await this.store.learningEventOutbox.findMany({
      where: {
        eventType: input.eventType,
        aggregateRef: input.aggregateRef,
        ...(input.afterStateVersion > 0 ? { stateVersion: { gt: input.afterStateVersion } } : {}),
        ...(input.throughStateVersion ? { stateVersion: { lte: input.throughStateVersion } } : {}),
      },
      orderBy: [{ stateVersion: 'asc' }, { id: 'asc' }],
      take: input.limit + 1,
    })
    const items: TeacherTaskFollowUpLifecycleEvent[] = []
    let expected = input.afterStateVersion + 1
    let completeThroughStateVersion = input.afterStateVersion
    let gap: LearningEventReplayResult['gap']
    for (const row of rows) {
      let event: LearningCoreEvent
      try {
        event = this.toEvent(row)
      } catch (error) {
        await this.park(row.eventId, error instanceof UnknownLearningEventError ? error.code : 'invalid_event_payload', new Date())
        continue
      }
      if (event.eventType !== 'teacher-task-follow-up.lifecycle.v1') continue
      if (event.stateVersion < expected) continue
      if (event.stateVersion > expected) {
        gap = { expectedStateVersion: expected, observedStateVersion: event.stateVersion }
        break
      }
      items.push(event)
      completeThroughStateVersion = event.stateVersion
      expected++
      if (items.length === input.limit) break
    }
    const hasMore = !gap && rows.length > items.length
    const last = items[items.length - 1]
    return { items, nextCursor: hasMore && last ? cursor(last) : null, completeThroughStateVersion, ...(gap ? { gap } : {}) }
  }

  private async park(eventId: string, reason: string, now: Date) {
    await this.store.learningEventOutbox.updateMany({
      where: { eventId, status: 'pending' },
      data: { status: 'parked', parkedAt: now, parkReason: reason.slice(0, 200), lastError: null },
    })
  }

  private toEvent(row: StoredOutboxEvent): LearningCoreEvent {
    const event = {
      eventId: row.eventId,
      eventType: row.eventType,
      aggregateRef: row.aggregateRef,
      stateVersion: row.stateVersion,
      correlationId: row.correlationId,
      ...(row.causationId ? { causationId: row.causationId } : {}),
      occurredAt: new Date(row.occurredAt).toISOString(),
      payload: row.payload,
    }
    if (event.eventType === 'teacher-task-follow-up.lifecycle.v1') {
      const payload = event.payload as any
      if (!payload || payload.schemaVersion !== 1) throw new UnknownLearningEventError('unknown_lifecycle_schema_version')
      if (!isRef(payload.teacherTaskTargetRef, 'teacher-task-target') || !isRef(payload.knowledgePointRef, 'knowledge-point')
        || !isRef(payload.cycleRef, 'teacher-task-follow-up-cycle') || !isRef(payload.attemptRef, 'teacher-task-attempt')
        || !Number.isSafeInteger(payload.attemptNumber) || payload.attemptNumber < 1) throw new UnknownLearningEventError('invalid_lifecycle_payload')
    } else if (event.eventType === 'teaching-review-input.changed.v1') {
      const payload = event.payload as any
      if (!payload || payload.schemaVersion !== 1 || payload.eventRef !== event.eventId
        || !isRef(payload.classRef, 'class') || payload.changeKind !== 'task_completed'
        || !utc(payload.changedAt) || !Array.isArray(payload.affectedAt) || payload.affectedAt.length !== 1
        || payload.affectedAt[0] !== payload.changedAt || !utc(payload.affectedAt[0])) {
        throw new UnknownLearningEventError('invalid_teaching_review_input_changed_payload')
      }
    } else if (event.eventType === 'periodic-learning-summary.generated.v1') {
      const payload = event.payload as any
      if (!payload || payload.schemaVersion !== 1 || !isRef(payload.summaryRef, 'periodic-learning-summary')
        || !isRef(payload.learnerRef, 'student') || !['stage', 'week', 'month'].includes(payload.type)
        || typeof payload.timezone !== 'string' || !payload.timezone
        || typeof payload.sourceVersion !== 'string' || !payload.sourceVersion
        || !Number.isSafeInteger(payload.revision) || payload.revision < 1
        || !['completed', 'insufficient_data'].includes(payload.status)
        || Number.isNaN(Date.parse(payload.periodStart)) || Number.isNaN(Date.parse(payload.periodEnd))) {
        throw new UnknownLearningEventError('invalid_periodic_learning_summary_payload')
      }
    } else if (event.eventType === 'class-teaching-review.generated.v1') {
      const payload = event.payload as any
      if (!payload || payload.schemaVersion !== 1 || !isRef(payload.reviewRef, 'class-teaching-review')
        || !isRef(payload.classRef, 'class') || !['week', 'month'].includes(payload.type)
        || !/^\d{4}-\d{2}-\d{2}$/.test(payload.localStart) || !/^\d{4}-\d{2}-\d{2}$/.test(payload.localEnd)
        || payload.localStart > payload.localEnd || typeof payload.timezone !== 'string' || !payload.timezone
        || !Number.isSafeInteger(payload.revision) || payload.revision < 1
        || (payload.changeKind !== 'generated' && payload.changeKind !== 'revised')
        || (payload.changeKind === 'generated' && payload.revision !== 1)
        || (payload.changeKind === 'revised' && payload.revision < 2)
        || !Array.isArray(payload.recipientTeacherRefs) || payload.recipientTeacherRefs.length === 0
        || new Set(payload.recipientTeacherRefs).size !== payload.recipientTeacherRefs.length
        || payload.recipientTeacherRefs.some((ref: unknown) => !isRef(ref, 'teacher'))) {
        throw new UnknownLearningEventError('invalid_class_teaching_review_payload')
      }
    } else if (event.eventType !== 'learning-evidence.recorded.v1' && event.eventType !== 'teacher-task-target.completed.v1') {
      throw new UnknownLearningEventError('unknown_event_type')
    }
    return event as LearningCoreEvent
  }

  private replayQuery(query: LearningEventReplayQuery) {
    if (!query || query.eventType !== 'teacher-task-follow-up.lifecycle.v1' || !isRef(query.aggregateRef, 'teacher-task-follow-up-cycle')
      || !Number.isSafeInteger(query.limit) || query.limit < 1 || query.limit > 100
      || (query.throughStateVersion !== undefined && (!Number.isSafeInteger(query.throughStateVersion) || query.throughStateVersion < 1))) {
      throw new UnknownLearningEventError('invalid_replay_query')
    }
    const after = query.afterCursor ? openCursor(query.afterCursor, query.aggregateRef) : 0
    return { ...query, afterStateVersion: after }
  }
}

class UnknownLearningEventError extends Error {
  constructor(readonly code: string) { super(code) }
}
function isRef(value: unknown, prefix: string) { return typeof value === 'string' && new RegExp(`^${prefix}:[A-Za-z0-9-][A-Za-z0-9:_-]{0,158}$`).test(value) }
function utc(value: unknown) { return typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value }
function cursor(event: TeacherTaskFollowUpLifecycleEvent) { return Buffer.from(JSON.stringify({ v: 1, aggregateRef: event.aggregateRef, stateVersion: event.stateVersion })).toString('base64url') }
function openCursor(value: string, aggregateRef: string) {
  try {
    const payload = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'))
    if (payload?.v !== 1 || payload.aggregateRef !== aggregateRef || !Number.isSafeInteger(payload.stateVersion) || payload.stateVersion < 1) throw new Error('invalid')
    return payload.stateVersion
  } catch { throw new UnknownLearningEventError('invalid_replay_cursor') }
}
