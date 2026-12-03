import { createHash } from 'node:crypto'
import { LearningCoreError } from '../../../public/v1'
import { readCanonicalNumericLearningRef } from '../../../implementation/canonical-learning-ref'
import type { InterventionLearningRoundTaskSource } from '../../implementation/task-learning-round-source'
import type { SpacedRetestQuestionReader } from '../../../implementation/ports'
import type { TaskCompletionProcessor } from '../../../implementation/intervention-ports'
import type { QuestionSelectionSnapshotReader } from '../../../content/implementation/question-selection-snapshot-reader'

type TaskRow = {
  id: number
  userId: number
  sourceType: string | null
  sourceId: number | null
  status: string
  updatedAt: Date
  teacherClosedAt?: Date | null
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
  teacherTaskTarget: { findFirst(args: unknown): Promise<{
    targetRef: string
    publicationId: number
    knowledgeTargets: Array<{ lessonRef: string; knowledgePointRef: string; bindingVersion: number; contentHash: string }>
    publication: { classId: number; stateVersion: number; publicationStatus: string | null; cancelledAt: Date | null; questionSelectionRef: string | null }
  } | null> }
  learningEvidenceRecord: { findMany(args: unknown): Promise<EvidenceRow[]> }
}

/**
 * Task source owner 的 Prisma adapter。它只重建当前学生可进入的 canonical
 * round goal，不返回任务正文、完成策略或可写状态；状态仍由 Intervention 独占。
 */
export class PrismaLearningRoundTaskSourceResolver implements InterventionLearningRoundTaskSource {
  constructor(
    private readonly store: Store,
    private readonly retestQuestions?: SpacedRetestQuestionReader,
    private readonly completion?: TaskCompletionProcessor,
    private readonly questionSelections?: QuestionSelectionSnapshotReader,
  ) {}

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
          id: true, userId: true, sourceType: true, sourceId: true, status: true, updatedAt: true, teacherClosedAt: true,
        },
      })
      if (!task) throw new LearningCoreError('not_found', '学习任务不存在')
      this.assertTaskNotClosed(task)
      if (task.status !== 'pending') throw new LearningCoreError('invalid_state', '当前任务已不允许开始学习')
      if (task.sourceType === 'teacher_assignment') {
        return this.teacherTask(input.taskRef, task)
      }
      if (task.sourceType === 'spaced_retest') return this.spacedRetest(input.taskRef, task, input.occurredAt)
      throw new LearningCoreError('invalid_state', '当前任务不是可恢复的学习轮次来源')
    } catch (error) {
      if (error instanceof LearningCoreError) throw error
      throw new LearningCoreError('dependency_unavailable', '任务学习来源暂时无法读取')
    }
  }

  private assertTaskNotClosed(task: TaskRow) {
    if (task.sourceType === 'teacher_assignment' && task.status === 'skipped' && task.teacherClosedAt) {
      throw new LearningCoreError('invalid_state', '已由教师关闭', { reason: 'teacher_task_closed' })
    }
  }

  private async teacherTask(taskRef: string, task: TaskRow) {
    if (!task.sourceId) throw new LearningCoreError('invalid_state', '教师任务发布关联无效')
    const target = await this.store.teacherTaskTarget.findFirst({
      where: { publicationId: task.sourceId, learnerId: task.userId, dailyTaskId: task.id },
      include: { knowledgeTargets: true, publication: { select: { classId: true, stateVersion: true, publicationStatus: true, cancelledAt: true, questionSelectionRef: true } } },
    })
    if (!target || target.publication.cancelledAt || target.publication.publicationStatus === 'cancelled') {
      throw new LearningCoreError('invalid_state', '教师任务当前不可开始')
    }
    const sourceVersion = this.hash({
      task: [task.id, task.userId, task.status, task.updatedAt.toISOString(), task.sourceId],
      target: [target.targetRef, target.publicationId, target.publication.classId, target.publication.stateVersion,
        target.knowledgeTargets.map(item => [item.lessonRef, item.knowledgePointRef, item.bindingVersion, item.contentHash]), target.publication.questionSelectionRef],
    })
    if (target.knowledgeTargets.length === 0) return {
      taskRef, sourceKind: 'teacher_task' as const, targetKind: 'teacher_task' as const,
      targetRef: target.targetRef, publicationRef: `teacher-task-publication:${target.publicationId}`,
      completionPolicy: 'student_confirmation' as const, sourceVersion,
    }
    if (target.knowledgeTargets.length !== 1) throw new LearningCoreError('invalid_state', '教师任务知识点目标不唯一')
    const knowledge = target.knowledgeTargets[0]
    if (!this.isRef(knowledge.lessonRef, 'lesson') || !this.isRef(knowledge.knowledgePointRef, 'knowledge-point')) {
      throw new LearningCoreError('invalid_state', '教师任务知识点目标无效')
    }
    const fixedQuestionSet = target.publication.questionSelectionRef
      ? await this.readTeacherTaskQuestionSet(target.publication.questionSelectionRef)
      : undefined
    return {
      taskRef, sourceKind: 'teacher_task' as const, targetKind: 'knowledge_point' as const,
      lessonRef: knowledge.lessonRef, knowledgePointRef: knowledge.knowledgePointRef,
      targetRef: target.targetRef, publicationRef: `teacher-task-publication:${target.publicationId}`,
      completionPolicy: 'learning_closure' as const, sourceVersion,
      ...(fixedQuestionSet ? { fixedQuestionSet } : {}),
    }
  }

  private async readTeacherTaskQuestionSet(selectionRef: string) {
    if (!this.questionSelections) throw new LearningCoreError('dependency_unavailable', '教师任务题组快照暂时不可用')
    const snapshot = await this.questionSelections.readForTeacherTask({ selectionRef })
    if (snapshot.items.length !== 5 || snapshot.gradingSnapshot.length !== 5
      || new Set(snapshot.items.map(item => item.questionRef)).size !== 5
      || snapshot.items.some((item, index) => item.questionRef !== snapshot.gradingSnapshot[index]?.questionRef)) {
      throw new LearningCoreError('invalid_state', '教师任务固定题组无效')
    }
    return {
      selectionRef,
      items: snapshot.items.map(item => ({ questionRef: item.questionRef, type: item.type, stem: item.stem, options: item.options.map(option => ({ ...option })) })),
      gradingSnapshot: snapshot.gradingSnapshot.map(item => ({ ...item })),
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

  async completeTeacherTask(input: {
    actorRef: string
    taskRef: string
    targetRef: string
    publicationRef: string
    context: import('../../../public/v1').CommandContext
  }) {
    if (!this.completion) throw new LearningCoreError('dependency_unavailable', '教师任务完成服务暂不可用')
    const learnerId = readCanonicalNumericLearningRef(input.actorRef, 'student')
    const taskId = readCanonicalNumericLearningRef(input.taskRef, 'daily-task')
    if (learnerId === null || taskId === null) throw new LearningCoreError('invalid_command', '教师任务确认引用无效')
    const task = await this.store.studyTasksDaily.findFirst({ where: { id: taskId, userId: learnerId }, select: { id: true, userId: true, sourceType: true, sourceId: true, status: true, updatedAt: true, teacherClosedAt: true } })
    if (!task || task.sourceType !== 'teacher_assignment') throw new LearningCoreError('invalid_state', '教师任务确认目标已变化')
    this.assertTaskNotClosed(task)
    const source = await this.teacherTask(input.taskRef, task)
    if (source.targetKind !== 'teacher_task' || source.targetRef !== input.targetRef || source.publicationRef !== input.publicationRef) {
      throw new LearningCoreError('invalid_state', '教师任务确认目标已变化')
    }
    if (task.status !== 'pending' && task.status !== 'completed') throw new LearningCoreError('invalid_state', '当前任务状态不允许完成')
    const completed = await this.completion.complete({ learnerRef: input.actorRef, taskRef: input.taskRef, context: input.context, managedCompletion: 'learning_round' })
    const verified = await this.verifyTeacherTaskCompletion({
      actorRef: input.actorRef, taskRef: input.taskRef, targetRef: input.targetRef,
      publicationRef: input.publicationRef, effectRef: completed.evidenceRefs[0]!, correlationId: completed.correlationId,
    })
    return { effectRef: completed.evidenceRefs[0]!, correlationId: completed.correlationId, afterSourceRevision: verified.afterSourceRevision }
  }

  async verifyTeacherTaskCompletion(input: {
    actorRef: string
    taskRef: string
    targetRef: string
    publicationRef: string
    effectRef: string
    correlationId: string
  }) {
    const learnerId = readCanonicalNumericLearningRef(input.actorRef, 'student')
    const taskId = readCanonicalNumericLearningRef(input.taskRef, 'daily-task')
    const effectId = readCanonicalNumericLearningRef(input.effectRef, 'learning-evidence')
    if (learnerId === null || taskId === null || effectId === null || !this.isRef(input.targetRef, 'teacher-task-target')
      || !this.isRef(input.publicationRef, 'teacher-task-publication') || !this.isText(input.correlationId)) {
      throw new LearningCoreError('invalid_command', '教师任务完成回执引用无效')
    }
    const task = await this.store.studyTasksDaily.findFirst({ where: { id: taskId, userId: learnerId }, select: { id: true, userId: true, sourceType: true, sourceId: true, status: true, updatedAt: true } })
    if (!task || task.sourceType !== 'teacher_assignment' || task.status !== 'completed' || !task.sourceId) {
      throw new LearningCoreError('invalid_state', '教师任务完成后态无效')
    }
    const target = await this.teacherTask(input.taskRef, task)
    if (target.targetKind !== 'teacher_task' || target.targetRef !== input.targetRef || target.publicationRef !== input.publicationRef) {
      throw new LearningCoreError('invalid_state', '教师任务完成目标不匹配')
    }
    const records = await this.store.learningEvidenceRecord.findMany({
      where: { id: effectId, behaviorType: 'task_completed', sourceRef: input.taskRef },
      select: { id: true, behaviorType: true, sourceRef: true, contentRefs: true, knowledgePointRefs: true, result: true, occurredAt: true, idempotencyKey: true, correlationId: true, causationId: true },
    })
    if (records.length !== 1 || records[0].correlationId !== input.correlationId) {
      throw new LearningCoreError('invalid_state', '教师任务完成证据无效')
    }
    return { afterSourceRevision: target.sourceVersion }
  }

  async recoverTeacherTaskConfirmation(input: { actorRef: string; taskRef: string; idempotencyKey: string }) {
    const learnerId = readCanonicalNumericLearningRef(input.actorRef, 'student')
    const taskId = readCanonicalNumericLearningRef(input.taskRef, 'daily-task')
    if (learnerId === null || taskId === null || !this.isText(input.idempotencyKey)) {
      throw new LearningCoreError('invalid_command', '教师任务恢复引用无效')
    }
    const task = await this.store.studyTasksDaily.findFirst({ where: { id: taskId, userId: learnerId }, select: { id: true, userId: true, sourceType: true, sourceId: true, status: true, updatedAt: true, teacherClosedAt: true } })
    if (!task || task.sourceType !== 'teacher_assignment') return undefined
    this.assertTaskNotClosed(task)
    if (task.status === 'pending') return undefined
    if (task.status !== 'completed') throw new LearningCoreError('invalid_state', '教师任务完成后态无效')
    const target = await this.teacherTask(input.taskRef, task)
    if (target.targetKind !== 'teacher_task') return undefined
    const records = await this.store.learningEvidenceRecord.findMany({
      where: { behaviorType: 'task_completed', sourceRef: input.taskRef, idempotencyKey: input.idempotencyKey },
      select: { id: true, behaviorType: true, sourceRef: true, contentRefs: true, knowledgePointRefs: true, result: true, occurredAt: true, idempotencyKey: true, correlationId: true, causationId: true },
    })
    if (records.length !== 1 || records[0].behaviorType !== 'task_completed' || records[0].sourceRef !== input.taskRef
      || records[0].idempotencyKey !== input.idempotencyKey || !this.isText(records[0].correlationId)) {
      throw new LearningCoreError('invalid_state', '教师任务恢复回执无效')
    }
    return {
      effectRef: `learning-evidence:${records[0].id}`, correlationId: records[0].correlationId,
      afterSourceRevision: target.sourceVersion, targetRef: target.targetRef, publicationRef: target.publicationRef,
    }
  }

  async completeTeacherTaskLearningClosure(input: {
    actorRef: string
    taskRef: string
    roundRef: string
    lessonRef: string
    knowledgePointRef: string
    teachbackEvidenceRefs: string[]
    context: import('../../../public/v1').CommandContext
  }) {
    if (!this.completion) throw new LearningCoreError('dependency_unavailable', '教师任务完成服务暂不可用')
    const learnerId = readCanonicalNumericLearningRef(input.actorRef, 'student')
    const taskId = readCanonicalNumericLearningRef(input.taskRef, 'daily-task')
    const teachbackIds = input.teachbackEvidenceRefs.map(ref => readCanonicalNumericLearningRef(ref, 'learning-evidence'))
    if (learnerId === null || taskId === null || !this.isRef(input.roundRef, 'learning-round')
      || !this.isRef(input.lessonRef, 'lesson') || !this.isRef(input.knowledgePointRef, 'knowledge-point')
      || teachbackIds.length !== 1 || teachbackIds[0] === null) {
      throw new LearningCoreError('invalid_command', '教师任务学习闭环引用无效')
    }
    const task = await this.store.studyTasksDaily.findFirst({ where: { id: taskId, userId: learnerId }, select: { id: true, userId: true, sourceType: true, sourceId: true, status: true, updatedAt: true } })
    if (!task || task.sourceType !== 'teacher_assignment') throw new LearningCoreError('invalid_state', '教师任务学习闭环目标已变化')
    const source = await this.teacherTask(input.taskRef, task)
    if (source.targetKind !== 'knowledge_point' || source.lessonRef !== input.lessonRef || source.knowledgePointRef !== input.knowledgePointRef) {
      throw new LearningCoreError('invalid_state', '教师任务学习闭环目标已变化')
    }
    const records = await this.store.learningEvidenceRecord.findMany({
      where: { id: teachbackIds[0] },
      select: { id: true, behaviorType: true, sourceRef: true, contentRefs: true, knowledgePointRefs: true, result: true, occurredAt: true, idempotencyKey: true, correlationId: true, causationId: true },
    })
    const teachback = records.find(row => row.id === teachbackIds[0] && row.behaviorType === 'teachback_submitted')
    const microId = teachback && readCanonicalNumericLearningRef(teachback.causationId, 'learning-evidence')
    const microRows = microId === null || microId === undefined ? [] : await this.store.learningEvidenceRecord.findMany({
      where: { id: microId, behaviorType: 'practice_submitted' },
      select: { id: true, behaviorType: true, sourceRef: true, contentRefs: true, knowledgePointRefs: true, result: true, occurredAt: true, idempotencyKey: true, correlationId: true, causationId: true },
    })
    const micro = microRows[0]
    if (!micro || !teachback || micro.sourceRef !== input.roundRef || teachback.sourceRef !== `teachback:${input.roundRef}`
      || teachback.causationId !== `learning-evidence:${micro.id}` || teachback.correlationId !== micro.correlationId
      || !this.isPerfect(micro.result) || !this.isPerfect(teachback.result)
      || !micro.contentRefs.includes(input.lessonRef) || !teachback.contentRefs.includes(input.lessonRef)
      || !this.sameRefs(micro.knowledgePointRefs, [input.knowledgePointRef]) || !this.sameRefs(teachback.knowledgePointRefs, [input.knowledgePointRef])) {
      throw new LearningCoreError('invalid_state', '教师任务学习闭环因果证据无效')
    }
    const context = { ...input.context, idempotencyKey: `teacher-task-learning-closure:${input.context.idempotencyKey}`, correlationId: teachback.correlationId, causationId: `learning-evidence:${teachback.id}` }
    const completed = await this.completion.complete({
      learnerRef: input.actorRef, taskRef: input.taskRef, context, managedCompletion: 'learning_round',
      completionProof: { kind: 'learning_closure', roundRef: input.roundRef, microEvidenceRef: `learning-evidence:${micro.id}`, teachbackEvidenceRef: input.teachbackEvidenceRefs[0] },
    })
    const completedTask = await this.store.studyTasksDaily.findFirst({ where: { id: taskId, userId: learnerId }, select: { id: true, userId: true, sourceType: true, sourceId: true, status: true, updatedAt: true } })
    if (!completedTask || completedTask.status !== 'completed') throw new LearningCoreError('invalid_state', '教师任务完成后态无效')
    const after = await this.teacherTask(input.taskRef, completedTask)
    return { effectRef: completed.evidenceRefs[0]!, correlationId: completed.correlationId, afterSourceRevision: after.sourceVersion }
  }

  async verifyTeacherTaskLearningClosure(input: {
    actorRef: string; taskRef: string; roundRef: string; lessonRef: string; knowledgePointRef: string
    effectRef: string; targetRef: string; publicationRef: string
  }) {
    const learnerId = readCanonicalNumericLearningRef(input.actorRef, 'student')
    const taskId = readCanonicalNumericLearningRef(input.taskRef, 'daily-task')
    const effectId = readCanonicalNumericLearningRef(input.effectRef, 'learning-evidence')
    if (learnerId === null || taskId === null || effectId === null || !this.isRef(input.roundRef, 'learning-round')
      || !this.isRef(input.lessonRef, 'lesson') || !this.isRef(input.knowledgePointRef, 'knowledge-point')) throw new LearningCoreError('invalid_command', '教师任务学习闭环回执无效')
    const task = await this.store.studyTasksDaily.findFirst({ where: { id: taskId, userId: learnerId }, select: { id: true, userId: true, sourceType: true, sourceId: true, status: true, updatedAt: true } })
    if (!task || task.sourceType !== 'teacher_assignment' || task.status !== 'completed') throw new LearningCoreError('invalid_state', '教师任务完成后态无效')
    const target = await this.teacherTask(input.taskRef, task)
    if (target.targetKind !== 'knowledge_point' || target.targetRef !== input.targetRef || target.publicationRef !== input.publicationRef
      || target.lessonRef !== input.lessonRef || target.knowledgePointRef !== input.knowledgePointRef) throw new LearningCoreError('invalid_state', '教师任务学习闭环目标不匹配')
    const rows = await this.store.learningEvidenceRecord.findMany({ where: { id: effectId, behaviorType: 'task_completed', sourceRef: input.taskRef }, select: { id: true, behaviorType: true, sourceRef: true, contentRefs: true, knowledgePointRefs: true, result: true, occurredAt: true, idempotencyKey: true, correlationId: true, causationId: true } })
    const result = rows.length === 1 && rows[0].result && typeof rows[0].result === 'object' ? rows[0].result as Record<string, unknown> : undefined
    const proof = result?.completionProof && typeof result.completionProof === 'object' ? result.completionProof as Record<string, unknown> : undefined
    const microId = proof && readCanonicalNumericLearningRef(proof.microEvidenceRef, 'learning-evidence')
    const teachbackId = proof && readCanonicalNumericLearningRef(proof.teachbackEvidenceRef, 'learning-evidence')
    if (!proof || proof.kind !== 'learning_closure' || proof.roundRef !== input.roundRef || microId === null || teachbackId === null) throw new LearningCoreError('invalid_state', '教师任务学习闭环完成证据无效')
    const causal = await this.store.learningEvidenceRecord.findMany({ where: { id: { in: [microId, teachbackId] } }, select: { id: true, behaviorType: true, sourceRef: true, contentRefs: true, knowledgePointRefs: true, result: true, occurredAt: true, idempotencyKey: true, correlationId: true, causationId: true } })
    const micro = causal.find(row => row.id === microId && row.behaviorType === 'practice_submitted')
    const teachback = causal.find(row => row.id === teachbackId && row.behaviorType === 'teachback_submitted')
    if (!micro || !teachback || micro.sourceRef !== input.roundRef || teachback.sourceRef !== `teachback:${input.roundRef}`
      || teachback.causationId !== `learning-evidence:${micro.id}` || teachback.correlationId !== micro.correlationId
      || !this.isPerfect(micro.result) || !this.isPerfect(teachback.result)
      || !micro.contentRefs.includes(input.lessonRef) || !teachback.contentRefs.includes(input.lessonRef)
      || !this.sameRefs(micro.knowledgePointRefs, [input.knowledgePointRef]) || !this.sameRefs(teachback.knowledgePointRefs, [input.knowledgePointRef])) throw new LearningCoreError('invalid_state', '教师任务学习闭环因果证据无效')
    return { afterSourceRevision: target.sourceVersion }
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
