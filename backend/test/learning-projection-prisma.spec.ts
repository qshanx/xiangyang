import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaLearningProjectionFreshness } from '../src/learning-core/projection/adapters/prisma/prisma-learning-projection-freshness'

test('the Prisma freshness adapter reads the learner evidence version', async () => {
  const calls: unknown[] = []
  const adapter = new PrismaLearningProjectionFreshness({
    learningEvidenceRecord: {
      count: async args => {
        calls.push(args)
        return 7
      },
    },
  })

  assert.equal(await adapter.latestVersion('student:8'), 7)
  assert.deepEqual(calls, [{ where: { learnerId: 8 } }])
})

test('the Prisma freshness adapter rejects a malformed learner reference', async () => {
  const adapter = new PrismaLearningProjectionFreshness({
    learningEvidenceRecord: {
      count: async () => 0,
    },
  })

  await assert.rejects(adapter.latestVersion('student:0'), /invalid_projection_learner_ref/)
})
