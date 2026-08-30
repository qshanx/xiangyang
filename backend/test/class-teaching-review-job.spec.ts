import * as assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { InMemoryClassTeachingReviewJobStore } from '../src/learning-core/periodic-summary/adapters/in-memory-class-teaching-review-job-store'
import { PeriodicLearningSummaryPump } from '../src/learning-core/periodic-summary/adapters/nest/periodic-learning-summary-pump'
import { ClassTeachingReviewJobHandler } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-job'
import { classTeachingReviewGeneratedEvent } from '../src/learning-core/periodic-summary/implementation/class-teaching-review-generated-event'
import type { NormalizedClosedLearningPeriod } from '../src/learning-core/plan/public/v1/learning-plan.interface'

const previousClassTeachingReviewMode = process.env.CLASS_TEACHING_REVIEW_MODE
before(() => { process.env.CLASS_TEACHING_REVIEW_MODE = 'enabled' })
after(() => {
  if (previousClassTeachingReviewMode === undefined) delete process.env.CLASS_TEACHING_REVIEW_MODE
  else process.env.CLASS_TEACHING_REVIEW_MODE = previousClassTeachingReviewMode
})

const normalizedClosedRange = (): NormalizedClosedLearningPeriod => ({ type: 'range', timezone: 'Asia/Shanghai', timezoneSource: 'system_default', policyVersion: 1, localStart: '2026-08-01', localEnd: '2026-08-07', periodStart: '2026-07-31T16:00:00.000Z', periodEnd: '2026-08-07T16:00:00.000Z', localDayCount: 7 })
const command = (key: string) => ({ actor: { actorId: 'teacher:7', role: 'teacher' as const }, classRef: 'class:9', selector: { type: 'stage' as const, startDate: '2026-08-01', endDate: '2026-08-07' }, context: { requestId: `request:${key}`, correlationId: `correlation:${key}`, idempotencyKey: key, occurredAt: '2026-08-29T00:00:00.000Z' } })
const emptyCohortAtClose = { denominator: 0, completedEarly: 0, completedOnTime: 0, completedLateInPeriod: 0, pendingAtClose: 0, skipped: 0 }
const emptyEffectAtClose = { denominator: 0, notMeasurable: 0, pending: 0, inProgress: 0, needsReinforcement: 0, verifiedEffective: 0, incompleteFollowUp: 0, notApplicable: 0, temporarilyUnavailable: 0 }

test('class review jobs delegate week and month selectors to the canonical closed-period policy and bind selector plus policy version', async () => {
  const selectors: unknown[] = []; let policyVersion = 1
  const handler = new ClassTeachingReviewJobHandler(
    { async normalizeClosedPeriod(input: any) { selectors.push(input.selector); return { ...normalizedClosedRange(), type: input.selector.type === 'stage' ? 'range' : input.selector.type, policyVersion } } },
    { async captureAuthorizedClassRoster() { return { classRef: 'class:9', learnerRefs: [] as Array<`student:${number}`>, rosterRevision: 'b'.repeat(64), accessAuditRef: 'learning-access-audit:1' } } },
    { async capture() { throw new Error('not used') } }, { async read() { throw new Error('not used') } }, new InMemoryClassTeachingReviewJobStore(),
  )
  const week = await handler.dispatch({ ...command('week'), selector: { type: 'week', anchorDate: '2026-08-05' } } as any)
  const stage = await handler.dispatch({ ...command('stage'), selector: { type: 'stage', startDate: '2026-08-01', endDate: '2026-08-07' } } as any)
  policyVersion = 2
  const month = await handler.dispatch({ ...command('month'), selector: { type: 'month', yearMonth: '2026-08' } } as any)
  const weekWithNewPolicy = await handler.dispatch({ ...command('week-v2'), selector: { type: 'week', anchorDate: '2026-08-05' } } as any)
  assert.deepEqual(selectors, [{ type: 'week', anchorDate: '2026-08-05' }, { type: 'range', startDate: '2026-08-01', endDate: '2026-08-07' }, { type: 'month', yearMonth: '2026-08' }, { type: 'week', anchorDate: '2026-08-05' }])
  assert.notEqual(week.fingerprint, stage.fingerprint)
  assert.notEqual(stage.fingerprint, month.fingerprint)
  assert.notEqual(week.fingerprint, weekWithNewPolicy.fingerprint)
  assert.equal(week.periodType, 'week')
  assert.equal(month.periodType, 'month')
  assert.equal(stage.periodType, 'stage')
})

test('a stage review never becomes a teacher-notification event', () => {
  assert.equal(classTeachingReviewGeneratedEvent({ type: 'stage' } as any, { periodType: 'stage' } as any), null)
})

test('automatic class-review jobs bind a server-derived natural period without impersonating a teacher', async () => {
  const store = new InMemoryClassTeachingReviewJobStore()
  const handler = new ClassTeachingReviewJobHandler(
    { async normalizeClosedPeriod(input: any) { return { ...normalizedClosedRange(), type: input.selector.type } } },
    {} as any, {} as any, {} as any, store,
  )
  const roster = { classRef: 'class:9', learnerRefs: [] as Array<`student:${number}`>, rosterRevision: 'b'.repeat(64), accessAuditRef: 'learning-access-audit:1' }
  const context = { requestId: 'request:automatic', correlationId: 'correlation:automatic', occurredAt: '2026-08-29T00:00:00.000Z' }
  const first = await handler.dispatchAutomatic({ classRef: 'class:9', selector: { type: 'week', anchorDate: '2026-08-05' }, roster, context })
  const replay = await handler.dispatchAutomatic({ classRef: 'class:9', selector: { type: 'week', anchorDate: '2026-08-06' }, roster, context })
  assert.equal(first.jobRef, replay.jobRef)
  assert.equal(first.teacherRef, undefined)
  assert.deepEqual(first.requester, { kind: 'system', businessKey: 'automatic_period:class:9:week:2026-08-01:2026-08-07:Asia/Shanghai:1' })
  assert.equal((await store.findSystemJob(first.requester!.kind === 'system' ? first.requester.businessKey : ''))?.jobRef, first.jobRef)
  assert.deepEqual(await store.listRecoverable(10), [first.jobRef])
})

test('system class-review jobs revalidate the dispatch roster before reading inputs and complete through the existing pump path', async () => {
  let eligibilityReads = 0
  let learnerReads = 0
  const store = new InMemoryClassTeachingReviewJobStore()
  const roster = { classRef: 'class:9', learnerRefs: [] as Array<`student:${number}`>, rosterRevision: 'b'.repeat(64), accessAuditRef: 'learning-access-audit:1' }
  const handler = new ClassTeachingReviewJobHandler(
    { async normalizeClosedPeriod(input: any) { return { ...normalizedClosedRange(), type: input.selector.type } } },
    {} as any,
    { async capture() { learnerReads += 1; return { schemaVersion: 1 as const, rosterRevision: roster.rosterRevision, sourceFenceVersion: 'c'.repeat(64), inputSetHash: 'd'.repeat(64), learnerCount: 0, coveredLearnerCount: 0, insufficientDataCount: 0, activityCount: 0, behaviorCounts: {}, contentCoverageCount: 0, knowledgePointCoverageCount: 0 } } },
    { async read() { return { completedTaskCount: 0, pendingTaskCount: 0, skippedTaskCount: 0, cohortAtClose: emptyCohortAtClose, effectAtClose: emptyEffectAtClose, snapshotVersion: 'e'.repeat(64) } } },
    store,
    { async revalidateSystemEligibleClassRoster(input: any) { eligibilityReads += 1; assert.deepEqual(input, { classRef: 'class:9', context: { requestId: 'request:automatic', correlationId: 'correlation:automatic', occurredAt: '2026-08-29T00:00:00.000Z' } }); return { ...roster, authorizedHeadTeacherRefs: ['teacher:7'] as Array<`teacher:${number}`>, auditRef: 'system-roster-eligibility:1' } } },
  )
  const job = await handler.dispatchAutomatic({ classRef: 'class:9', selector: { type: 'week', anchorDate: '2026-08-05' }, roster, context: { requestId: 'request:automatic', correlationId: 'correlation:automatic', occurredAt: '2026-08-29T00:00:00.000Z' } })
  await handler.process(job.jobRef)
  assert.equal(eligibilityReads, 1)
  assert.equal(learnerReads, 1)
  assert.equal((await store.findSystemJob(job.requester?.kind === 'system' ? job.requester.businessKey : ''))?.status, 'completed')
})

test('system class-review jobs fail closed before inputs when the current roster differs from dispatch', async () => {
  let learnerReads = 0
  const store = new InMemoryClassTeachingReviewJobStore()
  const roster = { classRef: 'class:9', learnerRefs: [] as Array<`student:${number}`>, rosterRevision: 'b'.repeat(64), accessAuditRef: 'learning-access-audit:1' }
  const handler = new ClassTeachingReviewJobHandler(
    { async normalizeClosedPeriod(input: any) { return { ...normalizedClosedRange(), type: input.selector.type } } }, {} as any,
    { async capture() { learnerReads += 1; throw new Error('must not read') } }, { async read() { throw new Error('must not read') } }, store,
    { async revalidateSystemEligibleClassRoster() { return { ...roster, authorizedHeadTeacherRefs: ['teacher:7'] as Array<`teacher:${number}`>, rosterRevision: 'c'.repeat(64), auditRef: 'system-roster-eligibility:2' } } },
  )
  const job = await handler.dispatchAutomatic({ classRef: 'class:9', selector: { type: 'month', yearMonth: '2026-08' }, roster, context: { requestId: 'request:automatic', correlationId: 'correlation:automatic', occurredAt: '2026-08-29T00:00:00.000Z' } })
  await handler.process(job.jobRef)
  assert.equal(learnerReads, 0)
  assert.equal((await store.findSystemJob(job.requester?.kind === 'system' ? job.requester.businessKey : ''))?.status, 'failed')
})

test('class review job persists one immutable input cut, replays same input, and appends a changed revision', async () => {
  let learnerHash = 'a'.repeat(64)
  const store = new InMemoryClassTeachingReviewJobStore()
  const handler = new ClassTeachingReviewJobHandler(
    { async normalizeClosedPeriod() { return normalizedClosedRange() } },
    { async captureAuthorizedClassRoster() { return { classRef: 'class:9', learnerRefs: ['student:2'] as Array<`student:${number}`>, rosterRevision: 'b'.repeat(64), accessAuditRef: 'learning-access-audit:1' } } },
    { async capture() { return { schemaVersion: 1 as const, rosterRevision: 'b'.repeat(64), sourceFenceVersion: 'c'.repeat(64), inputSetHash: learnerHash, learnerCount: 1, coveredLearnerCount: 1, insufficientDataCount: 0, activityCount: 3, behaviorCounts: {}, contentCoverageCount: 0, knowledgePointCoverageCount: 0 } } },
    { async read() { return { completedTaskCount: 1, pendingTaskCount: 0, skippedTaskCount: 0, cohortAtClose: emptyCohortAtClose, effectAtClose: emptyEffectAtClose, snapshotVersion: 'd'.repeat(64) } } },
    store,
  )
  const first = await handler.dispatch(command('one')); await handler.process(first.jobRef)
  const original = (await store.findJob('teacher:7', 'one'))!
  assert.equal(original.status, 'completed')
  assert.equal(store.reviewHistory().length, 1)
  const replay = await handler.dispatch(command('two')); await handler.process(replay.jobRef)
  assert.equal(store.reviewHistory().length, 1)
  assert.equal((await store.findJob('teacher:7', 'two'))?.reviewRef, original.reviewRef)
  learnerHash = 'e'.repeat(64)
  const revised = await handler.dispatch(command('three')); await handler.process(revised.jobRef)
  assert.equal(store.reviewHistory().length, 2)
  assert.deepEqual(store.reviewHistory().map(item => [item.revision, item.revisionOfRef]), [[1, undefined], [2, original.reviewRef]])
  learnerHash = 'a'.repeat(64)
  const historicalReplay = await handler.dispatch(command('four')); await handler.process(historicalReplay.jobRef)
  assert.equal(store.reviewHistory().length, 2)
  assert.equal((await store.findJob('teacher:7', 'four'))?.reviewRef, original.reviewRef)
  assert.deepEqual((await store.history('class:9')).map(item => item.revision), [2, 1])
})

test('the sole PeriodicSummary pump drains a bounded set of pending class-review jobs', async () => {
  const store = new InMemoryClassTeachingReviewJobStore()
  const handler = new ClassTeachingReviewJobHandler(
    { async normalizeClosedPeriod() { return normalizedClosedRange() } },
    { async captureAuthorizedClassRoster() { return { classRef: 'class:9', learnerRefs: [] as Array<`student:${number}`>, rosterRevision: 'b'.repeat(64), accessAuditRef: 'learning-access-audit:1' } } },
    { async capture() { return { schemaVersion: 1 as const, rosterRevision: 'b'.repeat(64), sourceFenceVersion: 'c'.repeat(64), inputSetHash: 'd'.repeat(64), learnerCount: 0, coveredLearnerCount: 0, insufficientDataCount: 0, activityCount: 0, behaviorCounts: {}, contentCoverageCount: 0, knowledgePointCoverageCount: 0 } } },
    { async read() { return { completedTaskCount: 0, pendingTaskCount: 0, skippedTaskCount: 0, cohortAtClose: emptyCohortAtClose, effectAtClose: emptyEffectAtClose, snapshotVersion: 'e'.repeat(64) } } }, store,
  )
  const first = await handler.dispatch(command('pump-one'))
  const second = await handler.dispatch(command('pump-two'))
  await handler.recover(1)
  assert.equal([await store.findJob('teacher:7', 'pump-one'), await store.findJob('teacher:7', 'pump-two')].filter(job => job?.status === 'completed').length, 1)
  await handler.recover(1)
  assert.equal((await store.findJob('teacher:7', 'pump-one'))?.status, 'completed')
  assert.equal((await store.findJob('teacher:7', 'pump-two'))?.status, 'completed')
  assert.notEqual(first.jobRef, second.jobRef)

  await handler.dispatch(command('pump-three'))
  const calls: string[] = []
  const pump = new PeriodicLearningSummaryPump({ async recover() { calls.push('learner') } } as any, handler)
  await (pump as any).drain()
  assert.deepEqual(calls, ['learner'])
  assert.equal((await store.findJob('teacher:7', 'pump-three'))?.status, 'completed')
})

test('class review job failure leaves no review half-product', async () => {
  const store = new InMemoryClassTeachingReviewJobStore()
  const handler = new ClassTeachingReviewJobHandler(
    { async normalizeClosedPeriod() { return normalizedClosedRange() } },
    { async captureAuthorizedClassRoster() { return { classRef: 'class:9', learnerRefs: [] as Array<`student:${number}`>, rosterRevision: 'b'.repeat(64), accessAuditRef: 'learning-access-audit:1' } } },
    { async capture() { throw new Error('dependency failure') } },
    { async read() { throw new Error('must not read after failed learner cut') } }, store,
  )
  const job = await handler.dispatch(command('failure')); await handler.process(job.jobRef)
  assert.equal((await store.findJob('teacher:7', 'failure'))?.status, 'pending')
  assert.equal(store.reviewHistory().length, 0)
})

test('class review Job claim is a single pending-state receipt and a completed replay carries its review reference', async () => {
  const store = new InMemoryClassTeachingReviewJobStore()
  const handler = new ClassTeachingReviewJobHandler(
    { async normalizeClosedPeriod() { return normalizedClosedRange() } },
    { async captureAuthorizedClassRoster() { return { classRef: 'class:9', learnerRefs: [] as Array<`student:${number}`>, rosterRevision: 'b'.repeat(64), accessAuditRef: 'learning-access-audit:1' } } },
    { async capture() { return { schemaVersion: 1 as const, rosterRevision: 'b'.repeat(64), sourceFenceVersion: 'c'.repeat(64), inputSetHash: 'd'.repeat(64), learnerCount: 0, coveredLearnerCount: 0, insufficientDataCount: 0, activityCount: 0, behaviorCounts: {}, contentCoverageCount: 0, knowledgePointCoverageCount: 0 } } },
    { async read() { return { completedTaskCount: 0, pendingTaskCount: 0, skippedTaskCount: 0, cohortAtClose: emptyCohortAtClose, effectAtClose: emptyEffectAtClose, snapshotVersion: 'e'.repeat(64) } } }, store,
  )
  const dispatched = await handler.dispatch(command('claim'))
  const [first, second] = await Promise.all([store.claim({ jobRef: dispatched.jobRef, owner: 'worker:1' }), store.claim({ jobRef: dispatched.jobRef, owner: 'worker:2' })])
  assert.equal(Boolean(first) !== Boolean(second), true)
  await store.fail(first!, 'retry')
  const retry = await handler.dispatch(command('completed')); await handler.process(retry.jobRef)
  const replay = await handler.dispatch(command('completed'))
  assert.equal(replay.reviewRef, (await store.findJob('teacher:7', 'completed'))?.reviewRef)
})

test('class review re-checks authorization before reading a frozen owner input and permanently fails revoked access', async () => {
  let captures = 0
  let learnerReads = 0
  const store = new InMemoryClassTeachingReviewJobStore()
  const handler = new ClassTeachingReviewJobHandler(
    { async normalizeClosedPeriod() { return normalizedClosedRange() } },
    { async captureAuthorizedClassRoster() { captures += 1; if (captures > 1) throw Object.assign(new Error('revoked'), { code: 'forbidden' }); return { classRef: 'class:9', learnerRefs: [] as Array<`student:${number}`>, rosterRevision: 'b'.repeat(64), accessAuditRef: 'learning-access-audit:1' } } },
    { async capture() { learnerReads += 1; throw new Error('must not read') } },
    { async read() { throw new Error('must not read') } }, store,
  )
  const job = await handler.dispatch(command('revoked')); await handler.process(job.jobRef)
  assert.equal(learnerReads, 0)
  assert.equal((await store.findJob('teacher:7', 'revoked'))?.status, 'failed')
})

test('class review migration keeps additive identity FKs and state constraints', () => {
  const migration = readFileSync('prisma/migrations/20260829230000_add_class_teaching_review_jobs/migration.sql', 'utf8')
  const recoveryMigration = readFileSync('prisma/migrations/20260829233000_add_class_teaching_review_job_leases/migration.sql', 'utf8')
  assert.match(migration, /teacher_id_fkey.*"users"/)
  assert.match(migration, /class_id_fkey.*"classes"/)
  assert.match(migration, /status.*'pending'.*'processing'.*'completed'.*'failed'/)
  assert.match(migration, /revision" > 0/)
  assert.match(recoveryMigration, /status_next_attempt_at_id_idx/)
  assert.doesNotMatch(recoveryMigration, /DROP INDEX/)
  const automationMigration = readFileSync('prisma/migrations/20260830130000_add_class_teaching_review_automation_foundation/migration.sql', 'utf8')
  assert.match(automationMigration, /requested_by_kind[\s\S]*'teacher'[\s\S]*'system'/)
  assert.match(automationMigration, /ALTER COLUMN "teacher_id" DROP NOT NULL/)
  assert.match(automationMigration, /system_business_key/)
  assert.match(automationMigration, /class_teaching_review_automation_cursors/)
  assert.match(automationMigration, /class_teaching_review_refresh_intents/)
  const systemRosterMigration = readFileSync('prisma/migrations/20260830150000_add_system_class_roster_eligibility_receipts/migration.sql', 'utf8')
  assert.match(systemRosterMigration, /system_class_roster_eligibility_receipts/)
  assert.match(systemRosterMigration, /actor_ref.*system:periodic-summary/)
  assert.match(systemRosterMigration, /decision.*'allow'.*'deny'/)
  assert.doesNotMatch(systemRosterMigration, /audit_logs|user_id/)
})

test('Prisma review leases own their clock inside each transaction', () => {
  const source = readFileSync('src/learning-core/periodic-summary/adapters/prisma-class-teaching-review-job-store.ts', 'utf8')
  assert.match(source, /SELECT transaction_timestamp\(\) AS now/)
  assert.match(source, /status: 'pending', nextAttemptAt: \{ lte: now \}/)
  assert.doesNotMatch(source, /nextAttemptAt: null/)
  assert.match(source, /async claim\(input: \{ jobRef: string; owner: string \}\)/)
  assert.match(source, /async renew\(jobValue: ClassTeachingReviewJob\)/)
  assert.match(source, /async saveCheckpoint\(jobValue: ClassTeachingReviewJob, checkpoint: ClassTeachingReviewCheckpoint\)/)
  assert.doesNotMatch(source, /input\.now|leaseExpiresAt: new Date\(input/)
})

test('class review P2002 create race re-reads the canonical idempotency receipt', async () => {
  class P2002AfterInsertStore extends InMemoryClassTeachingReviewJobStore {
    override async createJob(value: any) { await super.createJob(value); throw Object.assign(new Error('duplicate'), { code: 'P2002' }) }
  }
  const store = new P2002AfterInsertStore()
  const handler = new ClassTeachingReviewJobHandler(
    { async normalizeClosedPeriod() { return normalizedClosedRange() } },
    { async captureAuthorizedClassRoster() { return { classRef: 'class:9', learnerRefs: [] as Array<`student:${number}`>, rosterRevision: 'b'.repeat(64), accessAuditRef: 'learning-access-audit:1' } } },
    { async capture() { throw new Error('not reached') } }, { async read() { throw new Error('not reached') } }, store,
  )
  const receipt = await handler.dispatch(command('p2002'))
  assert.equal(receipt.jobRef, (await store.findJob('teacher:7', 'p2002'))?.jobRef)
})

test('class review leases reject a live second worker, reclaim expiry, and prevent stale writes', async () => {
  let now = new Date('2026-08-29T00:00:00.000Z')
  const store = new InMemoryClassTeachingReviewJobStore(() => now)
  const job: any = { jobRef: 'class-teaching-review-job:lease', teacherRef: 'teacher:7', fingerprint: 'a'.repeat(64), idempotencyKey: 'lease', roster: { classRef: 'class:9', learnerRefs: [], rosterRevision: 'b'.repeat(64), accessAuditRef: 'learning-access-audit:1' }, localStart: '2026-08-01', localEnd: '2026-08-07', timezone: 'Asia/Shanghai', timezoneSource: 'system_default', calendarPolicyVersion: 1, authorizationContext: { requestId: 'r', correlationId: 'c', occurredAt: '2026-08-29T00:00:00.000Z' }, occurredFrom: '2026-07-31T16:00:00.000Z', occurredBefore: '2026-08-07T16:00:00.000Z', status: 'pending', attempts: 0 }
  await store.createJob(job)
  const first = await store.claim({ jobRef: job.jobRef, owner: 'worker:one' })
  now = new Date('2026-08-29T00:00:01.000Z')
  const renewed = await store.renew(first!)
  assert.equal(renewed?.leaseExpiresAt, '2026-08-29T00:00:31.000Z')
  assert.equal(await store.claim({ jobRef: job.jobRef, owner: 'worker:two' }), null)
  now = new Date('2026-08-29T00:00:32.000Z')
  const reclaimed = await store.claim({ jobRef: job.jobRef, owner: 'worker:two' })
  assert.equal(reclaimed?.leaseOwner, 'worker:two')
  await assert.rejects(store.saveCheckpoint(first!, {} as any), /stale_lease/)
  const checkpoint: any = { inputSetHash: 'c'.repeat(64) }
  const checkpointed = await store.saveCheckpoint(reclaimed!, checkpoint)
  await store.saveCheckpoint(checkpointed, checkpoint)
  await assert.rejects(store.saveCheckpoint(checkpointed, { inputSetHash: 'd'.repeat(64) } as any), /checkpoint_conflict/)
  await store.fail(checkpointed, 'retry')
  now = new Date('2026-08-29T00:00:34.000Z')
  const finalAttempt = await store.claim({ jobRef: job.jobRef, owner: 'worker:three' })
  await store.fail(finalAttempt!, 'retry')
  assert.equal((await store.findJob('teacher:7', 'lease'))?.status, 'failed')
  now = new Date('2026-08-29T00:01:00.000Z')
  assert.equal(await store.claim({ jobRef: job.jobRef, owner: 'worker:four' }), null)
})

test('class review retry reuses a persisted checkpoint and stops after maximum attempts', async () => {
  class FlakyStore extends InMemoryClassTeachingReviewJobStore { private failed = false; override async finalize(input: any) { if (!this.failed) { this.failed = true; throw new Error('crash after checkpoint') } return super.finalize(input) } }
  let now = new Date('2026-08-29T00:00:00.000Z')
  const store = new FlakyStore(() => now); let reads = 0
  const handler = new ClassTeachingReviewJobHandler(
    { async normalizeClosedPeriod() { return normalizedClosedRange() } },
    { async captureAuthorizedClassRoster() { return { classRef: 'class:9', learnerRefs: [] as Array<`student:${number}`>, rosterRevision: 'b'.repeat(64), accessAuditRef: 'learning-access-audit:1' } } },
    { async capture() { reads += 1; return { schemaVersion: 1 as const, rosterRevision: 'b'.repeat(64), sourceFenceVersion: 'c'.repeat(64), inputSetHash: 'd'.repeat(64), learnerCount: 0, coveredLearnerCount: 0, insufficientDataCount: 0, activityCount: 0, behaviorCounts: {}, contentCoverageCount: 0, knowledgePointCoverageCount: 0 } } },
    { async read() { reads += 1; return { completedTaskCount: 0, pendingTaskCount: 0, skippedTaskCount: 0, cohortAtClose: emptyCohortAtClose, effectAtClose: emptyEffectAtClose, snapshotVersion: 'e'.repeat(64) } } }, store,
  )
  const dispatched = await handler.dispatch(command('checkpoint-retry'))
  await handler.process(dispatched.jobRef, 'worker:one')
  now = new Date('2026-08-29T00:00:02.000Z')
  await handler.process(dispatched.jobRef, 'worker:two')
  assert.equal(reads, 2)
  assert.equal((await store.findJob('teacher:7', 'checkpoint-retry'))?.status, 'completed')
})
