import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../public/v1/errors'
import type {
  AdvanceTeacherTaskFollowUpCommand,
  TeacherTaskFollowUpItem as PublicTeacherTaskFollowUpItem,
} from '../../public/v1/intervention.interface'
import { TeacherTaskFollowUpEventsBridge } from './teacher-task-follow-up-events-bridge'
import {
  TeacherTaskFollowUpEngine,
  type TeacherTaskFollowUpAdvance,
  type TeacherTaskFollowUpItem,
  type TeacherTaskFollowUpStore,
} from './teacher-task-follow-up-engine'

type EvaluationCycle = Pick<TeacherTaskFollowUpItem, 'targetRef' | 'knowledgePointRef' | 'cycleRef' | 'attemptRef' | 'attemptNumber' | 'stateVersion'>
type EvaluatedAdvance =
  | Omit<Extract<TeacherTaskFollowUpAdvance, { type: 'assessment' }>, 'expectedStateVersion'>
  | Omit<Extract<TeacherTaskFollowUpAdvance, { type: 'teachback' }>, 'expectedStateVersion'>
  | Omit<Extract<TeacherTaskFollowUpAdvance, { type: 'retest' }>, 'expectedStateVersion'>
  | Omit<Extract<TeacherTaskFollowUpAdvance, { type: 'restart' }>, 'expectedStateVersion'>

/** The only seam allowed to judge student work; it never persists answers here. */
export interface TeacherTaskFollowUpEvaluationPort {
  assessment(cycle: EvaluationCycle): Promise<{ total: number; correct: number }>
  teachback(cycle: EvaluationCycle): Promise<{ passed: boolean }>
  retest(cycle: EvaluationCycle): Promise<{ total: number; correct: number }>
}

/**
 * Transactional LearningUnit command adapter. Cycle data stays private; only
 * the safe lifecycle DTO is appended to the shared outbox.
 */
export class PrismaTeacherTaskFollowUpCommandAdapter {
  constructor(
    private readonly prisma: any,
    private readonly evaluation: TeacherTaskFollowUpEvaluationPort,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async advance(command: AdvanceTeacherTaskFollowUpCommand): Promise<PublicTeacherTaskFollowUpItem> {
    return this.prisma.$transaction(async (tx: any) => {
      const target = await tx.teacherTaskTarget.findUnique({ where: { targetRef: command.targetRef } })
      if (!target) throw new LearningCoreError('not_found', '教师任务目标不存在')

      const current = await tx.teacherTaskFollowUpCycle.findFirst({
        where: { teacherTaskTargetRef: command.targetRef, knowledgePointRef: command.knowledgePointRef },
        orderBy: { attemptNumber: 'desc' },
      })
      if (!current) throw new LearningCoreError('not_found', '教师任务跟进验证尚未开始')
      const projection = await tx.teacherTaskFollowUpProjection.findUnique({
        where: { targetId_knowledgePointRef: { targetId: target.id, knowledgePointRef: command.knowledgePointRef } },
      })
      if (!projection || projection.sourceCycleRef !== current.cycleRef
        || projection.sourceStateVersion !== current.stateVersion
        || projection.followUpStep !== current.state
        || current.stateVersion !== command.expectedStateVersion) {
        throw new LearningCoreError('invalid_state', '教师任务跟进状态已变化')
      }

      const fingerprint = commandFingerprint(command)
      const receiptStore = tx.teacherTaskFollowUpCommandReceipt
      const prior = typeof receiptStore.findFirst === 'function'
        ? await receiptStore.findFirst({ where: { commandKey: command.context.idempotencyKey, cycle: { teacherTaskTargetRef: command.targetRef, knowledgePointRef: command.knowledgePointRef } } })
        : await receiptStore.findUnique({ where: { cycleId_commandKey: { cycleId: current.id, commandKey: command.context.idempotencyKey } } })
      if (prior) {
        if (prior.commandFingerprint !== fingerprint) throw new LearningCoreError('idempotency_conflict', '教师任务跟进幂等键不一致')
        return prior.resultSnapshot as PublicTeacherTaskFollowUpItem
      }

      let item = storedItem(current, projection)
      const localStore = memoryStore(item, command.context.idempotencyKey)
      const engine = new TeacherTaskFollowUpEngine(localStore)
      const bridge = new TeacherTaskFollowUpEventsBridge(engine)
      const events = [] as ReturnType<TeacherTaskFollowUpEventsBridge['advance']>[]

      const evaluated = await this.evaluate(command, item)
      if (!evaluated) {
        if (item.effect !== 'temporarily_unavailable') {
          events.push(bridge.advance(unavailable(item, command.context.occurredAt), eventContext(command)))
          item = localStore.current()
        }
      } else {
        if (item.effect === 'temporarily_unavailable') {
          events.push(bridge.advance(resumed(item, command.context.occurredAt), eventContext(command)))
          item = localStore.current()
        }
        events.push(bridge.advance(withExpected(evaluated, item.stateVersion), eventContext(command)))
        item = localStore.current()
      }

      await this.persist(tx, current, target.id, projection, item, command.expectedStateVersion)
      await this.persistJob(tx, item)
      await tx.learningEventOutbox.createMany({
        data: events.map(event => ({ ...event, occurredAt: new Date(event.occurredAt) })),
        skipDuplicates: true,
      })
      const result = publicItem(item)
      await receiptStore.create({ data: {
        cycleId: current.id,
        commandKey: command.context.idempotencyKey,
        commandFingerprint: fingerprint,
        expectedStateVersion: command.expectedStateVersion,
        resultSnapshot: result,
      } })
      return result
    })
  }

  private async evaluate(command: AdvanceTeacherTaskFollowUpCommand, item: TeacherTaskFollowUpItem): Promise<EvaluatedAdvance | undefined> {
    const occurredAt = command.context.occurredAt
    const cycle: EvaluationCycle = item
    if (command.type === 'restart_teacher_task_follow_up') {
      return { type: 'restart', targetRef: item.targetRef, knowledgePointRef: item.knowledgePointRef, occurredAt }
    }
    try {
      if (command.type === 'submit_teacher_task_assessment') {
        const result = await this.evaluation.assessment(cycle)
        return { type: 'assessment', targetRef: item.targetRef, knowledgePointRef: item.knowledgePointRef, total: result.total, correct: result.correct, occurredAt }
      }
      if (command.type === 'submit_teacher_task_teachback') {
        const result = await this.evaluation.teachback(cycle)
        return { type: 'teachback', targetRef: item.targetRef, knowledgePointRef: item.knowledgePointRef, passed: result.passed, occurredAt }
      }
      const result = await this.evaluation.retest(cycle)
      return { type: 'retest', targetRef: item.targetRef, knowledgePointRef: item.knowledgePointRef, total: result.total, correct: result.correct, occurredAt }
    } catch (error) {
      if (error instanceof LearningCoreError && error.code !== 'dependency_unavailable') throw error
      return undefined
    }
  }

  private async persist(tx: any, current: any, targetId: number, projection: any, item: TeacherTaskFollowUpItem, expectedStateVersion: number) {
    if (item.cycleRef === current.cycleRef) {
      const updated = await tx.teacherTaskFollowUpCycle.updateMany({
        where: { id: current.id, stateVersion: expectedStateVersion },
        data: cycleData(item),
      })
      if (updated.count !== 1) throw new LearningCoreError('invalid_state', '教师任务跟进状态已变化')
    } else {
      await tx.teacherTaskFollowUpCycle.create({ data: {
        cycleRef: item.cycleRef, teacherTaskTargetRef: item.targetRef, knowledgePointRef: item.knowledgePointRef,
        attemptRef: item.attemptRef, attemptNumber: item.attemptNumber,
        lessonRef: current.lessonRef, bindingRef: current.bindingRef, bindingVersion: current.bindingVersion,
        documentVersionRef: current.documentVersionRef, resolutionRef: current.resolutionRef, contentHash: current.contentHash,
        state: item.step, stateVersion: item.stateVersion,
        retestWindowStartsAt: item.retestWindow ? new Date(item.retestWindow.startsAt) : null,
        retestWindowEndsAt: item.retestWindow ? new Date(item.retestWindow.endsAt) : null,
      } })
    }
    await tx.teacherTaskFollowUpProjection.update({
      where: { id: projection.id },
      data: {
        targetId, knowledgePointRef: item.knowledgePointRef, sourceCycleRef: item.cycleRef,
        sourceAttemptRef: item.attemptRef, sourceAttemptNumber: item.attemptNumber,
        sourceStateVersion: item.stateVersion, followUpStep: item.step, effect: item.effect,
        safeErrorCode: item.effect === 'temporarily_unavailable' ? 'question_supply_unavailable' : null,
      },
    })
  }

  private async persistJob(tx: any, item: TeacherTaskFollowUpItem) {
    if (item.step === 'finished') return
    await tx.teacherTaskFollowUpJob.upsert({
      where: { cycleRef_attemptNumber_step: { cycleRef: item.cycleRef, attemptNumber: item.attemptNumber, step: item.step } },
      create: {
        jobRef: `teacher-task-follow-up-job:${hash(`${item.cycleRef}:${item.attemptNumber}:${item.step}`)}`,
        cycleRef: item.cycleRef, attemptNumber: item.attemptNumber, step: item.step,
        status: item.effect === 'temporarily_unavailable' ? 'blocked' : 'pending', attempts: 0, availableAt: this.now(),
      },
      update: { status: item.effect === 'temporarily_unavailable' ? 'blocked' : 'pending', availableAt: this.now() },
    })
  }
}

function storedItem(cycle: any, projection: any): TeacherTaskFollowUpItem {
  return {
    targetRef: cycle.teacherTaskTargetRef, knowledgePointRef: cycle.knowledgePointRef,
    attemptRef: cycle.attemptRef, cycleRef: cycle.cycleRef, attemptNumber: cycle.attemptNumber,
    stateVersion: cycle.stateVersion, step: projection.followUpStep, effect: projection.effect,
    retestWindow: cycle.retestWindowStartsAt && cycle.retestWindowEndsAt
      ? { startsAt: new Date(cycle.retestWindowStartsAt).toISOString(), endsAt: new Date(cycle.retestWindowEndsAt).toISOString() }
      : null,
  }
}

function memoryStore(initial: TeacherTaskFollowUpItem, key: string) {
  let current = initial
  const nextRef = (kind: 'cycle' | 'attempt') => `${kind === 'cycle' ? 'teacher-task-follow-up-cycle' : 'teacher-task-attempt'}:${hash(`${key}:${kind}:${initial.cycleRef}`)}`
  const store: TeacherTaskFollowUpStore & { current(): TeacherTaskFollowUpItem } = {
    get: (targetRef, knowledgePointRef) => targetRef === current.targetRef && knowledgePointRef === current.knowledgePointRef ? current : undefined,
    put: item => { current = item },
    list: targetRef => targetRef === current.targetRef ? [current] : [],
    nextRef,
    current: () => current,
  }
  return store
}

function unavailable(item: TeacherTaskFollowUpItem, occurredAt: string): TeacherTaskFollowUpAdvance {
  return { type: 'dependency_unavailable', targetRef: item.targetRef, knowledgePointRef: item.knowledgePointRef, expectedStateVersion: item.stateVersion, occurredAt }
}
function resumed(item: TeacherTaskFollowUpItem, occurredAt: string): TeacherTaskFollowUpAdvance {
  return { type: 'dependency_resumed', targetRef: item.targetRef, knowledgePointRef: item.knowledgePointRef, expectedStateVersion: item.stateVersion, occurredAt }
}
function withExpected(command: EvaluatedAdvance, expectedStateVersion: number): TeacherTaskFollowUpAdvance {
  if (command.type === 'assessment') return { ...command, expectedStateVersion }
  if (command.type === 'teachback') return { ...command, expectedStateVersion }
  if (command.type === 'retest') return { ...command, expectedStateVersion }
  return { ...command, expectedStateVersion }
}
function eventContext(command: AdvanceTeacherTaskFollowUpCommand) { return { correlationId: command.context.correlationId, causationId: command.context.causationId } }
function cycleData(item: TeacherTaskFollowUpItem) { return { state: item.step, stateVersion: item.stateVersion, retestWindowStartsAt: item.retestWindow ? new Date(item.retestWindow.startsAt) : null, retestWindowEndsAt: item.retestWindow ? new Date(item.retestWindow.endsAt) : null } }
function publicItem(item: TeacherTaskFollowUpItem): PublicTeacherTaskFollowUpItem {
  return {
    knowledgePointRef: item.knowledgePointRef, attemptRef: item.attemptRef, cycleRef: item.cycleRef, stateVersion: item.stateVersion,
    step: item.step, effect: item.effect, allowedCommands: allowed(item), retestWindow: item.retestWindow,
  }
}
function allowed(item: TeacherTaskFollowUpItem): AdvanceTeacherTaskFollowUpCommand['type'][] {
  if (item.effect === 'temporarily_unavailable') return []
  if (item.step === 'awaiting_assessment') return ['submit_teacher_task_assessment']
  if (item.step === 'awaiting_teachback') return ['submit_teacher_task_teachback']
  if (item.step === 'awaiting_retest') return ['submit_teacher_task_retest']
  return ['needs_reinforcement', 'incomplete_follow_up'].includes(item.effect) ? ['restart_teacher_task_follow_up'] : []
}
function commandFingerprint(command: AdvanceTeacherTaskFollowUpCommand) { return hash(JSON.stringify({ type: command.type, targetRef: command.targetRef, knowledgePointRef: command.knowledgePointRef, expectedStateVersion: command.expectedStateVersion })) }
function hash(value: string) { return createHash('sha256').update(value).digest('hex') }
