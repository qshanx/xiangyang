import { createHash } from 'node:crypto'
import { LearningCoreError } from '../public/v1/errors'
import { PaperAssessmentBatchHandler } from './paper-assessment-batch-handler'
import {
  PaperAssessmentBatchResultAggregator,
  type PaperAssessmentBatchFinalizedOutcomeAvailability,
  type PaperAssessmentBatchResultAggregate,
} from './paper-assessment-batch-result-aggregator'
import type { PaperAssessmentBatchItemState } from './paper-assessment-batch-state'
import type { PaperAssessmentBatchResultAccessPort } from './paper-assessment-batch-result-access'
import type { PaperAssessmentBatchResultSnapshot, PaperAssessmentBatchResultSnapshotSource } from './paper-assessment-batch-result-snapshot-source'
import type { ContentCatalog, TeacherAssignableScope } from '../content/public/v1'
import type { LearningAccess } from '../access/public/v1'
import type { PaperAssessmentBatchScope } from './paper-assessment-batch-store'

type Micro3PaperAssessmentBatchScope = Extract<PaperAssessmentBatchScope, { assessmentKind: 'micro_3' }>
type ReviewedWholePaperAssessmentBatchScope = Extract<PaperAssessmentBatchScope, { assessmentKind: 'reviewed_whole_paper' }>

type TeacherActor = { actorId: string, role: 'teacher' }
type CommandContext = { requestId: string, correlationId: string, occurredAt: string }
type ResultAccessInput = Parameters<PaperAssessmentBatchResultAccessPort['authorizeCurrent']>[0]
type ResultAccessDecision = Awaited<ReturnType<PaperAssessmentBatchResultAccessPort['authorizeCurrent']>>
type WholePaperAccessDecision = {
  readableLearnerRefs: readonly `student:${number}`[]
  decisionVersion: string
}
type WholePaperAccessPort = {
  authorizeCurrent(input: {
    actor: TeacherActor
    scope: ReviewedWholePaperAssessmentBatchScope
    context: CommandContext
  }): Promise<WholePaperAccessDecision>
}

function isStudentLearnerRef(value: string): value is `student:${number}` {
  return /^student:[1-9]\d*$/.test(value)
}

type FinalizedOutcomeSource = {
  read(input: {
    privacyOwnerRef: `teacher:${number}`
    classRef: `class:${number}`
    unitRef: `lesson:${number}`
    teachingScopeRef: `course-content-binding:${string}`
    items: readonly { itemRef: string, learnerRef: `student:${number}`, attemptRef: string }[]
  }): Promise<PaperAssessmentBatchFinalizedOutcomeAvailability[]>
}

export type PaperAssessmentBatchResult = {
  batchRef: string
  stateVersion: number
  aggregate: PaperAssessmentBatchResultAggregate
}

/** Private #95 composition; current LearningAccess decides each batch member's readable status. */
export class PaperAssessmentBatchResultReader {
  constructor(
    private readonly batches: Pick<PaperAssessmentBatchHandler, 'read' | 'readScope'>,
    private readonly outcomes: FinalizedOutcomeSource,
    private readonly access: PaperAssessmentBatchResultAccessPort,
    private readonly aggregator = new PaperAssessmentBatchResultAggregator(),
    private readonly wholePaperAccess?: WholePaperAccessPort,
    private readonly wholePaperSnapshots?: PaperAssessmentBatchResultSnapshotSource,
  ) {}

  async read(input: { actor: TeacherActor, batchRef: string, context: CommandContext }): Promise<PaperAssessmentBatchResult> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const scope = await this.batches.readScope(input.actor, input.batchRef)
      if (scope.assessmentKind === 'reviewed_whole_paper') return this.readReviewedWholePaper(input)
      if (scope.assessmentKind !== 'micro_3') throw new LearningCoreError('unsupported_assessment_kind', '试卷批次结果类型不支持')
      await this.access.authorizeCurrent(this.scopeAccessInput(input, scope))
      const assembled = await this.assemble(input, scope)
      if (!assembled) continue
      const revalidated = await this.access.authorizeCurrent(assembled.accessInput)
      const revalidatedReadable = this.readableLearners(assembled.accessInput.learnerRefs, revalidated)
      if (this.sameDecision(assembled.decision, assembled.readable, revalidated, revalidatedReadable)) return assembled.result
    }
    throw new LearningCoreError('dependency_unavailable', '试卷批次结果授权状态不稳定')
  }

  private async readReviewedWholePaper(
    input: { actor: TeacherActor, batchRef: string, context: CommandContext },
  ): Promise<PaperAssessmentBatchResult> {
    const snapshots = this.requireWholePaperSnapshots()
    const wholePaperAccess = this.requireWholePaperAccess()
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const scope = await this.batches.readScope(input.actor, input.batchRef)
      if (scope.assessmentKind !== 'reviewed_whole_paper') throw new LearningCoreError('unsupported_assessment_kind', '该批次不是整卷试卷批次')
      // The scope-only read establishes owner/class/course/binding before any
      // batch member or child result is fetched. The roster is then resolved
      // from current authorization, not from frozen batch membership.
      const decision = await wholePaperAccess.authorizeCurrent({ actor: input.actor, scope, context: input.context })
      const snapshot = await snapshots.capture({
        actor: input.actor as { actorId: `teacher:${number}`, role: 'teacher' },
        batchRef: input.batchRef,
        expectedScopeVersion: scope.stateVersion,
      })
      const result = this.wholePaperResult(scope, snapshot, decision)
      const revalidated = await wholePaperAccess.authorizeCurrent({ actor: input.actor, scope, context: input.context })
      if (!this.sameWholePaperDecision(snapshot.items.map(item => item.learnerRef), decision, revalidated)) continue
      const stable = await snapshots.validateSnapshotToken({
        actor: input.actor as { actorId: `teacher:${number}`, role: 'teacher' },
        batchRef: input.batchRef,
        expectedScopeVersion: scope.stateVersion,
        snapshotToken: snapshot.snapshotToken,
      })
      if (stable) return result
    }
    throw new LearningCoreError('dependency_unavailable', '整卷试卷批次结果状态不稳定')
  }

  private async assemble(input: { actor: TeacherActor, batchRef: string, context: CommandContext }, scope: Micro3PaperAssessmentBatchScope): Promise<{
    result: PaperAssessmentBatchResult
    accessInput: ResultAccessInput
    decision: ResultAccessDecision
    readable: Set<`student:${number}`>
  } | undefined> {
    const batch = await this.batches.read(input.actor, input.batchRef)
    if (batch.assessmentKind !== 'micro_3' || batch.batchRef !== scope.batchRef || batch.privacyOwnerRef !== scope.privacyOwnerRef
      || batch.classRef !== scope.classRef || batch.unitRef !== scope.unitRef || batch.teachingScopeRef !== scope.teachingScopeRef) {
      this.invalid()
    }
    if (batch.stateVersion !== scope.stateVersion) return undefined
    const items = [...batch.items].sort((left, right) => left.ordinal - right.ordinal)
    const learnerRefs = [...new Set(items.map(item => item.learnerRef))]
    const accessInput: ResultAccessInput = {
      actor: input.actor,
      unitRef: batch.unitRef,
      classRef: batch.classRef,
      teachingScopeRef: batch.teachingScopeRef,
      learnerRefs,
      context: input.context,
    }
    const decision = await this.access.authorizeCurrent(accessInput)
    const readable = this.readableLearners(learnerRefs, decision)
    const linked = items.filter(item => item.phase === 'attempt_linked' && readable.has(item.learnerRef))
    if (linked.some(item => !item.attemptRef)) this.invalid()
    const resolved = linked.length === 0
      ? []
      : await this.outcomes.read({
        privacyOwnerRef: batch.privacyOwnerRef,
        classRef: batch.classRef,
        unitRef: batch.unitRef,
        teachingScopeRef: batch.teachingScopeRef,
        items: linked.map(item => ({ itemRef: item.itemRef, learnerRef: item.learnerRef, attemptRef: item.attemptRef! })),
      })
    const linkedOutcomes = this.linkedOutcomes(linked, resolved)
    const outcomes = items.map(item => {
      if (!readable.has(item.learnerRef)) return { itemRef: item.itemRef, learnerRef: item.learnerRef, bucket: 'access_revoked' as const }
      if (item.phase === 'attempt_linked') return linkedOutcomes.get(item.itemRef)!
      if (item.phase === 'abandoned') return { itemRef: item.itemRef, learnerRef: item.learnerRef, bucket: 'abandoned' as const }
      if (item.phase === 'expired') return { itemRef: item.itemRef, learnerRef: item.learnerRef, bucket: 'expired' as const }
      return { itemRef: item.itemRef, learnerRef: item.learnerRef, bucket: 'unconfirmed' as const }
    })
    return {
      accessInput,
      decision,
      readable,
      result: {
        batchRef: batch.batchRef,
        stateVersion: batch.stateVersion,
        aggregate: this.aggregator.aggregate({
          fixedItems: items.map(item => ({ itemRef: item.itemRef, learnerRef: item.learnerRef, ordinal: item.ordinal })),
          outcomes,
        }),
      },
    }
  }

  private scopeAccessInput(input: { actor: TeacherActor, context: CommandContext }, scope: Micro3PaperAssessmentBatchScope): ResultAccessInput {
    return {
      actor: input.actor,
      classRef: scope.classRef,
      unitRef: scope.unitRef,
      teachingScopeRef: scope.teachingScopeRef,
      learnerRefs: [],
      context: input.context,
    }
  }

  private wholePaperResult(
    scope: ReviewedWholePaperAssessmentBatchScope,
    snapshot: PaperAssessmentBatchResultSnapshot,
    decision: WholePaperAccessDecision,
  ): PaperAssessmentBatchResult {
    if (snapshot.batchRef !== scope.batchRef || snapshot.scopeVersion !== scope.stateVersion
      || !/^[a-f0-9]{64}$/.test(snapshot.snapshotToken) || !Array.isArray(snapshot.items)
      || snapshot.items.length < 2 || snapshot.items.length > 60) this.invalid()
    const readable = this.wholePaperReadableLearners(snapshot.items.map(item => item.learnerRef), decision)
    const fixedItems = snapshot.items.map(item => ({ itemRef: item.itemRef, learnerRef: item.learnerRef, ordinal: item.ordinal }))
    return {
      batchRef: snapshot.batchRef,
      stateVersion: snapshot.scopeVersion,
      aggregate: this.aggregator.aggregate({
        fixedItems,
        outcomes: snapshot.items.map(item => ({
          itemRef: item.itemRef,
          learnerRef: item.learnerRef,
          bucket: this.wholePaperBucket(item, readable),
        })),
      }),
    }
  }

  private wholePaperBucket(
    item: PaperAssessmentBatchResultSnapshot['items'][number],
    readable: ReadonlySet<`student:${number}`>,
  ): PaperAssessmentBatchFinalizedOutcomeAvailability['bucket'] {
    if (!readable.has(item.learnerRef)) return 'access_revoked'
    if (item.phase === 'abandoned') return 'abandoned'
    if (item.phase === 'expired') return 'expired'
    if (item.result?.kind === 'finalized') return 'finalized'
    if (item.result?.kind === 'not_confirmed') return 'unconfirmed'
    if (item.result?.kind === 'unavailable') return 'unavailable'
    return 'failed'
  }

  private sameWholePaperDecision(
    expected: readonly `student:${number}`[],
    initial: WholePaperAccessDecision,
    revalidated: WholePaperAccessDecision,
  ): boolean {
    const initialReadable = this.wholePaperReadableLearners(expected, initial)
    const revalidatedReadable = this.wholePaperReadableLearners(expected, revalidated)
    return initial.decisionVersion === revalidated.decisionVersion
      && initialReadable.size === revalidatedReadable.size
      && [...initialReadable].every(learnerRef => revalidatedReadable.has(learnerRef))
  }

  private requireWholePaperAccess(): WholePaperAccessPort {
    if (!this.wholePaperAccess) throw new LearningCoreError('dependency_unavailable', '整卷试卷批次授权模块暂不可用')
    return this.wholePaperAccess
  }

  private requireWholePaperSnapshots(): PaperAssessmentBatchResultSnapshotSource {
    if (!this.wholePaperSnapshots) throw new LearningCoreError('dependency_unavailable', '整卷试卷批次结果快照模块暂不可用')
    return this.wholePaperSnapshots
  }

  private wholePaperReadableLearners(
    expected: readonly `student:${number}`[],
    decision: WholePaperAccessDecision,
  ): Set<`student:${number}`> {
    if (!/^[a-f0-9]{64}$/.test(decision.decisionVersion)) this.invalid()
    const expectedSet = new Set(expected)
    const readable = new Set<`student:${number}`>()
    for (const learnerRef of decision.readableLearnerRefs) {
      if (!/^student:[1-9]\d*$/.test(learnerRef) || readable.has(learnerRef)) this.invalid()
      if (expectedSet.has(learnerRef)) readable.add(learnerRef)
    }
    return readable
  }

  private readableLearners(
    expected: readonly `student:${number}`[],
    decision: ResultAccessDecision,
  ): Set<`student:${number}`> {
    if (!/^[a-f0-9]{64}$/.test(decision.decisionVersion) || decision.readableLearnerRefs.length > expected.length) this.invalid()
    const allowed = new Set(expected)
    const readable = new Set<`student:${number}`>()
    for (const learnerRef of decision.readableLearnerRefs) {
      if (!allowed.has(learnerRef) || readable.has(learnerRef)) this.invalid()
      readable.add(learnerRef)
    }
    return readable
  }

  private sameDecision(
    initial: ResultAccessDecision,
    initialReadable: ReadonlySet<`student:${number}`>,
    revalidated: ResultAccessDecision,
    revalidatedReadable: ReadonlySet<`student:${number}`>,
  ) {
    if (initial.decisionVersion !== revalidated.decisionVersion || initialReadable.size !== revalidatedReadable.size) return false
    return [...initialReadable].every(learnerRef => revalidatedReadable.has(learnerRef))
  }

  private linkedOutcomes(
    linked: PaperAssessmentBatchItemState[],
    resolved: PaperAssessmentBatchFinalizedOutcomeAvailability[],
  ): Map<string, PaperAssessmentBatchFinalizedOutcomeAvailability> {
    if (resolved.length !== linked.length) this.invalid()
    const expected = new Map(linked.map(item => [item.itemRef, item]))
    const outcomes = new Map<string, PaperAssessmentBatchFinalizedOutcomeAvailability>()
    for (const outcome of resolved) {
      const item = expected.get(outcome.itemRef)
      if (!item || outcomes.has(outcome.itemRef) || item.learnerRef !== outcome.learnerRef
        || !['finalized', 'unconfirmed', 'failed'].includes(outcome.bucket)) this.invalid()
      outcomes.set(outcome.itemRef, outcome)
    }
    if (outcomes.size !== expected.size) this.invalid()
    return outcomes
  }

  private invalid(): never {
    throw new LearningCoreError('dependency_unavailable', '试卷批次结果关联不一致')
  }
}

/** Private whole-paper authorization: current class, current binding/course, then current roster. */
export class ReviewedWholePaperBatchResultAccess implements WholePaperAccessPort {
  constructor(
    private readonly learningAccess: Pick<LearningAccess, 'listAuthorizedClasses' | 'listAuthorizedLearners'>,
    private readonly content: Pick<ContentCatalog, 'listTeacherAssignableScopes'>,
  ) {}

  async authorizeCurrent(input: {
    actor: TeacherActor
    scope: ReviewedWholePaperAssessmentBatchScope
    context: CommandContext
  }): Promise<WholePaperAccessDecision> {
    const classes = await this.learningAccess.listAuthorizedClasses({ actor: input.actor, capability: 'teacher_class_context.read', context: input.context })
    if (!classes.classes.some(item => item.classRef === input.scope.classRef)) this.revoked()
    const catalog = await this.findScope(input)
    const learners = await this.learningAccess.listAuthorizedLearners({ actor: input.actor, capability: 'teacher_task.assign', context: input.context })
    const candidateLearnerRefs = learners.learners
      .filter(learner => learner.assignments.some(assignment => assignment.classRef === input.scope.classRef))
      .map(learner => learner.learnerRef)
      .sort()
    const readableLearnerRefs = candidateLearnerRefs.filter(isStudentLearnerRef)
    if (readableLearnerRefs.length !== candidateLearnerRefs.length
      || readableLearnerRefs.some((learnerRef, index) => index > 0 && readableLearnerRefs[index - 1] === learnerRef)) {
      throw new LearningCoreError('dependency_unavailable', '整卷试卷批次名册不可用')
    }
    return {
      readableLearnerRefs,
      decisionVersion: this.version({
        actorRef: input.actor.actorId,
        classRef: input.scope.classRef,
        bindingRef: input.scope.bindingRef,
        courseRef: input.scope.courseRef,
        bindingVersion: catalog.bindingVersion,
        readableLearnerRefs,
      }),
    }
  }

  private async findScope(input: { actor: TeacherActor, scope: ReviewedWholePaperAssessmentBatchScope, context: CommandContext }): Promise<TeacherAssignableScope> {
    let cursor: string | undefined
    const seen = new Set<string>()
    let selected: TeacherAssignableScope | undefined
    for (let pageNumber = 0; pageNumber < 100; pageNumber += 1) {
      const page = await this.content.listTeacherAssignableScopes({ actor: input.actor, classRef: input.scope.classRef, limit: 100, ...(cursor ? { cursor } : {}), context: input.context })
      const matches = page.items.filter(item => item.bindingRef === input.scope.bindingRef && item.courseRef === input.scope.courseRef)
      if (matches.length > 1 || matches.some(item => !Number.isSafeInteger(item.bindingVersion) || item.bindingVersion < 1)) this.revoked()
      if (matches.length === 1) {
        if (selected) this.revoked()
        selected = matches[0]
      }
      if (!page.nextCursor) return selected ?? this.revoked()
      if (page.nextCursor.length > 2000 || seen.has(page.nextCursor)) throw new LearningCoreError('dependency_unavailable', '整卷试卷批次范围不可用')
      seen.add(page.nextCursor)
      cursor = page.nextCursor
    }
    throw new LearningCoreError('dependency_unavailable', '整卷试卷批次范围分页不可用')
  }

  private version(value: unknown): string {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex')
  }

  private revoked(): never { throw new LearningCoreError('access_revoked', '教师整卷试卷批次授权已失效') }
}
