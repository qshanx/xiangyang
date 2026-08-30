import { createHash, randomUUID } from 'node:crypto'
import type { ContentCatalog, TeacherAssignableScope } from '../content/public/v1'
import { LearningCoreError } from '../public/v1'
import { TeacherPaperBatchPermitOwner } from '../access/implementation/teacher-paper-batch-permit-owner'
import type { PaperIntakeAssetOwner } from '../learning-asset/paper-intake-asset-owner'
import { PaperAssessmentBatchHandler } from './paper-assessment-batch-handler'
import { PaperAssessmentBatchIntakeOrchestrator } from './paper-assessment-batch-intake-orchestrator'
import type { PaperAssessmentBatchItemState, PaperAssessmentBatchState } from './paper-assessment-batch-state'
import type { ReviewedWholePaperIntake } from './reviewed-whole-paper-intake'

type TeacherActor = { actorId: `teacher:${number}`, role: 'teacher' }
type CommandContext = { requestId: string, correlationId: string, idempotencyKey: string, occurredAt: string }
type Catalog = Pick<ContentCatalog, 'listTeacherAssignableScopes' | 'resolveTeacherPaperScope'>
type Intake = Pick<ReviewedWholePaperIntake, 'admit'>
type Assets = Pick<PaperIntakeAssetOwner, 'stagePaperIntake'>

export type ReviewedWholePaperBatchCreateCommand = {
  actor: TeacherActor
  classRef: `class:${number}`
  bindingRef: `course-content-binding:${string}`
  courseRef: `course:${number}`
  learnerRefs: Array<`student:${number}`>
  context: CommandContext
}

/**
 * Private composition for the teacher batch flow. The HTTP adapter may pass
 * only opaque refs and a multipart ingress; authorization, asset ownership,
 * permit recovery, and child linking stay in their existing owners.
 */
export class ReviewedWholePaperBatchCoordinator {
  constructor(
    private readonly content: Catalog,
    private readonly permits: TeacherPaperBatchPermitOwner,
    private readonly intake: PaperAssessmentBatchIntakeOrchestrator,
    private readonly batches: PaperAssessmentBatchHandler,
    private readonly assets: Assets,
    private readonly children: Intake,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async create(command: ReviewedWholePaperBatchCreateCommand): Promise<{ batch: PaperAssessmentBatchState, replayed: boolean }> {
    this.assertCreate(command)
    const scope = await this.authorizeScope(command)
    const requestFingerprint = this.fingerprint({ classRef: command.classRef, bindingRef: command.bindingRef, courseRef: command.courseRef, learnerRefs: command.learnerRefs })
    const businessKey = this.businessKey(command.actor.actorId, command.context.idempotencyKey)
    const issued = await this.permits.issue({
      actor: { actorId: command.actor.actorId, activeRole: 'teacher' },
      classRef: command.classRef,
      assessmentKind: 'reviewed_whole_paper',
      bindingRef: command.bindingRef,
      courseRef: command.courseRef,
      teachingScopeRef: command.bindingRef,
      learnerRefs: [...command.learnerRefs],
      requestFingerprint,
      businessKey,
      // Permit issue compares every persisted field on replay. Anchor the
      // server-owned 24-hour window to an hour so normal retry requests keep
      // the same sealed expiry without allowing clients to choose it.
      expiresAt: this.permitExpiry(),
    })
    const batchRef = this.batchRef(businessKey)
    if (issued.replayed) {
      const permit = await this.permits.read({ actorId: command.actor.actorId, activeRole: 'teacher' }, issued.permit.permitRef)
      if (permit.status === 'claimed') {
        const batch = await this.intake.recoverClaimed(permit.permitRef, batchRef)
        return { batch, replayed: true }
      }
      if (permit.status === 'consumed' && permit.consumedBatchRef === batchRef) {
        return { batch: await this.batches.read(command.actor, batchRef), replayed: true }
      }
      throw new LearningCoreError('dependency_unavailable', '试卷批次创建正在恢复')
    }
    if (!issued.credential) throw new LearningCoreError('dependency_unavailable', '试卷批次授权凭证缺失')
    const created = await this.intake.intake({
      actor: { actorId: command.actor.actorId, activeRole: 'teacher' },
      permitRef: issued.permit.permitRef,
      credential: issued.credential,
      expectedPermitVersion: issued.permit.stateVersion,
      batchRef,
      classRef: command.classRef,
      assessmentKind: 'reviewed_whole_paper',
      bindingRef: command.bindingRef,
      courseRef: command.courseRef,
      teachingScopeRef: command.bindingRef,
      learnerRefs: [...command.learnerRefs],
      requestFingerprint,
      businessKey,
    })
    // The per-learner resolve has already proved the current assignment. Keep
    // its selected lesson private; upload uses it only to call the child owner.
    if (scope.bindingRef !== command.bindingRef) throw new LearningCoreError('invalid_state', '试卷批次范围已失效')
    return created
  }

  async upload(input: {
    actor: TeacherActor
    batchRef: string
    itemRef: string
    displayName: string
    declaredMimeType: string
    contentHash: string
    ingressRef: Parameters<Assets['stagePaperIntake']>[0]['ingressRef']
    context: CommandContext
  }): Promise<PaperAssessmentBatchState> {
    this.assertUpload(input)
    let batch = await this.batches.read(input.actor, input.batchRef)
    this.assertNotExpired(batch)
    if (batch.assessmentKind !== 'reviewed_whole_paper') throw new LearningCoreError('unsupported_assessment_kind', '该批次不接受整卷上传')
    const item = this.item(batch, input.itemRef)
    const scope = await this.authorizeExisting(batch, item.learnerRef, input.actor, input.context)
    if (item.phase !== 'awaiting_grant' && item.phase !== 'grant_issued' && item.phase !== 'asset_bound' && item.phase !== 'attempt_linked') {
      throw new LearningCoreError('invalid_state', '试卷批次成员不可上传')
    }
    if (item.phase === 'awaiting_grant') {
      batch = await this.batches.grantIssued(input.actor, {
        batchRef: batch.batchRef, itemRef: item.itemRef, expectedBatchVersion: batch.stateVersion, expectedItemVersion: item.itemVersion,
        activeGrantRef: `paper-assessment-grant:${randomUUID()}`, grantLeaseExpiresAt: this.grantLeaseExpiry(),
      })
    }
    const current = this.item(batch, input.itemRef)
    if (current.grantLeaseExpiresAt && current.grantLeaseExpiresAt.getTime() <= this.now().getTime()) {
      throw new LearningCoreError('invalid_state', '上传授权已过期，请重新创建批次')
    }
    const staged = await this.assets.stagePaperIntake({
      actor: { actorId: current.learnerRef, role: 'student' },
      idempotencyKey: this.uploadKey(batch.batchRef, current.itemRef),
      displayName: input.displayName,
      declaredMimeType: input.declaredMimeType,
      ingressRef: input.ingressRef,
    })
    if (current.phase === 'grant_issued') {
      batch = await this.batches.assetBound(input.actor, {
        batchRef: batch.batchRef, itemRef: current.itemRef, expectedBatchVersion: batch.stateVersion, expectedItemVersion: current.itemVersion,
        assetRef: staged.assetRef,
      })
    }
    const bound = this.item(batch, input.itemRef)
    const wholeBatch = this.wholeBatch(batch)
    const childRef = this.childRef(batch.batchRef, bound.itemRef)
    const admitted = await this.children.admit({
      actor: input.actor,
      attemptRef: childRef,
      learnerRef: bound.learnerRef,
      classRef: wholeBatch.classRef,
      courseRef: wholeBatch.courseRef,
      lessonRef: scope.lessonRef,
      bindingRef: wholeBatch.bindingRef,
      assetRef: staged.assetRef,
      assetContentHash: input.contentHash,
      context: input.context,
    })
    if (bound.phase === 'attempt_linked') return batch
    return this.batches.wholePaperChildLinked(input.actor, {
      batchRef: batch.batchRef, itemRef: bound.itemRef, expectedBatchVersion: batch.stateVersion, expectedItemVersion: bound.itemVersion,
      wholePaperChildRef: admitted.attemptRef,
    })
  }

  /** Called by the HTTP guard before Multer opens an ingress file. */
  async preflightUpload(input: { actor: TeacherActor, batchRef: string, itemRef: string, context: CommandContext }): Promise<void> {
    this.assertUpload({ ...input, displayName: 'server-paper', declaredMimeType: 'application/pdf', contentHash: '0'.repeat(64) })
    let batch = await this.batches.read(input.actor, input.batchRef)
    this.assertNotExpired(batch)
    if (batch.assessmentKind !== 'reviewed_whole_paper') throw new LearningCoreError('unsupported_assessment_kind', '该批次不接受整卷上传')
    const item = this.item(batch, input.itemRef)
    await this.authorizeExisting(batch, item.learnerRef, input.actor, input.context)
    if (item.phase === 'attempt_linked' || item.phase === 'asset_bound') return
    if (item.phase === 'grant_issued') {
      throw new LearningCoreError('invalid_state', '该学生试卷正在上传，请稍后重试', { retryAfterSeconds: 30 })
    }
    if (item.phase !== 'awaiting_grant') throw new LearningCoreError('invalid_state', '试卷批次成员不可上传')
    // The batch aggregate is locked/CASed by its owner. Therefore at most its
    // immutable itemCount (2..60) grants can exist and one item gets one grant.
    await this.batches.grantIssued(input.actor, {
      batchRef: batch.batchRef, itemRef: item.itemRef, expectedBatchVersion: batch.stateVersion,
      expectedItemVersion: item.itemVersion, activeGrantRef: `paper-assessment-grant:${randomUUID()}`, grantLeaseExpiresAt: this.grantLeaseExpiry(),
    })
  }

  private async authorizeScope(command: ReviewedWholePaperBatchCreateCommand): Promise<TeacherAssignableScope> {
    const scope = await this.findScope(command.actor, command.classRef, command.bindingRef, command.courseRef, command.context)
    if (!scope) throw new LearningCoreError('access_revoked', '教师试卷批次范围已失效')
    for (const learnerRef of command.learnerRefs) {
      const resolved = await this.content.resolveTeacherPaperScope({ actor: command.actor, classRef: command.classRef, learnerRef, lessonRef: scope.lessonRef, context: command.context })
      if (resolved.classRef !== command.classRef || resolved.learnerRef !== learnerRef || resolved.lessonRef !== scope.lessonRef
        || resolved.teachingScopeRef !== command.bindingRef || resolved.teachingScopeVersion !== scope.bindingVersion) {
        throw new LearningCoreError('access_revoked', '教师试卷批次范围已失效')
      }
    }
    return scope
  }

  private async findScope(actor: TeacherActor, classRef: `class:${number}`, bindingRef: `course-content-binding:${string}`, courseRef: `course:${number}`, context: CommandContext): Promise<TeacherAssignableScope | undefined> {
    let cursor: string | undefined
    const seen = new Set<string>()
    for (let pageNumber = 0; pageNumber < 100; pageNumber += 1) {
      const page = await this.content.listTeacherAssignableScopes({ actor, classRef, limit: 100, ...(cursor ? { cursor } : {}), context })
      const matched = page.items.find(item => item.bindingRef === bindingRef && item.courseRef === courseRef)
      if (matched) return matched
      if (!page.nextCursor) return undefined
      if (page.nextCursor.length > 2000 || seen.has(page.nextCursor)) throw new LearningCoreError('dependency_unavailable', '教师试卷批次范围不可用')
      seen.add(page.nextCursor); cursor = page.nextCursor
    }
    throw new LearningCoreError('dependency_unavailable', '教师试卷批次范围不可用')
  }

  private assertNotExpired(batch: PaperAssessmentBatchState) {
    if (batch.expiresAt && batch.expiresAt.getTime() <= this.now().getTime()) {
      throw new LearningCoreError('invalid_state', '试卷批次已过期')
    }
  }

  private async authorizeExisting(batch: Extract<PaperAssessmentBatchState, { assessmentKind: 'reviewed_whole_paper' }>, learnerRef: string, actor: TeacherActor, context: CommandContext) {
    const scope = await this.authorizeScope({ actor, classRef: batch.classRef, bindingRef: batch.bindingRef, courseRef: batch.courseRef, learnerRefs: [learnerRef as `student:${number}`], context })
    return scope
  }

  private item(batch: PaperAssessmentBatchState, itemRef: string): PaperAssessmentBatchItemState {
    const item = batch.items.find(candidate => candidate.itemRef === itemRef)
    if (!item) throw new LearningCoreError('not_found', '试卷批次成员不存在')
    return item
  }

  private wholeBatch(batch: PaperAssessmentBatchState): Extract<PaperAssessmentBatchState, { assessmentKind: 'reviewed_whole_paper' }> {
    if (batch.assessmentKind !== 'reviewed_whole_paper') throw new LearningCoreError('unsupported_assessment_kind', '该批次不接受整卷上传')
    return batch
  }

  private assertCreate(value: ReviewedWholePaperBatchCreateCommand) {
    if (!value || !/^teacher:[1-9]\d*$/.test(value.actor?.actorId) || value.actor.role !== 'teacher'
      || !/^class:[1-9]\d*$/.test(value.classRef) || !/^course:[1-9]\d*$/.test(value.courseRef)
      || !/^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value.bindingRef)
      || !Array.isArray(value.learnerRefs) || value.learnerRefs.length < 2 || value.learnerRefs.length > 60
      || new Set(value.learnerRefs).size !== value.learnerRefs.length || value.learnerRefs.some(ref => !/^student:[1-9]\d*$/.test(ref)) || !this.context(value.context)) {
      throw new LearningCoreError('invalid_command', '整卷试卷批次创建参数无效')
    }
  }

  private assertUpload(value: { actor: TeacherActor, batchRef: string, itemRef: string, displayName: string, declaredMimeType: string, contentHash: string, context: CommandContext }) {
    if (!value || !/^teacher:[1-9]\d*$/.test(value.actor?.actorId) || value.actor.role !== 'teacher'
      || !/^paper-assessment-batch:[0-9a-f-]{36}$/.test(value.batchRef) || !/^paper-assessment-batch-item:[0-9a-f-]{36}$/.test(value.itemRef)
      || !value.displayName || value.displayName.length > 500 || !/^[a-f0-9]{64}$/.test(value.contentHash) || !this.context(value.context)) {
      throw new LearningCoreError('invalid_command', '整卷试卷上传参数无效')
    }
  }

  private context(value: CommandContext) {
    return !!value && typeof value.idempotencyKey === 'string' && value.idempotencyKey.length > 0 && value.idempotencyKey.length <= 100
      && typeof value.requestId === 'string' && value.requestId.length > 0 && value.requestId.length <= 160
      && typeof value.correlationId === 'string' && value.correlationId.length > 0 && value.correlationId.length <= 160
      && typeof value.occurredAt === 'string' && new Date(value.occurredAt).toISOString() === value.occurredAt
  }

  private fingerprint(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
  private permitExpiry() { const hour = Math.floor(this.now().getTime() / 3_600_000); return new Date((hour + 24) * 3_600_000) }
  private grantLeaseExpiry() { return new Date(this.now().getTime() + 2 * 60_000) }
  private businessKey(actorRef: string, idempotencyKey: string) { return `teacher-paper-batch:${actorRef.slice(8)}:whole:${this.fingerprint(idempotencyKey).slice(0, 48)}` }
  private batchRef(key: string) { return `paper-assessment-batch:${this.uuid(key)}` }
  private childRef(batchRef: string, itemRef: string) { return `reviewed-whole-paper:${this.uuid(`${batchRef}:${itemRef}`)}` }
  private uploadKey(batchRef: string, itemRef: string) { return `whole-paper:${this.fingerprint(`${batchRef}:${itemRef}`).slice(0, 80)}` }
  private uuid(value: string) { const hash = this.fingerprint(value); return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}` }
}
