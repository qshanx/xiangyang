import * as assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { assertObjectSubset } from './support/assert-object-subset'
import { InMemoryTeacherPaperBatchPermitStore } from '../src/learning-core/access/adapters/in-memory/in-memory-teacher-paper-batch-permit-store'
import { TeacherPaperBatchPermitOwner } from '../src/learning-core/access/implementation/teacher-paper-batch-permit-owner'
import { InMemoryPaperAssessmentBatchStore } from '../src/learning-core/adapters/in-memory/in-memory-paper-assessment-batch-store'
import { PaperAssessmentBatchHandler } from '../src/learning-core/implementation/paper-assessment-batch-handler'
import { PaperAssessmentBatchIntakeOrchestrator } from '../src/learning-core/implementation/paper-assessment-batch-intake-orchestrator'

const actor = { actorId: 'teacher:7', activeRole: 'teacher' as const }
const scope = {
  classRef: 'class:8' as const,
  unitRef: 'lesson:9' as const,
  teachingScopeRef: 'course-content-binding:11111111-1111-4111-8111-111111111111' as const,
  learnerRefs: ['student:10', 'student:11'] as Array<`student:${number}`>,
  requestFingerprint: 'a'.repeat(64),
  businessKey: 'teacher-paper-batch:7:intake:1',
}
const batchRef = 'paper-assessment-batch:22222222-2222-4222-8222-222222222222'

describe('PaperAssessmentBatchIntakeOrchestrator', () => {
  it('claims exact trusted scope, creates once, consumes, and returns the same batch on replay', async () => {
    const permits = new TeacherPaperBatchPermitOwner(new InMemoryTeacherPaperBatchPermitStore(), () => new Date('2029-01-01T00:00:00.000Z'))
    const batches = new PaperAssessmentBatchHandler(new InMemoryPaperAssessmentBatchStore())
    const intake = new PaperAssessmentBatchIntakeOrchestrator(permits, batches)
    const issued = await permits.issue({ actor, ...scope, expiresAt: new Date('2030-01-01T00:00:00.000Z') })
    const command = { actor, permitRef: issued.permit.permitRef, credential: issued.credential!, expectedPermitVersion: 1, batchRef, ...scope }

    const first = await intake.intake(command)
    const replay = await intake.intake(command)

    assert.deepStrictEqual(first.batch.items.map(item => item.learnerRef), scope.learnerRefs)
    assert.deepStrictEqual(replay, { batch: first.batch, replayed: true })
    assert.strictEqual((await permits.read(actor, issued.permit.permitRef)).consumedBatchRef, batchRef)
  })

  it('fails closed when a consumed permit is replayed with a different trusted member or batch ref', async () => {
    const permits = new TeacherPaperBatchPermitOwner(new InMemoryTeacherPaperBatchPermitStore(), () => new Date('2029-01-01T00:00:00.000Z'))
    const intake = new PaperAssessmentBatchIntakeOrchestrator(permits, new PaperAssessmentBatchHandler(new InMemoryPaperAssessmentBatchStore()))
    const issued = await permits.issue({ actor, ...scope, expiresAt: new Date('2030-01-01T00:00:00.000Z') })
    const command = { actor, permitRef: issued.permit.permitRef, credential: issued.credential!, expectedPermitVersion: 1, batchRef, ...scope }
    await intake.intake(command)

    await assert.rejects(intake.intake({ ...command, learnerRefs: ['student:11', 'student:10'] }), { code: 'idempotency_conflict' })
    await assert.rejects(intake.intake({ ...command, batchRef: 'paper-assessment-batch:33333333-3333-4333-8333-333333333333' }), { code: 'idempotency_conflict' })
  })

  it('does not recover a claimed permit into a batch after its expiry', async () => {
    const permits = new TeacherPaperBatchPermitOwner(new InMemoryTeacherPaperBatchPermitStore(), () => new Date('2029-01-01T00:00:00.000Z'))
    const batches = new PaperAssessmentBatchHandler(new InMemoryPaperAssessmentBatchStore())
    const intake = new PaperAssessmentBatchIntakeOrchestrator(permits, batches, () => new Date('2031-01-01T00:00:00.000Z'))
    const issued = await permits.issue({ actor, ...scope, expiresAt: new Date('2030-01-01T00:00:00.000Z') })
    await permits.claim({ actor, permitRef: issued.permit.permitRef, credential: issued.credential!, expectedVersion: 1, ...scope })

    await assert.rejects(intake.recoverClaimed(issued.permit.permitRef, batchRef), { code: 'invalid_state' })
    await assert.rejects(batches.read({ actorId: 'teacher:7', role: 'teacher' }, batchRef), { code: 'not_found' })
  })

  it('creates and replays a sealed reviewed-whole-paper batch without a lesson ref', async () => {
    const permits = new TeacherPaperBatchPermitOwner(new InMemoryTeacherPaperBatchPermitStore(), () => new Date('2029-01-01T00:00:00.000Z'))
    const batches = new PaperAssessmentBatchHandler(new InMemoryPaperAssessmentBatchStore())
    const intake = new PaperAssessmentBatchIntakeOrchestrator(permits, batches)
    const wholeScope = {
      classRef: scope.classRef,
      assessmentKind: 'reviewed_whole_paper' as const,
      bindingRef: scope.teachingScopeRef,
      courseRef: 'course:12' as const,
      teachingScopeRef: scope.teachingScopeRef,
      learnerRefs: scope.learnerRefs,
      requestFingerprint: 'b'.repeat(64),
      businessKey: 'teacher-paper-batch:7:whole-paper:1',
    }
    const issued = await permits.issue({ actor, ...wholeScope, expiresAt: new Date('2030-01-01T00:00:00.000Z') })
    const command = { actor, permitRef: issued.permit.permitRef, credential: issued.credential!, expectedPermitVersion: 1, batchRef, ...wholeScope }
    const first = await intake.intake(command)
    const replay = await intake.intake(command)

    assertObjectSubset(first.batch, { assessmentKind: 'reviewed_whole_paper', bindingRef: scope.teachingScopeRef, courseRef: 'course:12' })
    assert.strictEqual('unitRef' in (first.batch), false)
    assert.strictEqual(replay.replayed, true)
  })
})
