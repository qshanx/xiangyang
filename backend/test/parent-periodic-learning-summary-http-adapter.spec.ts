import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import type { LearningAccess, LearningProjection, LearningProjectionQuery } from '../src/learning-core/public/v1'
import { ParentLearningProjectionController } from '../src/parent/parent-learning-projection.controller'

const UNUSED_ACCESS: LearningAccess = {
  authorize: async () => { throw new Error('not used') },
  listAuthorizedLearners: async () => { throw new Error('not used') },
  listAuthorizedClasses: async () => { throw new Error('not used') },
  listBoundLearners: async () => { throw new Error('not used') },
  listGuardianRelationManagement: async () => { throw new Error('not used') },
  unbindGuardianRelation: async () => { throw new Error('not used') },
  changeRelation: async () => { throw new Error('not used') },
}

test('a parent reads a child stage-summary history only through LearningProjection', async () => {
  const queries: LearningProjectionQuery[] = []
  const controller = new ParentLearningProjectionController({
    read: async query => {
      queries.push(query)
      return {
        view: 'periodic_learning_summary_history',
        scope: 'guardian_summary',
        learnerRef: 'student:8',
        accessAuditRef: 'audit:1',
        items: [],
        nextCursor: null,
      }
    },
  } as LearningProjection, UNUSED_ACCESS)

  const result = await controller.getChildPeriodicLearningSummaryHistory('8', { type: 'stage', cursor: 'opaque-cursor', limit: '20' }, {
    user: { id: 3, activeRole: 'parent', roles: ['parent'] },
    headers: { 'x-request-id': 'request:1', 'x-correlation-id': 'correlation:1' },
  })

  assert.deepEqual(result, { items: [], nextCursor: null })
  assert.deepEqual(queries, [{
    view: 'periodic_learning_summary_history',
    actor: { actorId: 'parent:3', role: 'parent' },
    learnerRef: 'student:8',
    type: 'stage',
    cursor: 'opaque-cursor',
    limit: 20,
    context: {
      requestId: 'request:1',
      correlationId: 'correlation:1',
      occurredAt: queries[0].context.occurredAt,
    },
  }])
})
