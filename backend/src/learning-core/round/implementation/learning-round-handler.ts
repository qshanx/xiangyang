import { createHash } from 'node:crypto'
import {
  LearningCoreError,
  type CoachLearningCommand,
  type CoachActionProposal,
  type LearningRoundPreview,
  type LearningRoundPreviewQuery,
  type LearningRoundPrimaryAction,
  type LearningRoundCommandResult,
  type LearningRoundConfirmSwitchAction,
  type LearningRoundQuery,
  type LearningRoundResult,
  type LearningRoundSwitchConfirmation,
  type LearningRoundTarget,
  type LearningAnswerWorkspacePresentation,
  type LearningAnswerWorkspaceAnswer,
  LEARNING_ANSWER_WORKSPACE_FILL_BLANK_MAX_LENGTH,
  type ReadAnswerWorkspaceQuery,
  type ExplainReasoningCommand,
  type MicroAssessmentGrade,
  type MicroAssessmentOutcome,
  type PauseLearningRoundCommand,
  type ResumeLearningRoundCommand,
  type StartLearningRoundCommand,
  type SubmitLearningRoundMicroAssessmentCommand,
  type SubmitLearningRoundCorrectionCommand,
  type SubmitLearningRoundVariantPracticeCommand,
  type SubmitLearningRoundTeachbackCommand,
  type CompleteLearningRoundTeacherTaskCommand,
  type CorrectionOutcome,
  type VariantPracticeOutcome,
  type VariantPracticeQuestion,
  type SubmitMicroAssessmentCommand,
  type SubmitSpacedRetestCommand,
  type SpacedRetestOutcome,
  type TeachbackOutcome,
} from '../../public/v1'
import { isCanonicalNumericLearningRef } from '../../implementation/canonical-learning-ref'
import type { InterventionLearningRoundTaskSource } from '../../intervention/implementation/task-learning-round-source'
import type { LearningRoundQuestionSelectionOwner } from '../../content/implementation/learning-round-question-selection-owner'
import type { WrongQuestionBook, WrongQuestionLifecycleView } from '../../correction/public/v1'
import type { LearningCalendarPolicy } from '../../plan/public/v1'
import { DeterministicCoachingPolicy, type CoachingDecision } from './coaching-policy'

type GoalSource = {
  lessonRef: string
  courseRef: string
  lessonTitle: string
  contentRefs: string[]
  lessonEligibilityRevision: string
}

export interface LearningRoundLessonSource {
  readGoalSource(request: { actorRef: string; lessonRef: string }): Promise<GoalSource>
  /** Only a persisted round binding may call this path; it is not a role/public reader. */
  checkBoundSource(request: {
    actorRef: string
    binding: { lessonRef: string; courseRef: string }
  }): Promise<'authorized' | 'revoked' | 'missing'>
}

export interface LearningRoundGoalContent {
  resolveGoalContent(request: {
    requesterRef: string
    contentRefs: string[]
  }): Promise<Array<{ contentRef: string; revisionRef: string }>>
}

export interface LearningRoundGoalCatalog {
  listLessonKnowledgePoints(request: {
    lessonRef: string
    contentRefs: string[]
  }): Promise<{
    membershipRevision: string
    candidates: Array<{
      knowledgePointRef: string
      title: string
      revision: string
    }>
  }>
}

export type StoredLearningRound = {
  roundRef: string
  learnerRef: string
  source: 'self_lesson' | 'teacher_task' | 'spaced_retest_task' | 'wrong_question'
  taskRef?: string
  wrongQuestionRef?: string
  sourceRevision?: string
  cycleRef?: string
  taskEffectReceipt?: { effectRef: string; correlationId: string; sourceRevision: string; targetRef?: string; publicationRef?: string }
  lessonRef?: string
  courseRef?: string
  knowledgePointRef?: string
  goalVersion: string
  state: 'active' | 'paused' | 'completed'
  phase: 'explanation' | 'micro_assessment' | 'correction' | 'variant_practice' | 'teachback' | 'spaced_retest_reteach' | 'completed'
  microAssessment?: RoundMicroAssessmentSnapshot
  pendingMicroAssessment?: { idempotencyKey: string; fingerprint: string; occurredAt?: string }
  pendingCorrection?: { idempotencyKey: string; fingerprint: string }
  pendingVariantPractice?: { idempotencyKey: string; fingerprint: string }
  pendingTeachback?: { idempotencyKey: string; fingerprint: string }
  lowScoreRecovery?: {
    corrections: Array<{ wrongQuestionRef: string; questionRef: string }>
    correctionIndex: number
    variantPractice?: VariantPracticeQuestion
  }
  roundVersion: number
  createdAt: string
  updatedAt: string
}

type StoredReceipt = {
  learnerRef: string
  idempotencyKey: string
  fingerprint: string
  roundRef: string
  binding: ({ kind: 'knowledge_point'; lessonRef: string; courseRef: string; knowledgePointRef: string } | {
    kind: 'teacher_task'; taskRef: string; targetRef: string; publicationRef: string
  } | {
    kind: 'wrong_question_correction'; wrongQuestionRef: string
  }) & { goalVersion: string }
  result: LearningRoundResult
  microOutcome?: MicroAssessmentOutcome
  correctionOutcome?: CorrectionOutcome
  variantPracticeOutcome?: VariantPracticeOutcome
  teachbackOutcome?: TeachbackOutcome
  spacedRetestOutcome?: SpacedRetestOutcome
}

type RoundMicroAssessmentSnapshot = {
  selectionRef: string
  contentRefs: string[]
  items: Array<{
    questionRef: string
    type: string
    stem: string
    options: Array<{ label: string; content: string }>
  }>
  grades: Array<{ questionRef: string; correctAnswer: string }>
}

type RoundTaskSource = Awaited<ReturnType<InterventionLearningRoundTaskSource['resolveTaskGoalSource']>>

export type LearningRoundMicroAssessmentExecution = {
  kind: 'micro_assessment'
  source: StoredLearningRound['source']
  command: SubmitMicroAssessmentCommand
  gradingSnapshot: Array<{ questionRef: string; correctAnswer: string }>
  questions: Array<{
    questionRef: string
    type: string
    stem: string
    options: Array<{ label: string; content: string }>
  }>
  grade: MicroAssessmentGrade
  replay?: MicroAssessmentOutcome
}

export type LearningRoundSpacedRetestExecution = {
  kind: 'spaced_retest'
  command: SubmitSpacedRetestCommand
}

export type LearningRoundCorrectionExecution = {
  command: import('../../public/v1').SubmitCorrectionCommand
  replay?: CorrectionOutcome
}

export type LearningRoundVariantPracticeExecution = {
  command: import('../../public/v1').SubmitVariantPracticeCommand
  replay?: VariantPracticeOutcome
}

export type LearningRoundTeachbackExecution = {
  command: ExplainReasoningCommand
  trustedQuestionSnapshot: Array<{ questionRef: string; stem: string; correctAnswer: string; analysis: null }>
  replay?: TeachbackOutcome
}

export type LearningRoundCoachingDecision = CoachingDecision & {
  proposal: CoachActionProposal
}

export interface LearningRoundTransaction {
  readRound(roundRef: string): Promise<StoredLearningRound | null>
  readActive(learnerRef: string): Promise<StoredLearningRound | null>
  readByTarget(request: {
    learnerRef: string
    source: StoredLearningRound['source']
    taskRef?: string
    wrongQuestionRef?: string
    lessonRef?: string
    knowledgePointRef?: string
  }): Promise<StoredLearningRound | null>
  readReceipt(request: { learnerRef: string; idempotencyKey: string }): Promise<StoredReceipt | null>
  createRound(round: Omit<StoredLearningRound, 'roundRef'>): Promise<StoredLearningRound>
  updateRound(round: StoredLearningRound): Promise<StoredLearningRound>
  writeReceipt(receipt: StoredReceipt): Promise<void>
}

export interface LearningRoundStore {
  transaction<T>(learnerRef: string, work: (transaction: LearningRoundTransaction) => Promise<T>): Promise<T>
  readRound(learnerRef: string, roundRef: string): Promise<StoredLearningRound | null>
  readActive(learnerRef: string): Promise<StoredLearningRound | null>
  readCompletedTeacherKnowledgeTask(learnerRef: string, taskRef: string): Promise<StoredLearningRound | null>
  readLatestCompletedLesson(learnerRef: string): Promise<Pick<StoredLearningRound, 'lessonRef' | 'knowledgePointRef' | 'updatedAt'> | null>
}

type RoundGoal = {
  target: LearningRoundTarget
  goalVersion: string
  candidates: Array<{ knowledgePointRef: string; title: string }>
  taskSource?: RoundTaskSource
  wrongQuestion?: WrongQuestionLifecycleView
  fixedMicroAssessment?: RoundMicroAssessmentSnapshot
}

type RoundCommand = StartLearningRoundCommand | PauseLearningRoundCommand | ResumeLearningRoundCommand | CompleteLearningRoundTeacherTaskCommand

/**
 * LearningUnit 内部的深 Module：组合三个来源 owner 的窄 read capability，
 * 并独占 round、版本、单 active、切换和命令收据。不会写消息、证据或任务。
 */
export class LearningRoundHandler {
  private readonly coachingPolicy = new DeterministicCoachingPolicy()

  constructor(private readonly dependencies: {
    store: LearningRoundStore
    lessonSource: LearningRoundLessonSource
    content: LearningRoundGoalContent
    catalog: LearningRoundGoalCatalog
    /** Calendar ownership stays in LearningPlan; rounds only compare its canonical local dates. */
    calendar: Pick<LearningCalendarPolicy, 'localDate'>
    questions?: LearningRoundQuestionSelectionOwner
    taskSource?: InterventionLearningRoundTaskSource
    wrongQuestionBook?: WrongQuestionBook
    isEnabled: () => boolean
  }) {}

  private knowledgePointTarget(target: LearningRoundTarget): Extract<LearningRoundTarget, { kind: 'knowledge_point' }> {
    if (target.kind !== 'knowledge_point') throw new LearningCoreError('invalid_state', '教师任务不具备知识点学习目标')
    return target
  }

  async read(query: LearningRoundPreviewQuery): Promise<LearningRoundPreview>
  async read(query: LearningRoundQuery): Promise<{ view: 'learning_round'; round: LearningRoundResult | null }>
  async read(query: ReadAnswerWorkspaceQuery): Promise<LearningAnswerWorkspacePresentation>
  async read(query: LearningRoundPreviewQuery | LearningRoundQuery | ReadAnswerWorkspaceQuery): Promise<LearningRoundPreview | { view: 'learning_round'; round: LearningRoundResult | null } | LearningAnswerWorkspacePresentation> {
    this.assertEnabled()
    const learnerRef = this.assertStudent(query.actor)
    this.assertReadContext(query.context)
    if (query.view === 'learning_round_preview') {
      const goal = await this.buildGoalFromPreview(learnerRef, query)
      const selected = goal.target.kind === 'knowledge_point' ? goal.target.knowledgePointRef : undefined
      return {
        view: 'learning_round_preview',
        target: goal.target,
        goalVersion: goal.goalVersion,
        entryAssessment: await this.entryAssessment(learnerRef, query.context.occurredAt),
        recommendedKnowledgePointRef: selected,
        knowledgePointCandidates: goal.candidates,
        primaryAction: { code: 'start_learning' },
        recoveryAction: query.wrongQuestionRef
          ? { code: 'return_to_wrong_book' }
          : goal.target.kind === 'knowledge_point'
          ? { code: 'return_to_lesson', lessonRef: goal.target.lessonRef }
          : { code: 'return_to_tasks' },
      }
    }
    if (query.view === 'learning_answer_workspace') {
      if (!['micro_assessment', 'correction', 'variant_practice', 'spaced_retest'].includes(query.locator.workspaceKind) || !isCanonicalNumericLearningRef(query.locator.ownerRef, 'learning-round')) {
        throw new LearningCoreError('invalid_command', '学习答题工作台定位无效')
      }
      const round = await this.requireRound(learnerRef, query.locator.ownerRef)
      await this.validateStoredRound(learnerRef, round)
      if (round.state !== 'active' || this.hasPendingClaim(round)) {
        throw new LearningCoreError('invalid_state', '当前学习轮次不可答题')
      }
      return this.answerWorkspace(round, query.locator.workspaceKind)
    }
    if (query.roundRef !== undefined && !isCanonicalNumericLearningRef(query.roundRef, 'learning-round')) {
      throw new LearningCoreError('invalid_command', '无效的学习轮次引用')
    }
    if (query.lessonRef !== undefined && (!isCanonicalNumericLearningRef(query.lessonRef, 'lesson') || query.roundRef !== undefined)) {
      throw new LearningCoreError('invalid_command', '无效的课时范围学习轮次读取')
    }
    if (query.taskRef !== undefined && (!isCanonicalNumericLearningRef(query.taskRef, 'daily-task')
      || query.roundRef !== undefined || query.lessonRef !== undefined)) {
      throw new LearningCoreError('invalid_command', '无效的教师任务轮次读取')
    }
    const round = query.taskRef !== undefined
      ? await this.dependencies.store.readCompletedTeacherKnowledgeTask(learnerRef, query.taskRef)
      : query.roundRef
        ? await this.dependencies.store.readRound(learnerRef, query.roundRef)
        : await this.dependencies.store.readActive(learnerRef)
    if (!round) {
      if (query.roundRef) throw new LearningCoreError('not_found', '学习轮次不存在')
      return { view: 'learning_round', round: null }
    }
    if (query.lessonRef !== undefined && round.lessonRef !== query.lessonRef) {
      return { view: 'learning_round', round: null }
    }
    if (query.taskRef !== undefined && (round.phase !== 'completed' || !round.courseRef || !round.taskEffectReceipt)) {
      throw this.invalidRound(round.lessonRef)
    }
    try {
      const goal = await this.validateStoredRound(learnerRef, round)
      return { view: 'learning_round', round: this.toResult(round, goal, query.context.correlationId) }
    } catch (error) {
      if (!query.roundRef && this.isTeacherClosed(error)) return { view: 'learning_round', round: null }
      throw error
    }
  }

  private async entryAssessment(learnerRef: string, occurredAt: string): Promise<LearningRoundPreview['entryAssessment']> {
    const previous = await this.dependencies.store.readLatestCompletedLesson(learnerRef)
    if (!previous?.lessonRef || !previous.knowledgePointRef) return { kind: 'first_learning' }

    const [currentDay, previousDay] = await Promise.all([
      this.dependencies.calendar.localDate({ learnerRef: learnerRef as `student:${number}`, occurredAt }),
      this.dependencies.calendar.localDate({ learnerRef: learnerRef as `student:${number}`, occurredAt: previous.updatedAt }),
    ])
    if (!this.isCalendarDate(currentDay.localDate)
      || !this.isCalendarDate(previousDay.localDate)
      || currentDay.timezone !== previousDay.timezone) {
      throw new LearningCoreError('dependency_unavailable', '学习日历日期策略无效')
    }
    if (previousDay.localDate !== this.previousCalendarDate(currentDay.localDate)) {
      return { kind: 'previous_learning_review_unavailable' }
    }
    return {
      kind: 'previous_learning_review_available',
      previousLessonRef: previous.lessonRef,
      previousKnowledgePointRef: previous.knowledgePointRef,
      prompt: '是否要进行昨日内容小测？',
    }
  }

  async execute(command: StartLearningRoundCommand): Promise<LearningRoundCommandResult>
  async execute(command: PauseLearningRoundCommand): Promise<LearningRoundResult>
  async execute(command: ResumeLearningRoundCommand): Promise<LearningRoundCommandResult>
  async execute(command: CompleteLearningRoundTeacherTaskCommand): Promise<LearningRoundResult>
  async execute(command: RoundCommand): Promise<LearningRoundCommandResult> {
    this.assertEnabled()
    const learnerRef = this.assertStudent(command.actor)
    this.assertCommandContext(command.context)
    this.assertRoundCommand(command)
    if (command.type === 'start_learning_round') return this.start(learnerRef, command)
    if (command.type === 'pause_learning_round') return this.pause(learnerRef, command)
    if (command.type === 'complete_learning_round_teacher_task') return this.completeTeacherTask(learnerRef, command)
    return this.resume(learnerRef, command)
  }

  /**
   * A round-aware Ask is read-only coordination.  The result may permit a
   * normal explanation response, but every phase transition remains behind a
   * separate round owner command and its evidence/receipt gate.
   */
  async proposeCoachingAction(command: CoachLearningCommand): Promise<LearningRoundCoachingDecision> {
    this.assertEnabled()
    const learnerRef = this.assertStudent(command.actor)
    this.assertCommandContext(command.context)
    this.assertCoachingAsk(command)
    const round = await this.requireRound(learnerRef, command.coaching.roundRef)
    await this.validateStoredRound(learnerRef, round)
    return this.coachingPolicy.decide({
      roundRef: round.roundRef,
      expectedRoundVersion: command.coaching.expectedRoundVersion,
      actualRoundVersion: round.roundVersion,
      state: round.state,
      phase: round.phase,
      hasPendingClaim: this.hasPendingClaim(round),
      intent: command.coaching.intent,
    })
  }

  /**
   * Claims the submitted fixed selection before the existing micro-assessment
   * writer runs. A crash after that writer is safe to replay with this same
   * idempotency key; a different key cannot enter while the claim is pending.
   */
  async prepareMicroAssessment(command: SubmitLearningRoundMicroAssessmentCommand): Promise<LearningRoundMicroAssessmentExecution | LearningRoundSpacedRetestExecution> {
    this.assertEnabled()
    const learnerRef = this.assertStudent(command.actor)
    this.assertCommandContext(command.context)
    this.assertRoundMicroAssessmentCommand(command)
    const persisted = await this.requireRound(learnerRef, command.roundRef)
    await this.validateStoredRound(learnerRef, persisted)
    const fingerprint = this.fingerprintMicroAssessment(command)
    return this.dependencies.store.transaction(learnerRef, async transaction => {
      const receipt = await transaction.readReceipt({ learnerRef, idempotencyKey: command.context.idempotencyKey })
      if (receipt) {
        if (receipt.fingerprint !== fingerprint) {
          throw new LearningCoreError('idempotency_conflict', '学习轮次幂等键与已有命令冲突')
        }
        if (!receipt.microOutcome || receipt.roundRef !== command.roundRef) {
          throw new LearningCoreError('idempotency_conflict', '学习轮次幂等键已用于其他命令')
        }
        return { ...this.microExecution(command, await this.requireTransactionRound(transaction, command.roundRef)), replay: receipt.microOutcome }
      }
      const round = await this.requireTransactionRound(transaction, command.roundRef)
      if (round.state !== 'active' || !this.matchesMicroSelection(round, command)) {
        throw this.invalidRound(round.lessonRef)
      }
      if (round.pendingMicroAssessment) {
        if (round.phase === 'micro_assessment'
          && round.pendingMicroAssessment.idempotencyKey === command.context.idempotencyKey
          && round.pendingMicroAssessment.fingerprint === fingerprint) {
          return this.microExecution(command, round)
        }
        throw this.invalidRound(round.lessonRef)
      }
      if (!['explanation', 'micro_assessment'].includes(round.phase) || round.roundVersion !== command.expectedRoundVersion) {
        throw this.invalidRound(round.lessonRef)
      }
      const claimed = await transaction.updateRound({
        ...round,
        phase: 'micro_assessment',
        pendingMicroAssessment: { idempotencyKey: command.context.idempotencyKey, fingerprint, occurredAt: command.context.occurredAt },
        roundVersion: round.roundVersion + 1,
        updatedAt: command.context.occurredAt,
      })
      if (claimed.source === 'spaced_retest_task') return this.spacedRetestExecution(command, claimed)
      return this.microExecution(command, claimed)
    })
  }

  /**
   * Only the exact pending retest claim can use the retest owner's durable
   * replay reader. Normal submissions still revalidate the live task source
   * before they can claim or execute anything.
   */
  async prepareSpacedRetestRecovery(command: SubmitLearningRoundMicroAssessmentCommand): Promise<LearningRoundSpacedRetestExecution | undefined> {
    this.assertEnabled()
    const learnerRef = this.assertStudent(command.actor)
    this.assertCommandContext(command.context)
    this.assertRoundMicroAssessmentCommand(command)
    const fingerprint = this.fingerprintMicroAssessment(command)
    return this.dependencies.store.transaction(learnerRef, async transaction => {
      const round = await this.requireTransactionRound(transaction, command.roundRef)
      if (round.source !== 'spaced_retest_task' || round.state !== 'active'
        || round.phase !== 'micro_assessment' || round.taskEffectReceipt
        || !round.taskRef || !round.sourceRevision || !round.cycleRef
        || round.pendingMicroAssessment?.idempotencyKey !== command.context.idempotencyKey
        || round.pendingMicroAssessment.fingerprint !== fingerprint
        || !this.matchesMicroSelection(round, command)) return undefined
      return this.spacedRetestExecution(command, round)
    })
  }

  async replaySpacedRetestReceipt(command: SubmitLearningRoundMicroAssessmentCommand): Promise<SpacedRetestOutcome | undefined> {
    this.assertEnabled()
    const learnerRef = this.assertStudent(command.actor)
    this.assertCommandContext(command.context)
    this.assertRoundMicroAssessmentCommand(command)
    const fingerprint = this.fingerprintMicroAssessment(command)
    return this.dependencies.store.transaction(learnerRef, async transaction => {
      const receipt = await transaction.readReceipt({ learnerRef, idempotencyKey: command.context.idempotencyKey })
      if (!receipt) return undefined
      if (receipt.fingerprint !== fingerprint || receipt.roundRef !== command.roundRef) {
        throw new LearningCoreError('idempotency_conflict', '学习轮次幂等键已用于其他命令')
      }
      // A regular micro-assessment receipt belongs to the next branch in
      // RoutedLearningUnit. It is not a retest conflict merely because this
      // narrow reader looked first.
      if (!receipt.spacedRetestOutcome) return undefined
      await this.replayReceipt(transaction, learnerRef, receipt, fingerprint)
      return receipt.spacedRetestOutcome
    })
  }

  async completeSpacedRetest(command: SubmitLearningRoundMicroAssessmentCommand, outcome: SpacedRetestOutcome): Promise<void> {
    const learnerRef = this.assertStudent(command.actor)
    const fingerprint = this.fingerprintMicroAssessment(command)
    await this.dependencies.store.transaction(learnerRef, async transaction => {
      const receipt = await transaction.readReceipt({ learnerRef, idempotencyKey: command.context.idempotencyKey })
      if (receipt) {
        if (receipt.fingerprint !== fingerprint || !receipt.spacedRetestOutcome) {
          throw new LearningCoreError('idempotency_conflict', '学习轮次幂等键已用于其他命令')
        }
        return
      }
      const round = await this.requireTransactionRound(transaction, command.roundRef)
      if (round.source !== 'spaced_retest_task' || round.state !== 'active' || round.phase !== 'micro_assessment'
        || !round.taskRef || !round.sourceRevision || !round.cycleRef
        || round.pendingMicroAssessment?.idempotencyKey !== command.context.idempotencyKey
        || round.pendingMicroAssessment.fingerprint !== fingerprint || outcome.retest.taskRef !== round.taskRef) {
        throw this.invalidRound(round.lessonRef)
      }
      const effectRef = outcome.evidenceRefs.find(ref => isCanonicalNumericLearningRef(ref, 'learning-evidence'))
      if (!effectRef) throw new LearningCoreError('dependency_unavailable', '间隔复测缺少可信完成证据')
      const accept = this.dependencies.taskSource?.acceptSpacedRetestEffect
      if (!accept) throw new LearningCoreError('dependency_unavailable', '复测任务完成重绑定服务暂不可用')
      const rebound = await accept({
        actorRef: learnerRef, taskRef: round.taskRef, cycleRef: round.cycleRef,
        lessonRef: round.lessonRef!, knowledgePointRef: round.knowledgePointRef!,
        correlationId: outcome.correlationId, effectRef,
      })
      if (!this.isHash(rebound.afterSourceRevision)) throw new LearningCoreError('dependency_unavailable', '复测任务完成重绑定版本无效')
      const next = await transaction.updateRound({
        ...round,
        state: outcome.mastery === 'stable_mastery' ? 'completed' : 'active',
        // A failed retest stays on the retest-owned remediation path; it may
        // not enter the ordinary round correction chain against a new pool.
        phase: outcome.mastery === 'stable_mastery' ? 'completed' : 'spaced_retest_reteach',
        pendingMicroAssessment: undefined,
        taskEffectReceipt: { effectRef, correlationId: outcome.correlationId, sourceRevision: rebound.afterSourceRevision },
        roundVersion: round.roundVersion + 1,
        updatedAt: command.context.occurredAt,
      })
      const goal = await this.validateStoredRound(learnerRef, next)
      const result = this.toResult(next, goal, command.context.correlationId)
      await transaction.writeReceipt({
        ...this.receipt(learnerRef, command.context.idempotencyKey, fingerprint, result),
        spacedRetestOutcome: outcome,
      })
    })
  }

  async completeMicroAssessment(
    command: SubmitLearningRoundMicroAssessmentCommand,
    outcome: MicroAssessmentOutcome,
  ): Promise<void> {
    const learnerRef = this.assertStudent(command.actor)
    const fingerprint = this.fingerprintMicroAssessment(command)
    await this.dependencies.store.transaction(learnerRef, async transaction => {
      const receipt = await transaction.readReceipt({ learnerRef, idempotencyKey: command.context.idempotencyKey })
      if (receipt) {
        if (receipt.fingerprint !== fingerprint || !receipt.microOutcome) {
          throw new LearningCoreError('idempotency_conflict', '学习轮次幂等键与已有命令冲突')
        }
        return
      }
      const round = await this.requireTransactionRound(transaction, command.roundRef)
      if (round.state !== 'active' || round.phase !== 'micro_assessment'
        || !this.matchesMicroSelection(round, command)
        || round.pendingMicroAssessment?.idempotencyKey !== command.context.idempotencyKey
        || round.pendingMicroAssessment.fingerprint !== fingerprint) {
        throw this.invalidRound(round.lessonRef)
      }
      const goal = await this.validateStoredRound(learnerRef, round)
      const lowScoreRecovery = outcome.nextAction === 'correction'
        ? this.lowScoreRecoveryFrom(round, outcome)
        : undefined
      const next = await transaction.updateRound({
        ...round,
        phase: outcome.nextAction === 'explain_reasoning'
          ? 'teachback'
          : lowScoreRecovery
            ? 'correction'
            : 'explanation',
        pendingMicroAssessment: undefined,
        lowScoreRecovery,
        roundVersion: round.roundVersion + 1,
        updatedAt: command.context.occurredAt,
      })
      const result = this.toResult(next, goal, command.context.correlationId)
      await transaction.writeReceipt({
        ...this.receipt(learnerRef, command.context.idempotencyKey, fingerprint, result),
        microOutcome: outcome,
      })
    })
  }

  async prepareCorrection(command: SubmitLearningRoundCorrectionCommand): Promise<LearningRoundCorrectionExecution> {
    this.assertEnabled()
    const learnerRef = this.assertStudent(command.actor)
    this.assertCommandContext(command.context)
    this.assertRoundCorrectionCommand(command)
    await this.validateStoredRound(learnerRef, await this.requireRound(learnerRef, command.roundRef))
    const fingerprint = this.fingerprintCorrection(command)
    return this.dependencies.store.transaction(learnerRef, async transaction => {
      const receipt = await transaction.readReceipt({ learnerRef, idempotencyKey: command.context.idempotencyKey })
      if (receipt) {
        if (receipt.fingerprint !== fingerprint || !receipt.correctionOutcome || receipt.roundRef !== command.roundRef) {
          throw new LearningCoreError('idempotency_conflict', '学习轮次幂等键与已有命令冲突')
        }
        return { command: this.correctionCommand(command, await this.requireTransactionRound(transaction, command.roundRef)), replay: receipt.correctionOutcome }
      }
      const round = await this.requireTransactionRound(transaction, command.roundRef)
      if (round.state !== 'active' || round.phase !== 'correction' || round.roundVersion !== command.expectedRoundVersion) {
        throw this.invalidRound(round.lessonRef)
      }
      if (round.pendingCorrection) {
        if (round.pendingCorrection.idempotencyKey === command.context.idempotencyKey && round.pendingCorrection.fingerprint === fingerprint) {
          return { command: this.correctionCommand(command, round) }
        }
        throw this.invalidRound(round.lessonRef)
      }
      const claimed = await transaction.updateRound({
        ...round,
        pendingCorrection: { idempotencyKey: command.context.idempotencyKey, fingerprint },
        roundVersion: round.roundVersion + 1,
        updatedAt: command.context.occurredAt,
      })
      return { command: this.correctionCommand(command, claimed) }
    })
  }

  async completeCorrection(command: SubmitLearningRoundCorrectionCommand, outcome: CorrectionOutcome): Promise<void> {
    const learnerRef = this.assertStudent(command.actor)
    const fingerprint = this.fingerprintCorrection(command)
    await this.dependencies.store.transaction(learnerRef, async transaction => {
      const receipt = await transaction.readReceipt({ learnerRef, idempotencyKey: command.context.idempotencyKey })
      if (receipt) {
        if (receipt.fingerprint !== fingerprint || !receipt.correctionOutcome) throw new LearningCoreError('idempotency_conflict', '学习轮次幂等键与已有命令冲突')
        return
      }
      const round = await this.requireTransactionRound(transaction, command.roundRef)
      const current = this.currentRecovery(round)
      if (round.state !== 'active' || round.phase !== 'correction'
        || round.pendingCorrection?.idempotencyKey !== command.context.idempotencyKey
        || round.pendingCorrection.fingerprint !== fingerprint
        || outcome.correction.wrongQuestionRef !== current.wrongQuestionRef) {
        throw this.invalidRound(round.lessonRef)
      }
      const goal = round.source === 'wrong_question'
        ? await this.buildGoalFromWrongQuestion(learnerRef, round.wrongQuestionRef!, round.knowledgePointRef, true)
        : await this.validateStoredRound(learnerRef, round)
      if (round.source === 'wrong_question'
        && (!this.isCorrectionEffectForRound(outcome, round, current.questionRef)
          || goal.wrongQuestion?.status !== (outcome.correction.resolved ? 'resolved' : 'pending')
          || goal.wrongQuestion.questionRef !== current.questionRef
          || goal.wrongQuestion.sourceVersion !== outcome.afterSourceRevision)) {
        throw this.invalidRound(round.lessonRef)
      }
      const correctionResolved = outcome.correction.resolved
      const correctionOnly = goal.target.kind === 'wrong_question_correction'
      const nextMicro = correctionResolved && !correctionOnly && !outcome.variantPractice
        ? await this.selectMicroAssessment(learnerRef, goal, [current.questionRef])
        : correctionResolved
          ? round.microAssessment
          : goal.fixedMicroAssessment ?? round.microAssessment
      const next = await transaction.updateRound({
        ...round,
        state: correctionResolved && correctionOnly ? 'completed' : round.state,
        phase: correctionResolved && correctionOnly
          ? 'completed'
          : correctionResolved
          ? outcome.variantPractice ? 'variant_practice' : 'micro_assessment'
          : 'correction',
        sourceRevision: goal.wrongQuestion?.sourceVersion ?? round.sourceRevision,
        goalVersion: goal.goalVersion,
        ...(nextMicro ? { microAssessment: nextMicro } : {}),
        pendingCorrection: undefined,
        lowScoreRecovery: correctionResolved && correctionOnly ? undefined : {
          ...round.lowScoreRecovery!,
          ...(correctionResolved && outcome.variantPractice ? { variantPractice: outcome.variantPractice } : {}),
        },
        roundVersion: round.roundVersion + 1,
        updatedAt: command.context.occurredAt,
      })
      await transaction.writeReceipt({
        ...this.receipt(learnerRef, command.context.idempotencyKey, fingerprint, this.toResult(next, goal, command.context.correlationId)),
        correctionOutcome: outcome,
      })
    })
  }

  async prepareVariantPractice(command: SubmitLearningRoundVariantPracticeCommand): Promise<LearningRoundVariantPracticeExecution> {
    this.assertEnabled()
    const learnerRef = this.assertStudent(command.actor)
    this.assertCommandContext(command.context)
    this.assertRoundVariantPracticeCommand(command)
    await this.validateStoredRound(learnerRef, await this.requireRound(learnerRef, command.roundRef))
    const fingerprint = this.fingerprintVariantPractice(command)
    return this.dependencies.store.transaction(learnerRef, async transaction => {
      const receipt = await transaction.readReceipt({ learnerRef, idempotencyKey: command.context.idempotencyKey })
      if (receipt) {
        if (receipt.fingerprint !== fingerprint || !receipt.variantPracticeOutcome || receipt.roundRef !== command.roundRef) {
          throw new LearningCoreError('idempotency_conflict', '学习轮次幂等键与已有命令冲突')
        }
        return { command: this.variantPracticeCommand(command, await this.requireTransactionRound(transaction, command.roundRef)), replay: receipt.variantPracticeOutcome }
      }
      const round = await this.requireTransactionRound(transaction, command.roundRef)
      if (round.state !== 'active' || round.phase !== 'variant_practice' || round.roundVersion !== command.expectedRoundVersion) {
        throw this.invalidRound(round.lessonRef)
      }
      if (round.pendingVariantPractice) {
        if (round.pendingVariantPractice.idempotencyKey === command.context.idempotencyKey && round.pendingVariantPractice.fingerprint === fingerprint) {
          return { command: this.variantPracticeCommand(command, round) }
        }
        throw this.invalidRound(round.lessonRef)
      }
      const claimed = await transaction.updateRound({
        ...round,
        pendingVariantPractice: { idempotencyKey: command.context.idempotencyKey, fingerprint },
        roundVersion: round.roundVersion + 1,
        updatedAt: command.context.occurredAt,
      })
      return { command: this.variantPracticeCommand(command, claimed) }
    })
  }

  async completeVariantPractice(command: SubmitLearningRoundVariantPracticeCommand, outcome: VariantPracticeOutcome): Promise<void> {
    const learnerRef = this.assertStudent(command.actor)
    const fingerprint = this.fingerprintVariantPractice(command)
    await this.dependencies.store.transaction(learnerRef, async transaction => {
      const receipt = await transaction.readReceipt({ learnerRef, idempotencyKey: command.context.idempotencyKey })
      if (receipt) {
        if (receipt.fingerprint !== fingerprint || !receipt.variantPracticeOutcome) throw new LearningCoreError('idempotency_conflict', '学习轮次幂等键与已有命令冲突')
        return
      }
      const round = await this.requireTransactionRound(transaction, command.roundRef)
      const current = this.currentRecovery(round)
      const variant = round.lowScoreRecovery?.variantPractice
      if (round.state !== 'active' || round.phase !== 'variant_practice'
        || round.pendingVariantPractice?.idempotencyKey !== command.context.idempotencyKey
        || round.pendingVariantPractice.fingerprint !== fingerprint
        || !variant || outcome.variantPractice.wrongQuestionRef !== current.wrongQuestionRef
        || outcome.variantPractice.questionRef !== variant.questionRef) {
        throw this.invalidRound(round.lessonRef)
      }
      const goal = await this.validateStoredRound(learnerRef, round)
      const nextIndex = outcome.variantPractice.correct ? round.lowScoreRecovery!.correctionIndex + 1 : round.lowScoreRecovery!.correctionIndex
      const resolvedAll = outcome.variantPractice.correct && nextIndex === round.lowScoreRecovery!.corrections.length
      const nextMicro = resolvedAll ? await this.selectMicroAssessment(learnerRef, goal, this.previousQuestionRefs(round)) : round.microAssessment
      const next = await transaction.updateRound({
        ...round,
        phase: resolvedAll ? 'micro_assessment' : outcome.variantPractice.correct ? 'correction' : 'variant_practice',
        microAssessment: nextMicro,
        pendingVariantPractice: undefined,
        lowScoreRecovery: resolvedAll
          ? undefined
          : { ...round.lowScoreRecovery!, correctionIndex: nextIndex, ...(outcome.variantPractice.correct ? { variantPractice: undefined } : {}) },
        roundVersion: round.roundVersion + 1,
        updatedAt: command.context.occurredAt,
      })
      await transaction.writeReceipt({
        ...this.receipt(learnerRef, command.context.idempotencyKey, fingerprint, this.toResult(next, goal, command.context.correlationId)),
        variantPracticeOutcome: outcome,
      })
    })
  }

  async prepareTeachback(command: SubmitLearningRoundTeachbackCommand): Promise<LearningRoundTeachbackExecution> {
    this.assertEnabled()
    const learnerRef = this.assertStudent(command.actor)
    this.assertCommandContext(command.context)
    this.assertRoundTeachbackCommand(command)
    const persisted = await this.requireRound(learnerRef, command.roundRef)
    await this.validateStoredRound(learnerRef, persisted)
    const fingerprint = this.fingerprintTeachback(command)
    return this.dependencies.store.transaction(learnerRef, async transaction => {
      const receipt = await transaction.readReceipt({ learnerRef, idempotencyKey: command.context.idempotencyKey })
      if (receipt) {
        if (receipt.fingerprint !== fingerprint) throw new LearningCoreError('idempotency_conflict', '学习轮次幂等键与已有命令冲突')
        if (!receipt.teachbackOutcome || receipt.roundRef !== command.roundRef) {
          throw new LearningCoreError('idempotency_conflict', '学习轮次幂等键已用于其他命令')
        }
        return { ...this.teachbackExecution(command, await this.requireTransactionRound(transaction, command.roundRef)), replay: receipt.teachbackOutcome }
      }
      const round = await this.requireTransactionRound(transaction, command.roundRef)
      if (round.state !== 'active' || round.phase !== 'teachback' || !round.microAssessment
        || round.roundVersion !== command.expectedRoundVersion) {
        throw this.invalidRound(round.lessonRef)
      }
      if (round.pendingTeachback) {
        if (round.pendingTeachback.idempotencyKey === command.context.idempotencyKey
          && round.pendingTeachback.fingerprint === fingerprint) {
          return this.teachbackExecution(command, round)
        }
        throw this.invalidRound(round.lessonRef)
      }
      const claimed = await transaction.updateRound({
        ...round,
        pendingTeachback: { idempotencyKey: command.context.idempotencyKey, fingerprint },
        roundVersion: round.roundVersion + 1,
        updatedAt: command.context.occurredAt,
      })
      return this.teachbackExecution(command, claimed)
    })
  }

  async completeTeachback(command: SubmitLearningRoundTeachbackCommand, outcome: TeachbackOutcome): Promise<void> {
    const learnerRef = this.assertStudent(command.actor)
    const fingerprint = this.fingerprintTeachback(command)
    await this.dependencies.store.transaction(learnerRef, async transaction => {
      const receipt = await transaction.readReceipt({ learnerRef, idempotencyKey: command.context.idempotencyKey })
      if (receipt) {
        if (receipt.fingerprint !== fingerprint || !receipt.teachbackOutcome) {
          throw new LearningCoreError('idempotency_conflict', '学习轮次幂等键与已有命令冲突')
        }
        return
      }
      const round = await this.requireTransactionRound(transaction, command.roundRef)
      if (round.state !== 'active' || round.phase !== 'teachback'
        || round.pendingTeachback?.idempotencyKey !== command.context.idempotencyKey
        || round.pendingTeachback.fingerprint !== fingerprint) {
        throw this.invalidRound(round.lessonRef)
      }
      const goal = await this.validateStoredRound(learnerRef, round)
      const teacherTaskSource = goal.taskSource?.sourceKind === 'teacher_task' ? goal.taskSource : undefined
      const closure = outcome.teachback.passed && round.source === 'teacher_task' && teacherTaskSource?.targetKind === 'knowledge_point'
        ? await this.dependencies.taskSource?.completeTeacherTaskLearningClosure?.({
            actorRef: learnerRef, taskRef: round.taskRef!, roundRef: round.roundRef,
            lessonRef: round.lessonRef!, knowledgePointRef: round.knowledgePointRef!,
            teachbackEvidenceRefs: outcome.evidenceRefs, context: command.context,
          })
        : undefined
      if (outcome.teachback.passed && round.source === 'teacher_task' && !closure) {
        throw new LearningCoreError('dependency_unavailable', '教师任务学习闭环完成服务暂不可用')
      }
      const completedGoal = closure
        ? await this.completedTeacherKnowledgeGoal(learnerRef, round, closure.afterSourceRevision)
        : goal
      const next = await transaction.updateRound({
        ...round,
        state: outcome.teachback.passed ? 'completed' : 'active',
        phase: outcome.teachback.passed ? 'completed' : 'teachback',
        ...(closure ? {
          taskEffectReceipt: {
            effectRef: closure.effectRef, correlationId: closure.correlationId, sourceRevision: closure.afterSourceRevision,
            targetRef: teacherTaskSource!.targetRef, publicationRef: teacherTaskSource!.publicationRef,
          },
          goalVersion: completedGoal.goalVersion,
        } : {}),
        pendingTeachback: undefined,
        roundVersion: round.roundVersion + 1,
        updatedAt: command.context.occurredAt,
      })
      const result = this.toResult(next, completedGoal, command.context.correlationId)
      await transaction.writeReceipt({
        ...this.receipt(learnerRef, command.context.idempotencyKey, fingerprint, result),
        teachbackOutcome: outcome,
      })
    })
  }

  private async completedTeacherKnowledgeGoal(learnerRef: string, round: StoredLearningRound, sourceVersion: string): Promise<RoundGoal> {
    if (!round.taskRef || !round.lessonRef || !round.knowledgePointRef || !this.isHash(sourceVersion)) throw this.invalidRound(round.lessonRef)
    const base = await this.buildGoal(learnerRef, round.lessonRef, round.knowledgePointRef)
    return {
      ...base,
      target: { ...this.knowledgePointTarget(base.target), source: 'teacher_task' },
      goalVersion: this.hash({ baseGoalVersion: base.goalVersion, taskRef: round.taskRef, sourceKind: 'teacher_task', sourceVersion, fixedQuestionRefs: null }),
    }
  }

  private async start(learnerRef: string, command: StartLearningRoundCommand): Promise<LearningRoundCommandResult> {
    const fingerprint = this.fingerprint(command)
    return this.dependencies.store.transaction(learnerRef, async transaction => {
      const replay = await transaction.readReceipt({ learnerRef, idempotencyKey: command.context.idempotencyKey })
      if (replay) return this.replayReceipt(transaction, learnerRef, replay, fingerprint)

      const goal = await this.buildGoalFromStart(learnerRef, command)
      if (command.expectedGoalVersion !== goal.goalVersion) throw this.invalidGoal(goal.target.kind === 'knowledge_point' ? goal.target.lessonRef : undefined)
      const active = await transaction.readActive(learnerRef)
      if (goal.wrongQuestion?.status === 'resolved' && goal.target.kind === 'wrong_question_correction') {
        throw this.invalidWrongQuestionRound()
      }
      const existing = goal.wrongQuestion?.status === 'resolved'
        ? null
        : await transaction.readByTarget({
        learnerRef,
        source: goal.wrongQuestion ? 'wrong_question' : goal.taskSource?.sourceKind || 'self_lesson',
        ...(goal.taskSource ? { taskRef: goal.taskSource.taskRef } : {}),
        ...(goal.wrongQuestion ? { wrongQuestionRef: goal.wrongQuestion.wrongQuestionRef } : {}),
        ...(goal.target.kind === 'knowledge_point' ? { lessonRef: goal.target.lessonRef, knowledgePointRef: goal.target.knowledgePointRef } : {}),
      })
      if (existing && this.hasPendingClaim(existing)) throw this.invalidRound(existing.lessonRef)
      const selection = goal.target.kind === 'teacher_task'
        ? undefined
        : existing?.goalVersion === goal.goalVersion
          ? existing.microAssessment ?? goal.fixedMicroAssessment ?? await this.selectMicroAssessment(learnerRef, goal, goal.wrongQuestion ? [goal.wrongQuestion.questionRef] : [])
          : goal.fixedMicroAssessment ?? await this.selectMicroAssessment(learnerRef, goal, goal.wrongQuestion?.status === 'resolved' ? [goal.wrongQuestion.questionRef] : [])
      const initialCorrection = goal.wrongQuestion?.status === 'pending'
        ? { corrections: [{ wrongQuestionRef: goal.wrongQuestion.wrongQuestionRef, questionRef: goal.wrongQuestion.questionRef }], correctionIndex: 0 }
        : undefined
      if (active && active.roundRef !== existing?.roundRef) {
        const activeGoal = await this.readActiveSwitchGoal(learnerRef, active)
        if (activeGoal && !this.confirmsSwitch(command.confirmSwitch, active)) {
          return this.switchConfirmation(active, activeGoal, command.context.correlationId)
        }
        await transaction.updateRound({
          ...active,
          state: 'paused',
          roundVersion: active.roundVersion + 1,
          updatedAt: command.context.occurredAt,
        })
      }
      let next: StoredLearningRound
      if (existing) {
        next = existing.state === 'active' && existing.goalVersion === goal.goalVersion && (goal.target.kind === 'teacher_task' || existing.microAssessment)
          ? existing
          : await transaction.updateRound({
              ...existing,
              state: 'active',
              phase: goal.wrongQuestion?.status === 'pending'
                ? 'correction'
                : goal.taskSource?.sourceKind === 'spaced_retest_task' || goal.wrongQuestion?.status === 'resolved'
                  ? 'micro_assessment'
                  : 'explanation',
              ...(selection ? { microAssessment: selection } : {}),
              pendingMicroAssessment: undefined,
              pendingCorrection: undefined,
              pendingVariantPractice: undefined,
              pendingTeachback: undefined,
              ...(initialCorrection ? { lowScoreRecovery: initialCorrection } : { lowScoreRecovery: undefined }),
              goalVersion: goal.goalVersion,
              roundVersion: existing.roundVersion + 1,
              updatedAt: command.context.occurredAt,
            })
      } else {
        next = await transaction.createRound({
          learnerRef,
          source: goal.wrongQuestion ? 'wrong_question' : goal.taskSource?.sourceKind || 'self_lesson',
          ...(goal.taskSource ? { taskRef: goal.taskSource.taskRef, sourceRevision: goal.taskSource.sourceVersion } : {}),
          ...(goal.wrongQuestion ? { wrongQuestionRef: goal.wrongQuestion.wrongQuestionRef, sourceRevision: goal.wrongQuestion.sourceVersion } : {}),
          ...(goal.taskSource?.sourceKind === 'spaced_retest_task' ? { cycleRef: goal.taskSource.cycleRef } : {}),
          ...(goal.target.kind === 'knowledge_point' ? {
            lessonRef: goal.target.lessonRef,
            courseRef: goal.target.courseRef,
            knowledgePointRef: goal.target.knowledgePointRef,
          } : {}),
          goalVersion: goal.goalVersion,
          state: 'active',
          phase: goal.wrongQuestion?.status === 'pending'
            ? 'correction'
            : goal.taskSource?.sourceKind === 'spaced_retest_task' || goal.wrongQuestion?.status === 'resolved'
              ? 'micro_assessment'
              : 'explanation',
          ...(selection ? { microAssessment: selection } : {}),
          ...(initialCorrection ? { lowScoreRecovery: initialCorrection } : {}),
          roundVersion: 1,
          createdAt: command.context.occurredAt,
          updatedAt: command.context.occurredAt,
        })
      }
      const result = this.toResult(next, goal, command.context.correlationId)
      await transaction.writeReceipt(this.receipt(learnerRef, command.context.idempotencyKey, fingerprint, result))
      return result
    })
  }

  private async completeTeacherTask(learnerRef: string, command: CompleteLearningRoundTeacherTaskCommand): Promise<LearningRoundResult> {
    const fingerprint = this.fingerprint(command)
    const round = await this.requireRound(learnerRef, command.roundRef)
    const replay = await this.dependencies.store.transaction(learnerRef, async transaction => {
      const receipt = await transaction.readReceipt({ learnerRef, idempotencyKey: command.context.idempotencyKey })
      return receipt ? this.replayReceipt(transaction, learnerRef, receipt, fingerprint) : undefined
    })
    if (replay) return replay
    if (round.source !== 'teacher_task' || round.lessonRef || round.courseRef || round.knowledgePointRef
      || round.state !== 'active' || round.phase !== 'explanation'
      || round.roundVersion !== command.expectedRoundVersion || !round.taskRef || !round.sourceRevision) throw this.invalidRound()
    const recovered = await this.dependencies.taskSource?.recoverTeacherTaskConfirmation?.({
      actorRef: learnerRef, taskRef: round.taskRef, idempotencyKey: command.context.idempotencyKey,
    })
    const goal = recovered
      ? {
          target: {
            contract: 'goal-contract.v1' as const, kind: 'teacher_task' as const, source: 'teacher_task' as const,
            taskRef: round.taskRef, targetRef: recovered.targetRef, publicationRef: recovered.publicationRef,
            completionPolicy: 'student_confirmation' as const, completionPath: ['explanation', 'student_confirmation'] as ['explanation', 'student_confirmation'],
          }, candidates: [], goalVersion: round.goalVersion,
        }
      : await this.validateStoredRound(learnerRef, round)
    if (goal.target.kind !== 'teacher_task') throw this.invalidRound()
    const proof = recovered || await this.dependencies.taskSource?.completeTeacherTask?.({
      actorRef: learnerRef, taskRef: round.taskRef, targetRef: goal.target.targetRef,
      publicationRef: goal.target.publicationRef, context: command.context,
    })
    if (!proof) throw new LearningCoreError('dependency_unavailable', '教师任务完成服务暂不可用')
    if (!isCanonicalNumericLearningRef(proof.effectRef, 'learning-evidence') || !this.isHash(proof.afterSourceRevision)) {
      throw new LearningCoreError('dependency_unavailable', '教师任务完成回执无效')
    }
    return this.dependencies.store.transaction(learnerRef, async transaction => {
      const replay = await transaction.readReceipt({ learnerRef, idempotencyKey: command.context.idempotencyKey })
      if (replay) return this.replayReceipt(transaction, learnerRef, replay, fingerprint)
      const current = await this.requireTransactionRound(transaction, command.roundRef)
      if (current.roundRef !== round.roundRef || current.roundVersion !== command.expectedRoundVersion || current.state !== 'active') throw this.invalidRound()
      const completedGoal = {
        ...goal,
        goalVersion: this.hash({ target: goal.target, sourceRevision: proof.afterSourceRevision }),
      }
      const next = await transaction.updateRound({
        ...current,
        state: 'completed', phase: 'completed',
        taskEffectReceipt: { effectRef: proof.effectRef, correlationId: proof.correlationId, sourceRevision: proof.afterSourceRevision,
          targetRef: goal.target.targetRef, publicationRef: goal.target.publicationRef },
        goalVersion: completedGoal.goalVersion,
        roundVersion: current.roundVersion + 1, updatedAt: command.context.occurredAt,
      })
      const result = this.toResult(next, completedGoal, command.context.correlationId)
      await transaction.writeReceipt(this.receipt(learnerRef, command.context.idempotencyKey, fingerprint, result))
      return result
    })
  }

  private async pause(learnerRef: string, command: PauseLearningRoundCommand): Promise<LearningRoundResult> {
    // Authorization and target revision are checked before an old receipt can be replayed.
    await this.validateStoredRound(learnerRef, await this.requireRound(learnerRef, command.roundRef))
    const fingerprint = this.fingerprint(command)
    return this.dependencies.store.transaction(learnerRef, async transaction => {
      const replay = await transaction.readReceipt({ learnerRef, idempotencyKey: command.context.idempotencyKey })
      if (replay) return this.replayReceipt(transaction, learnerRef, replay, fingerprint)
      const current = await this.requireTransactionRound(transaction, command.roundRef)
      const goal = await this.validateStoredRound(learnerRef, current)
      this.assertNoPendingClaim(current)
      if (current.roundVersion !== command.expectedRoundVersion || current.state !== 'active') {
        throw this.invalidRound(current.lessonRef)
      }
      const next = await transaction.updateRound({
        ...current,
        state: 'paused',
        roundVersion: current.roundVersion + 1,
        updatedAt: command.context.occurredAt,
      })
      const result = this.toResult(next, goal, command.context.correlationId)
      await transaction.writeReceipt(this.receipt(learnerRef, command.context.idempotencyKey, fingerprint, result))
      return result
    })
  }

  private async resume(learnerRef: string, command: ResumeLearningRoundCommand): Promise<LearningRoundCommandResult> {
    // Unlike the optimistic round version, authorization may never be bypassed by a receipt.
    await this.validateStoredRound(learnerRef, await this.requireRound(learnerRef, command.roundRef))
    const fingerprint = this.fingerprint(command)
    return this.dependencies.store.transaction(learnerRef, async transaction => {
      const replay = await transaction.readReceipt({ learnerRef, idempotencyKey: command.context.idempotencyKey })
      if (replay) return this.replayReceipt(transaction, learnerRef, replay, fingerprint)
      const current = await this.requireTransactionRound(transaction, command.roundRef)
      const goal = await this.validateStoredRound(learnerRef, current)
      this.assertNoPendingClaim(current)
      if (current.roundVersion !== command.expectedRoundVersion || current.state !== 'paused') {
        throw this.invalidRound(current.lessonRef)
      }
      const active = await transaction.readActive(learnerRef)
      if (active && active.roundRef !== current.roundRef) {
        const activeGoal = await this.readActiveSwitchGoal(learnerRef, active)
        if (activeGoal && !this.confirmsSwitch(command.confirmSwitch, active)) {
          return this.switchConfirmation(active, activeGoal, command.context.correlationId)
        }
        await transaction.updateRound({
          ...active,
          state: 'paused',
          roundVersion: active.roundVersion + 1,
          updatedAt: command.context.occurredAt,
        })
      }
      const next = await transaction.updateRound({
        ...current,
        state: 'active',
        roundVersion: current.roundVersion + 1,
        updatedAt: command.context.occurredAt,
      })
      const result = this.toResult(next, goal, command.context.correlationId)
      await transaction.writeReceipt(this.receipt(learnerRef, command.context.idempotencyKey, fingerprint, result))
      return result
    })
  }

  private async readActiveSwitchGoal(learnerRef: string, active: StoredLearningRound): Promise<RoundGoal | null> {
    try {
      const goal = await this.validateStoredRound(learnerRef, active)
      this.assertNoPendingClaim(active)
      return goal
    } catch (error) {
      if (this.isTeacherClosed(error)) return null
      throw error
    }
  }

  private isTeacherClosed(error: unknown): boolean {
    return error instanceof LearningCoreError && error.code === 'invalid_state' && error.details?.reason === 'teacher_task_closed'
  }

  private async requireRound(learnerRef: string, roundRef: string): Promise<StoredLearningRound> {
    if (!isCanonicalNumericLearningRef(roundRef, 'learning-round')) {
      throw new LearningCoreError('invalid_command', '无效的学习轮次引用')
    }
    const round = await this.dependencies.store.readRound(learnerRef, roundRef)
    if (!round) throw new LearningCoreError('not_found', '学习轮次不存在')
    return round
  }

  private async requireTransactionRound(transaction: LearningRoundTransaction, roundRef: string) {
    const round = await transaction.readRound(roundRef)
    if (!round) throw new LearningCoreError('not_found', '学习轮次不存在')
    return round
  }

  private async validateStoredRound(learnerRef: string, round: StoredLearningRound): Promise<RoundGoal> {
    if (round.source === 'wrong_question') {
      if (!round.wrongQuestionRef || !round.sourceRevision) throw this.invalidRound(round.lessonRef)
      const goal = await this.buildGoalFromWrongQuestion(learnerRef, round.wrongQuestionRef, round.knowledgePointRef, true)
      if (goal.goalVersion !== round.goalVersion
        || (goal.target.kind === 'knowledge_point' && goal.target.courseRef !== round.courseRef)
        || (goal.target.kind === 'wrong_question_correction' && (round.lessonRef || round.courseRef || round.knowledgePointRef))) throw this.invalidGoal(round.lessonRef)
      return goal
    }
    if (round.source !== 'self_lesson') {
      if (!round.taskRef || !round.sourceRevision || !this.dependencies.taskSource) throw this.invalidRound(round.lessonRef)
      if (round.source === 'teacher_task' && round.lessonRef && round.courseRef && round.knowledgePointRef && round.taskEffectReceipt) {
        const { targetRef, publicationRef } = round.taskEffectReceipt
        if (!targetRef || !publicationRef || !this.dependencies.taskSource.verifyTeacherTaskLearningClosure) throw this.invalidRound(round.lessonRef)
        const after = await this.dependencies.taskSource.verifyTeacherTaskLearningClosure({
          actorRef: learnerRef, taskRef: round.taskRef, roundRef: round.roundRef,
          lessonRef: round.lessonRef, knowledgePointRef: round.knowledgePointRef,
          effectRef: round.taskEffectReceipt.effectRef, targetRef, publicationRef,
        })
        if (after.afterSourceRevision !== round.taskEffectReceipt.sourceRevision) throw this.invalidRound(round.lessonRef)
        const goal = await this.completedTeacherKnowledgeGoal(learnerRef, round, after.afterSourceRevision)
        if (goal.goalVersion !== round.goalVersion || goal.target.courseRef !== round.courseRef) throw this.invalidGoal(round.lessonRef)
        return goal
      }
      if (round.source === 'teacher_task' && !round.lessonRef && !round.courseRef && !round.knowledgePointRef) {
        if (round.taskEffectReceipt) {
          const { targetRef, publicationRef } = round.taskEffectReceipt
          const taskSource = this.dependencies.taskSource
          if (!targetRef || !publicationRef || !taskSource.verifyTeacherTaskCompletion) throw this.invalidRound()
          const verified = await taskSource.verifyTeacherTaskCompletion({
            actorRef: learnerRef, taskRef: round.taskRef, targetRef, publicationRef,
            effectRef: round.taskEffectReceipt.effectRef, correlationId: round.taskEffectReceipt.correlationId,
          })
          if (verified.afterSourceRevision !== round.taskEffectReceipt.sourceRevision) throw this.invalidRound()
          const target: LearningRoundTarget = {
            contract: 'goal-contract.v1', kind: 'teacher_task', source: 'teacher_task', taskRef: round.taskRef,
            targetRef, publicationRef, completionPolicy: 'student_confirmation', completionPath: ['explanation', 'student_confirmation'],
          }
          const goalVersion = this.hash({ target, sourceRevision: verified.afterSourceRevision })
          if (goalVersion !== round.goalVersion) throw this.invalidRound()
          return { target, candidates: [], goalVersion }
        }
        const task = await this.dependencies.taskSource.resolveTaskGoalSource({ actorRef: learnerRef, taskRef: round.taskRef, occurredAt: new Date().toISOString() })
        if (task.sourceKind !== 'teacher_task' || task.targetKind !== 'teacher_task'
          || task.taskRef !== round.taskRef || task.sourceVersion !== round.sourceRevision) throw this.invalidRound()
        const goal = await this.buildGoalFromTask(learnerRef, round.taskRef, new Date().toISOString())
        if (goal.goalVersion !== round.goalVersion || goal.target.kind !== 'teacher_task') throw this.invalidRound()
        return goal
      }
      if (round.source === 'spaced_retest_task' && round.taskEffectReceipt) {
        if (!round.cycleRef || !this.dependencies.taskSource.acceptSpacedRetestEffect) throw this.invalidRound(round.lessonRef)
        const after = await this.dependencies.taskSource.acceptSpacedRetestEffect({
          actorRef: learnerRef, taskRef: round.taskRef, cycleRef: round.cycleRef,
          lessonRef: round.lessonRef!, knowledgePointRef: round.knowledgePointRef!,
          correlationId: round.taskEffectReceipt.correlationId, effectRef: round.taskEffectReceipt.effectRef,
        })
        if (after.afterSourceRevision !== round.taskEffectReceipt.sourceRevision) throw this.invalidGoal(round.lessonRef)
        const goal = await this.buildBoundRetestGoal(learnerRef, round)
        if (goal.goalVersion !== round.goalVersion || goal.target.courseRef !== round.courseRef) throw this.invalidGoal(round.lessonRef)
        return goal
      }
      const task = await this.dependencies.taskSource.resolveTaskGoalSource({ actorRef: learnerRef, taskRef: round.taskRef, occurredAt: new Date().toISOString() })
      if (task.sourceKind === 'teacher_task' && task.targetKind !== 'knowledge_point') throw this.invalidGoal(round.lessonRef)
      if (task.sourceKind !== round.source
        || task.lessonRef !== round.lessonRef || task.knowledgePointRef !== round.knowledgePointRef || task.sourceVersion !== round.sourceRevision
        || (task.sourceKind === 'spaced_retest_task' && task.cycleRef !== round.cycleRef)) {
        throw this.invalidGoal(round.lessonRef)
      }
      const goal = await this.buildGoalFromTask(learnerRef, round.taskRef, new Date().toISOString())
      if (goal.goalVersion !== round.goalVersion || goal.target.courseRef !== round.courseRef) throw this.invalidGoal(round.lessonRef)
      return goal
    }
    let bound: 'authorized' | 'revoked' | 'missing'
    try {
      bound = await this.dependencies.lessonSource.checkBoundSource({
        actorRef: learnerRef,
        binding: { lessonRef: round.lessonRef!, courseRef: round.courseRef! },
      })
    } catch (error) {
      throw this.storedSourceFailure(error, round.lessonRef!)
    }
    if (bound === 'revoked') {
      throw this.revokedBoundSource(round.lessonRef!)
    }
    if (bound === 'missing') {
      throw this.missingBoundSource(round.lessonRef!)
    }
    let source: GoalSource
    try {
      source = await this.dependencies.lessonSource.readGoalSource({ actorRef: learnerRef, lessonRef: round.lessonRef! })
      this.assertGoalSource(source, round.lessonRef!)
    } catch (error) {
      throw this.storedSourceFailure(error, round.lessonRef!)
    }
    let goal: RoundGoal
    try {
      goal = await this.buildGoalFromSource(learnerRef, source, round.knowledgePointRef!)
    } catch (error) {
      throw this.storedGoalFactFailure(error, round.lessonRef!)
    }
    if (goal.target.courseRef !== round.courseRef || goal.goalVersion !== round.goalVersion) {
      throw this.invalidGoal(round.lessonRef)
    }
    return goal
  }

  private async buildGoal(learnerRef: string, lessonRef: string, requestedKnowledgePointRef?: string): Promise<RoundGoal> {
    if (!isCanonicalNumericLearningRef(lessonRef, 'lesson')) {
      throw new LearningCoreError('invalid_command', '无效的课时引用')
    }
    if (requestedKnowledgePointRef !== undefined
      && !isCanonicalNumericLearningRef(requestedKnowledgePointRef, 'knowledge-point')) {
      throw new LearningCoreError('invalid_command', '无效的知识点引用')
    }
    const source = await this.dependencies.lessonSource.readGoalSource({ actorRef: learnerRef, lessonRef })
    this.assertGoalSource(source, lessonRef)
    return this.buildGoalFromSource(learnerRef, source, requestedKnowledgePointRef)
  }

  private async buildGoalFromPreview(learnerRef: string, query: LearningRoundPreviewQuery): Promise<RoundGoal> {
    if (query.wrongQuestionRef !== undefined) {
      if (query.taskRef !== undefined || query.lessonRef !== undefined) {
        throw new LearningCoreError('invalid_command', '错题学习预览不能拼装任务或课时目标')
      }
      return this.buildGoalFromWrongQuestion(learnerRef, query.wrongQuestionRef, query.knowledgePointRef)
    }
    if (query.taskRef !== undefined) {
      if (query.lessonRef !== undefined || query.knowledgePointRef !== undefined) {
        throw new LearningCoreError('invalid_command', '任务学习预览不能拼装课时或知识点目标')
      }
      return this.buildGoalFromTask(learnerRef, query.taskRef, query.context.occurredAt)
    }
    if (query.lessonRef === undefined) {
      throw new LearningCoreError('invalid_command', '学习轮次预览缺少来源引用')
    }
    return this.buildGoal(learnerRef, query.lessonRef, query.knowledgePointRef)
  }

  private async buildGoalFromStart(learnerRef: string, command: StartLearningRoundCommand): Promise<RoundGoal> {
    if (command.wrongQuestionRef !== undefined) {
      if (command.taskRef !== undefined || command.lessonRef !== undefined) {
        throw new LearningCoreError('invalid_command', '错题学习开始不能拼装任务或课时目标')
      }
      return this.buildGoalFromWrongQuestion(learnerRef, command.wrongQuestionRef, command.knowledgePointRef)
    }
    if (command.taskRef !== undefined) {
      if (command.lessonRef !== undefined || command.knowledgePointRef !== undefined) {
        throw new LearningCoreError('invalid_command', '任务学习开始不能拼装课时或知识点目标')
      }
      return this.buildGoalFromTask(learnerRef, command.taskRef, command.context.occurredAt)
    }
    if (command.lessonRef === undefined) {
      throw new LearningCoreError('invalid_command', '学习轮次开始缺少来源引用')
    }
    return this.buildGoal(learnerRef, command.lessonRef, command.knowledgePointRef)
  }

  private async buildGoalFromTask(learnerRef: string, taskRef: string, occurredAt: string): Promise<RoundGoal> {
    if (!isCanonicalNumericLearningRef(taskRef, 'daily-task')) {
      throw new LearningCoreError('invalid_command', '无效的任务引用')
    }
    if (!this.dependencies.taskSource) {
      throw new LearningCoreError('dependency_unavailable', '任务学习来源暂时不可用')
    }
    const source = await this.dependencies.taskSource.resolveTaskGoalSource({ actorRef: learnerRef, taskRef, occurredAt })
    if (source.sourceKind === 'teacher_task' && source.targetKind === 'teacher_task') {
      if (!this.isHash(source.sourceVersion) || !isCanonicalNumericLearningRef(source.targetRef, 'teacher-task-target')
        || !isCanonicalNumericLearningRef(source.publicationRef, 'teacher-task-publication')
        || source.completionPolicy !== 'student_confirmation') {
        throw new LearningCoreError('invalid_state', '教师任务学习来源返回无效')
      }
      return {
        target: {
          contract: 'goal-contract.v1', kind: 'teacher_task', source: 'teacher_task', taskRef,
          targetRef: source.targetRef, publicationRef: source.publicationRef,
          completionPolicy: 'student_confirmation', completionPath: ['explanation', 'student_confirmation'],
        },
        candidates: [], taskSource: source,
        goalVersion: this.hash({ taskRef, sourceKind: source.sourceKind, targetKind: source.targetKind, sourceVersion: source.sourceVersion, targetRef: source.targetRef, publicationRef: source.publicationRef }),
      }
    }
    if (source.taskRef !== taskRef
      || (source.sourceKind === 'teacher_task' && source.targetKind !== 'knowledge_point')
      || !isCanonicalNumericLearningRef(source.lessonRef, 'lesson')
      || !isCanonicalNumericLearningRef(source.knowledgePointRef, 'knowledge-point')
      || !this.isHash(source.sourceVersion)
      || (source.sourceKind === 'spaced_retest_task' && !isCanonicalNumericLearningRef(source.cycleRef, 'learning-evidence'))
      || (source.sourceKind === 'spaced_retest_task' && source.completionPolicy !== 'spaced_retest_causal')
      || (source.sourceKind === 'teacher_task' && source.completionPolicy !== 'learning_closure')) {
      throw new LearningCoreError('invalid_state', '任务学习来源返回无效')
    }
    const goal = await this.buildGoal(learnerRef, source.lessonRef, source.knowledgePointRef)
    const contentRefs = this.knowledgePointTarget(goal.target).contentRefs
    const fixedMicroAssessment = source.sourceKind === 'spaced_retest_task'
      ? await this.fixedRetestSnapshot(learnerRef, source, occurredAt, contentRefs)
      : source.sourceKind === 'teacher_task' && source.fixedQuestionSet
        ? this.fixedTeacherTaskSnapshot(source.fixedQuestionSet, contentRefs)
        : undefined
    return {
      ...goal,
      target: { ...this.knowledgePointTarget(goal.target), source: source.sourceKind },
      taskSource: source,
      ...(fixedMicroAssessment ? { fixedMicroAssessment } : {}),
      goalVersion: this.hash({
        baseGoalVersion: goal.goalVersion,
        taskRef: source.taskRef,
        sourceKind: source.sourceKind,
        sourceVersion: source.sourceVersion,
        fixedQuestionRefs: fixedMicroAssessment?.items.map(item => item.questionRef) || null,
      }),
    }
  }

  /**
   * The wrong-question book owns correction state and source revisions.  A
   * round only consumes its current, student-authorized projection and then
   * verifies the formal lesson catalogue through the ordinary goal builder.
   */
  private async buildGoalFromWrongQuestion(
    learnerRef: string,
    wrongQuestionRef: string,
    requestedKnowledgePointRef?: string,
    allowResolvedCorrectionOnly = false,
  ): Promise<RoundGoal> {
    if (!isCanonicalNumericLearningRef(wrongQuestionRef, 'wrong-question')) {
      throw new LearningCoreError('invalid_command', '无效的错题引用')
    }
    if (!this.dependencies.wrongQuestionBook) {
      throw new LearningCoreError('dependency_unavailable', '错题学习来源暂时不可用')
    }
    const source = await this.dependencies.wrongQuestionBook.readLifecycle({ actorRef: learnerRef, wrongQuestionRef })
    if (!this.isWrongQuestionSource(source)) {
      throw new LearningCoreError('dependency_unavailable', '错题学习来源返回无效')
    }
    const lessonRef = source.contentRefs.find(ref => isCanonicalNumericLearningRef(ref, 'lesson'))
    if (!lessonRef || source.knowledgePointRefs.length === 0) {
      if (source.status === 'resolved' && !allowResolvedCorrectionOnly) throw this.invalidWrongQuestionRound()
      if (requestedKnowledgePointRef !== undefined) throw new LearningCoreError('invalid_state', '该错题没有可用的正式知识点')
      const target: LearningRoundTarget = {
        contract: 'goal-contract.v1', kind: 'wrong_question_correction', source: 'wrong_question', wrongQuestionRef: source.wrongQuestionRef,
        title: source.title, completionPath: ['correction'],
      }
      return {
        target, candidates: [], wrongQuestion: source,
        fixedMicroAssessment: this.correctionSnapshot(source, []),
        goalVersion: this.hash({ source: 'wrong_question', wrongQuestionRef: source.wrongQuestionRef, sourceVersion: source.sourceVersion, status: source.status, questionRef: source.questionRef, correctionOnly: true }),
      }
    }
    if (requestedKnowledgePointRef !== undefined && !source.knowledgePointRefs.includes(requestedKnowledgePointRef)) {
      throw new LearningCoreError('invalid_state', '错题知识点已变化，请重新预览')
    }
    if (requestedKnowledgePointRef === undefined && source.knowledgePointRefs.length > 1) {
      throw new LearningCoreError('invalid_command', '请先选择本次订正的主知识点')
    }
    const selectedKnowledgePointRef = requestedKnowledgePointRef ?? source.knowledgePointRefs[0]
    const base = await this.buildGoal(learnerRef, lessonRef, selectedKnowledgePointRef)
    const target = {
      ...this.knowledgePointTarget(base.target),
      source: 'wrong_question' as const,
      completionPath: source.status === 'pending'
        ? ['correction', 'variant_practice', 'micro_assessment', 'teachback', 'spaced_retest'] as Array<'correction' | 'variant_practice' | 'micro_assessment' | 'teachback' | 'spaced_retest'>
        : ['micro_assessment', 'teachback', 'spaced_retest'] as Array<'micro_assessment' | 'teachback' | 'spaced_retest'>,
    }
    const fixedMicroAssessment = source.status === 'pending'
      ? this.correctionSnapshot(source, target.contentRefs)
      : undefined
    return {
      ...base,
      target,
      wrongQuestion: source,
      ...(fixedMicroAssessment ? { fixedMicroAssessment } : {}),
      goalVersion: this.hash({
        baseGoalVersion: base.goalVersion,
        source: 'wrong_question',
        wrongQuestionRef: source.wrongQuestionRef,
        sourceVersion: source.sourceVersion,
        status: source.status,
        questionRef: source.questionRef,
        selectedKnowledgePointRef,
      }),
    }
  }

  private correctionSnapshot(source: WrongQuestionLifecycleView, contentRefs: string[]): RoundMicroAssessmentSnapshot {
    return {
      selectionRef: `learning-round-selection:${this.hash({ source: 'wrong-question-correction', wrongQuestionRef: source.wrongQuestionRef, sourceVersion: source.sourceVersion }).slice(0, 40)}`,
      contentRefs: [...contentRefs],
      items: [{ questionRef: source.questionRef, type: source.question.type, stem: source.question.stem, options: source.question.options.map(option => ({ ...option })) }],
      // CorrectionHandler is the only grader; this placeholder must never be returned to the client.
      grades: [{ questionRef: source.questionRef, correctAnswer: '__server_owned_correction__' }],
    }
  }

  private async fixedRetestSnapshot(learnerRef: string, source: Extract<RoundTaskSource, { sourceKind: 'spaced_retest_task' }>, occurredAt: string, contentRefs: string[]): Promise<RoundMicroAssessmentSnapshot> {
    const reader = this.dependencies.taskSource?.readSpacedRetestQuestions
    if (!reader) throw new LearningCoreError('dependency_unavailable', '间隔复测固定题目服务暂不可用')
    const projection = await reader({ actorRef: learnerRef, taskRef: source.taskRef, lessonRef: source.lessonRef, cycleRef: source.cycleRef, occurredAt })
    if (projection.questions.length !== 3 || new Set(projection.questions.map(item => item.questionRef)).size !== 3
      || projection.questions.some(item => !isCanonicalNumericLearningRef(item.questionRef, 'question'))) {
      throw new LearningCoreError('invalid_state', '间隔复测固定题目无效')
    }
    return {
      selectionRef: `spaced-retest:${source.taskRef}:${source.sourceVersion}`,
      contentRefs,
      items: projection.questions.map(item => ({ ...item, options: item.options.map(option => ({ ...option })) })),
      // RoutedLearningUnit detects the persisted source and delegates grading to SpacedRetestHandler.
      grades: projection.questions.map(item => ({ questionRef: item.questionRef, correctAnswer: '__server_owned_retest__' })),
    }
  }

  /** Rebuild current lesson/content/catalog facts while retaining only the persisted retest fence and fixed three refs. */
  private async buildBoundRetestGoal(learnerRef: string, round: StoredLearningRound): Promise<RoundGoal> {
    if (round.source !== 'spaced_retest_task' || !round.taskRef || !round.sourceRevision || !round.cycleRef || !round.microAssessment) {
      throw this.invalidRound(round.lessonRef)
    }
    const goal = await this.buildGoal(learnerRef, round.lessonRef!, round.knowledgePointRef!)
    return {
      ...goal,
      target: { ...this.knowledgePointTarget(goal.target), source: 'spaced_retest_task' },
      goalVersion: this.hash({
        baseGoalVersion: goal.goalVersion,
        taskRef: round.taskRef,
        sourceKind: 'spaced_retest_task',
        sourceVersion: round.sourceRevision,
        fixedQuestionRefs: round.microAssessment.items.map(item => item.questionRef),
      }),
    }
  }

  private async buildGoalFromSource(
    learnerRef: string,
    source: GoalSource,
    requestedKnowledgePointRef?: string,
  ): Promise<RoundGoal> {
    const [contents, catalog] = await Promise.all([
      this.dependencies.content.resolveGoalContent({ requesterRef: learnerRef, contentRefs: source.contentRefs }),
      this.dependencies.catalog.listLessonKnowledgePoints({ lessonRef: source.lessonRef, contentRefs: source.contentRefs }),
    ])
    const candidates = this.assertCatalog(catalog)
    const selected = requestedKnowledgePointRef !== undefined
      ? candidates.find(candidate => candidate.knowledgePointRef === requestedKnowledgePointRef)
      : candidates[0]
    if (!selected) {
      throw new LearningCoreError('not_found', '课时没有可学习的正式知识点')
    }
    const contentRefs = contents.map(item => item.contentRef)
    if (contentRefs.length !== source.contentRefs.length
      || contentRefs.some((ref, index) => ref !== source.contentRefs[index])) {
      throw new LearningCoreError('dependency_unavailable', '教材范围返回无效')
    }
    const target: LearningRoundTarget = {
      contract: 'goal-contract.v1',
      kind: 'knowledge_point',
      source: 'self_lesson',
      lessonRef: source.lessonRef,
      courseRef: source.courseRef,
      lessonTitle: source.lessonTitle,
      knowledgePointRef: selected.knowledgePointRef,
      knowledgePointTitle: selected.title,
      contentRefs,
      completionPath: ['explanation', 'micro_assessment', 'teachback', 'spaced_retest'],
    }
    return {
      target,
      candidates: candidates.map(candidate => ({
        knowledgePointRef: candidate.knowledgePointRef,
        title: candidate.title,
      })),
      goalVersion: this.hash({
        contract: target.contract,
        source: target.source,
        lessonEligibilityRevision: source.lessonEligibilityRevision,
        content: contents.map(item => [item.contentRef, item.revisionRef]),
        membershipRevision: catalog.membershipRevision,
        knowledgePoint: [selected.knowledgePointRef, selected.revision],
        completionPath: target.completionPath,
      }),
    }
  }

  private async selectMicroAssessment(
    learnerRef: string,
    goal: RoundGoal,
    excludeQuestionRefs: string[] = [],
  ): Promise<RoundMicroAssessmentSnapshot> {
    if (!this.dependencies.questions) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次题目供给暂时不可用')
    }
    const target = this.knowledgePointTarget(goal.target)
    const selected = await this.dependencies.questions.selectForLearningRound({
      learnerRef,
      lessonRef: target.lessonRef,
      knowledgePointRef: target.knowledgePointRef,
      selectionBusinessKey: `learning-round:${learnerRef}:${target.lessonRef}:${target.knowledgePointRef}:${goal.goalVersion}:${excludeQuestionRefs.join(',') || 'initial'}`,
      ...(excludeQuestionRefs.length ? { excludeQuestionRefs } : {}),
    })
    const snapshot: RoundMicroAssessmentSnapshot = {
      selectionRef: selected.selectionRef,
      contentRefs: [...target.contentRefs],
      items: selected.items.map(item => ({
        questionRef: item.questionRef,
        type: item.type,
        stem: item.stem,
        options: item.options.map(option => ({ ...option })),
      })),
      grades: selected.gradingSnapshot.map(item => ({ questionRef: item.questionRef, correctAnswer: item.correctAnswer })),
    }
    this.assertMicroAssessmentSnapshot(snapshot)
    return snapshot
  }

  private fixedTeacherTaskSnapshot(
    selection: NonNullable<Extract<RoundTaskSource, { sourceKind: 'teacher_task'; targetKind: 'knowledge_point' }>['fixedQuestionSet']>,
    contentRefs: string[],
  ): RoundMicroAssessmentSnapshot {
    const snapshot: RoundMicroAssessmentSnapshot = {
      selectionRef: selection.selectionRef,
      contentRefs: [...contentRefs],
      items: selection.items.map(item => ({
        questionRef: item.questionRef,
        type: item.type,
        stem: item.stem,
        options: item.options.map(option => ({ ...option })),
      })),
      grades: selection.gradingSnapshot.map(item => ({
        questionRef: item.questionRef,
        correctAnswer: item.correctAnswer,
      })),
    }
    this.assertMicroAssessmentSnapshot(snapshot)
    return snapshot
  }

  private lowScoreRecoveryFrom(round: StoredLearningRound, outcome: MicroAssessmentOutcome): NonNullable<StoredLearningRound['lowScoreRecovery']> {
    const wrongItems = outcome.assessment.items.filter(item => item.correct === false)
    if (wrongItems.length === 0 || wrongItems.length !== outcome.wrongQuestionRefs.length
      || wrongItems.some(item => !isCanonicalNumericLearningRef(item.questionRef, 'question'))
      || outcome.wrongQuestionRefs.some(ref => !isCanonicalNumericLearningRef(ref, 'wrong-question'))) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次错题恢复结果无效')
    }
    return {
      corrections: outcome.wrongQuestionRefs.map((wrongQuestionRef, index) => ({
        wrongQuestionRef,
        questionRef: wrongItems[index].questionRef!,
      })),
      correctionIndex: 0,
    }
  }

  private currentRecovery(round: StoredLearningRound) {
    const recovery = round.lowScoreRecovery
    if (!recovery || !Number.isSafeInteger(recovery.correctionIndex)
      || recovery.correctionIndex < 0 || recovery.correctionIndex >= recovery.corrections.length) {
      throw this.invalidRound(round.lessonRef)
    }
    const current = recovery.corrections[recovery.correctionIndex]
    if (!isCanonicalNumericLearningRef(current.wrongQuestionRef, 'wrong-question')
      || !isCanonicalNumericLearningRef(current.questionRef, 'question')) {
      throw this.invalidRound(round.lessonRef)
    }
    return current
  }

  private correctionCommand(command: SubmitLearningRoundCorrectionCommand, round: StoredLearningRound): import('../../public/v1').SubmitCorrectionCommand {
    const current = this.currentRecovery(round)
    return {
      type: 'submit_correction', actor: command.actor, context: command.context,
      wrongQuestionRef: current.wrongQuestionRef, answer: this.correctionAnswer(command, round),
      ...(command.durationSeconds === undefined ? {} : { durationSeconds: command.durationSeconds }),
    }
  }

  private variantPracticeCommand(command: SubmitLearningRoundVariantPracticeCommand, round: StoredLearningRound): import('../../public/v1').SubmitVariantPracticeCommand {
    const current = this.currentRecovery(round)
    const variant = round.lowScoreRecovery?.variantPractice
    if (!variant || !isCanonicalNumericLearningRef(variant.questionRef, 'question')) throw this.invalidRound(round.lessonRef)
    return {
      type: 'submit_variant_practice', actor: command.actor, context: command.context,
        unitRef: round.lessonRef!, wrongQuestionRef: current.wrongQuestionRef,
      questionRef: variant.questionRef, answer: this.variantPracticeAnswer(command, round),
    }
  }

  private correctionAnswer(command: SubmitLearningRoundCorrectionCommand, round: StoredLearningRound): string {
    if (this.isLegacyCorrectionCommand(command)) return command.answer
    const snapshot = round.microAssessment
    const current = this.currentRecovery(round)
    const index = snapshot?.items.findIndex(item => item.questionRef === current.questionRef) ?? -1
    if (!snapshot || index < 0) throw this.invalidRound(round.lessonRef)
    // The original wrong-question answer remains owned by CorrectionHandler;
    // the workspace only needs the selected option label or free-text value.
    return this.workspaceAnswerValue(snapshot.items[index], snapshot.selectionRef, index + 1, command.workspaceAnswer)
  }

  private variantPracticeAnswer(command: SubmitLearningRoundVariantPracticeCommand, round: StoredLearningRound): string {
    if (this.isLegacyVariantCommand(command)) return command.answer
    const variant = round.lowScoreRecovery?.variantPractice
    const selectionRef = round.microAssessment?.selectionRef
    if (!variant || !selectionRef) throw this.invalidRound(round.lessonRef)
    return this.workspaceAnswerValue({ type: variant.type, stem: variant.title, options: variant.options }, `${selectionRef}:variant`, 1, command.workspaceAnswer)
  }

  private previousQuestionRefs(round: StoredLearningRound): string[] {
    const previous = round.microAssessment?.items.map(item => item.questionRef) || []
    const variant = round.lowScoreRecovery?.variantPractice?.questionRef
    return [...new Set([...previous, ...(variant ? [variant] : [])])]
  }

  private microExecution(
    command: SubmitLearningRoundMicroAssessmentCommand,
    round: StoredLearningRound,
  ): LearningRoundMicroAssessmentExecution {
    const snapshot = round.microAssessment
    if (!snapshot || !this.matchesMicroSelection(round, command)) throw this.invalidRound(round.lessonRef)
    this.assertMicroAssessmentSnapshot(snapshot)
    const answers = this.answerValues(snapshot, command)
    if (answers.length !== snapshot.items.length) {
      throw new LearningCoreError('invalid_command', '本轮微测作答数量不匹配')
    }
    const responses = snapshot.items.map((item, index) => ({ questionRef: item.questionRef, answer: answers[index] }))
    const items = responses.map(response => {
      const correctAnswer = snapshot.grades.find(item => item.questionRef === response.questionRef)!.correctAnswer
      return { questionRef: response.questionRef, correct: response.answer.trim() === correctAnswer.trim(), userAnswer: response.answer, correctAnswer }
    })
    return {
      kind: 'micro_assessment',
      source: round.source,
      command: {
        type: 'submit_micro_assessment',
        actor: command.actor,
        // The pending claim is the durable boundary for this submission.  A
        // transport retry has a new request timestamp, but must replay the
        // same evidence fact if the evidence write committed before the round
        // receipt did.  Legacy pending rows did not persist this timestamp;
        // their claim write time is the compatible fallback.
        context: {
          ...command.context,
          occurredAt: round.pendingMicroAssessment?.occurredAt || round.updatedAt,
        },
        unitRef: round.lessonRef!,
        assessmentRef: round.roundRef,
        contentRefs: snapshot.contentRefs,
        knowledgePointRefs: [round.knowledgePointRef!],
        responses,
      },
      gradingSnapshot: snapshot.grades.map(item => ({ ...item })),
      questions: snapshot.items.map(item => ({ ...item, options: item.options.map(option => ({ ...option })) })),
      grade: { items, knowledgePointRefs: [round.knowledgePointRef!] },
    }
  }

  private spacedRetestExecution(command: SubmitLearningRoundMicroAssessmentCommand, round: StoredLearningRound): LearningRoundSpacedRetestExecution {
    const snapshot = round.microAssessment
    if (!snapshot || !round.taskRef || !round.cycleRef || !this.matchesMicroSelection(round, command)) throw this.invalidRound(round.lessonRef)
    const answers = this.answerValues(snapshot, command)
    return {
      kind: 'spaced_retest',
      command: {
        type: 'submit_spaced_retest', actor: command.actor, context: command.context,
        unitRef: round.lessonRef!, taskRef: round.taskRef,
        responses: snapshot.items.map((item, index) => ({ questionRef: item.questionRef, answer: answers[index] })),
      },
    }
  }

  private teachbackExecution(
    command: SubmitLearningRoundTeachbackCommand,
    round: StoredLearningRound,
  ): LearningRoundTeachbackExecution {
    const snapshot = round.microAssessment
    if (!snapshot) throw this.invalidRound(round.lessonRef)
    this.assertMicroAssessmentSnapshot(snapshot)
    return {
      command: {
        type: 'explain_reasoning',
        actor: command.actor,
        context: command.context,
        unitRef: round.lessonRef!,
        assessmentRef: round.roundRef,
        contentRefs: snapshot.contentRefs,
        knowledgePointRefs: [round.knowledgePointRef!],
        explanation: command.explanation,
      },
      trustedQuestionSnapshot: snapshot.items.map((item, index) => ({
        questionRef: item.questionRef,
        stem: item.stem,
        correctAnswer: snapshot.grades[index].correctAnswer,
        analysis: null,
      })),
    }
  }

  private toResult(round: StoredLearningRound, goal: RoundGoal, correlationId: string): LearningRoundResult {
    return {
      roundRef: round.roundRef,
      target: goal.target,
      goalVersion: goal.goalVersion,
      roundVersion: round.roundVersion,
      state: round.state,
      phase: round.phase,
      ...(round.microAssessment ? {
        microAssessment: {
          selectionRef: round.microAssessment.selectionRef,
          questions: round.microAssessment.items.map((item, index) => ({
            ordinal: index + 1,
            type: item.type,
            stem: item.stem,
            options: item.options.map(option => ({ ...option })),
          })),
        },
      } : {}),
      ...(round.lowScoreRecovery?.variantPractice ? {
        variantPractice: (({ questionRef: _questionRef, ...safe }) => safe)(round.lowScoreRecovery.variantPractice),
      } : {}),
      ...(round.phase === 'correction' ? { correction: this.correctionProjection(round) } : {}),
      primaryAction: { code: this.primaryAction(round) },
      recoveryAction: round.source === 'wrong_question'
        ? { code: 'return_to_wrong_book' }
        : round.lessonRef ? { code: 'return_to_lesson', lessonRef: round.lessonRef } : { code: 'return_to_tasks' },
      correlationId,
    }
  }

  private primaryAction(round: StoredLearningRound): LearningRoundPrimaryAction['code'] {
    if (round.state === 'paused') return 'resume_learning'
    if ((round.state === 'completed' || round.phase === 'completed') && round.source === 'teacher_task' && !round.lessonRef) return 'view_completed_task'
    if (round.state === 'completed' || round.phase === 'completed') return 'view_spaced_retest'
    if (round.phase === 'teachback') return 'explain_reasoning'
    if (round.phase === 'variant_practice') return 'submit_variant_practice'
    if (round.phase === 'correction') return 'submit_correction'
    if (round.phase === 'micro_assessment') return 'submit_micro_assessment'
    if (round.source === 'teacher_task' && !round.lessonRef && !round.taskEffectReceipt) return 'complete_teacher_task'
    return 'continue_explanation'
  }

  private correctionProjection(round: StoredLearningRound): NonNullable<LearningRoundResult['correction']> {
    const current = this.currentRecovery(round)
    const snapshot = round.microAssessment
    const index = snapshot?.items.findIndex(item => item.questionRef === current.questionRef) ?? -1
    if (!snapshot || index < 0) throw this.invalidRound(round.lessonRef)
    const item = snapshot.items[index]
    return {
      ordinal: index + 1,
      type: item.type,
      stem: item.stem,
      options: item.options.map(option => ({ ...option })),
    }
  }

  private async replayReceipt(
    transaction: LearningRoundTransaction,
    learnerRef: string,
    receipt: StoredReceipt,
    fingerprint: string,
  ): Promise<LearningRoundResult> {
    if (receipt.fingerprint !== fingerprint) {
      throw new LearningCoreError('idempotency_conflict', '学习轮次幂等键与已有命令冲突')
    }
    const round = await transaction.readRound(receipt.roundRef)
    if (!round || !this.matchesBinding(round, receipt.binding) || !this.matchesBindingResult(receipt.result, receipt.binding)) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次收据绑定无效')
    }
    // This validates the persisted binding first, preserving revoked/missing as
    // their distinct safe errors before the source is read for a version check.
    const goal = await this.validateStoredRound(learnerRef, round)
    if (goal.goalVersion !== receipt.binding.goalVersion) throw this.invalidGoal(round.lessonRef)
    return receipt.result
  }

  private receipt(
    learnerRef: string,
    idempotencyKey: string,
    fingerprint: string,
    result: LearningRoundResult,
  ): StoredReceipt {
    return {
      learnerRef,
      idempotencyKey,
      fingerprint,
      roundRef: result.roundRef,
      binding: result.target.kind === 'knowledge_point'
        ? { kind: 'knowledge_point', lessonRef: result.target.lessonRef, courseRef: result.target.courseRef, knowledgePointRef: result.target.knowledgePointRef, goalVersion: result.goalVersion }
        : result.target.kind === 'wrong_question_correction'
          ? { kind: 'wrong_question_correction', wrongQuestionRef: result.target.wrongQuestionRef, goalVersion: result.goalVersion }
          : { kind: 'teacher_task', taskRef: result.target.taskRef, targetRef: result.target.targetRef, publicationRef: result.target.publicationRef, goalVersion: result.goalVersion },
      result,
    }
  }

  private switchConfirmation(
    active: StoredLearningRound,
    goal: RoundGoal,
    correlationId: string,
  ): LearningRoundSwitchConfirmation {
    return {
      view: 'learning_round_switch_confirmation',
      activeRound: this.toResult(active, goal, correlationId),
      action: {
        code: 'confirm_switch',
        activeRoundRef: active.roundRef,
        expectedRoundVersion: active.roundVersion,
      },
    }
  }

  private confirmsSwitch(action: LearningRoundConfirmSwitchAction | undefined, active: StoredLearningRound): boolean {
    return action?.code === 'confirm_switch'
      && action.activeRoundRef === active.roundRef
      && action.expectedRoundVersion === active.roundVersion
  }

  private matchesBinding(
    round: StoredLearningRound,
    binding: StoredReceipt['binding'],
  ): boolean {
    return binding.kind === 'knowledge_point'
      ? round.lessonRef === binding.lessonRef && round.courseRef === binding.courseRef && round.knowledgePointRef === binding.knowledgePointRef
      : binding.kind === 'wrong_question_correction'
        ? round.source === 'wrong_question' && round.wrongQuestionRef === binding.wrongQuestionRef && !round.lessonRef && !round.courseRef && !round.knowledgePointRef
        : round.source === 'teacher_task' && round.taskRef === binding.taskRef && !round.lessonRef && !round.courseRef && !round.knowledgePointRef
  }

  private matchesBindingResult(result: LearningRoundResult, binding: StoredReceipt['binding']): boolean {
    return Boolean(result.roundRef) && result.goalVersion === binding.goalVersion && (binding.kind === 'knowledge_point'
      ? result.target.kind === 'knowledge_point' && result.target.lessonRef === binding.lessonRef && result.target.courseRef === binding.courseRef && result.target.knowledgePointRef === binding.knowledgePointRef
      : binding.kind === 'wrong_question_correction'
        ? result.target.kind === 'wrong_question_correction' && result.target.wrongQuestionRef === binding.wrongQuestionRef
        : result.target.kind === 'teacher_task' && result.target.taskRef === binding.taskRef && result.target.targetRef === binding.targetRef && result.target.publicationRef === binding.publicationRef)
  }

  private assertEnabled() {
    if (!this.dependencies.isEnabled()) {
      throw new LearningCoreError('feature_disabled', 'AI 学习教练轮次尚未启用')
    }
  }

  private isCalendarDate(value: unknown): value is string {
    return typeof value === 'string'
      && /^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(value)
      && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value
  }

  private previousCalendarDate(localDate: string): string {
    const timestamp = Date.parse(`${localDate}T00:00:00.000Z`)
    if (!Number.isFinite(timestamp)) throw new LearningCoreError('dependency_unavailable', '学习日历日期策略无效')
    return new Date(timestamp - 86_400_000).toISOString().slice(0, 10)
  }

  private assertStudent(actor: { actorId: string; role: string }): string {
    if (actor.role !== 'student' || !isCanonicalNumericLearningRef(actor.actorId, 'student')) {
      throw new LearningCoreError('forbidden', '仅学生可操作学习轮次')
    }
    return actor.actorId
  }

  private assertGoalSource(source: GoalSource, expectedLessonRef: string) {
    if (source.lessonRef !== expectedLessonRef
      || !isCanonicalNumericLearningRef(source.courseRef, 'course')
      || typeof source.lessonTitle !== 'string' || source.lessonTitle.length === 0
      || !Array.isArray(source.contentRefs) || source.contentRefs.length === 0
      || source.contentRefs.some(ref => !isCanonicalNumericLearningRef(ref, 'knowledge-base'))
      || new Set(source.contentRefs).size !== source.contentRefs.length
      || typeof source.lessonEligibilityRevision !== 'string' || source.lessonEligibilityRevision.length === 0) {
      throw new LearningCoreError('dependency_unavailable', '课时资格返回无效')
    }
  }

  private isWrongQuestionSource(value: WrongQuestionLifecycleView): boolean {
    return isCanonicalNumericLearningRef(value.wrongQuestionRef, 'wrong-question')
      && isCanonicalNumericLearningRef(value.questionRef, 'question')
      && Array.isArray(value.contentRefs)
      && value.contentRefs.includes(value.questionRef)
      && value.contentRefs.some(ref => isCanonicalNumericLearningRef(ref, 'lesson'))
      && Array.isArray(value.knowledgePointRefs)
      && new Set(value.knowledgePointRefs).size === value.knowledgePointRefs.length
      && value.knowledgePointRefs.every(ref => isCanonicalNumericLearningRef(ref, 'knowledge-point'))
      && (value.status === 'pending' || value.status === 'resolved')
      && this.isHash(value.sourceVersion)
      && value.question !== null
      && typeof value.question.type === 'string' && value.question.type.length > 0
      && typeof value.question.stem === 'string' && value.question.stem.length > 0
      && Array.isArray(value.question.options)
      && value.question.options.every(option => typeof option.label === 'string' && typeof option.content === 'string')
  }

  private assertCatalog(result: Awaited<ReturnType<LearningRoundGoalCatalog['listLessonKnowledgePoints']>>) {
    if (typeof result.membershipRevision !== 'string' || result.membershipRevision.length === 0
      || !Array.isArray(result.candidates) || result.candidates.length === 0
      || result.candidates.some(candidate => (
        !isCanonicalNumericLearningRef(candidate.knowledgePointRef, 'knowledge-point')
        || typeof candidate.title !== 'string' || candidate.title.length === 0
        || typeof candidate.revision !== 'string' || candidate.revision.length === 0
      ))) {
      throw new LearningCoreError('not_found', '课时没有可学习的正式知识点')
    }
    return result.candidates
  }

  private fingerprint(command: RoundCommand) {
    const confirmSwitch = (command.type !== 'start_learning_round' && command.type !== 'resume_learning_round') || !command.confirmSwitch
      ? null
      : {
          code: command.confirmSwitch.code,
          activeRoundRef: command.confirmSwitch.activeRoundRef,
          expectedRoundVersion: command.confirmSwitch.expectedRoundVersion,
        }
    if (command.type === 'start_learning_round') {
      return this.hash({
        type: command.type,
        lessonRef: command.lessonRef ?? null,
        knowledgePointRef: command.knowledgePointRef ?? null,
        taskRef: command.taskRef ?? null,
        wrongQuestionRef: command.wrongQuestionRef ?? null,
        expectedGoalVersion: command.expectedGoalVersion,
        confirmSwitch,
      })
    }
    if (command.type === 'complete_learning_round_teacher_task') return this.hash({
      type: command.type, roundRef: command.roundRef, expectedRoundVersion: command.expectedRoundVersion,
    })
    return this.hash({
      type: command.type,
      roundRef: command.roundRef,
      expectedRoundVersion: command.expectedRoundVersion,
      ...(command.type === 'resume_learning_round' ? { confirmSwitch } : {}),
    })
  }

  private hash(value: unknown) {
    return createHash('sha256').update(JSON.stringify(value)).digest('hex')
  }

  private invalidGoal(lessonRef?: string) {
    return new LearningCoreError('invalid_state', '学习目标已变化，请重新预览', {
      recoveryAction: lessonRef ? { code: 'return_to_lesson', lessonRef } : { code: 'return_to_tasks' },
    })
  }

  private invalidRound(lessonRef?: string) {
    return new LearningCoreError('invalid_state', '学习轮次已变化，请重新读取', {
      recoveryAction: lessonRef ? { code: 'return_to_lesson', lessonRef } : { code: 'return_to_tasks' },
    })
  }

  private invalidWrongQuestionRound() {
    return new LearningCoreError('invalid_state', '该错题当前没有可继续的学习轮次', {
      recoveryAction: { code: 'return_to_wrong_book' },
    })
  }

  private isCorrectionEffectForRound(outcome: CorrectionOutcome, round: StoredLearningRound, questionRef: string): boolean {
    return isCanonicalNumericLearningRef(outcome.effectRef, 'learning-evidence')
      && outcome.evidenceRefs.includes(outcome.effectRef)
      && outcome.correction.questionRef === questionRef
      && outcome.beforeSourceRevision === round.sourceRevision
      && this.isHash(outcome.afterSourceRevision)
  }

  private hasPendingClaim(round: StoredLearningRound): boolean {
    return Boolean(round.pendingMicroAssessment || round.pendingCorrection || round.pendingVariantPractice || round.pendingTeachback)
  }

  private assertNoPendingClaim(round: StoredLearningRound): void {
    if (this.hasPendingClaim(round)) throw this.invalidRound(round.lessonRef)
  }

  private missingBoundSource(lessonRef: string) {
    return new LearningCoreError('not_found', '当前学习轮次的课时来源不存在', {
      recoveryAction: { code: 'return_to_lesson', lessonRef },
    })
  }

  private revokedBoundSource(lessonRef: string) {
    return new LearningCoreError('forbidden', '当前学习轮次的访问已撤回', {
      recoveryAction: { code: 'return_to_lesson', lessonRef },
    })
  }

  /** Lesson owner absence is distinct from content/catalog revision failure. */
  private storedSourceFailure(error: unknown, lessonRef: string): LearningCoreError {
    if (error instanceof LearningCoreError && error.code === 'not_found') return this.missingBoundSource(lessonRef)
    if (error instanceof LearningCoreError && error.code === 'forbidden') return this.revokedBoundSource(lessonRef)
    return error instanceof LearningCoreError
      ? error
      : new LearningCoreError('dependency_unavailable', '课程来源暂时不可用')
  }

  /** Content or catalog changes invalidate a persisted target without masquerading as a missing lesson. */
  private storedGoalFactFailure(error: unknown, lessonRef: string): LearningCoreError {
    if (error instanceof LearningCoreError && error.code === 'forbidden') return this.revokedBoundSource(lessonRef)
    if (error instanceof LearningCoreError && ['not_found', 'invalid_state'].includes(error.code)) return this.invalidGoal(lessonRef)
    return error instanceof LearningCoreError
      ? error
      : new LearningCoreError('dependency_unavailable', '学习目标暂时不可用')
  }

  private assertReadContext(context: { requestId: string; correlationId: string; occurredAt: string }) {
    if (!this.isOpaqueIdentifier(context.requestId)
      || !this.isOpaqueIdentifier(context.correlationId)
      || !this.isCanonicalUtcInstant(context.occurredAt)) {
      throw new LearningCoreError('invalid_command', '学习轮次请求上下文无效')
    }
  }

  private assertCommandContext(context: { requestId: string; correlationId: string; idempotencyKey: string; occurredAt: string }) {
    this.assertReadContext(context)
    if (!this.isOpaqueIdentifier(context.idempotencyKey)) {
      throw new LearningCoreError('invalid_command', '学习轮次幂等键无效')
    }
  }

  /** Validate every public command field before calculating a fingerprint or reading a receipt. */
  private assertRoundCommand(command: RoundCommand) {
    if (command.type === 'start_learning_round') {
      const isLessonSource = command.taskRef === undefined && command.wrongQuestionRef === undefined
        && isCanonicalNumericLearningRef(command.lessonRef, 'lesson')
        && (command.knowledgePointRef === undefined || isCanonicalNumericLearningRef(command.knowledgePointRef, 'knowledge-point'))
      const isTaskSource = command.wrongQuestionRef === undefined && command.lessonRef === undefined
        && command.knowledgePointRef === undefined
        && isCanonicalNumericLearningRef(command.taskRef, 'daily-task')
      const isWrongQuestionSource = command.taskRef === undefined && command.lessonRef === undefined
        && isCanonicalNumericLearningRef(command.wrongQuestionRef, 'wrong-question')
        && (command.knowledgePointRef === undefined || isCanonicalNumericLearningRef(command.knowledgePointRef, 'knowledge-point'))
      if ((!isLessonSource && !isTaskSource && !isWrongQuestionSource)
        || !this.isHash(command.expectedGoalVersion)) {
        throw new LearningCoreError('invalid_command', '学习轮次开始命令无效')
      }
      this.assertConfirmSwitch(command.confirmSwitch)
      return
    }
    if (!isCanonicalNumericLearningRef(command.roundRef, 'learning-round')
      || !Number.isSafeInteger(command.expectedRoundVersion) || command.expectedRoundVersion < 1) {
      throw new LearningCoreError('invalid_command', '学习轮次状态命令无效')
    }
    if (command.type === 'pause_learning_round') {
      if ('confirmSwitch' in command && (command as { confirmSwitch?: unknown }).confirmSwitch !== undefined) {
        throw new LearningCoreError('invalid_command', '暂停轮次不接受切换确认')
      }
      return
    }
    if (command.type === 'resume_learning_round') this.assertConfirmSwitch(command.confirmSwitch)
  }

  private assertRoundMicroAssessmentCommand(command: SubmitLearningRoundMicroAssessmentCommand) {
    if (!isCanonicalNumericLearningRef(command.roundRef, 'learning-round')
      || !Number.isSafeInteger(command.expectedRoundVersion) || command.expectedRoundVersion < 1) {
      throw new LearningCoreError('invalid_command', '学习轮次微测命令无效')
    }
    if ('answers' in command && command.answers !== undefined) {
      if (!(/^(learning-round-selection:[a-f0-9]{40}|spaced-retest:daily-task:[1-9][0-9]*:[a-f0-9]{64})$/).test(command.selectionRef)
        || !Array.isArray(command.answers) || command.answers.length !== 3
        || command.answers.some(answer => typeof answer !== 'string' || answer.length > 20000)) {
        throw new LearningCoreError('invalid_command', '学习轮次微测命令无效')
      }
      return
    }
    if (!Array.isArray(command.workspaceAnswers) || command.workspaceAnswers.length < 1 || command.workspaceAnswers.length > 60) {
      throw new LearningCoreError('invalid_command', '学习轮次微测命令无效')
    }
  }

  private assertRoundTeachbackCommand(command: SubmitLearningRoundTeachbackCommand) {
    if (!isCanonicalNumericLearningRef(command.roundRef, 'learning-round')
      || !Number.isSafeInteger(command.expectedRoundVersion) || command.expectedRoundVersion < 1
      || typeof command.explanation !== 'string' || command.explanation.trim().length === 0 || command.explanation.length > 12000) {
      throw new LearningCoreError('invalid_command', '学习轮次阐述命令无效')
    }
  }

  private assertRoundCorrectionCommand(command: SubmitLearningRoundCorrectionCommand) {
    if (!isCanonicalNumericLearningRef(command.roundRef, 'learning-round')
      || !Number.isSafeInteger(command.expectedRoundVersion) || command.expectedRoundVersion < 1
      || (command.durationSeconds !== undefined && (!Number.isSafeInteger(command.durationSeconds) || command.durationSeconds < 0))) {
      throw new LearningCoreError('invalid_command', '学习轮次订正命令无效')
    }
    if (this.isLegacyCorrectionCommand(command) ? (command.answer.trim().length === 0 || command.answer.length > 20000) : !command.workspaceAnswer) throw new LearningCoreError('invalid_command', '学习轮次订正命令无效')
  }

  private assertRoundVariantPracticeCommand(command: SubmitLearningRoundVariantPracticeCommand) {
    if (!isCanonicalNumericLearningRef(command.roundRef, 'learning-round')
      || !Number.isSafeInteger(command.expectedRoundVersion) || command.expectedRoundVersion < 1) {
      throw new LearningCoreError('invalid_command', '学习轮次变式命令无效')
    }
    if (this.isLegacyVariantCommand(command) ? (command.answer.trim().length === 0 || command.answer.length > 20000) : !command.workspaceAnswer) throw new LearningCoreError('invalid_command', '学习轮次变式命令无效')
  }

  private assertCoachingAsk(command: CoachLearningCommand) {
    const coaching = command.coaching
    if (!coaching
      || !isCanonicalNumericLearningRef(coaching.roundRef, 'learning-round')
      || !Number.isSafeInteger(coaching.expectedRoundVersion)
      || coaching.expectedRoundVersion < 1
      || typeof coaching.intent !== 'string'
      || coaching.intent.length === 0
      || coaching.intent.length > 64) {
      throw new LearningCoreError('invalid_command', '学习教练问答上下文无效')
    }
  }

  private assertMicroAssessmentSnapshot(snapshot: RoundMicroAssessmentSnapshot) {
    const teacherTaskSelection = /^question-selection:[a-f0-9]{40}$/.test(snapshot.selectionRef)
    const standardSelection = /^learning-round-selection:[a-f0-9]{40}$/.test(snapshot.selectionRef)
      || /^spaced-retest:daily-task:[1-9]\d*:[a-f0-9]{64}$/.test(snapshot.selectionRef)
    if ((!teacherTaskSelection && !standardSelection)
      || !Array.isArray(snapshot.contentRefs) || snapshot.contentRefs.length === 0
      || snapshot.contentRefs.some(ref => !isCanonicalNumericLearningRef(ref, 'knowledge-base'))
      || new Set(snapshot.contentRefs).size !== snapshot.contentRefs.length
      || (teacherTaskSelection ? snapshot.items.length !== 5 : ![1, 3].includes(snapshot.items.length))
      || snapshot.grades.length !== snapshot.items.length
      || new Set(snapshot.items.map(item => item.questionRef)).size !== snapshot.items.length
      || snapshot.items.some(item => !isCanonicalNumericLearningRef(item.questionRef, 'question')
        || typeof item.type !== 'string' || item.type.length === 0
        || typeof item.stem !== 'string' || item.stem.length === 0
        || !Array.isArray(item.options))
      || snapshot.grades.some(item => !isCanonicalNumericLearningRef(item.questionRef, 'question')
        || typeof item.correctAnswer !== 'string' || item.correctAnswer.trim().length === 0)
      || snapshot.items.some((item, index) => item.questionRef !== snapshot.grades[index].questionRef)) {
      throw new LearningCoreError('dependency_unavailable', '学习轮次微测快照无效')
    }
  }

  private answerWorkspace(round: StoredLearningRound, kind: LearningAnswerWorkspacePresentation['workspaceKind']): LearningAnswerWorkspacePresentation {
    const snapshot = round.microAssessment
    if (!snapshot) throw this.invalidRound(round.lessonRef)
    this.assertMicroAssessmentSnapshot(snapshot)
    if (kind === 'correction') {
      const current = this.currentRecovery(round)
      const index = snapshot.items.findIndex(item => item.questionRef === current.questionRef)
      if (round.phase !== 'correction' || index < 0) throw new LearningCoreError('invalid_state', '当前学习轮次不可订正')
      return this.workspacePresentation(round, kind, '订正练习', 1, [this.workspaceQuestion(snapshot, snapshot.items[index], index)])
    }
    if (kind === 'variant_practice') {
      const variant = round.lowScoreRecovery?.variantPractice
      if (round.phase !== 'variant_practice' || !variant) throw new LearningCoreError('invalid_state', '当前学习轮次不可完成变式练习')
      const selectionRef = `${snapshot.selectionRef}:variant`
      return this.workspacePresentation(round, kind, '变式练习', 1, [this.workspaceQuestion({ ...snapshot, selectionRef }, { type: variant.type, stem: variant.title, options: variant.options }, 0)])
    }
    if (kind === 'spaced_retest') {
      if (round.source !== 'spaced_retest_task' || round.phase !== 'micro_assessment') throw new LearningCoreError('invalid_state', '当前学习轮次不可完成间隔复测')
      return this.workspacePresentation(round, kind, '间隔复测', snapshot.items.length, snapshot.items.map((item, index) => this.workspaceQuestion(snapshot, item, index)))
    }
    if (!['explanation', 'micro_assessment'].includes(round.phase)) throw new LearningCoreError('invalid_state', '当前学习轮次不可答题')
    return this.workspacePresentation(round, kind, '课时微测', snapshot.items.length, snapshot.items.map((item, index) => this.workspaceQuestion(snapshot, item, index)))
  }

  private workspacePresentation(round: StoredLearningRound, kind: LearningAnswerWorkspacePresentation['workspaceKind'], title: string, total: number, questions: LearningAnswerWorkspacePresentation['questions']): LearningAnswerWorkspacePresentation {
    return {
      schemaVersion: 1,
      locator: { workspaceKind: kind, ownerRef: round.roundRef },
      workspaceKind: kind,
      workspaceState: 'answering',
      ownerVersion: { kind: 'learning_round', roundStateVersion: round.roundVersion },
      title,
      progress: { current: 1, total },
      questions,
      primaryAction: { type: kind === 'micro_assessment' ? 'submit_micro_assessment' : kind === 'correction' ? 'submit_correction' : kind === 'variant_practice' ? 'submit_variant_practice' : 'submit_spaced_retest' },
      secondaryAction: { type: 'return_to_learn' },
    }
  }

  private workspaceQuestion(snapshot: Pick<RoundMicroAssessmentSnapshot, 'selectionRef'>, item: Pick<RoundMicroAssessmentSnapshot['items'][number], 'type' | 'stem' | 'options'>, index: number): LearningAnswerWorkspacePresentation['questions'][number] {
    const ordinal = index + 1
    const inputKind = this.inputKind(item.type)
    if (inputKind === 'fill_blank') {
      return { ordinal, inputKind, prompt: item.stem, blanks: [{ blankRef: this.blankRef(snapshot.selectionRef, ordinal), label: '答案', maxLength: LEARNING_ANSWER_WORKSPACE_FILL_BLANK_MAX_LENGTH }], required: true }
    }
    const options = item.options.map((option, optionIndex) => ({ optionRef: this.optionRef(snapshot.selectionRef, ordinal, optionIndex), label: option.label, content: option.content }))
    if (inputKind === 'boolean') {
      if (options.length !== 2) throw new LearningCoreError('unsupported_assessment_kind', 'question_type_unsupported')
      return { ordinal, inputKind, prompt: item.stem, options: [options[0], options[1]], required: true }
    }
    if (options.length < 2) throw new LearningCoreError('unsupported_assessment_kind', 'question_type_unsupported')
    return inputKind === 'multiple_choice'
      ? { ordinal, inputKind, prompt: item.stem, options, required: true, minSelections: 1, maxSelections: options.length }
      : { ordinal, inputKind, prompt: item.stem, options, required: true }
  }

  private inputKind(type: string): 'single_choice' | 'multiple_choice' | 'boolean' | 'fill_blank' {
    if (type === 'choice' || type === 'single_choice') return 'single_choice'
    if (type === 'multiple_choice') return 'multiple_choice'
    if (type === 'true_false') return 'boolean'
    if (type === 'fill_blank') return 'fill_blank'
    throw new LearningCoreError('unsupported_assessment_kind', 'question_type_unsupported')
  }

  private answerValues(snapshot: RoundMicroAssessmentSnapshot, command: SubmitLearningRoundMicroAssessmentCommand): string[] {
    if (this.isLegacyMicroCommand(command)) return command.answers
    const answers = new Map(command.workspaceAnswers.map(answer => [answer.ordinal, answer]))
    if (answers.size !== snapshot.items.length || [...answers.keys()].some(ordinal => !Number.isSafeInteger(ordinal) || ordinal < 1 || ordinal > snapshot.items.length)) {
      throw new LearningCoreError('invalid_command', '学习答题工作台回答无效')
    }
    return snapshot.items.map((item, index) => {
      const ordinal = index + 1
      const answer = answers.get(ordinal)!
      return this.workspaceAnswerValue(item, snapshot.selectionRef, ordinal, answer, snapshot.grades[index].correctAnswer)
    })
  }

  private workspaceAnswerValue(item: { type: string; stem: string; options: Array<{ label: string; content: string }> }, selectionRef: string, ordinal: number, answer: LearningAnswerWorkspaceAnswer, correctAnswer?: string): string {
    const inputKind = this.inputKind(item.type)
    if (answer.inputKind !== inputKind) throw new LearningCoreError('invalid_command', '学习答题工作台回答无效')
    if (inputKind === 'fill_blank') {
      if (answer.inputKind !== 'fill_blank' || answer.values.length !== 1 || answer.values[0].blankRef !== this.blankRef(selectionRef, ordinal)
        || typeof answer.values[0].value !== 'string' || Array.from(answer.values[0].value).length > LEARNING_ANSWER_WORKSPACE_FILL_BLANK_MAX_LENGTH || answer.values[0].value.trim().length === 0) throw new LearningCoreError('invalid_command', '学习答题工作台回答无效')
      return answer.values[0].value
    }
    const refs = inputKind === 'multiple_choice' ? (answer.inputKind === 'multiple_choice' ? answer.optionRefs : []) : (answer.inputKind === 'single_choice' || answer.inputKind === 'boolean' ? [answer.optionRef] : [])
    if (!Array.isArray(refs) || refs.length === 0 || new Set(refs).size !== refs.length || (inputKind !== 'multiple_choice' && refs.length !== 1)) throw new LearningCoreError('invalid_command', '学习答题工作台回答无效')
    const selected = refs.map(ref => {
      const index = item.options.findIndex((_option, index) => ref === this.optionRef(selectionRef, ordinal, index))
      if (index < 0) throw new LearningCoreError('invalid_command', '学习答题工作台回答无效')
      return item.options[index]
    })
    const useLabel = correctAnswer === undefined || item.options.some(option => option.label === correctAnswer)
    const values = selected.map(option => useLabel ? option.label : option.content)
    return inputKind === 'multiple_choice' ? item.options.filter(option => values.includes(useLabel ? option.label : option.content)).map(option => useLabel ? option.label : option.content).join(',') : values[0]
  }

  private matchesMicroSelection(round: StoredLearningRound, command: SubmitLearningRoundMicroAssessmentCommand) {
    return Boolean(round.microAssessment && (!this.isLegacyMicroCommand(command) || round.microAssessment.selectionRef === command.selectionRef))
  }

  private isLegacyMicroCommand(command: SubmitLearningRoundMicroAssessmentCommand): command is Extract<SubmitLearningRoundMicroAssessmentCommand, { answers: string[] }> {
    return Array.isArray((command as { answers?: unknown }).answers)
  }

  private isLegacyCorrectionCommand(command: SubmitLearningRoundCorrectionCommand): command is Extract<SubmitLearningRoundCorrectionCommand, { answer: string }> {
    return typeof (command as { answer?: unknown }).answer === 'string'
  }

  private isLegacyVariantCommand(command: SubmitLearningRoundVariantPracticeCommand): command is Extract<SubmitLearningRoundVariantPracticeCommand, { answer: string }> {
    return typeof (command as { answer?: unknown }).answer === 'string'
  }

  private optionRef(selectionRef: string, ordinal: number, optionIndex: number) {
    return `answer-option:${this.hash({ selectionRef, ordinal, optionIndex }).slice(0, 40)}`
  }

  private blankRef(selectionRef: string, ordinal: number) {
    return `answer-blank:${this.hash({ selectionRef, ordinal }).slice(0, 40)}`
  }

  private fingerprintMicroAssessment(command: SubmitLearningRoundMicroAssessmentCommand) {
    return this.hash({
      type: command.type,
      roundRef: command.roundRef,
      expectedRoundVersion: command.expectedRoundVersion,
      ...(this.isLegacyMicroCommand(command)
        ? { selectionRef: command.selectionRef, answers: command.answers.map(answer => answer.trim().toUpperCase()) }
        : { workspaceAnswers: command.workspaceAnswers }),
    })
  }

  private fingerprintTeachback(command: SubmitLearningRoundTeachbackCommand) {
    return this.hash({
      type: command.type,
      roundRef: command.roundRef,
      expectedRoundVersion: command.expectedRoundVersion,
      explanation: command.explanation.trim(),
    })
  }

  private fingerprintCorrection(command: SubmitLearningRoundCorrectionCommand) {
    return this.hash({ type: command.type, roundRef: command.roundRef, expectedRoundVersion: command.expectedRoundVersion,
      ...(this.isLegacyCorrectionCommand(command) ? { answer: command.answer.trim().toUpperCase() } : { workspaceAnswer: command.workspaceAnswer }), durationSeconds: command.durationSeconds ?? null })
  }

  private fingerprintVariantPractice(command: SubmitLearningRoundVariantPracticeCommand) {
    return this.hash({ type: command.type, roundRef: command.roundRef, expectedRoundVersion: command.expectedRoundVersion,
      ...(this.isLegacyVariantCommand(command) ? { answer: command.answer.trim().toUpperCase() } : { workspaceAnswer: command.workspaceAnswer }) })
  }

  private assertConfirmSwitch(value: unknown) {
    if (value === undefined) return
    if (!value || typeof value !== 'object'
      || (value as LearningRoundConfirmSwitchAction).code !== 'confirm_switch'
      || !isCanonicalNumericLearningRef((value as LearningRoundConfirmSwitchAction).activeRoundRef, 'learning-round')
      || !Number.isSafeInteger((value as LearningRoundConfirmSwitchAction).expectedRoundVersion)
      || (value as LearningRoundConfirmSwitchAction).expectedRoundVersion < 1) {
      throw new LearningCoreError('invalid_command', '学习轮次切换确认无效')
    }
  }

  private isOpaqueIdentifier(value: unknown): value is string {
    return typeof value === 'string'
      && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(value)
  }

  private isCanonicalUtcInstant(value: unknown): value is string {
    if (typeof value !== 'string') return false
    const timestamp = Date.parse(value)
    return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
  }

  private isHash(value: unknown): value is string {
    return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
  }
}

/** Deterministic test adapter. A global lock makes its whole-array rollback atomic across learners. */
export class InMemoryLearningRoundStore implements LearningRoundStore, LearningRoundTransaction {
  rounds: StoredLearningRound[] = []
  receipts: StoredReceipt[] = []
  writeCount = 0
  /** Test-only fault seam; production atomicity is supplied by Prisma.$transaction. */
  failNextCreateRound = false
  failNextUpdateRound = false
  failNextWriteReceipt = false
  private tail: Promise<void> = Promise.resolve()

  async transaction<T>(learnerRef: string, work: (transaction: LearningRoundTransaction) => Promise<T>): Promise<T> {
    const previous = this.tail
    let release: () => void = () => undefined
    const current = new Promise<void>(resolve => { release = resolve })
    const queued = previous.then(() => current)
    this.tail = queued
    await previous
    const snapshot = {
      rounds: this.clone(this.rounds),
      receipts: this.clone(this.receipts),
      writeCount: this.writeCount,
    }
    try {
      return await work(this)
    } catch (error) {
      this.rounds = snapshot.rounds
      this.receipts = snapshot.receipts
      this.writeCount = snapshot.writeCount
      throw error
    } finally {
      release()
    }
  }

  async readRound(roundRef: string): Promise<StoredLearningRound | null>
  async readRound(learnerRef: string, roundRef: string): Promise<StoredLearningRound | null>
  async readRound(first: string, second?: string) {
    const round = second === undefined
      ? this.rounds.find(item => item.roundRef === first)
      : this.rounds.find(item => item.learnerRef === first && item.roundRef === second)
    return this.clone(round || null)
  }

  async readActive(learnerRef: string) {
    return this.clone(this.rounds.find(round => round.learnerRef === learnerRef && round.state === 'active') || null)
  }

  async readCompletedTeacherKnowledgeTask(learnerRef: string, taskRef: string) {
    return this.clone(this.rounds.find(round => (
      round.learnerRef === learnerRef && round.taskRef === taskRef && round.source === 'teacher_task'
      && round.state === 'completed' && round.lessonRef && round.knowledgePointRef
    )) || null)
  }

  async readLatestCompletedLesson(learnerRef: string) {
    const candidates = this.rounds.filter(round => round.learnerRef === learnerRef && round.state === 'completed' && Boolean(round.lessonRef))
    const latest = candidates.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))[0]
    return latest ? this.clone({ lessonRef: latest.lessonRef, knowledgePointRef: latest.knowledgePointRef, updatedAt: latest.updatedAt }) : null
  }

  async readByTarget(request: { learnerRef: string; source: StoredLearningRound['source']; taskRef?: string; wrongQuestionRef?: string; lessonRef?: string; knowledgePointRef?: string }) {
    return this.clone(this.rounds.find(round => (
      round.learnerRef === request.learnerRef
      && round.source === request.source
      && round.taskRef === request.taskRef
      && round.wrongQuestionRef === request.wrongQuestionRef
      && round.lessonRef === request.lessonRef
      && round.knowledgePointRef === request.knowledgePointRef
    )) || null)
  }

  async readReceipt(request: { learnerRef: string; idempotencyKey: string }) {
    return this.clone(this.receipts.find(receipt => (
      receipt.learnerRef === request.learnerRef && receipt.idempotencyKey === request.idempotencyKey
    )) || null)
  }

  async createRound(round: Omit<StoredLearningRound, 'roundRef'>) {
    if (this.failNextCreateRound) {
      this.failNextCreateRound = false
      throw new Error('injected_create_failure')
    }
    if (round.state === 'active' && this.rounds.some(item => item.learnerRef === round.learnerRef && item.state === 'active')) {
      throw new Error('learning_round_active_constraint')
    }
    const next = { ...round, roundRef: `learning-round:${this.rounds.length + 1}` }
    this.rounds.push(next)
    this.writeCount += 1
    return this.clone(next)!
  }

  async updateRound(round: StoredLearningRound) {
    if (this.failNextUpdateRound) {
      this.failNextUpdateRound = false
      throw new Error('injected_update_failure')
    }
    const index = this.rounds.findIndex(item => item.roundRef === round.roundRef)
    if (index < 0) throw new Error('learning_round_not_found')
    if (round.state === 'active' && this.rounds.some((item, otherIndex) => otherIndex !== index && item.learnerRef === round.learnerRef && item.state === 'active')) {
      throw new Error('learning_round_active_constraint')
    }
    this.rounds[index] = this.clone(round)!
    this.writeCount += 1
    return this.clone(this.rounds[index])!
  }

  async writeReceipt(receipt: StoredReceipt) {
    if (this.failNextWriteReceipt) {
      this.failNextWriteReceipt = false
      throw new Error('injected_receipt_failure')
    }
    if (this.receipts.some(item => item.learnerRef === receipt.learnerRef && item.idempotencyKey === receipt.idempotencyKey)) {
      throw new Error('learning_round_receipt_constraint')
    }
    this.receipts.push(this.clone(receipt)!)
    this.writeCount += 1
  }

  private clone<T>(value: T): T {
    return value === null ? value : JSON.parse(JSON.stringify(value)) as T
  }
}
