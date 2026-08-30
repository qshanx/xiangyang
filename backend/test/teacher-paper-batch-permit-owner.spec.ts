import { InMemoryTeacherPaperBatchPermitStore } from '../src/learning-core/access/adapters/in-memory/in-memory-teacher-paper-batch-permit-store'
import { TeacherPaperBatchPermitOwner } from '../src/learning-core/access/implementation/teacher-paper-batch-permit-owner'

const actor = { actorId: 'teacher:7', activeRole: 'teacher' as const }
const learners = ['student:10', 'student:11'] as const
const scope = {
  classRef: 'class:8' as const,
  unitRef: 'lesson:9' as const,
  teachingScopeRef: 'course-content-binding:11111111-1111-4111-8111-111111111111' as const,
  learnerRefs: [...learners],
  requestFingerprint: 'a'.repeat(64),
  businessKey: 'teacher-paper-batch:7:recovery:1',
  expiresAt: new Date('2030-01-01T00:00:00.000Z'),
}

describe('TeacherPaperBatchPermitOwner', () => {
  it('returns a credential only on first issue and never exposes its hash', async () => {
    const owner = new TeacherPaperBatchPermitOwner(new InMemoryTeacherPaperBatchPermitStore(), () => new Date('2029-01-01T00:00:00.000Z'))
    const first = await owner.issue({ actor, ...scope })
    const replay = await owner.issue({ actor, ...scope })
    expect(first.credential).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(first.permit).not.toHaveProperty('credentialHash')
    expect(replay).toEqual(expect.objectContaining({ replayed: true }))
    expect(replay).not.toHaveProperty('credential')
  })

  it('claims only the exact ordered scope, replays it, and recovers without plaintext', async () => {
    const owner = new TeacherPaperBatchPermitOwner(new InMemoryTeacherPaperBatchPermitStore(), () => new Date('2029-01-01T00:00:00.000Z'))
    const issued = await owner.issue({ actor, ...scope })
    const credential = issued.credential!
    const claim = { actor, permitRef: issued.permit.permitRef, ...scope, credential, expectedVersion: 1 }
    const first = await owner.claim(claim)
    const replay = await owner.claim(claim)
    expect(first.permit.status).toBe('claimed')
    expect(replay.replayed).toBe(true)
    await expect(owner.claim({ ...claim, learnerRefs: [...learners].reverse() })).rejects.toMatchObject({ code: 'idempotency_conflict' })
    const recovery = await owner.recovery(issued.permit.permitRef)
    expect(recovery).toEqual(expect.objectContaining({ learnerRefs: [...learners], businessKey: scope.businessKey }))
    expect(recovery).not.toHaveProperty('credentialHash')
  })

  it('finalizes the claimed permit with a stable consumed replay', async () => {
    const owner = new TeacherPaperBatchPermitOwner(new InMemoryTeacherPaperBatchPermitStore(), () => new Date('2029-01-01T00:00:00.000Z'))
    const issued = await owner.issue({ actor, ...scope })
    await owner.claim({ actor, permitRef: issued.permit.permitRef, ...scope, credential: issued.credential!, expectedVersion: 1 })
    const input = { permitRef: issued.permit.permitRef, expectedVersion: 2, batchRef: 'paper-assessment-batch:22222222-2222-4222-8222-222222222222' }
    expect((await owner.consume(input)).permit.status).toBe('consumed')
    expect((await owner.consume(input)).replayed).toBe(true)
  })

  it('rejects a replayed claim after the permit expiry', async () => {
    const store = new InMemoryTeacherPaperBatchPermitStore()
    const issueOwner = new TeacherPaperBatchPermitOwner(store, () => new Date('2029-01-01T00:00:00.000Z'))
    const issued = await issueOwner.issue({ actor, ...scope })
    const claim = { actor, permitRef: issued.permit.permitRef, ...scope, credential: issued.credential!, expectedVersion: 1 }
    await issueOwner.claim(claim)
    const expiredClockOwner = new TeacherPaperBatchPermitOwner(store, () => new Date('2031-01-01T00:00:00.000Z'))
    await expect(expiredClockOwner.claim(claim)).rejects.toMatchObject({ code: 'invalid_state' })
  })
})
