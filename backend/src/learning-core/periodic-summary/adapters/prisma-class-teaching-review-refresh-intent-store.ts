import type { ClaimedClassTeachingReviewRefreshIntent, ClassTeachingReviewRefreshIntent, ClassTeachingReviewRefreshIntentStore } from '../implementation/class-teaching-review-refresh-intent'

/** Sole persistence adapter for the private class-review late-input refresh state. */
export class PrismaClassTeachingReviewRefreshIntentStore implements ClassTeachingReviewRefreshIntentStore {
  constructor(private readonly prisma: any) {}

  async request(rangeId: number): Promise<ClassTeachingReviewRefreshIntent> {
    if (!Number.isSafeInteger(rangeId) || rangeId < 1) throw new Error('class_teaching_review_refresh_range_invalid')
    const row = await this.prisma.classTeachingReviewRefreshIntent.upsert({
      where: { rangeId },
      create: { rangeId, requestedGeneration: 1, appliedGeneration: 0, status: 'pending' },
      update: { requestedGeneration: { increment: 1 } },
    })
    return intent(row)
  }

  async claim(input: { now: string; leaseUntil: string }): Promise<ClaimedClassTeachingReviewRefreshIntent | null> {
    const now = date(input.now)
    const leaseUntil = date(input.leaseUntil)
    if (leaseUntil <= now) throw new Error('class_teaching_review_refresh_claim_invalid')
    return this.prisma.$transaction(async (tx: any) => {
      const rows = await tx.$queryRaw`
        SELECT id
        FROM class_teaching_review_refresh_intents
        WHERE requested_generation > applied_generation
          AND status IN ('pending', 'processing')
          AND (lease_until IS NULL OR lease_until <= ${now})
        ORDER BY range_id ASC, id ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      ` as Array<{ id: number }>
      const candidate = rows[0]
      if (!candidate || !Number.isSafeInteger(candidate.id) || candidate.id < 1) return null
      const row = await tx.classTeachingReviewRefreshIntent.findUnique({ where: { id: candidate.id } })
      const current = intent(row)
      if (current.requestedGeneration <= current.appliedGeneration || (current.leaseUntil && current.leaseUntil > input.now)) {
        throw new Error('class_teaching_review_refresh_claim_candidate_invalid')
      }
      const claimed = await tx.classTeachingReviewRefreshIntent.updateMany({
        where: {
          id: candidate.id, attempts: current.attempts,
          OR: [
            { status: 'pending', OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }] },
            { status: 'processing', leaseUntil: { lte: now } },
          ],
        },
        data: { status: 'processing', leaseUntil, attempts: { increment: 1 } },
      })
      if (claimed.count !== 1) return null
      return { ...current, status: 'processing', attempts: current.attempts + 1, leaseUntil: input.leaseUntil, claimedGeneration: current.requestedGeneration }
    })
  }

  async complete(claim: ClaimedClassTeachingReviewRefreshIntent): Promise<void> {
    const completed = await this.prisma.classTeachingReviewRefreshIntent.updateMany({
      where: {
        rangeId: claim.rangeId, status: 'processing', attempts: claim.attempts, leaseUntil: date(claim.leaseUntil),
        appliedGeneration: { lt: claim.claimedGeneration }, requestedGeneration: { gte: claim.claimedGeneration },
      },
      data: { appliedGeneration: claim.claimedGeneration, status: 'pending', leaseUntil: null },
    })
    if (completed.count !== 1) throw new Error('class_teaching_review_refresh_claim_stale')
  }

  async release(input: { claim: ClaimedClassTeachingReviewRefreshIntent; retryAt?: string }): Promise<void> {
    const released = await this.prisma.classTeachingReviewRefreshIntent.updateMany({
      where: { rangeId: input.claim.rangeId, status: 'processing', attempts: input.claim.attempts, leaseUntil: date(input.claim.leaseUntil) },
      data: { status: 'pending', leaseUntil: input.retryAt === undefined ? null : date(input.retryAt) },
    })
    if (released.count !== 1) throw new Error('class_teaching_review_refresh_claim_stale')
  }
}

function intent(row: any): ClassTeachingReviewRefreshIntent {
  const leaseUntil = row?.leaseUntil === null ? undefined : persistedUtc(row?.leaseUntil)
  if (!row || !Number.isSafeInteger(row.rangeId) || row.rangeId < 1
    || !generation(row.requestedGeneration) || !generation(row.appliedGeneration) || row.requestedGeneration < row.appliedGeneration
    || (row.status !== 'pending' && row.status !== 'processing') || !Number.isSafeInteger(row.attempts) || row.attempts < 0
    || (row.leaseUntil !== null && !leaseUntil) || (row.status === 'processing' && !leaseUntil)) {
    throw new Error('class_teaching_review_refresh_intent_row_invalid')
  }
  return { rangeId: row.rangeId, requestedGeneration: row.requestedGeneration, appliedGeneration: row.appliedGeneration, status: row.status, attempts: row.attempts, ...(leaseUntil ? { leaseUntil } : {}) }
}

function generation(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 }
function date(value: string): Date { const parsed = new Date(value); if (!Number.isFinite(parsed.getTime()) || parsed.toISOString() !== value) throw new Error('class_teaching_review_refresh_time_invalid'); return parsed }
function persistedUtc(value: unknown): string | undefined { return value instanceof Date && Number.isFinite(value.getTime()) ? value.toISOString() : undefined }
