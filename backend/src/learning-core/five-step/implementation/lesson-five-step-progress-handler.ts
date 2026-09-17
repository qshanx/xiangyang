import { LearningCoreError } from '../../public/v1'
import type {
  CompletedAssessmentEvidence,
  FiveStepProgressView,
  FiveStepSafeProjection,
  FiveStepStepStatus,
  LessonFiveStepStore,
  LessonFiveStepTransaction,
  StoredFiveStepEvent,
  StoredFiveStepLearning,
} from './lesson-five-step-store.port'

export const FIVE_STEP_TITLES = ['课前小测', '引导学习', '题型归纳', '课后小测', '反思复盘'] as const

export const FIVE_STEP_NEXT_ACTIONS = [
  '完成课前小测后进入引导学习',
  '跟随 AI 完成本课知识点引导学习',
  '阅读题型归纳后开始课后小测',
  '完成课后小测并订正错题',
  '保存反思卡完成本课',
  '本课学习已完成',
] as const

type PreviousConversation = { lessonId: number; knowledgePointId: number | null; chatSessionId: number; chatTotalMessages: number; updatedAt: Date }

type LoadContext = {
  lesson: { id: number; title: string; courseId: number }
  learning: StoredFiveStepLearning
  events: StoredFiveStepEvent[]
  previous: PreviousConversation | null
  latestCompletedRoundId: number | null
}

type RelationAttempt = { knowledgePointId: number; relationIndex: number; correct: boolean }

function assertPositiveInt(value: number, message: string) {
  if (!Number.isSafeInteger(value) || value < 1) throw new LearningCoreError('invalid_command', message)
}

function questionNumericId(questionRef: string): number | null {
  const match = /^question:([1-9]\d*)$/.exec(questionRef)
  const id = match ? Number(match[1]) : NaN
  return Number.isSafeInteger(id) ? id : null
}

/** Decodes guided-learning relation attempts recorded as spine events. */
export function decodeRelationAttempts(events: StoredFiveStepEvent[]): RelationAttempt[] {
  const attempts: RelationAttempt[] = []
  for (const event of events) {
    if (event.transition !== 'relation_attempt' || event.step !== 2) continue
    const summary = event.summary as Record<string, unknown> | null
    if (!summary || typeof summary !== 'object') continue
    const knowledgePointId = Number(summary.knowledgePointId)
    const relationIndex = Number(summary.relationIndex)
    if (!Number.isSafeInteger(knowledgePointId) || knowledgePointId < 1) continue
    if (!Number.isSafeInteger(relationIndex) || relationIndex < 0 || relationIndex > 1) continue
    attempts.push({ knowledgePointId, relationIndex, correct: summary.correct === true })
  }
  return attempts
}

/** Retain demonstrated understanding while the student works on application. */
export function knowledgePointPassed(attempts: RelationAttempt[], knowledgePointId: number): boolean {
  let understood = false
  for (const attempt of attempts.filter(item => item.knowledgePointId === knowledgePointId)) {
    if (attempt.relationIndex === 0 && attempt.correct) understood = true
    if (understood && attempt.relationIndex === 1 && attempt.correct) return true
  }
  return false
}

/**
 * The single progress spine for the lesson five-step learning flow
 * (issue #530). All step transitions are validated server-side against
 * recorded evidence; clients can never skip ahead.
 */
export class LessonFiveStepProgressHandler {
  constructor(private readonly store: LessonFiveStepStore) {}

  async read(input: { learnerId: number; lessonId: number }): Promise<FiveStepProgressView> {
    this.assertInput(input)
    return this.store.transaction(async tx => this.buildView(await this.loadContext(tx, input)))
  }

  /** Privacy-safe summary for teacher/guardian projections: no dialogs, answers, or AI internals. */
  async readSafeProjection(input: { learnerId: number; lessonId: number }): Promise<FiveStepSafeProjection> {
    this.assertInput(input)
    return this.store.transaction(async tx => {
      const context = await this.loadContext(tx, input)
      const view = this.buildView(context)
      const preClass = await tx.findCompletedAssessment({ learnerId: input.learnerId, lessonId: input.lessonId, kind: 'pre_class' })
      const postClass = await tx.findCompletedAssessment({ learnerId: input.learnerId, lessonId: input.lessonId, kind: 'post_class' })
      let pendingRubricReview = false
      let unresolvedCorrectionCount = 0
      if (postClass) {
        const outcome = this.validPostClassOutcome(postClass)
        pendingRubricReview = outcome.writtenReviewRequired
        const incorrect = outcome.items.filter(item => item.status === 'incorrect').map(item => questionNumericId(item.questionRef)).filter((id): id is number => id !== null)
        if (incorrect.length) {
          const resolutions = await tx.findUnresolvedWrongQuestions({ learnerId: input.learnerId, assessmentRef: postClass.assessmentRef, questionIds: incorrect })
          unresolvedCorrectionCount = this.unresolvedQuestionIds(incorrect, resolutions).length
        }
      }
      const finished = view.state === 'completed'
      return {
        lessonRef: view.lessonRef,
        lessonTitle: view.lessonTitle,
        attempt: view.attempt,
        state: view.state,
        currentStep: view.currentStep,
        currentStepTitle: FIVE_STEP_TITLES[view.currentStep - 1],
        nextAction: FIVE_STEP_NEXT_ACTIONS[finished ? 5 : view.currentStep - 1],
        lastTransitionAt: new Date(context.learning.lastTransitionAt).toISOString(),
        completedAt: view.completedAt,
        preClass: { status: view.steps[0].status, objectiveScore: preClass?.outcome?.objectiveScore ?? null },
        postClass: { status: view.steps[3].status, objectiveScore: postClass?.outcome?.objectiveScore ?? null, pendingRubricReview, unresolvedCorrectionCount },
      }
    })
  }

  async enter(input: { learnerId: number; lessonId: number; step: number; expectedRevision: number }) {
    this.assertInput(input)
    if (!Number.isSafeInteger(input.step) || input.step < 1 || input.step > 5) throw new LearningCoreError('invalid_command', '学习步骤必须是 1-5')
    return this.store.transaction(async tx => {
      const context = await this.loadContext(tx, input)
      const { learning } = context
      this.expectRevision(learning, input.expectedRevision)
      if (input.step > learning.currentStep) {
        throw new LearningCoreError('invalid_state', '不能跳过未完成的学习步骤', { currentStep: learning.currentStep })
      }
      const alreadyEntered = context.events.some(event => event.step === input.step && event.transition === 'entered')
      if (input.step === learning.currentStep && !alreadyEntered) {
        const revision = learning.revision + 1
        await tx.insertEvent({ lessonFiveStepLearningId: learning.id, revision, step: input.step, transition: 'entered' })
        await tx.updateLearning({ id: learning.id, currentStep: learning.currentStep, state: 'active', revision, completedAt: learning.completedAt })
      }
      return this.buildView(await this.loadContext(tx, input))
    })
  }

  async completeStep(input: { learnerId: number; lessonId: number; step: number; expectedRevision: number }) {
    this.assertInput(input)
    if (!Number.isSafeInteger(input.step) || input.step < 1 || input.step > 5) throw new LearningCoreError('invalid_command', '学习步骤必须是 1-5')
    return this.store.transaction(async tx => {
      const context = await this.loadContext(tx, input)
      const { learning } = context
      this.expectRevision(learning, input.expectedRevision)
      if (learning.state === 'completed') throw new LearningCoreError('invalid_state', '本轮五步学习已完成')
      if (input.step !== learning.currentStep) {
        throw new LearningCoreError('invalid_state', input.step > learning.currentStep ? '不能跳过未完成的学习步骤' : '该步骤已完成', { currentStep: learning.currentStep })
      }
      const evidence = await this.collectEvidence(tx, input, context)
      if (input.step === 1) this.requireStep1Evidence(evidence)
      if (input.step === 2) await this.requireStep2Evidence(tx, input, context)
      if (input.step === 4) await this.requireStep4Evidence(tx, input, evidence)
      if (input.step === 5) await this.requireStep5Evidence(tx, input)

      const finished = input.step === 5
      const revision = learning.revision + 1
      await tx.insertEvent({
        lessonFiveStepLearningId: learning.id,
        revision,
        step: input.step,
        transition: 'completed',
        assessmentRef: evidence.assessment ? evidence.assessment.assessmentRef : null,
        summary: this.summaryFor(evidence),
      })
      await tx.updateLearning({
        id: learning.id,
        currentStep: finished ? 5 : input.step + 1,
        state: finished ? 'completed' : 'active',
        revision,
        completedAt: finished ? new Date() : null,
      })
      return this.buildView(await this.loadContext(tx, input))
    })
  }

  async markPreClassNotApplicable(input: { learnerId: number; lessonId: number; expectedRevision: number }) {
    this.assertInput(input)
    return this.store.transaction(async tx => {
      const context = await this.loadContext(tx, input)
      const { learning } = context
      this.expectRevision(learning, input.expectedRevision)
      if (learning.currentStep !== 1 || learning.state === 'completed') {
        throw new LearningCoreError('invalid_state', '第一步已开始或完成，不能标记为不适用')
      }
      if (context.previous) {
        throw new LearningCoreError('invalid_state', '同课程存在可复习的历史学习对话，课前小测不适用标记被拒绝')
      }
      const revision = learning.revision + 1
      await tx.insertEvent({ lessonFiveStepLearningId: learning.id, revision, step: 1, transition: 'not_applicable', summary: { reason: 'first_learning' } })
      await tx.updateLearning({ id: learning.id, currentStep: 2, state: 'active', revision, completedAt: null })
      return this.buildView(await this.loadContext(tx, input))
    })
  }

  private assertInput(input: { learnerId: number; lessonId: number }) {
    assertPositiveInt(input.learnerId, '学习者不合法')
    assertPositiveInt(input.lessonId, '课时不合法')
  }

  private expectRevision(learning: StoredFiveStepLearning, expectedRevision: number) {
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) throw new LearningCoreError('invalid_command', 'expectedRevision 不合法')
    if (expectedRevision !== learning.revision) {
      throw new LearningCoreError('source_version_changed', '学习进度已更新，请刷新后重试', { currentRevision: learning.revision })
    }
  }

  private async loadContext(tx: LessonFiveStepTransaction, input: { learnerId: number; lessonId: number; step?: number }): Promise<LoadContext> {
    const lesson = await tx.findLesson({ lessonId: input.lessonId })
    if (!lesson) throw new LearningCoreError('not_found', '课时不存在')
    let learning = await tx.findLatestLearning({ learnerId: input.learnerId, lessonId: input.lessonId })
    if (!learning) {
      const attempt = (await tx.countAttempts({ learnerId: input.learnerId, lessonId: input.lessonId })) + 1
      learning = await tx.createLearning({ learnerId: input.learnerId, courseId: lesson.courseId, lessonId: lesson.id, attempt })
      await tx.insertEvent({ lessonFiveStepLearningId: learning.id, revision: learning.revision, step: 1, transition: 'entered', summary: { attempt } })
    }
    const events = await tx.findEvents({ learningId: learning.id })
    const previous = await tx.findPreviousLearningConversation({ learnerId: input.learnerId, courseId: lesson.courseId })
    const latestCompletedRoundId = await tx.findLatestCompletedLessonRound({ learnerId: input.learnerId, lessonId: lesson.id })
    return { lesson, learning, events, previous, latestCompletedRoundId }
  }

  private buildView(context: LoadContext): FiveStepProgressView {
    const { learning, events } = context
    const settled = new Map(events.filter(event => event.transition === 'completed' || event.transition === 'not_applicable').map(event => [event.step, event.transition]))
    const steps = FIVE_STEP_TITLES.map((title, index) => {
      const step = index + 1
      const transition = settled.get(step)
      const status: FiveStepStepStatus = transition === 'not_applicable'
        ? 'not_applicable'
        : transition === 'completed'
          ? 'completed'
          : step === learning.currentStep && learning.state !== 'completed' ? 'in_progress' : 'pending'
      return { step, title, status }
    })
    return {
      lessonRef: `lesson:${learning.lessonId}`,
      lessonTitle: context.lesson.title,
      attempt: learning.attempt,
      state: learning.state === 'completed' ? 'completed' : 'active',
      currentStep: learning.currentStep,
      revision: learning.revision,
      completedAt: learning.completedAt ? new Date(learning.completedAt).toISOString() : null,
      steps,
      preClassKnowledgePointRef: context.previous?.knowledgePointId ? `knowledge-point:${context.previous.knowledgePointId}` : null,
      preClassConversationRef: context.previous ? `chat-session:${context.previous.chatSessionId}` : null,
      preClassReason: context.previous ? 'previous_learning_review_available' : 'first_learning',
      latestCompletedRoundRef: context.latestCompletedRoundId ? `learning-round:${context.latestCompletedRoundId}` : null,
    }
  }

  private async collectEvidence(tx: LessonFiveStepTransaction, input: { learnerId: number; lessonId: number; step?: number }, context: LoadContext): Promise<{ assessment: CompletedAssessmentEvidence | null; summary: Record<string, unknown> | null }> {
    if (input.step === 1) {
      const assessment = await tx.findCompletedAssessment({ learnerId: input.learnerId, lessonId: input.lessonId, kind: 'pre_class' })
      return { assessment, summary: assessment?.outcome ? { objectiveScore: assessment.outcome.objectiveScore } : null }
    }
    if (input.step === 4) {
      const assessment = await tx.findCompletedAssessment({ learnerId: input.learnerId, lessonId: input.lessonId, kind: 'post_class' })
      return { assessment, summary: assessment?.outcome ? { objectiveScore: assessment.outcome.objectiveScore } : null }
    }
    if (input.step === 2) {
      const attempts = decodeRelationAttempts(context.events)
      const knowledgePointIds = await tx.listKnowledgePointIds({ lessonId: input.lessonId })
      const passed = knowledgePointIds.filter(id => knowledgePointPassed(attempts, id)).length
      return { assessment: null, summary: { passedKnowledgePoints: passed, totalKnowledgePoints: knowledgePointIds.length } }
    }
    if (input.step === 3) {
      const questionTypes = await tx.questionTypeDistribution({ lessonId: context.learning.lessonId })
      return { assessment: null, summary: { questionTypes } }
    }
    return { assessment: null, summary: null }
  }

  private requireStep1Evidence(evidence: { assessment: CompletedAssessmentEvidence | null }) {
    if (!evidence.assessment) throw new LearningCoreError('invalid_state', '课前小测尚未完成，不能进入引导学习')
  }

  private async requireStep2Evidence(tx: LessonFiveStepTransaction, input: { learnerId: number; lessonId: number }, context: LoadContext) {
    if (!context.events.some(event => event.transition === 'relations_snapshot')) {
      throw new LearningCoreError('invalid_state', '请先开始本课知识点的引导学习')
    }
    const attempts = decodeRelationAttempts(context.events)
    const knowledgePointIds = await tx.listKnowledgePointIds({ lessonId: input.lessonId })
    if (!knowledgePointIds.length) return
    const pending = knowledgePointIds.filter(id => !knowledgePointPassed(attempts, id))
    if (pending.length) {
      throw new LearningCoreError('invalid_state', '引导学习尚未通过全部知识点（请完成各知识点的理解与应用任务）', { pendingKnowledgePointIds: pending })
    }
  }

  private async requireStep4Evidence(tx: LessonFiveStepTransaction, input: { learnerId: number; lessonId: number }, evidence: { assessment: CompletedAssessmentEvidence | null }) {
    const assessment = evidence.assessment
    if (!assessment) throw new LearningCoreError('invalid_state', '课后小测尚未完成，不能进入反思复盘')
    const outcome = this.validPostClassOutcome(assessment)
    if (outcome.writtenReviewRequired) {
      throw new LearningCoreError('invalid_state', '课后小测的简答题仍在待判定状态，暂不能进入反思复盘')
    }
    const questionIds = outcome.items.filter(item => item.status === 'incorrect').map(item => questionNumericId(item.questionRef)!)
    if (!questionIds.length) return
    const resolutions = await tx.findUnresolvedWrongQuestions({ learnerId: input.learnerId, assessmentRef: assessment.assessmentRef, questionIds })
    const unresolved = this.unresolvedQuestionIds(questionIds, resolutions)
    if (unresolved.length) {
      throw new LearningCoreError('invalid_state', '课后错题尚未全部补讲订正通过', { unresolvedQuestionIds: unresolved })
    }
  }

  /** Missing or corrupt outcomes cannot be interpreted as an all-correct quiz. */
  private validPostClassOutcome(assessment: CompletedAssessmentEvidence): NonNullable<CompletedAssessmentEvidence['outcome']> {
    const outcome = assessment.outcome
    const refs = assessment.questionRefs
    if (!Array.isArray(refs) || !refs.length || refs.some(ref => typeof ref !== 'string' || questionNumericId(ref) === null)
      || new Set(refs).size !== refs.length || !outcome || typeof outcome.writtenReviewRequired !== 'boolean'
      || !Array.isArray(outcome.items) || outcome.items.length !== refs.length
      || outcome.items.some(item => !item || typeof item.questionRef !== 'string' || !refs.includes(item.questionRef)
        || !['correct', 'incorrect', 'pending_rubric_review'].includes(item.status))
      || new Set(outcome.items.map(item => item.questionRef)).size !== refs.length
      || outcome.writtenReviewRequired !== outcome.items.some(item => item.status === 'pending_rubric_review')) {
      throw new LearningCoreError('invalid_state', '课后小测结果证据不完整，请重试或联系管理员')
    }
    return outcome
  }

  private unresolvedQuestionIds(questionIds: number[], resolutions: Array<{ questionId: number; resolved: boolean }>): number[] {
    // Start with every obligation, not just the subset returned by the store.
    return questionIds.filter(id => {
      const records = resolutions.filter(item => item.questionId === id)
      return records.length === 0 || records.some(item => item.resolved !== true)
    })
  }

  private async requireStep5Evidence(tx: LessonFiveStepTransaction, input: { learnerId: number; lessonId: number }) {
    const saved = await tx.hasLessonReflection({ learnerId: input.learnerId, lessonId: input.lessonId })
    if (!saved) throw new LearningCoreError('invalid_state', '请先保存反思卡（卡点、易错点、下一次行动），才能完成本课学习')
  }

  private summaryFor(evidence: { assessment: CompletedAssessmentEvidence | null; summary: Record<string, unknown> | null }) {
    return {
      assessmentRef: evidence.assessment ? evidence.assessment.assessmentRef : null,
      ...(evidence.summary ?? {}),
    }
  }
}
