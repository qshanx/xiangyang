import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { PrismaClassTeachingReviewJobStore } from '../src/learning-core/periodic-summary/adapters/prisma-class-teaching-review-job-store'

test('class-review recovery lists due pending jobs without querying impossible null retry timestamps', async () => {
  const now = new Date('2026-08-30T00:00:00.000Z')
  let query: unknown
  const transaction = {
    async $queryRawUnsafe() { return [{ now }] },
    classTeachingReviewJob: {
      async findMany(input: unknown) {
        query = input
        return [{ jobRef: 'class-teaching-review-job:due' }]
      },
    },
  }
  const prisma = {
    async $transaction<T>(work: (tx: typeof transaction) => Promise<T>) { return work(transaction) },
  }
  const store = new PrismaClassTeachingReviewJobStore(prisma)

  assert.deepEqual(await store.listRecoverable(20), ['class-teaching-review-job:due'])
  assert.deepEqual(query, {
    where: {
      OR: [
        { status: 'pending', nextAttemptAt: { lte: now } },
        { status: 'processing', leaseExpiresAt: { lte: now } },
      ],
    },
    orderBy: [{ nextAttemptAt: 'asc' }, { jobRef: 'asc' }],
    take: 20,
    select: { jobRef: true },
  })
})
