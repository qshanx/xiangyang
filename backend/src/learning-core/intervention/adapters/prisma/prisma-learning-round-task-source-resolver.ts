import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../../public/v1'
import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'
import type { InterventionLearningRoundTaskSource } from '../../implementation/task-learning-round-source'

type TaskRow = {
  id: number
  userId: number
  sourceType: string | null
  sourceId: number | null
  status: string
  updatedAt: Date
  teacherTaskTargets: Array<{
    publicationId: number
    knowledgeTargets: Array<{
      lessonRef: string
      knowledgePointRef: string
      bindingVersion: number
      documentVersionRef: string
      contentHash: string
    }>
    publication: null | {
      stateVersion: number
      publicationStatus: string | null
      updatedAt: Date
    }
  }>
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
  constructor(private readonly store: Store) {}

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
          teacherTaskTargets: {
            select: {
              publicationId: true,
              knowledgeTargets: { select: { lessonRef: true, knowledgePointRef: true, bindingVersion: true, documentVersionRef: true, contentHash: true } },
              publication: { select: { stateVersion: true, publicationStatus: true, updatedAt: true } },
            },
          },
        },
      })
      if (!task) throw new LearningCoreError('not_found', '学习任务不存在')
      if (task.status !== 'pending') throw new LearningCoreError('invalid_state', '当前任务已不允许开始学习')
      if (task.sourceType === 'teacher_assignment') return this.teacherTask(input.taskRef, task)
      if (task.sourceType === 'spaced_retest') return this.spacedRetest(input.taskRef, task, input.occurredAt)
      throw new LearningCoreError('invalid_state', '当前任务不是可恢复的学习轮次来源')
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '任务学习来源暂时无法读取')
    }
  }

  private teacherTask(taskRef: string, task: TaskRow) {
    const target = task.teacherTaskTargets.length === 1 ? task.teacherTaskTargets[0] : null
    const publication = target?.publication
    const knowledge = target?.knowledgeTargets || []
    if (!target || target.publicationId !== task.sourceId || !publication || publication.publicationStatus !== 'active' || knowledge.length !== 1) {
      throw new LearningCoreError('invalid_state', '教师任务没有唯一的正式学习目标')
    }
    const goal = knowledge[0]
    if (!this.isRef(goal.lessonRef, 'lesson') || !this.isRef(goal.knowledgePointRef, 'knowledge-point')
      || !Number.isSafeInteger(goal.bindingVersion) || goal.bindingVersion < 1
      || !this.isHash(goal.contentHash) || !this.isText(goal.documentVersionRef)
      || !Number.isSafeInteger(publication.stateVersion) || publication.stateVersion < 1) {
      throw new LearningCoreError('invalid_state', '教师任务学习目标无效')
    }
    return {
      taskRef,
      sourceKind: 'teacher_task' as const,
      lessonRef: goal.lessonRef,
      knowledgePointRef: goal.knowledgePointRef,
      sourceVersion: this.hash({
        task: [task.id, task.userId, task.status, task.updatedAt.toISOString(), task.sourceId],
        publication: [target.publicationId, publication.stateVersion, publication.publicationStatus, publication.updatedAt.toISOString()],
        target: [goal.lessonRef, goal.knowledgePointRef, goal.bindingVersion, goal.documentVersionRef, goal.contentHash],
      }),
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
      select: { id: true, behaviorType: true, sourceRef: true, contentRefs: true, knowledgePointRefs: true, result: true, occurredAt: true, idempotencyKey: true },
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
      lessonRef: lessonRefs[0],
      knowledgePointRef: knowledgePointRefs[0],
      sourceVersion: this.hash({
        task: [task.id, task.userId, task.status, task.updatedAt.toISOString(), task.sourceId],
        cycle: [cycle.id, cycle.idempotencyKey, cycle.occurredAt.toISOString(), cycle.sourceRef, cycle.contentRefs, cycle.knowledgePointRefs],
        scheduled: [scheduled.id, scheduled.idempotencyKey, scheduled.occurredAt.toISOString(), scheduled.result],
      }),
    }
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
  private hash(value: unknown) { return createHash('sha256').update(JSON.stringify(value)).digest('hex') }
}
