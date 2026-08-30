import { createHash } from 'node:crypto'
import type { LearningEvidence, LearningEvidenceRecord } from '../evidence/public/v1'
import {
  LearningCoreError,
  type Intervention,
  type MicroAssessmentGrade,
  type SpacedRetestOutcome,
  type SubmitSpacedRetestCommand,
  type TaskCompletionOutcome,
} from '../public/v1'
import type { MicroAssessmentGrader, SpacedRetestRecorder } from './ports'
import { isCanonicalNumericLearningRef } from './canonical-learning-ref'
import { validateDependencyRefs } from './validate-learning-ref-result'

type RetestEligibility = {
  schedule: LearningEvidenceRecord & { behaviorType: 'retest_scheduled' }
  initialMastery: LearningEvidenceRecord & { behaviorType: 'teachback_submitted' }
}

export class SpacedRetestHandler {
  constructor(
    private readonly grader: MicroAssessmentGrader,
    private readonly evidence: LearningEvidence,
    private readonly recorder: SpacedRetestRecorder,
    private readonly intervention: Intervention,
  ) {}

  async execute(command: SubmitSpacedRetestCommand): Promise<SpacedRetestOutcome> {
    this.validate(command)
    const inputHash = this.inputHash(command)
    let persistence = await this.recorder.findReplay({
      learnerRef: command.actor.actorId,
      taskRef: command.taskRef,
      idempotencyKey: command.context.idempotencyKey,
      inputHash,
    })
    if (!persistence) {
      const eligibility = await this.loadEligibility(command)
      this.assertWindow(command.context.occurredAt, eligibility.schedule)
      const grade = await this.grader.grade({
        learnerRef: command.actor.actorId,
        unitRef: command.unitRef,
        assessmentRef: command.taskRef,
        responses: command.responses,
      })
      this.validateGrade(command, grade.items)
      validateDependencyRefs(
        grade.knowledgePointRefs || [],
        'knowledge-point',
        '复测判分返回了无效的知识点引用',
      )
      const knowledgePointRefs = grade.knowledgePointRefs || []
      if (!this.sameRefs(knowledgePointRefs, eligibility.initialMastery.knowledgePointRefs)) {
        throw new LearningCoreError('invalid_state', '复测题目必须完整覆盖本轮初步掌握的知识点')
      }
      const correct = grade.items.filter(item => item.correct).length
      const score = Math.round(correct / grade.items.length * 100)
      const allCorrect = correct === grade.items.length
      persistence = await this.recorder.record({
        learnerRef: command.actor.actorId,
        context: {
          ...command.context,
          correlationId: eligibility.schedule.correlationId,
          causationId: eligibility.schedule.evidenceRef,
        },
        unitRef: command.unitRef,
        taskRef: command.taskRef,
        responses: command.responses,
        grade,
        knowledgePointRefs,
        score,
        allCorrect,
        summary: allCorrect
          ? '间隔复测 3/3，形成稳定掌握'
          : `间隔复测 ${correct}/3，返回知识点继续巩固`,
        inputHash,
      })
    }
    return this.outcomeFromPersistence(command, persistence)
  }

  /**
   * Private owner capability for an interrupted caller. It reads only the
   * exact durable recorder receipt; it never reopens eligibility or grades a
   * second submission under a completed/revoked task.
   */
  async readReplay(command: SubmitSpacedRetestCommand): Promise<SpacedRetestOutcome | undefined> {
    this.validate(command)
    const persistence = await this.recorder.findReplay({
      learnerRef: command.actor.actorId,
      taskRef: command.taskRef,
      idempotencyKey: command.context.idempotencyKey,
      inputHash: this.inputHash(command),
    })
    return persistence ? this.outcomeFromPersistence(command, persistence) : undefined
  }

  private async outcomeFromPersistence(
    command: SubmitSpacedRetestCommand,
    persistence: Awaited<ReturnType<SpacedRetestRecorder['record']>>,
  ): Promise<SpacedRetestOutcome> {
    this.validatePersistence(command, persistence)
    const grade = persistence.grade
    const total = grade.items.length
    const correct = grade.items.filter(item => item.correct).length
    const score = persistence.score
    const allCorrect = persistence.allCorrect
    const nextAction = allCorrect
      ? 'continue' as const
      : correct === 2
        ? 'correction' as const
        : 'reteach' as const
    const cycleContext = {
      ...command.context,
      correlationId: persistence.correlationId,
      causationId: persistence.evidenceRefs[0],
    }
    validateDependencyRefs(
      persistence.wrongQuestionRefs,
      'wrong-question',
      '复测持久化返回了无效的错题引用',
    )
    validateDependencyRefs(
      persistence.evidenceRefs,
      'learning-evidence',
      '复测持久化返回了无效的证据引用',
    )
    const taskCompletion = await this.intervention.dispatch({
      type: 'complete_task',
      actor: command.actor,
      context: {
        ...cycleContext,
        idempotencyKey: this.taskCompletionIdempotencyKey(
          command.context.idempotencyKey,
        ),
        causationId: cycleContext.causationId,
      },
      taskRef: command.taskRef,
      managedCompletion: 'spaced_retest',
    })
    this.validateTaskCompletion(command, cycleContext.correlationId, taskCompletion)

    return {
      unitId: command.unitRef,
      correlationId: cycleContext.correlationId,
      stateVersion: persistence.stateVersion,
      state: allCorrect ? 'completed' : correct === 2 ? 'correcting' : 'learning',
      retest: {
        taskRef: command.taskRef,
        total,
        correct,
        score,
        items: grade.items,
      },
      mastery: allCorrect ? 'stable_mastery' : 'needs_reinforcement',
      wrongQuestionRefs: persistence.wrongQuestionRefs,
      evidenceRefs: [...persistence.evidenceRefs, ...taskCompletion.evidenceRefs],
      nextAction,
    }
  }

  private validatePersistence(
    command: SubmitSpacedRetestCommand,
    persistence: Awaited<ReturnType<SpacedRetestRecorder['record']>>,
  ): void {
    this.validateGrade(command, persistence.grade.items)
    validateDependencyRefs(
      persistence.knowledgePointRefs,
      'knowledge-point',
      '复测持久化返回了无效的知识点引用',
    )
    const correct = persistence.grade.items.filter(item => item.correct).length
    if (!persistence.correlationId.trim()
      || persistence.score !== Math.round(correct / persistence.grade.items.length * 100)
      || persistence.allCorrect !== (correct === persistence.grade.items.length)) {
      throw new LearningCoreError('dependency_unavailable', '复测持久化结果与作答不一致')
    }
  }

  private validate(command: SubmitSpacedRetestCommand): void {
    if (command.actor.role !== 'student'
      || !isCanonicalNumericLearningRef(command.actor.actorId, 'student')) {
      throw new LearningCoreError('forbidden', '只有学生可以提交间隔复测')
    }
    if (!isCanonicalNumericLearningRef(command.unitRef, 'lesson')
      || !isCanonicalNumericLearningRef(command.taskRef, 'daily-task')
      || !Number.isFinite(Date.parse(command.context.occurredAt))
      || !command.responses.every(response => (
        isCanonicalNumericLearningRef(response.questionRef, 'question')
      ))) {
      throw new LearningCoreError('invalid_command', '间隔复测命令格式错误')
    }
    if (command.responses.length !== 3) {
      throw new LearningCoreError('invalid_command', '每次间隔复测必须提交 3 道题')
    }
    const questionRefs = command.responses.map(response => response.questionRef)
    if (new Set(questionRefs).size !== questionRefs.length) {
      throw new LearningCoreError('invalid_command', '间隔复测题目不能重复')
    }
  }

  private async loadEligibility(command: SubmitSpacedRetestCommand): Promise<RetestEligibility> {
    const schedules = await this.evidence.query({
      learnerRef: command.actor.actorId,
      behaviorTypes: ['retest_scheduled'],
      sourceRef: command.taskRef,
      limit: 2,
    })
    const schedule = schedules.records[0]
    if (!schedule
      || schedules.records.length !== 1
      || schedule.behaviorType !== 'retest_scheduled'
      || !schedule.contentRefs.includes(command.unitRef)) {
      throw new LearningCoreError('invalid_state', '当前任务未绑定该课时的初步掌握证据')
    }
    const initialMasteryRef = (schedule.evidence?.refs || []).find(ref => (
      isCanonicalNumericLearningRef(ref, 'learning-evidence')
    ))
    if (!initialMasteryRef || schedule.causationId !== initialMasteryRef) {
      throw new LearningCoreError('invalid_state', '复测任务缺少可信的初步掌握因果链')
    }
    const initialMastery = await this.findEvidenceRecord(
      command.actor.actorId,
      'teachback_submitted',
      initialMasteryRef,
    )
    if (!initialMastery
      || initialMastery.behaviorType !== 'teachback_submitted'
      || initialMastery.correlationId !== schedule.correlationId
      || !initialMastery.contentRefs.includes(command.unitRef)
      || initialMastery.result.status !== 'completed'
      || !initialMastery.result.correct
      || initialMastery.result.score !== 100
      || initialMastery.knowledgePointRefs.length === 0) {
      throw new LearningCoreError('invalid_state', '复测任务未关联有效的初步掌握')
    }
    await this.assertPerfectMicroAssessment(command, initialMastery)
    return { schedule, initialMastery }
  }

  private async assertPerfectMicroAssessment(
    command: SubmitSpacedRetestCommand,
    initialMastery: LearningEvidenceRecord & { behaviorType: 'teachback_submitted' },
  ): Promise<void> {
    const assessmentRef = (initialMastery.evidence?.refs || []).find(ref => (
      ref.startsWith('micro-assessment:')
    ))
    if (!assessmentRef) {
      throw new LearningCoreError('invalid_state', '初步掌握缺少三题微测证据')
    }
    const assessments = await this.evidence.query({
      learnerRef: command.actor.actorId,
      behaviorTypes: ['practice_submitted'],
      sourceRef: assessmentRef,
      limit: 10,
    })
    const assessment = assessments.records.find(record => (
      record.behaviorType === 'practice_submitted'
      && record.correlationId === initialMastery.correlationId
      && record.contentRefs.includes(command.unitRef)
      && record.result.status === 'completed'
      && record.result.correct
      && record.result.score === 100
    ))
    const questionRefs = (assessment?.evidence?.refs || []).filter(ref => (
      isCanonicalNumericLearningRef(ref, 'question')
    ))
    if (!assessment
      || questionRefs.length !== 3
      || new Set(questionRefs).size !== 3
      || !this.sameRefs(
        assessment.knowledgePointRefs,
        initialMastery.knowledgePointRefs,
      )) {
      throw new LearningCoreError('invalid_state', '初步掌握未关联同轮 3/3 微测')
    }
  }

  private async findEvidenceRecord(
    learnerRef: string,
    behaviorType: 'teachback_submitted',
    evidenceRef: string,
  ) {
    let cursor: string | undefined
    do {
      const page = await this.evidence.query({
        learnerRef,
        behaviorTypes: [behaviorType],
        limit: 100,
        ...(cursor ? { cursor } : {}),
      })
      const record = page.records.find(item => item.evidenceRef === evidenceRef)
      if (record) return record
      cursor = page.nextCursor
    } while (cursor)
    return undefined
  }

  private assertWindow(
    occurredAt: string,
    schedule: LearningEvidenceRecord & { behaviorType: 'retest_scheduled' },
  ): void {
    const timestamp = Date.parse(occurredAt)
    if (timestamp < Date.parse(schedule.result.earliestAt)
      || timestamp > Date.parse(schedule.result.latestAt)) {
      throw new LearningCoreError('invalid_state', '间隔复测只能在初步掌握后的第 3 至第 7 天提交')
    }
  }

  private validateGrade(
    command: SubmitSpacedRetestCommand,
    items: MicroAssessmentGrade['items'],
  ): void {
    const questionRefs = items.map(item => item.questionRef)
    validateDependencyRefs(
      questionRefs,
      'question',
      '复测判分返回了无效的题目引用',
    )
    const submitted = new Set(command.responses.map(response => response.questionRef))
    if (questionRefs.length !== command.responses.length
      || new Set(questionRefs).size !== questionRefs.length
      || !questionRefs.every(ref => submitted.has(ref))
      || items.some(item => (
        typeof item.correct !== 'boolean'
        || (item.title !== undefined && typeof item.title !== 'string')
        || (item.type !== undefined && typeof item.type !== 'string')
        || (item.userAnswer !== undefined && typeof item.userAnswer !== 'string')
        || (item.correctAnswer !== undefined && typeof item.correctAnswer !== 'string')
        || (item.analysis !== undefined
          && item.analysis !== null
          && typeof item.analysis !== 'string')
      ))) {
      throw new LearningCoreError('dependency_unavailable', '复测判分结果与提交题目不一致')
    }
  }

  private validateTaskCompletion(
    command: SubmitSpacedRetestCommand,
    correlationId: string,
    outcome: TaskCompletionOutcome,
  ): void {
    validateDependencyRefs(
      outcome.evidenceRefs,
      'learning-evidence',
      '任务完成模块返回了无效的证据引用',
    )
    if (outcome.taskRef !== command.taskRef
      || outcome.learnerRef !== command.actor.actorId
      || outcome.correlationId !== correlationId
      || outcome.status !== 'completed') {
      throw new LearningCoreError('dependency_unavailable', '复测任务完成结果与命令不一致')
    }
  }

  private sameRefs(left: string[], right: string[]): boolean {
    return left.length === right.length
      && new Set(left).size === left.length
      && new Set(right).size === right.length
      && left.every(ref => right.includes(ref))
  }

  private inputHash(command: SubmitSpacedRetestCommand): string {
    return createHash('sha256').update(JSON.stringify({
      unitRef: command.unitRef,
      taskRef: command.taskRef,
      responses: command.responses.map(response => ({
        questionRef: response.questionRef,
        answer: response.answer.trim().toUpperCase(),
      })),
    })).digest('hex')
  }

  private taskCompletionIdempotencyKey(idempotencyKey: string): string {
    const digest = createHash('sha256').update(idempotencyKey).digest('hex')
    return `spaced-retest-task:${digest}`
  }
}
