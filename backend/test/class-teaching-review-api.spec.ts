import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { ClassTeachingReviewApiHandler } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-api'
import { reduceClassTeachingReview } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-reducer'
import { TeacherClassTeachingReviewController } from '../src/teacher/teacher-class-teaching-review.controller'

const checkpoint: any = { learnerInput: { learnerCount: 4, coveredLearnerCount: 2, insufficientDataCount: 2, activityCount: 5, contentCoverageCount: 3, knowledgePointCoverageCount: 1 }, taskInput: { completedTaskCount: 2, pendingTaskCount: 1, skippedTaskCount: 1 } }
test('class review reducer is deterministic and exposes only aggregate counts', () => {
  const first = reduceClassTeachingReview(checkpoint)
  assert.deepEqual(first, reduceClassTeachingReview(structuredClone(checkpoint)))
  assert.deepEqual(first.tasks, { completedCount: 2, pendingCount: 1, skippedCount: 1, totalCount: 4 })
  assert.equal(JSON.stringify(first).includes('student:'), false)
  assert.equal(JSON.stringify(first).includes('evidence'), false)
})

test('teacher review HTTP is strict and private no-store', () => {
  const controller = readFileSync('src/teacher/teacher-class-teaching-review.controller.ts', 'utf8')
  const job = readFileSync('src/learning-core/periodic-summary/implementation/class-teaching-review-job.ts', 'utf8')
  assert.match(controller, /requiredLearningCoreCommandHttpContext/)
  assert.match(controller, /Cache-Control', 'private, no-store'/)
  assert.match(controller, /Object\.keys\(body\)\.length !== 2/)
  assert.match(controller, /@ActiveRole\('teacher'\)/)
  assert.match(controller, /activeRole !== 'teacher'/)
  assert.match(job, /reducerVersion: CLASS_TEACHING_REVIEW_REDUCER_VERSION/)
})

test('teacher review HTTP rejects teacher membership when another role is active', async () => {
  const controller = new TeacherClassTeachingReviewController({ async generate() { return {} }, async latest() { return null }, async history() { return [] } } as any)
  for (const activeRole of ['parent', 'student']) for (const call of [() => controller.generate(9, { startDate: '2026-08-01', endDate: '2026-08-07' }, { user: { id: 7, roles: ['teacher', 'parent', 'student'], activeRole }, headers: {} }), () => controller.latest(9, {}, { user: { id: 7, roles: ['teacher', 'parent', 'student'], activeRole }, headers: {} }), () => controller.history(9, {}, { user: { id: 7, roles: ['teacher', 'parent', 'student'], activeRole }, headers: {} })]) {
    await assert.rejects(call, (error: any) => error?.getStatus?.() === 403)
  }
})

test('class review API re-authorizes history before returning a persisted safe view', async () => {
  const calls: any[] = []
  const api = new ClassTeachingReviewApiHandler({ async dispatch() { throw new Error('not used') } } as any, { async captureAuthorizedClassRoster(input: any) { calls.push(input); if (input.actor.actorId !== 'teacher:7') throw Object.assign(new Error('forbidden'), { code: 'forbidden' }); return {} } } as any, { async history() { return [{ reviewRef: 'class-teaching-review:1', localStart: '2026-08-01', localEnd: '2026-08-07', timezone: 'Asia/Shanghai', revision: 1, summary: reduceClassTeachingReview(checkpoint) }] }, async latestForClass() { return null } } as any)
  const result = await api.history({ actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:9', context: { requestId: 'r', correlationId: 'c', occurredAt: '2026-08-29T00:00:00.000Z' } })
  assert.equal(calls.length, 1)
  assert.deepEqual(result[0].summary.roster, { count: 4, coveredCount: 2, insufficientDataCount: 2 })
})
