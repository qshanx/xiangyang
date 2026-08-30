import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../../public/v1'
import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'
import type { InterventionLearningRoundTaskSource } from '../../implementation/task-learning-round-source'
import type { SpacedRetestQuestionReader } from '../../../implementation/ports'

type TaskRow = {
  id: number
  userId: number
  sourceType: string | null
  sourceId: number | null
  status: string
  updatedAt: Date
}

type EvidenceRow = {
  id: number
  behaviorType: string
  sourceRef: string
  contentRefs: string[]
  knowledgePointRefs: string[]
  result: unknown
  occurredAt: Date
  idempotencyKey: string
  correlationId: string
  causationId: string | null
}

type Store = {
  studyTasksDaily: { findFirst(args: unknown): Promise<TaskRow | null> }
  learningEvidenceRecord: { findMany(args: unknown): Promise<EvidenceRow[]> }
}

/**
 * Task source owner 的 Prisma adapter。它只重建当前学生可进入的 canonical
 * round goal，不返回任务正文、完成策略或可写状态；状态仍由 Intervention 独占。
 */
export class PrismaLearningRoundTaskSourceResolver implements InterventionLearningRoundTaskSource {
  constructor(private readonly store: Store, private readonly retestQuestions?: SpacedRetestQuestionReader) {}

  async resolveTaskGoalSource(input: { actorRef: string; taskRef: string; occurredAt: string }) {
    const learnerId = readCanonicalNumericLearningRef(input.actorRef, 'student')
    const taskId = readCanonicalNumericLearningRef(input.taskRef, 'daily-task')
    if (learnerId === null || taskId === null || Number.isNaN(Date.parse(input.occurredAt))) {
      throw new LearningCoreError('invalid_command', '任务学习来源引用无效')
    }
    try {
      const task = await this.store.studyTasksDaily.findFirst({
        where: { id: taskId, userId: learnerId },
        select: {
          id: true, userId: true, sourceType: true, sourceId: true, status: true, updatedAt: true,
        },
      })
      if (!task) throw new LearningCoreError('not_found', '学习任务不存在')
      if (task.status !== 'pending') throw new LearningCoreError('invalid_state', '当前任务已不允许开始学习')
      // Teacher tasks remain Intervention-owned until their explicit student
      // confirmation / learning-closure proof contract exists. A target alone
      // must never be treated as completion proof for a learning round.
      if (task.sourceType === 'teacher_assignment') {
        throw new LearningCoreError('invalid_state', '教师任务尚未提供学生确认或学习闭环证明，不能进入学习轮次')
      }
      if (task.sourceType === 'spaced_retest') return this.spacedRetest(input.taskRef, task, input.occurredAt)
      throw new LearningCoreError('invalid_state', '当前任务不是可恢复的学习轮次来源')
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '任务学习来源暂时无法读取')
    }
  }

  private async spacedRetest(taskRef: string, task: TaskRow, occurredAt: string) {
    if (!task.sourceId) throw new LearningCoreError('invalid_state', '间隔复测任务周期无效')
    const rows = await this.store.learningEvidenceRecord.findMany({
      where: {
        OR: [
          { id: task.sourceId, behaviorType: 'teachback_submitted' },
          { sourceRef: taskRef, behaviorType: 'retest_scheduled' },
        ],
      },
      select: { id: true, behaviorType: true, sourceRef: true, contentRefs: true, knowledgePointRefs: true, result: true, occurredAt: true, idempotencyKey: true, correlationId: true, causationId: true },
    })
    const cycle = rows.find(row => row.id === task.sourceId && row.behaviorType === 'teachback_submitted')
    const scheduled = rows.find(row => row.behaviorType === 'retest_scheduled' && row.sourceRef === taskRef)
    if (!cycle || !scheduled || !this.isPerfect(cycle.result)) {
      throw new LearningCoreError('invalid_state', '间隔复测因果链不可用')
    }
    const lessonRefs = cycle.contentRefs.filter(ref => this.isRef(ref, 'lesson'))
    const knowledgePointRefs = cycle.knowledgePointRefs.filter(ref => this.isRef(ref, 'knowledge-point'))
    const window = this.window(scheduled.result)
    const now = Date.parse(occurredAt)
    if (lessonRefs.length !== 1 || knowledgePointRefs.length !== 1 || !window || now < Date.parse(window.earliestAt) || now > Date.parse(window.latestAt)) {
      throw new LearningCoreError('invalid_state', '间隔复测当前不可开始')
    }
    return {
      taskRef,
      sourceKind: 'spaced_retest_task' as const,
      completionPolicy: 'spaced_retest_causal' as const,
      cycleRef: `learning-evidence:${task.sourceId}`,
      lessonRef: lessonRefs[0],
      knowledgePointRef: knowledgePointRefs[0],
      sourceVersion: this.hash({
        task: [task.id, task.userId, task.status, task.updatedAt.toISOString(), task.sourceId],
        cycle: [cycle.id, cycle.idempotencyKey, cycle.occurredAt.toISOString(), cycle.sourceRef, cycle.contentRefs, cycle.knowledgePointRefs],
        scheduled: [scheduled.id, scheduled.idempotencyKey, scheduled.occurredAt.toISOString(), scheduled.result],
      }),
    }
  }

  async readSpacedRetestQuestions(input: { actorRef: string; taskRef: string; lessonRef: string; cycleRef: string; occurredAt: string }) {
    if (!this.retestQuestions) throw new LearningCoreError('dependency_unavailable', '间隔复测固定题目服务暂不可用')
    const projection = await this.retestQuestions.read({
      view: 'spaced_retest_questions',
      actor: { actorId: input.actorRef, role: 'student' },
      context: { requestId: `round:${input.taskRef}`, correlationId: `round:${input.cycleRef}`, occurredAt: input.occurredAt },
      lessonRef: input.lessonRef,
      taskRef: input.taskRef,
      cycleRef: input.cycleRef,
    })
    return { questions: projection.questions }
  }

  async acceptSpacedRetestEffect(input: {
    actorRef: string
    taskRef: string
    cycleRef: string
    lessonRef: string
    knowledgePointRef: string
    correlationId: string
    effectRef: string
  }) {
    const learnerId = readCanonicalNumericLearningRef(input.actorRef, 'student')
    const taskId = readCanonicalNumericLearningRef(input.taskRef, 'daily-task')
    const cycleId = readCanonicalNumericLearningRef(input.cycleRef, 'learning-evidence')
    const effectId = readCanonicalNumericLearningRef(input.effectRef, 'learning-evidence')
    if (learnerId === null || taskId === null || cycleId === null || effectId === null
      || !this.isRef(input.lessonRef, 'lesson') || !this.isRef(input.knowledgePointRef, 'knowledge-point')
      || !this.isText(input.correlationId)) throw new LearningCoreError('invalid_command', '复测完成绑定引用无效')
    const task = await this.store.studyTasksDaily.findFirst({ where: { id: taskId, userId: learnerId }, select: { id: true, userId: true, sourceType: true, sourceId: true, status: true, updatedAt: true } })
    if (!task || task.sourceType !== 'spaced_retest' || task.sourceId !== cycleId || task.status !== 'completed') throw new LearningCoreError('invalid_state', '复测任务完成后态无效')
    const rows = await this.store.learningEvidenceRecord.findMany({
      where: {
        OR: [
          { id: cycleId, behaviorType: 'teachback_submitted' },
          { sourceRef: input.taskRef, behaviorType: 'retest_scheduled' },
          { id: effectId, behaviorType: 'retest_submitted', sourceRef: input.taskRef },
        ],
      },
      select: { id: true, behaviorType: true, sourceRef: true, contentRefs: true, knowledgePointRefs: true, result: true, occurredAt: true, idempotencyKey: true, correlationId: true, causationId: true },
    })
    const cycle = rows.filter(row => row.id === cycleId && row.behaviorType === 'teachback_submitted')
    const scheduled = rows.filter(row => row.behaviorType === 'retest_scheduled' && row.sourceRef === input.taskRef)
    const effect = rows.filter(row => row.id === effectId && row.behaviorType === 'retest_submitted' && row.sourceRef === input.taskRef)
    if (cycle.length !== 1 || scheduled.length !== 1 || effect.length !== 1
      || !this.isPerfect(cycle[0].result)
      || cycle[0].correlationId !== input.correlationId
      || scheduled[0].correlationId !== input.correlationId
      || scheduled[0].causationId !== `learning-evidence:${cycleId}`
      || effect[0].correlationId !== input.correlationId
      || effect[0].causationId !== `learning-evidence:${scheduled[0].id}`
      || effect[0].contentRefs.length !== 1 || effect[0].contentRefs[0] !== input.lessonRef
      || !this.sameRefs(effect[0].knowledgePointRefs, [input.knowledgePointRef])) {
      throw new LearningCoreError('invalid_state', '复测完成证据与当前周期因果不一致')
    }
    return { afterSourceRevision: this.hash({
      task: [task.id, task.userId, task.status, task.updatedAt.toISOString(), task.sourceId],
      cycle: [cycle[0].id, cycle[0].correlationId, cycle[0].occurredAt.toISOString()],
      schedule: [scheduled[0].id, scheduled[0].correlationId, scheduled[0].causationId],
      effect: [effect[0].id, effect[0].correlationId, effect[0].causationId, effect[0].idempotencyKey, effect[0].occurredAt.toISOString()],
    }) }
  }

  private window(result: unknown): { earliestAt: string; latestAt: string } | null {
    if (!result || typeof result !== 'object') return null
    const value = result as Record<string, unknown>
    if (typeof value.earliestAt !== 'string' || typeof value.latestAt !== 'string'
      || Number.isNaN(Date.parse(value.earliestAt)) || Number.isNaN(Date.parse(value.latestAt))) return null
    return { earliestAt: value.earliestAt, latestAt: value.latestAt }
  }

  private isPerfect(result: unknown): boolean {
    return Boolean(result && typeof result === 'object'
      && (result as Record<string, unknown>).status === 'completed'
      && (result as Record<string, unknown>).correct === true
      && (result as Record<string, unknown>).score === 100)
  }

  private isRef(value: unknown, prefix: string): value is string {
    return readCanonicalNumericLearningRef(value, prefix) !== null
  }

  private isHash(value: unknown): value is string { return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) }
  private isText(value: unknown): value is string { return typeof value === 'string' && value.length > 0 }
  private sameRefs(left: string[], right: string[]) { return left.length === right.length && left.every(ref => right.includes(ref)) }
  private hash(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
}
