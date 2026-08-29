import { LearningCoreError } from '../../../public/v1'
import { requireCanonicalNumericLearningRef } from '../../../implementation/require-command-learning-ref'

export type ActivityIdentityInput = {
  learnerRef: `student:${number}`
  evidenceRef: string
  kind: string
  occurredAt: string
  localDate: string
}

export type ActivityIdentity = ActivityIdentityInput & { activityRef: string }

type Row = { publicId: string; learnerId: number; evidenceRef: string; kind: string; occurredAt: Date; localDate: string }
type Store = {
  $transaction<T>(work: (tx: Store) => Promise<T>): Promise<T>
  learnerActivityIdentity: {
    upsert(args: unknown): Promise<Row>
    findUnique(args: unknown): Promise<Row | null>
  }
  learnerActivityIndexState: { findUnique(args: unknown): Promise<{ indexedSourceVersion: string | null; backfillSourceVersion: string | null; backfillCursor: string | null; backfillStatus: string } | null>; upsert(args: unknown): Promise<unknown> }
  learnerActivityInbox: { create(args: unknown): Promise<unknown>; findMany(args: unknown): Promise<Array<{ id: number; eventId: string; evidenceRef: string; occurredAt: Date }>>; updateMany(args: unknown): Promise<{ count: number }> }
}

/** Projection-private identity/index receipt store. It never stores evidence payload or answers. */
export class PrismaLearnerActivityIdentityStore {
  constructor(private readonly store: Store) {}

  async enqueue(input: { eventId: string; learnerRef: `student:${number}`; evidenceRef: string; occurredAt: string }): Promise<void> {
    try {
      await this.store.learnerActivityInbox.create({ data: { eventId: input.eventId, learnerId: this.learnerId(input.learnerRef), evidenceRef: input.evidenceRef, occurredAt: new Date(input.occurredAt) } })
    } catch (error) {
      if ((error as { code?: unknown })?.code !== 'P2002') throw new LearningCoreError('dependency_unavailable', '学习足迹索引意图暂时无法保存')
    }
  }

  async state(learnerRef: `student:${number}`) {
    const row = await this.store.learnerActivityIndexState.findUnique({ where: { learnerId: this.learnerId(learnerRef) } })
    return row ? { indexedSourceVersion: row.indexedSourceVersion || undefined, backfillSourceVersion: row.backfillSourceVersion || undefined, backfillCursor: row.backfillCursor || undefined, backfillStatus: row.backfillStatus } : { backfillStatus: 'pending' }
  }

  async pending(learnerRef: `student:${number}`, take = 50) {
    return this.store.learnerActivityInbox.findMany({ where: { learnerId: this.learnerId(learnerRef), status: 'pending' }, orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }], take })
  }

  async commitBackfill(input: { learnerRef: `student:${number}`; sourceVersion: string; items: ActivityIdentityInput[]; nextCursor?: string }) {
    const learnerId = this.learnerId(input.learnerRef)
    await this.store.$transaction(async tx => {
      await this.ensureIn(tx, input.items)
      const completed = !input.nextCursor
      await tx.learnerActivityIndexState.upsert({ where: { learnerId }, create: { learnerId, indexedSourceVersion: completed ? input.sourceVersion : null, backfillSourceVersion: completed ? null : input.sourceVersion, backfillCursor: completed ? null : input.nextCursor, backfillStatus: completed ? 'current' : 'backfilling' }, update: { ...(completed ? { indexedSourceVersion: input.sourceVersion, backfillSourceVersion: null, backfillCursor: null, backfillStatus: 'current' } : { backfillSourceVersion: input.sourceVersion, backfillCursor: input.nextCursor, backfillStatus: 'backfilling' }) } })
    })
  }

  /** Acking an event never changes a pinned backfill cursor or status. */
  async ackInbox(input: { learnerRef: `student:${number}`; sourceVersion: string; items: ActivityIdentityInput[]; inboxIds: number[] }) {
    const learnerId = this.learnerId(input.learnerRef)
    await this.store.$transaction(async tx => {
      await this.ensureIn(tx, input.items)
      if (input.inboxIds.length) await tx.learnerActivityInbox.updateMany({ where: { id: { in: input.inboxIds }, learnerId, status: 'pending' }, data: { status: 'processed', processedAt: new Date() } })
      const state = await tx.learnerActivityIndexState.findUnique({ where: { learnerId } })
      if (!state) {
        await tx.learnerActivityIndexState.upsert({ where: { learnerId }, create: { learnerId, backfillStatus: 'pending' }, update: {} })
      } else if (state.backfillStatus === 'current') {
        await tx.learnerActivityIndexState.upsert({ where: { learnerId }, create: { learnerId, indexedSourceVersion: input.sourceVersion, backfillStatus: 'current' }, update: { indexedSourceVersion: input.sourceVersion } })
      }
    })
  }

  async localDates(learnerRef: `student:${number}`): Promise<string[]> {
    const rows = await (this.store.learnerActivityIdentity as any).findMany({ where: { learnerId: this.learnerId(learnerRef) }, distinct: ['localDate'], select: { localDate: true }, orderBy: { localDate: 'desc' } })
    return rows.map((row: { localDate: string }) => row.localDate)
  }

  async find(input: { learnerRef: `student:${number}`; activityRef: string }): Promise<ActivityIdentity | undefined> {
    if (!/^learning-activity:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.activityRef)) return undefined
    const row = await this.store.learnerActivityIdentity.findUnique({ where: { publicId: input.activityRef.slice('learning-activity:'.length) } })
    if (!row || row.learnerId !== this.learnerId(input.learnerRef)) return undefined
    return this.decode(row)
  }

  async findByEvidenceRef(input: { learnerRef: `student:${number}`; evidenceRef: string }): Promise<ActivityIdentity | undefined> {
    const row = await this.store.learnerActivityIdentity.findUnique({ where: { evidenceRef: input.evidenceRef } })
    if (!row || row.learnerId !== this.learnerId(input.learnerRef)) return undefined
    return this.decode(row)
  }

  private decode(row: Row): ActivityIdentity {
    return { learnerRef: `student:${row.learnerId}`, activityRef: `learning-activity:${row.publicId}`, evidenceRef: row.evidenceRef, kind: row.kind, occurredAt: row.occurredAt.toISOString(), localDate: row.localDate }
  }
  private async ensureIn(store: Store, items: ActivityIdentityInput[]) {
    const output = new Map<string, ActivityIdentity>()
    for (const item of items) {
      const row = await store.learnerActivityIdentity.upsert({ where: { evidenceRef: item.evidenceRef }, create: { learnerId: this.learnerId(item.learnerRef), evidenceRef: item.evidenceRef, kind: item.kind, occurredAt: new Date(item.occurredAt), localDate: item.localDate }, update: {} })
      if (row.learnerId !== this.learnerId(item.learnerRef) || row.kind !== item.kind || row.localDate !== item.localDate || row.occurredAt.toISOString() !== item.occurredAt) throw new LearningCoreError('dependency_unavailable', '学习足迹身份与事实不一致')
      output.set(item.evidenceRef, this.decode(row))
    }
    return output
  }
  private learnerId(ref: string) { return requireCanonicalNumericLearningRef(ref, 'student') }
}
