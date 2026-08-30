import { LearningCoreError } from '../../../public/v1'
import { matchesTeacherPaperBatchCredentialHash, teacherPaperBatchCredentialHash } from '../../implementation/teacher-paper-batch-permit-credential'
import type { TeacherPaperBatchPermitStore } from '../../implementation/teacher-paper-batch-permit-store'
import {
  claimTeacherPaperBatchPermit,
  consumeTeacherPaperBatchPermit,
  createTeacherPaperBatchPermit,
  decodeTeacherPaperBatchPermit,
  expireTeacherPaperBatchPermit,
  recoveryTeacherPaperBatchPermit,
  revokeTeacherPaperBatchPermit,
  sameTeacherPaperBatchPermitIssue,
  type TeacherPaperBatchPermitState,
} from '../../implementation/teacher-paper-batch-permit-state'

/** In-memory LearningAccess permit store with no retained plaintext credential. */
export class InMemoryTeacherPaperBatchPermitStore implements TeacherPaperBatchPermitStore {
  private readonly permits = new Map<string, TeacherPaperBatchPermitState>()
  private readonly permitRefByBusinessKey = new Map<string, string>()

  async issue(input: Parameters<TeacherPaperBatchPermitStore['issue']>[0]) {
    const created = createTeacherPaperBatchPermit(input)
    const existingRef = this.permitRefByBusinessKey.get(created.businessKey)
    if (existingRef) {
      const existing = this.permits.get(existingRef)
      if (!existing || !sameTeacherPaperBatchPermitIssue(existing, created)) {
        throw new LearningCoreError('idempotency_conflict', '批次授权恢复键已用于不同请求')
      }
      return { permit: this.copy(existing), replayed: true }
    }
    if (this.permits.has(created.permitRef)) throw new LearningCoreError('idempotency_conflict', '批次授权引用已被使用')
    this.permits.set(created.permitRef, this.copy(created))
    this.permitRefByBusinessKey.set(created.businessKey, created.permitRef)
    return { permit: this.copy(created), replayed: false }
  }

  async find(permitRef: string) {
    const permit = this.permits.get(permitRef)
    return permit ? this.copy(permit) : undefined
  }

  async claim(input: Parameters<TeacherPaperBatchPermitStore['claim']>[0]) {
    const current = this.permits.get(input.permitRef)
    if (!current) throw new LearningCoreError('not_found', '批次授权不存在')
    if (!matchesTeacherPaperBatchCredentialHash(current.credentialHash, input.credential)) {
      throw new LearningCoreError('idempotency_conflict', '批次授权凭证或请求不匹配')
    }
    try {
      const result = claimTeacherPaperBatchPermit(current, { ...input, credentialHash: teacherPaperBatchCredentialHash(input.credential) })
      this.permits.set(current.permitRef, this.copy(result.permit))
      return { permit: this.copy(result.permit), replayed: result.replayed }
    } catch (error) {
      throw this.transitionError(error, '批次授权领取冲突')
    }
  }

  async consume(input: Parameters<TeacherPaperBatchPermitStore['consume']>[0]) {
    return this.transition(input.permitRef, current => consumeTeacherPaperBatchPermit(current, input), '批次授权收口冲突')
  }

  async recovery(permitRef: string) {
    const current = this.permits.get(permitRef)
    if (!current) throw new LearningCoreError('not_found', '批次授权不存在')
    try {
      return recoveryTeacherPaperBatchPermit(this.copy(current))
    } catch (error) {
      throw this.transitionError(error, '批次授权不可恢复')
    }
  }

  async expire(input: Parameters<TeacherPaperBatchPermitStore['expire']>[0]) {
    const result = await this.transition(input.permitRef, current => ({ permit: expireTeacherPaperBatchPermit(current, input), replayed: false }), '批次授权过期状态冲突')
    return result.permit
  }

  async revoke(input: Parameters<TeacherPaperBatchPermitStore['revoke']>[0]) {
    const result = await this.transition(input.permitRef, current => ({ permit: revokeTeacherPaperBatchPermit(current, input.expectedVersion), replayed: false }), '批次授权撤销状态冲突')
    return result.permit
  }

  private async transition(
    permitRef: string,
    transform: (current: TeacherPaperBatchPermitState) => { permit: TeacherPaperBatchPermitState, replayed: boolean },
    message: string,
  ) {
    const current = this.permits.get(permitRef)
    if (!current) throw new LearningCoreError('not_found', '批次授权不存在')
    try {
      const result = transform(current)
      this.permits.set(permitRef, this.copy(result.permit))
      return { permit: this.copy(result.permit), replayed: result.replayed }
    } catch (error) {
      throw this.transitionError(error, message)
    }
  }

  private copy(permit: TeacherPaperBatchPermitState): TeacherPaperBatchPermitState {
    return decodeTeacherPaperBatchPermit({
      ...permit,
      learnerRefs: [...permit.learnerRefs],
      expiresAt: new Date(permit.expiresAt.getTime()),
      ...(permit.claimedAt ? { claimedAt: new Date(permit.claimedAt.getTime()) } : {}),
      ...(permit.consumedAt ? { consumedAt: new Date(permit.consumedAt.getTime()) } : {}),
    })
  }

  private transitionError(error: unknown, message: string): LearningCoreError {
    if (error instanceof LearningCoreError) return error
    if (error instanceof Error && error.message === 'teacher_paper_batch_permit_claim_conflict') {
      return new LearningCoreError('idempotency_conflict', '批次授权凭证或请求不匹配')
    }
    return new LearningCoreError('invalid_state', message)
  }
}
