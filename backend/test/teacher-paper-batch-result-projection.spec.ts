import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { LearningProjectionHandler } from '../src/learning-core/projection/implementation/learning-projection-handler'

const actor = { actorId: 'teacher:7', role: 'teacher' as const }
const context = { requestId: 'request-1', correlationId: 'correlation-1', occurredAt: '2026-08-30T00:00:00.000Z' }
const batchRef = 'paper-assessment-batch:11111111-1111-4111-8111-111111111111'

function projection(reader: { read(input: unknown): Promise<unknown> }) {
  return new LearningProjectionHandler(
    {} as any, {} as any, {} as any,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, reader as any,
  )
}

test('teacher_paper_batch_result projects only allowlisted availability counts', async () => {
  let input: any
  const result = await projection({
    read: async value => {
      input = value
      return {
        batchRef,
        stateVersion: 4,
        learnerRef: 'student:10',
        attemptRef: 'paper-assessment:10',
        evidenceRefs: ['learning-evidence:1'],
        grantRef: 'paper-assessment-grant:grant-1',
        assetRef: 'learning-asset:asset-1',
        aggregate: {
          fixedItemCount: 4,
          buckets: { finalized: 1, unconfirmed: 1, unavailable: 0, failed: 0, abandoned: 0, expired: 1, access_revoked: 1 },
        },
      }
    },
  }).read({ view: 'teacher_paper_batch_result', actor, batchRef, context })

  assert.deepEqual(input, { actor, batchRef, context })
  assert.deepEqual(result, {
    view: 'teacher_paper_batch_result',
    batchRef,
    stateVersion: 4,
    fixedItemCount: 4,
    availability: {
      finalizedItemCount: 1,
      unconfirmedItemCount: 1,
      unavailableItemCount: 0,
      failedItemCount: 0,
      abandonedItemCount: 0,
      expiredItemCount: 1,
      redactedItemCount: 1,
    },
  })
  assert.doesNotMatch(JSON.stringify(result), /learner|attempt|evidence|answer|ocr|grant|asset|coverage/i)
})

test('teacher_paper_batch_result rejects malformed input and untrusted aggregate shapes before exposing a result', async () => {
  let calls = 0
  const reader = {
    read: async () => {
      calls += 1
      return {
        batchRef,
        stateVersion: 4,
        aggregate: {
          fixedItemCount: 2,
          buckets: { finalized: 1, unconfirmed: 0, unavailable: 0, failed: 0, abandoned: 0, expired: 0, access_revoked: 0, leaked: 1 },
        },
      }
    },
  }
  const handler = projection(reader)
  await assert.rejects(handler.read({ view: 'teacher_paper_batch_result', actor: { actorId: 'teacher:0', role: 'teacher' }, batchRef, context }), (error: any) => error?.code === 'invalid_command')
  assert.equal(calls, 0)
  await assert.rejects(handler.read({ view: 'teacher_paper_batch_result', actor, batchRef, context }), (error: any) => error?.code === 'dependency_unavailable')
})

test('LearningProjectionNestModule consumes the private reader without adding an HTTP adapter', () => {
  const source = readFileSync(join(process.cwd(), 'src/learning-core/projection/learning-projection.nest-module.ts'), 'utf8')
  assert.match(source, /PaperAssessmentBatchResultNestModule/)
  assert.match(source, /PaperAssessmentBatchResultReader/)
  assert.match(source, /paperBatchResults: PaperAssessmentBatchResultReader/)
  assert.doesNotMatch(source, /@Controller/)
})
