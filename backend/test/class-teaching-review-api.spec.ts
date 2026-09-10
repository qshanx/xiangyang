import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { ClassTeachingReviewApiHandler } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-api'
import { reduceClassTeachingReview } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-reducer'
import { TeacherClassTeachingReviewController } from '../src/teacher/teacher-class-teaching-review.controller'
import { TeacherTeachingReviewJobController } from '../src/teacher/teacher-teaching-review-job.controller'

const previousClassTeachingReviewMode = process.env.CLASS_TEACHING_REVIEW_MODE
before(() => { process.env.CLASS_TEACHING_REVIEW_MODE = 'enabled' })
after(() => {
  if (previousClassTeachingReviewMode === undefined) delete process.env.CLASS_TEACHING_REVIEW_MODE
  else process.env.CLASS_TEACHING_REVIEW_MODE = previousClassTeachingReviewMode
})

const cohortAtClose = { denominator: 4, completedEarly: 1, completedOnTime: 1, completedLateInPeriod: 0, pendingAtClose: 1, skipped: 1 }
const effectAtClose = { denominator: 4, notMeasurable: 0, pending: 0, inProgress: 0, needsReinforcement: 1, verifiedEffective: 2, incompleteFollowUp: 1, notApplicable: 0, temporarilyUnavailable: 0 }
const checkpoint: any = { learnerInput: { learnerCount: 4, coveredLearnerCount: 2, insufficientDataCount: 2, activityCount: 5, contentCoverageCount: 3, knowledgePointCoverageCount: 1 }, taskInput: { completedTaskCount: 2, pendingTaskCount: 1, skippedTaskCount: 1, cohortAtClose, effectAtClose } }
test('class review reducer is deterministic and exposes only aggregate counts', () => {
  const first = reduceClassTeachingReview(checkpoint)
  assert.deepEqual(first, reduceClassTeachingReview(structuredClone(checkpoint)))
  assert.deepEqual(first.tasks, { completedCount: 2, pendingCount: 1, skippedCount: 1, totalCount: 4, cohortAtClose, effectAtClose })
  assert.equal(JSON.stringify(first).includes('student:'), false)
  assert.equal(JSON.stringify(first).includes('evidence'), false)
})

test('teacher review HTTP is strict and private no-store', () => {
  const controller = readFileSync('src/teacher/teacher-class-teaching-review.controller.ts', 'utf8')
  const job = readFileSync('src/learning-core/periodic-summary/implementation/class-teaching-review-job.ts', 'utf8')
  assert.match(controller, /requiredLearningCoreCommandHttpContext/)
  assert.match(controller, /Cache-Control', 'private, no-store'/)
  assert.match(controller, /sameKeys\(body, \['type', 'anchorDate'\]\)/)
  assert.match(controller, /body\.type === 'week'/)
  assert.match(controller, /body\.type === 'month'/)
  assert.match(controller, /@ActiveRole\('teacher'\)/)
  assert.match(controller, /activeRole !== 'teacher'/)
  assert.doesNotMatch(controller, /roles\?\.includes\('teacher'\)/)
  assert.match(job, /reducerVersion: CLASS_TEACHING_REVIEW_REDUCER_VERSION/)
})

test('teacher review HTTP rejects teacher membership when another role is active', async () => {
  const controller = new TeacherClassTeachingReviewController({ async generate() { return {} }, async latest() { return null }, async history() { return [] } } as any, {} as any)
  for (const activeRole of ['parent', 'student']) for (const call of [() => controller.generate(9, { startDate: '2026-08-01', endDate: '2026-08-07' }, { user: { id: 7, roles: ['teacher', 'parent', 'student'], activeRole }, headers: {} }), () => controller.latest(9, {}, { user: { id: 7, roles: ['teacher', 'parent', 'student'], activeRole }, headers: {} }), () => controller.history(9, {}, { user: { id: 7, roles: ['teacher', 'parent', 'student'], activeRole }, headers: {} })]) {
    await assert.rejects(call, (error: any) => error?.getStatus?.() === 403)
  }
})

test('teacher review HTTP strictly decodes top-level selectors and forwards only the canonical selector', async () => {
  const commands: any[] = []
  const controller = new TeacherClassTeachingReviewController({ async generate(input: any) { commands.push(input); return { jobRef: 'class-teaching-review-job:1', status: 'pending' } }, async latest() { return null }, async history() { return [] } } as any, {} as any)
  const request = { user: { id: 7, roles: ['teacher'], activeRole: 'teacher' }, headers: { 'idempotency-key': 'selector-key', 'x-request-id': 'request:selector', 'x-correlation-id': 'correlation:selector' } }
  await controller.generate(9, { type: 'week', anchorDate: '2026-08-05' }, request)
  await controller.generate(9, { type: 'month', yearMonth: '2026-07' }, { ...request, headers: { ...request.headers, 'idempotency-key': 'month-key' } })
  await controller.generate(9, { type: 'stage', startDate: '2026-08-01', endDate: '2026-08-07' }, { ...request, headers: { ...request.headers, 'idempotency-key': 'stage-key' } })
  assert.deepEqual(commands.map(command => command.selector), [{ type: 'week', anchorDate: '2026-08-05' }, { type: 'month', yearMonth: '2026-07' }, { type: 'stage', startDate: '2026-08-01', endDate: '2026-08-07' }])
  await assert.rejects(() => controller.generate(9, { type: 'week', anchorDate: '2026-08-05', yearMonth: '2026-08' }, request), (error: any) => error?.getStatus?.() === 400)
})

test('teacher can read one closed natural period without a roles array and the adapter rejects other selectors', async () => {
  const calls: any[] = []
  const controller = new TeacherClassTeachingReviewController({ async readPeriod(input: any) { calls.push(input); return { reviewRef: 'class-teaching-review:period', localStart: '2026-08-03', localEnd: '2026-08-09' } } } as any, {} as any)
  const request = { user: { id: 7, activeRole: 'teacher' }, headers: { 'x-request-id': 'request:period', 'x-correlation-id': 'correlation:period' } }
  assert.deepEqual(await controller.period(9, { type: 'week', anchorDate: '2026-08-05' }, request), { reviewRef: 'class-teaching-review:period', localStart: '2026-08-03', localEnd: '2026-08-09' })
  assert.deepEqual(calls[0].selector, { type: 'week', anchorDate: '2026-08-05' })
  await controller.period(9, { type: 'month', yearMonth: '2026-08' }, request)
  assert.deepEqual(calls[1].selector, { type: 'month', yearMonth: '2026-08' })
  assert.equal(calls[0].actor.actorId, 'teacher:7')
  await assert.rejects(() => controller.period(9, { type: 'stage', startDate: '2026-08-01', endDate: '2026-08-07' }, request), (error: any) => error?.getStatus?.() === 400)
  await assert.rejects(() => controller.period(9, { type: 'month', yearMonth: '2026-08', extra: 'nope' }, request), (error: any) => error?.getStatus?.() === 400)
})

test('class review period read normalizes the selector and reads only that range after roster authorization', async () => {
  const calls: any[] = []
  const review: any = { reviewRef: 'class-teaching-review:period', localStart: '2026-08-03', localEnd: '2026-08-09', timezone: 'Asia/Shanghai', revision: 2, summary: reduceClassTeachingReview(checkpoint) }
  const api = new ClassTeachingReviewApiHandler(
    {} as any,
    { async captureAuthorizedClassRoster(input: any) { calls.push(['authorize', input]); return {} } } as any,
    { async latestForPeriod(input: any) { calls.push(['store', input]); return review } } as any,
    { async normalizeClosedPeriod(input: any) { calls.push(['calendar', input]); return { localStart: '2026-08-03', localEnd: '2026-08-09', timezone: 'Asia/Shanghai' } } } as any,
  )
  const result = await api.readPeriod({ actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:9', selector: { type: 'week', anchorDate: '2026-08-05' }, context: { requestId: 'r', correlationId: 'c', occurredAt: '2026-08-29T00:00:00.000Z' } })
  assert.equal(result?.reviewRef, review.reviewRef)
  assert.deepEqual(calls, [
    ['calendar', { selector: { type: 'week', anchorDate: '2026-08-05' } }],
    ['authorize', { actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:9', selector: { type: 'week', anchorDate: '2026-08-05' }, context: { requestId: 'r', correlationId: 'c', occurredAt: '2026-08-29T00:00:00.000Z' } }],
    ['store', { classRef: 'class:9', localStart: '2026-08-03', localEnd: '2026-08-09', timezone: 'Asia/Shanghai' }],
  ])
})

test('class review API re-authorizes history before returning a persisted safe view', async () => {
  const calls: any[] = []
  const api = new ClassTeachingReviewApiHandler({ async dispatch() { throw new Error('not used') } } as any, { async captureAuthorizedClassRoster(input: any) { calls.push(input); if (input.actor.actorId !== 'teacher:7') throw Object.assign(new Error('forbidden'), { code: 'forbidden' }); return {} } } as any, { async history() { return [{ reviewRef: 'class-teaching-review:1', localStart: '2026-08-01', localEnd: '2026-08-07', timezone: 'Asia/Shanghai', revision: 1, summary: reduceClassTeachingReview(checkpoint) }] }, async latestForClass() { return null } } as any)
  const result = await api.history({ actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:9', context: { requestId: 'r', correlationId: 'c', occurredAt: '2026-08-29T00:00:00.000Z' } })
  assert.equal(calls.length, 1)
  assert.deepEqual(result[0].summary.roster, { count: 4, coveredCount: 2, insufficientDataCount: 2 })
})

test('class review detail maps only persisted safe metadata without re-reading owner inputs', async () => {
  let authorizations = 0
  const review: any = {
    reviewRef: 'class-teaching-review:123e4567-e89b-12d3-a456-426614174000', generatedAt: '2026-08-29T01:02:03.000Z',
    classRef: 'class:9', localStart: '2026-08-01', localEnd: '2026-08-07', timezone: 'Asia/Shanghai', revision: 2,
    inputSetHash: 'a'.repeat(64), rosterRevision: 'b'.repeat(64),
    learnerInput: { learnerCount: 4, coveredLearnerCount: 3, insufficientDataCount: 1, sourceFenceVersion: 'c'.repeat(64), inputSetHash: 'd'.repeat(64), learnerRefs: ['student:1'] },
    summary: reduceClassTeachingReview(checkpoint),
  }
  const api = new ClassTeachingReviewApiHandler(
    {} as any,
    { async captureAuthorizedClassRoster() { authorizations += 1; return {} } } as any,
    { async findReview() { return review } } as any,
  )
  const detail = await api.readReview({ actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:9', reviewRef: review.reviewRef, context: { requestId: 'r', correlationId: 'c', occurredAt: '2026-08-29T00:00:00.000Z' } })
  assert.equal(authorizations, 1)
  assert.deepEqual(detail.metadata, {
    generatedAt: '2026-08-29T01:02:03.000Z', inputCompleteness: { rosterCount: 4, coveredLearnerCount: 3, insufficientDataCount: 1 },
    knowledgePointTargets: [],
    suggestionCandidates: [
      { actionType: 'needs_reinforcement', evidence: { numerator: 1, denominator: 4 } },
      { actionType: 'incomplete_follow_up', evidence: { numerator: 1, denominator: 4 } },
    ],
  })
  const serialized = JSON.stringify(detail)
  assert.equal(serialized.includes('student:'), false)
  assert.equal(serialized.includes('sourceFenceVersion'), false)
  assert.equal(serialized.includes('inputSetHash'), false)
  assert.equal(serialized.includes('rosterRevision'), false)
  assert.equal(serialized.includes('knowledgePointRef'), false)

  const withoutEffect = { ...review, summary: { ...review.summary, tasks: { ...review.summary.tasks, effectAtClose: undefined } } }
  const noCandidates = new ClassTeachingReviewApiHandler({} as any, { async captureAuthorizedClassRoster() { return {} } } as any, { async findReview() { return withoutEffect } } as any)
  assert.deepEqual((await noCandidates.readReview({ actor: { actorId: 'teacher:7', role: 'teacher' }, classRef: 'class:9', reviewRef: review.reviewRef, context: { requestId: 'r', correlationId: 'c', occurredAt: '2026-08-29T00:00:00.000Z' } })).metadata.suggestionCandidates, [])
})

test('class review detail routes are private, strictly scoped, and register the job status adapter', () => {
  const controller = readFileSync('src/teacher/teacher-class-teaching-review.controller.ts', 'utf8')
  const jobController = readFileSync('src/teacher/teacher-teaching-review-job.controller.ts', 'utf8')
  const module = readFileSync('src/teacher/teacher-learning-projection.nest-module.ts', 'utf8')
  assert.match(controller, /@Get\(':reviewId'\)/)
  assert.match(controller, /@Get\(':reviewId\/revisions'\)/)
  assert.match(controller, /@Get\('period'\)/)
  assert.match(controller, /readPeriod\(/)
  assert.match(controller, /teacher_class_teaching_review_detail/)
  assert.match(controller, /teacher_class_teaching_review_revisions/)
  assert.match(jobController, /@Controller\('teacher\/teaching-review-jobs'\)/)
  assert.match(jobController, /@Get\(':jobId'\)/)
  assert.match(jobController, /teacher_class_teaching_review_job/)
  assert.match(jobController, /Cache-Control', 'private, no-store'/)
  assert.match(module, /TeacherTeachingReviewJobController/)
})

test('class review detail, revision chain, and job status authorize current roster and never expose missing or revoked resources', async () => {
  const calls: any[] = []
  const review = {
    reviewRef: 'class-teaching-review:123e4567-e89b-12d3-a456-426614174000',
    localStart: '2026-08-01', localEnd: '2026-08-07', timezone: 'Asia/Shanghai', revision: 2,
    revisedFromRef: 'class-teaching-review:123e4567-e89b-12d3-a456-426614174001', summary: reduceClassTeachingReview(checkpoint),
  }
  const api: any = {
    async generate() { throw new Error('not used') }, async latest() { return null }, async history() { return [] },
    async readJob(input: any) { calls.push(['job', input]); return { jobRef: input.jobRef, status: 'completed', reviewRef: review.reviewRef } },
    async readReview(input: any) { calls.push(['review', input]); return review },
    async readRevisions(input: any) { calls.push(['revisions', input]); return [review] },
  }
  const request = { user: { id: 7, roles: ['teacher'], activeRole: 'teacher' }, headers: { 'x-request-id': 'request:detail', 'x-correlation-id': 'correlation:detail' } }
  const projection = {
    async read(input: any) {
      if (input.view === 'teacher_class_teaching_review_detail') {
        calls.push(['review', input])
        return { view: 'teacher_class_teaching_review_detail', review }
      }
      if (input.view === 'teacher_class_teaching_review_revisions') {
        calls.push(['revisions', input])
        return { view: 'teacher_class_teaching_review_revisions', reviews: [review] }
      }
      if (input.view === 'teacher_class_teaching_review_job') {
        calls.push(['job', input])
        return { view: 'teacher_class_teaching_review_job', job: { jobRef: input.jobRef, status: 'completed', reviewRef: review.reviewRef } }
      }
      throw new Error(`unexpected view: ${input.view}`)
    },
  }
  const reviews = new TeacherClassTeachingReviewController(api, projection as any)
  const jobs = new TeacherTeachingReviewJobController(projection as any)
  const reviewId = 'class-teaching-review:123e4567-e89b-12d3-a456-426614174000'
  const jobId = 'class-teaching-review-job:123e4567-e89b-12d3-a456-426614174000'
  assert.deepEqual(await reviews.detail(9, reviewId, {}, request), review)
  assert.deepEqual(await reviews.revisions(9, reviewId, {}, request), [review])
  assert.deepEqual(await jobs.read(jobId, {}, request), { jobRef: jobId, status: 'completed', reviewRef: review.reviewRef })
  assert.deepEqual(calls.map(([kind, input]) => [kind, input.actor.actorId, input.classRef, input.reviewRef || input.jobRef]), [
    ['review', 'teacher:7', 'class:9', reviewId],
    ['revisions', 'teacher:7', 'class:9', reviewId],
    ['job', 'teacher:7', undefined, jobId],
  ])
  await assert.rejects(() => reviews.detail(9, reviewId, {}, { ...request, user: { ...request.user, activeRole: 'parent' } }), (error: any) => error?.getStatus?.() === 403)
  await assert.rejects(() => reviews.detail(9, 'class-teaching-review:not-a-uuid', {}, request), (error: any) => error?.getStatus?.() === 400)
  await assert.rejects(() => jobs.read('class-teaching-review-job:not-a-uuid', {}, request), (error: any) => error?.getStatus?.() === 400)

  const denied = new ClassTeachingReviewApiHandler(
    { async dispatch() { throw new Error('not used') } } as any,
    { async captureAuthorizedClassRoster() { throw Object.assign(new Error('revoked'), { code: 'forbidden' }) } } as any,
    {
      async findJobByRef() { return { jobRef: jobId, teacherRef: 'teacher:7', roster: { classRef: 'class:9' } } },
      async findReview() { return review }, async revisionsForReview() { return [review] },
    } as any,
  )
  const input = { actor: { actorId: 'teacher:7', role: 'teacher' as const }, classRef: 'class:9', reviewRef: reviewId, context: { requestId: 'r', correlationId: 'c', occurredAt: '2026-08-29T00:00:00.000Z' } }
  await assert.rejects(() => denied.readJob({ ...input, jobRef: jobId }), (error: any) => error?.code === 'not_found')
  await assert.rejects(() => denied.readReview(input), (error: any) => error?.code === 'not_found')
  await assert.rejects(() => denied.readRevisions(input), (error: any) => error?.code === 'not_found')
  const missing = new ClassTeachingReviewApiHandler(
    { async dispatch() { throw new Error('not used') } } as any,
    { async captureAuthorizedClassRoster() { throw new Error('must not authorize missing resources') } } as any,
    { async findJobByRef() { return null }, async findReview() { return null }, async revisionsForReview() { return [] } } as any,
  )
  await assert.rejects(() => missing.readJob({ ...input, jobRef: jobId }), (error: any) => error?.code === 'not_found')
  await assert.rejects(() => missing.readReview(input), (error: any) => error?.code === 'not_found')
  await assert.rejects(() => missing.readRevisions(input), (error: any) => error?.code === 'not_found')
})
