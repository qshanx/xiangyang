import { HttpException } from '@nestjs/common'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { StudentAttentionCenterController, parseAttentionQuery } from '../src/student/student-attention-center.controller'
import { LearningCoreError, type LearningProjection, type LearningProjectionQuery, type LearningProjectionResult } from '../src/learning-core/public/v1'

test('student attention HTTP binds the active student, sets no-store, and passes only the canonical query', async () => {
  const calls: LearningProjectionQuery[] = []
  const projection: LearningProjection = { read: async query => { calls.push(query); return result(query) } }
  const controller = new StudentAttentionCenterController(projection)
  const headers: Record<string, string> = {}
  const response = { setHeader(name: string, value: string) { headers[name] = value } }
  const value = await controller.read({ tab: 'unread', source: 'periodic_reports', cursor: 'opaque', limit: '5' }, { user: { id: 8, roles: ['student'] } }, response)
  assert.equal(value.view, 'learner_attention_center')
  assert.equal(headers['Cache-Control'], 'private, no-store')
  assert.deepEqual(calls[0], {
    view: 'learner_attention_center', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', tab: 'unread', source: 'periodic_reports', cursor: 'opaque', limit: 5,
    context: calls[0].context,
  })
})

test('student attention summary has no client query, binds the active student, and is private no-store', async () => {
  const calls: LearningProjectionQuery[] = []
  const projection: LearningProjection = { read: async query => { calls.push(query); return summaryResult(query) } }
  const controller = new StudentAttentionCenterController(projection)
  const headers: Record<string, string> = {}
  const response = { setHeader(name: string, value: string) { headers[name] = value } }
  const value = await controller.summary({}, { user: { id: 8, roles: ['student'] } }, response)
  assert.equal(value.view, 'learner_attention_summary')
  assert.equal(headers['Cache-Control'], 'private, no-store')
  assert.deepEqual(calls[0], {
    view: 'learner_attention_summary', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', context: calls[0].context,
  })
  assert.throws(() => parseAttentionQuery({ unexpected: 'nope' }), error => error instanceof LearningCoreError && error.code === 'invalid_command')
})

test('student attention rejects non-students and malformed or mismatched source queries', async () => {
  const projection: LearningProjection = { read: async query => result(query) }
  const controller = new StudentAttentionCenterController(projection)
  const response = { setHeader() {} }
  await assert.rejects(() => controller.read({}, { user: { id: 8, roles: ['parent'] } }, response), error => error instanceof HttpException && error.getStatus() === 403)
  for (const query of [
    { tab: ['unread', 'resolved'] }, { tab: 'unread', source: 'family_agreements' }, { tab: 'resolved', source: 'periodic_reports' }, { tab: 'unread', cursor: 'bare' }, { tab: 'unread', source: 'periodic_reports', limit: '21' }, { tab: 'unread', extra: 'nope' },
  ]) assert.throws(() => parseAttentionQuery(query), error => error instanceof LearningCoreError && error.code === 'invalid_command')
})

function result(query: LearningProjectionQuery): LearningProjectionResult {
  if (query.view !== 'learner_attention_center') throw new Error('unexpected_view')
  const page = { items: [], nextCursor: null, count: 0, partial: false }
  return { view: 'learner_attention_center', scope: 'learner_full', learnerRef: query.learnerRef, accessAuditRef: 'access:1', tab: query.tab, sources: { familyAgreements: page, collaboration: page, periodicReports: page, parentSupport: page } }
}

function summaryResult(query: LearningProjectionQuery): LearningProjectionResult {
  if (query.view !== 'learner_attention_summary') throw new Error('unexpected_view')
  return { view: 'learner_attention_summary', scope: 'learner_full', learnerRef: query.learnerRef, accessAuditRef: 'access:1', countStatus: 'complete', requiresResponseCount: 0, unreadNotificationCount: 0, totalAttentionCount: 0, unavailableSources: [], asOf: '2026-08-29T08:00:00.000Z' }
}
