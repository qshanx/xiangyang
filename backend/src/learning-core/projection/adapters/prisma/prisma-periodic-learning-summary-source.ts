import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'
import type { PeriodicLearningSummarySource, PeriodicSummaryAudience, PeriodicSummaryHistoryItem, PeriodicSummaryType } from '../../implementation/periodic-learning-summary-source'

type Store = { periodicLearningSummary: { findMany(args: unknown): Promise<any[]>; findFirst(args: unknown): Promise<any | null> } }

export class PrismaPeriodicLearningSummarySource implements PeriodicLearningSummarySource {
  constructor(private readonly store: Store) {}
  async history(input: { learnerRef: string; audience: PeriodicSummaryAudience; type: PeriodicSummaryType; cursor?: string; limit: number }) {
    const learnerId = this.id(input.learnerRef)
    const cursor = input.cursor ? this.cursor(input.cursor) : undefined
    const rows = await this.store.periodicLearningSummary.findMany({
      where: { learnerId, type: input.type, latestForRanges: { some: {} }, ...(cursor ? { OR: [{ generatedAt: { lt: new Date(cursor.generatedAt) } }, { generatedAt: new Date(cursor.generatedAt), id: { lt: cursor.id } }] } : {}) },
      include: { range: true, snapshots: { where: { audience: input.audience } } },
      orderBy: [{ generatedAt: 'desc' }, { id: 'desc' }], take: input.limit + 1,
    })
    const items = rows.slice(0, input.limit).flatMap(row => this.item(row, input.audience) ? [this.item(row, input.audience)!] : [])
    const last = rows.slice(0, input.limit).at(-1)
    return { items, nextCursor: rows.length > input.limit && last ? this.encodeCursor(last) : null }
  }
  async detail(input: { learnerRef: string; audience: PeriodicSummaryAudience; summaryRef: string }) {
    const row = await this.store.periodicLearningSummary.findFirst({ where: { learnerId: this.id(input.learnerRef), summaryRef: input.summaryRef }, include: { range: true, snapshots: { where: { audience: input.audience } } } })
    return row ? this.item(row, input.audience) : null
  }
  async revisions(input: { learnerRef: string; audience: PeriodicSummaryAudience; summaryRef: string }) {
    const current = await this.store.periodicLearningSummary.findFirst({ where: { learnerId: this.id(input.learnerRef), summaryRef: input.summaryRef }, select: { rangeId: true } })
    if (!current) return null
    const rows = await this.store.periodicLearningSummary.findMany({ where: { learnerId: this.id(input.learnerRef), rangeId: current.rangeId }, include: { range: true, snapshots: { where: { audience: input.audience } } }, orderBy: { revision: 'asc' } })
    return rows.flatMap(row => { const item = this.item(row, input.audience); return item ? [{ summaryRef: item.summaryRef, generatedAt: item.generatedAt, revision: item.revision, type: item.type, status: item.status, localStart: item.localStart, localEnd: item.localEnd, timezone: item.timezone, revised: item.revised, revisionCount: item.revisionCount }] : [] })
  }
  private id(ref: string) { const id = readCanonicalNumericLearningRef(ref, 'student'); if (!id) throw new Error('invalid_periodic_summary_learner'); return id }
  private item(row: any, audience: PeriodicSummaryAudience): PeriodicSummaryHistoryItem | null {
    const snapshot = row.snapshots?.find((item: any) => item.audience === audience)
    if (!snapshot || !validSnapshot(audience, snapshot.status, snapshot.payload)) throw new Error('invalid_periodic_summary_snapshot')
    const revisionCount = row.range?.latestRevision
    if (!Number.isSafeInteger(revisionCount) || revisionCount < row.revision) throw new Error('invalid_periodic_summary_revision')
    return { summaryRef: row.summaryRef, generatedAt: new Date(row.generatedAt).toISOString(), revision: row.revision, type: summaryType(row.type), status: snapshot.status, localStart: row.localStart, localEnd: row.localEnd, timezone: row.timezone, revised: revisionCount > 1, revisionCount, payload: snapshot.payload }
  }
  private encodeCursor(row: any) { return Buffer.from(JSON.stringify({ generatedAt: new Date(row.generatedAt).toISOString(), id: row.id })).toString('base64url') }
  private cursor(value: string) { try { const payload = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')); if (!payload || typeof payload.generatedAt !== 'string' || !Number.isSafeInteger(payload.id) || new Date(payload.generatedAt).toISOString() !== payload.generatedAt) throw new Error('invalid'); return payload } catch { throw new Error('invalid_periodic_summary_cursor') } }
}

function validSnapshot(audience: PeriodicSummaryAudience, status: unknown, payload: unknown): payload is Record<string, unknown> {
  if (!['completed', 'insufficient_data'].includes(status as string) || !payload || typeof payload !== 'object' || Array.isArray(payload)) return false
  const value = payload as Record<string, unknown>
  const allowed = audience === 'student'
    ? ['status', 'activityCount', 'activeDateCount', 'behaviorCounts', 'contentRefs', 'knowledgePointRefs', 'activityByLocalDate']
    : audience === 'guardian'
      ? ['status', 'activityCount', 'activeDateCount', 'behaviorCounts', 'activityByLocalDate']
      : ['status', 'activityCount', 'behaviorCounts', 'contentRefs', 'knowledgePointRefs', 'activityByLocalDate']
  const activityCount = value.activityCount
  if (Object.keys(value).some(key => !allowed.includes(key)) || value.status !== status || !Number.isSafeInteger(activityCount) || (activityCount as number) < 0 || !isCountMap(value.behaviorCounts)) return false
  if (audience !== 'teacher' && (!Number.isSafeInteger(value.activeDateCount) || (value.activeDateCount as number) < 0)) return false
  if (audience !== 'guardian' && (!refs(value.contentRefs) || !refs(value.knowledgePointRefs))) return false
  return isCountMap(value.activityByLocalDate)
}
function summaryType(value: unknown): PeriodicSummaryType {
  if (value === 'stage' || value === 'week' || value === 'month') return value
  throw new Error('invalid_periodic_summary_type')
}
function refs(value: unknown) { return Array.isArray(value) && value.every(item => typeof item === 'string' && item.length > 0) }
function isCountMap(value: unknown) { return !!value && typeof value === 'object' && !Array.isArray(value) && Object.values(value as Record<string, unknown>).every(item => Number.isSafeInteger(item) && (item as number) >= 0) }
