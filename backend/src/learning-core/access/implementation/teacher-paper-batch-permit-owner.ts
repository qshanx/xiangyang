import { randomUUID } from 'node:crypto'
import { LearningCoreError } from '../../public/v1'
import { issueTeacherPaperBatchCredential, teacherPaperBatchCredentialHash } from './teacher-paper-batch-permit-credential'
import type { TeacherPaperBatchPermitStore } from './teacher-paper-batch-permit-store'
import type { TeacherPaperBatchPermitClaimInput, TeacherPaperBatchPermitIssue, TeacherPaperBatchPermitState } from './teacher-paper-batch-permit-state'

type TeacherActor = { actorId: string, activeRole: 'teacher' }
type SafePermit = Omit<TeacherPaperBatchPermitState, 'credentialHash'>

/** LearningAccess-private owner. Authorization/roster validation is deliberately deferred to its future caller. */
export class TeacherPaperBatchPermitOwner {
  constructor(private readonly permits: TeacherPaperBatchPermitStore, private readonly now: () => Date = () => new Date()) {}

  async issue(input: Omit<TeacherPaperBatchPermitIssue, 'permitRef' | 'actorRef' | 'activeRole' | 'credentialHash'> & { actor: TeacherActor }): Promise<{ permit: SafePermit, credential?: string, replayed: boolean }> {
    const actorRef = this.teacher(input.actor)
    if (!(input.expiresAt instanceof Date) || Number.isNaN(input.expiresAt.getTime()) || input.expiresAt.getTime() <= this.now().getTime()) {
      throw new LearningCoreError('invalid_command', '批次授权过期时间无效')
    }
    const credential = issueTeacherPaperBatchCredential()
    let result: Awaited<ReturnType<TeacherPaperBatchPermitStore['issue']>>
    try {
      result = await this.permits.issue({
        permitRef: `teacher-paper-batch-permit:${randomUUID()}`,
        actorRef,
        activeRole: 'teacher',
        classRef: input.classRef,
        teachingScopeRef: input.teachingScopeRef,
        assessmentKind: input.assessmentKind ?? 'micro_3',
        ...(input.assessmentKind === 'reviewed_whole_paper'
          ? { bindingRef: input.bindingRef, courseRef: input.courseRef }
          : { unitRef: input.unitRef }),
        learnerRefs: input.learnerRefs,
        requestFingerprint: input.requestFingerprint,
        businessKey: input.businessKey,
        expiresAt: input.expiresAt,
        credentialHash: teacherPaperBatchCredentialHash(credential),
      } as TeacherPaperBatchPermitIssue)
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('invalid_command', '批次授权签发输入无效')
    }
    return { permit: this.safe(result.permit), ...(result.replayed ? {} : { credential }), replayed: result.replayed }
  }

  async claim(input: Omit<TeacherPaperBatchPermitClaimInput, 'actorRef' | 'activeRole' | 'claimedAt'> & { actor: TeacherActor }): Promise<{ permit: SafePermit, replayed: boolean }> {
    const result = await this.permits.claim({ ...input, actorRef: this.teacher(input.actor), activeRole: 'teacher', claimedAt: this.now() })
    return { permit: this.safe(result.permit), replayed: result.replayed }
  }

  async recovery(permitRef: string) { return this.permits.recovery(permitRef) }

  /** Internal bridge read: a teacher can inspect only their own already-safe permit metadata. */
  async read(actor: TeacherActor, permitRef: string): Promise<SafePermit> {
    const actorRef = this.teacher(actor)
    const permit = await this.permits.find(permitRef)
    if (!permit || permit.actorRef !== actorRef) throw new LearningCoreError('not_found', '批次授权不存在')
    return this.safe(permit)
  }

  async consume(input: { permitRef: string, expectedVersion: number, batchRef: string }) {
    const result = await this.permits.consume({ ...input, consumedAt: this.now() })
    return { permit: this.safe(result.permit), replayed: result.replayed }
  }

  private teacher(actor: TeacherActor): `teacher:${number}` {
    if (!actor || actor.activeRole !== 'teacher' || !/^teacher:[1-9]\d*$/.test(actor.actorId)) {
      throw new LearningCoreError('forbidden', '需要有效教师当前角色')
    }
    return actor.actorId as `teacher:${number}`
  }

  private safe(permit: TeacherPaperBatchPermitState): SafePermit {
    const { credentialHash: _credentialHash, ...safe } = permit
    return { ...safe, learnerRefs: [...safe.learnerRefs] }
  }
}
