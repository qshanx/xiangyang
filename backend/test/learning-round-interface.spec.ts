import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { LearningCoreError, type LearningRoundCommandResult, type LearningRoundQuery, type LearningRoundResult } from '../src/learning-core/public/v1'
import {
  InMemoryLearningRoundStore,
  LearningRoundHandler,
  type LearningRoundGoalCatalog,
  type LearningRoundGoalContent,
  type LearningRoundLessonSource,
} from '../src/learning-core/round/implementation/learning-round-handler'
import type { InterventionLearningRoundTaskSource } from '../src/learning-core/intervention/implementation/task-learning-round-source'
import type { LearningRoundQuestionSelectionOwner } from '../src/learning-core/content/implementation/learning-round-question-selection-owner'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import { MicroAssessmentHandler } from '../src/learning-core/implementation/micro-assessment-handler'

const context = (key: string) => ({
  requestId: `request-${key}`,
  correlationId: `correlation-${key}`,
  idempotencyKey: key,
  occurredAt: '2026-08-28T00:00:00.000Z',
})

function asRound(result: LearningRoundCommandResult): LearningRoundResult {
  if ('view' in result) assert.fail('this command is not expected to require a switch confirmation')
  return result
}

const shanghaiCalendar = {
  async localDate({ occurredAt }: { learnerRef: `student:${number}`; occurredAt: string }) {
    const localDate = new Date(new Date(occurredAt).getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
    return { localDate, timezone: 'Asia/Shanghai', dayStartAt: `${localDate}T00:00:00.000+08:00` }
  },
}

function createHandler(options: { enabled?: boolean; sourceState?: 'authorized' | 'revoked' | 'missing'; taskSource?: InterventionLearningRoundTaskSource } = {}) {
  let sourceCalls = 0
  let sourceReads = 0
  let catalogReads = 0
  let sourceState = options.sourceState || 'authorized'
  let lessonEligibilityRevision = 'lesson-eligible-v1'
  let contentRevision = 'content-v1'
  let contentState: 'authorized' | 'revoked' | 'missing' = 'authorized'
  let membershipRevision = 'membership-v1'
  let catalogCandidates = [
    { knowledgePointRef: 'knowledge-point:7', title: '分数表示的意义', revision: 'point-7-v1' },
    { knowledgePointRef: 'knowledge-point:8', title: '分子与分母', revision: 'point-8-v1' },
  ]
  const source: LearningRoundLessonSource = {
    async readGoalSource({ lessonRef }) {
      sourceCalls += 1
      sourceReads += 1
      if (sourceState !== 'authorized') throw new LearningCoreError('not_found', 'source unavailable')
      return {
        lessonRef,
        courseRef: 'course:2',
        lessonTitle: '分数的意义',
        contentRefs: ['knowledge-base:4'],
        lessonEligibilityRevision,
      }
    },
    async checkBoundSource() {
      sourceCalls += 1
      return sourceState
    },
  }
  const content: LearningRoundGoalContent = {
    async resolveGoalContent() {
      if (contentState === 'revoked') throw new LearningCoreError('forbidden', 'textbook access revoked')
      if (contentState === 'missing') throw new LearningCoreError('not_found', 'textbook removed')
      return [{ contentRef: 'knowledge-base:4', revisionRef: contentRevision }]
    },
  }
  const catalog: LearningRoundGoalCatalog = {
    async listLessonKnowledgePoints() {
      catalogReads += 1
      return {
        membershipRevision,
        candidates: catalogCandidates,
      }
    },
  }
  const questions: LearningRoundQuestionSelectionOwner = {
    async selectForLearningRound() {
      return {
        selectionRef: `learning-round-selection:${'a'.repeat(40)}`,
        items: [1, 2, 3].map(ordinal => ({
          questionRef: `question:${ordinal}`,
          snapshotRef: `question-snapshot:${ordinal}`,
          snapshotHash: 'b'.repeat(64),
          chapterRef: 'chapter:1',
          primaryKnowledgePointRef: 'knowledge-point:7',
          sourceLabel: '学习轮次测试题',
          type: 'single_choice',
          difficulty: 1 as const,
          stem: `测试题 ${ordinal}`,
          options: [{ label: 'A', content: '正确选项' }],
        })),
        gradingSnapshot: [1, 2, 3].map(ordinal => ({ questionRef: `question:${ordinal}`, correctAnswer: 'A' })),
      }
    },
  }
  const store = new InMemoryLearningRoundStore()
  return {
    store,
    sourceCalls: () => sourceCalls,
    sourceReads: () => sourceReads,
    catalogReads: () => catalogReads,
    setSourceState: (state: 'authorized' | 'revoked' | 'missing') => { sourceState = state },
    setLessonEligibilityRevision: (revision: string) => { lessonEligibilityRevision = revision },
    setContentRevision: (revision: string) => { contentRevision = revision },
    setContentState: (state: 'authorized' | 'revoked' | 'missing') => { contentState = state },
    setMembershipRevision: (revision: string) => { membershipRevision = revision },
    setCatalogCandidates: (candidates: typeof catalogCandidates) => { catalogCandidates = candidates },
    handler: new LearningRoundHandler({
      store,
      lessonSource: source,
    content,
    catalog,
    calendar: shanghaiCalendar,
    questions,
      ...(options.taskSource ? { taskSource: options.taskSource } : {}),
      isEnabled: () => options.enabled !== false,
    }),
  }
}

test('lesson preview distinguishes a first learning session from a returning learner and offers the prior lesson review', async () => {
  const fixture = createHandler()
  const actor = { actorId: 'student:1', role: 'student' as const }

  const first = await fixture.handler.read({
    view: 'learning_round_preview', actor, context: context('coach-entry-first'), lessonRef: 'lesson:10',
  })
  assert.deepEqual(first.entryAssessment, { kind: 'first_learning' })

  await fixture.store.transaction('student:1', transaction => transaction.createRound({
    learnerRef: 'student:1', source: 'self_lesson', lessonRef: 'lesson:9', courseRef: 'course:2', knowledgePointRef: 'knowledge-point:7',
    goalVersion: 'a'.repeat(64), state: 'completed', phase: 'completed', roundVersion: 4,
    createdAt: '2026-08-27T00:00:00.000Z', updatedAt: '2026-08-27T00:10:00.000Z',
  }))

  const returning = await fixture.handler.read({
    view: 'learning_round_preview', actor, context: context('coach-entry-returning'), lessonRef: 'lesson:10',
  })
  assert.deepEqual(returning.entryAssessment, {
    kind: 'previous_learning_review_available',
    previousLessonRef: 'lesson:9',
    previousKnowledgePointRef: 'knowledge-point:7',
    prompt: '是否要进行昨日内容小测？',
  })
})

test('lesson preview only offers a review when the latest completed lesson was on the prior Shanghai calendar day', async () => {
  const fixture = createHandler()
  const actor = { actorId: 'student:1', role: 'student' as const }

  await fixture.store.transaction('student:1', transaction => transaction.createRound({
    learnerRef: 'student:1', source: 'self_lesson', lessonRef: 'lesson:8', courseRef: 'course:2', knowledgePointRef: 'knowledge-point:7',
    goalVersion: 'a'.repeat(64), state: 'completed', phase: 'completed', roundVersion: 4,
    // 2026-08-27 16:10Z is already 2026-08-28 in Shanghai, the same local day as the preview.
    createdAt: '2026-08-27T16:00:00.000Z', updatedAt: '2026-08-27T16:10:00.000Z',
  }))

  const preview = await fixture.handler.read({
    view: 'learning_round_preview', actor, context: context('coach-entry-not-yesterday'), lessonRef: 'lesson:10',
  })
  assert.deepEqual(preview.entryAssessment, { kind: 'previous_learning_review_unavailable' })
})

test('teacher task sources fail closed until Intervention exposes an explicit completion proof contract', async () => {
  const taskSource: InterventionLearningRoundTaskSource = {
    async resolveTaskGoalSource({ taskRef }) {
      // Simulate a stale external task source; this malformed contract must be rejected at runtime.
      return { taskRef, sourceKind: 'teacher_task', lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:7', sourceVersion: 'a'.repeat(64), completionPolicy: 'proof_required' } as unknown as Awaited<ReturnType<InterventionLearningRoundTaskSource['resolveTaskGoalSource']>>
    },
  }
  const { handler, store } = createHandler({ taskSource })
  const actor = { actorId: 'student:1', role: 'student' as const }
  await assert.rejects(
    handler.read({ view: 'learning_round_preview', actor, context: context('teacher-task-preview'), taskRef: 'daily-task:44' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
  assert.equal(store.writeCount, 0)
})

test('a five-question teacher task reopens the same completed round without creating a new attempt', async () => {
  const closure = { effectRef: 'learning-evidence:43', correlationId: 'teacher-card-cycle', afterSourceRevision: 'c'.repeat(64) }
  let completionCount = 0
  let closureAuthorized = true
  const taskSource: InterventionLearningRoundTaskSource = {
    async resolveTaskGoalSource({ taskRef }) {
      if (completionCount) throw new LearningCoreError('invalid_state', '任务已经完成')
      return {
        taskRef, sourceKind: 'teacher_task', targetKind: 'knowledge_point', lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:7',
        targetRef: 'teacher-task-target:44', publicationRef: 'teacher-task-publication:19', sourceVersion: 'a'.repeat(64), completionPolicy: 'learning_closure',
        fixedQuestionSet: {
          selectionRef: `question-selection:${'b'.repeat(40)}`,
          items: [1, 2, 3, 4, 5].map(ordinal => ({ questionRef: `question:${ordinal}`, type: 'single_choice', stem: `教师题卡 ${ordinal}`, options: [{ label: 'A', content: '选项 A' }, { label: 'B', content: '选项 B' }] })),
          gradingSnapshot: [1, 2, 3, 4, 5].map(ordinal => ({ questionRef: `question:${ordinal}`, correctAnswer: 'A' })),
        },
      }
    },
    async completeTeacherTaskLearningClosure(input) {
      assert.deepEqual(input.teachbackEvidenceRefs, ['learning-evidence:42'])
      completionCount++
      return closure
    },
    async verifyTeacherTaskLearningClosure(input) {
      assert.equal(this, taskSource, 'the verifier needs its owner receiver')
      assert.deepEqual(input, {
        actorRef: 'student:1', taskRef: 'daily-task:44', roundRef: 'learning-round:1',
        lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:7',
        effectRef: closure.effectRef, targetRef: 'teacher-task-target:44', publicationRef: 'teacher-task-publication:19',
      })
      if (!closureAuthorized) throw new LearningCoreError('forbidden', '当前学生无权访问该教师任务')
      return { afterSourceRevision: closure.afterSourceRevision }
    },
  }
  const fixture = createHandler({ taskSource })
  const actor = { actorId: 'student:1', role: 'student' as const }
  const byTask = { view: 'learning_round' as const, actor, context: context('teacher-card-read-task'), taskRef: 'daily-task:44' }
  const missing = { view: 'learning_round', round: null }
  assert.deepEqual(await fixture.handler.read(byTask), missing)
  const preview = await fixture.handler.read({ view: 'learning_round_preview', actor, context: context('teacher-card-preview'), taskRef: 'daily-task:44' })
  const started = asRound(await fixture.handler.execute({ type: 'start_learning_round', actor, context: context('teacher-card-start'), taskRef: 'daily-task:44', expectedGoalVersion: preview.goalVersion }))
  const workspace = await fixture.handler.read({
    view: 'learning_answer_workspace', actor, context: context('teacher-card-workspace'),
    locator: { workspaceKind: 'micro_assessment', ownerRef: started.roundRef },
  })
  assert.equal(started.microAssessment?.questions.length, 5)
  assert.equal(workspace.questions.length, 5)
  assert.equal(JSON.stringify(workspace).includes('correctAnswer'), false)
  assert.deepEqual(await fixture.handler.read(byTask), missing)

  const submit = {
    type: 'submit_learning_round_micro_assessment' as const, actor, context: context('teacher-card-submit'),
    roundRef: started.roundRef, expectedRoundVersion: started.roundVersion,
    workspaceAnswers: workspace.questions.map(question => {
      if (question.inputKind !== 'single_choice') assert.fail('expected single-choice question')
      return { ordinal: question.ordinal, inputKind: question.inputKind, optionRef: question.options[0].optionRef }
    }),
  }
  const execution = await fixture.handler.prepareMicroAssessment(submit)
  if (execution.kind !== 'micro_assessment') assert.fail('expected teacher-task micro assessment')
  assert.ok(execution.grade.items.every(item => item.correct))
  await fixture.handler.completeMicroAssessment(submit, {
    unitId: 'lesson:10', correlationId: submit.context.correlationId, stateVersion: 1, state: 'checking',
    assessment: { assessmentRef: started.roundRef, total: 5, correct: 5, score: 100, items: execution.grade.items },
    mastery: 'awaiting_teachback', wrongQuestionRefs: [], evidenceRefs: ['learning-evidence:41'], nextAction: 'explain_reasoning',
  })
  const { round: ready } = await fixture.handler.read({ view: 'learning_round', actor, context: context('teacher-card-ready'), roundRef: started.roundRef })
  assert.ok(ready)
  const teachbackRequest = {
    type: 'submit_learning_round_teachback' as const, actor, context: context('teacher-card-teachback'),
    roundRef: started.roundRef, expectedRoundVersion: ready.roundVersion, explanation: '解释每个答案的由来。',
  }
  await fixture.handler.prepareTeachback(teachbackRequest)
  await fixture.handler.completeTeachback(teachbackRequest, {
    unitId: 'lesson:10', correlationId: closure.correlationId, stateVersion: 2, state: 'completed',
    teachback: {
      passed: true, score: 100, feedback: '讲解正确',
      dimensions: { conceptCorrect: true, evidenceUsed: true, logicalSteps: true, followUpHandled: true },
    },
    mastery: 'initial_mastery', evidenceRefs: ['learning-evidence:42'], nextAction: 'spaced_retest',
  })
  const writesAfterCompletion = fixture.store.writeCount
  const completed = await fixture.handler.read({ view: 'learning_round', actor, context: byTask.context, roundRef: started.roundRef })
  assert.equal(completed.round?.state, 'completed')
  assert.equal(completed.round?.phase, 'completed')
  assert.deepEqual(await fixture.handler.read(byTask), completed)
  assert.deepEqual(await fixture.handler.read(byTask), completed)
  assert.deepEqual(await fixture.handler.read({ ...byTask, taskRef: 'daily-task:45' }), missing)
  assert.deepEqual(await fixture.handler.read({ ...byTask, actor: { actorId: 'student:2', role: 'student' } }), missing)
  for (const query of [
    { ...byTask, taskRef: 'daily-task:044' },
    { ...byTask, lessonRef: 'lesson:10' },
    { ...byTask, roundRef: started.roundRef },
  ]) {
    await assert.rejects(
      fixture.handler.read(query as unknown as LearningRoundQuery),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
    )
  }
  closureAuthorized = false
  await assert.rejects(fixture.handler.read(byTask), (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden')
  const persisted = fixture.store.rounds.find(round => round.roundRef === started.roundRef)
  assert.ok(persisted?.taskEffectReceipt)
  persisted.taskEffectReceipt = undefined
  await assert.rejects(fixture.handler.read(byTask), (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state')
  assert.equal(completionCount, 1)
  assert.equal(fixture.store.writeCount, writesAfterCompletion)
})

test('answer workspace presents and enforces the 2000-code-point fill-blank limit', async () => {
  const fixture = createHandler()
  const select = (fixture.handler as any).dependencies.questions.selectForLearningRound
  ;(fixture.handler as any).dependencies.questions.selectForLearningRound = async (...args: unknown[]) => {
    const selection = await select(...args)
    return {
      ...selection,
      items: selection.items.map((item: any, index: number) => index === 0
        ? { ...item, type: 'fill_blank', options: [] }
        : { ...item, options: [{ label: 'A', content: '选项 A' }, { label: 'B', content: '选项 B' }] }),
    }
  }
  const actor = { actorId: 'student:1', role: 'student' as const }
  const preview = await fixture.handler.read({ view: 'learning_round_preview', actor, context: context('workspace-fill-preview'), lessonRef: 'lesson:10' })
  const started = asRound(await fixture.handler.execute({
    type: 'start_learning_round', actor, context: context('workspace-fill-start'), lessonRef: 'lesson:10', expectedGoalVersion: preview.goalVersion,
  }))
  const workspace = await fixture.handler.read({
    view: 'learning_answer_workspace', actor, context: context('workspace-fill-read'),
    locator: { workspaceKind: 'micro_assessment', ownerRef: started.roundRef },
  })
  const first = workspace.questions[0]
  assert.equal(first.inputKind, 'fill_blank')
  if (first.inputKind !== 'fill_blank') assert.fail('expected fill_blank workspace question')
  assert.equal(first.blanks[0].maxLength, 2000)
  await assert.rejects(
    () => fixture.handler.prepareMicroAssessment({
      type: 'submit_learning_round_micro_assessment', actor, context: context('workspace-fill-submit'), roundRef: started.roundRef,
      expectedRoundVersion: started.roundVersion,
      workspaceAnswers: workspace.questions.map(question => question.inputKind === 'fill_blank'
        ? { ordinal: question.ordinal, inputKind: 'fill_blank' as const, values: [{ blankRef: question.blanks[0].blankRef, value: 'x'.repeat(2001) }] }
        : question.inputKind === 'multiple_choice'
          ? { ordinal: question.ordinal, inputKind: 'multiple_choice' as const, optionRefs: [question.options[0].optionRef] }
          : { ordinal: question.ordinal, inputKind: question.inputKind, optionRef: question.options[0].optionRef }),
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
})

test('an ordinary micro-assessment receipt leaves the narrow retest replay reader for the normal replay path', async () => {
  const fixture = createHandler()
  const actor = { actorId: 'student:1', role: 'student' as const }
  const preview = await fixture.handler.read({ view: 'learning_round_preview', actor, context: context('ordinary-replay-preview'), lessonRef: 'lesson:10' })
  const started = asRound(await fixture.handler.execute({
    type: 'start_learning_round', actor, context: context('ordinary-replay-start'), lessonRef: 'lesson:10', expectedGoalVersion: preview.goalVersion,
  }))
  const submit = {
    type: 'submit_learning_round_micro_assessment' as const,
    actor,
    context: context('ordinary-replay-submit'),
    roundRef: started.roundRef,
    expectedRoundVersion: started.roundVersion,
    selectionRef: started.microAssessment!.selectionRef,
    answers: ['A', 'A', 'A'],
  }
  await fixture.handler.prepareMicroAssessment(submit)
  await fixture.handler.completeMicroAssessment(submit, {
    unitId: 'lesson:10', correlationId: submit.context.correlationId, stateVersion: 1, state: 'checking',
    assessment: {
      assessmentRef: started.microAssessment!.selectionRef, total: 3, correct: 3, score: 100,
      items: [1, 2, 3].map(id => ({ questionRef: `question:${id}`, correct: true })),
    },
    mastery: 'awaiting_teachback', wrongQuestionRefs: [], evidenceRefs: [], nextAction: 'explain_reasoning',
  })
  assert.equal(await fixture.handler.replaySpacedRetestReceipt(submit), undefined)
  const normalReplay = await fixture.handler.prepareMicroAssessment(submit)
  assert.equal(normalReplay.kind, 'micro_assessment')
  assert.equal(normalReplay.replay?.assessment.score, 100)
  await assert.rejects(
    () => fixture.handler.replaySpacedRetestReceipt({ ...submit, answers: ['B', 'A', 'A'] }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )
})

test('a pending micro-assessment retries its original occurrence time after evidence commits before round completion', async () => {
  const fixture = createHandler()
  const actor = { actorId: 'student:1', role: 'student' as const }
  const preview = await fixture.handler.read({ view: 'learning_round_preview', actor, context: context('micro-recovery-preview'), lessonRef: 'lesson:10' })
  const started = asRound(await fixture.handler.execute({
    type: 'start_learning_round', actor, context: context('micro-recovery-start'), lessonRef: 'lesson:10', expectedGoalVersion: preview.goalVersion,
  }))
  const submit = {
    type: 'submit_learning_round_micro_assessment' as const,
    actor,
    context: { ...context('micro-recovery-submit'), occurredAt: '2026-08-28T08:00:00.000Z' },
    roundRef: started.roundRef,
    expectedRoundVersion: started.roundVersion,
    selectionRef: started.microAssessment!.selectionRef,
    answers: ['A', 'A', 'A'],
  }
  const first = await fixture.handler.prepareMicroAssessment(submit)
  if (first.kind !== 'micro_assessment') assert.fail('expected ordinary micro assessment')
  const evidence = new InMemoryLearningEvidence()
  const assessment = new MicroAssessmentHandler({ grade: async () => assert.fail('fixed grading snapshot must be used') }, evidence)
  const firstOutcome = await assessment.executeWithGrader(first.command, { grade: async () => first.grade }, {
    trustedGradingSnapshot: () => first.gradingSnapshot,
  })

  // Simulate a crash between the durable evidence writer and round completion.
  const retry = await fixture.handler.prepareMicroAssessment({
    ...submit,
    context: {
      ...submit.context,
      requestId: 'request-micro-recovery-retry',
      correlationId: 'correlation-micro-recovery-retry',
      occurredAt: '2026-08-28T08:05:00.000Z',
    },
  })
  if (retry.kind !== 'micro_assessment') assert.fail('expected ordinary micro assessment')
  assert.equal(retry.command.context.occurredAt, submit.context.occurredAt)
  const retryOutcome = await assessment.executeWithGrader(retry.command, { grade: async () => retry.grade }, {
    trustedGradingSnapshot: () => retry.gradingSnapshot,
  })
  assert.deepEqual(retryOutcome.evidenceRefs, firstOutcome.evidenceRefs)
  await fixture.handler.completeMicroAssessment({
    ...submit,
    context: retry.command.context,
  }, retryOutcome)
  const round = await fixture.handler.read({
    view: 'learning_round', actor, context: context('micro-recovery-round-read'), roundRef: started.roundRef,
  })
  assert.equal(round.round?.phase, 'teachback')
})

test('a due spaced retest start snapshots the existing fixed three questions instead of selecting a new round pool', async () => {
  let selected = 0
  const taskSource: InterventionLearningRoundTaskSource = {
    async resolveTaskGoalSource({ taskRef }) {
      return { taskRef, sourceKind: 'spaced_retest_task', lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:7', cycleRef: 'learning-evidence:9', sourceVersion: 'c'.repeat(64), completionPolicy: 'spaced_retest_causal' }
    },
    async readSpacedRetestQuestions() {
      return { questions: [1, 2, 3].map(id => ({ questionRef: `question:${id}`, type: 'single_choice', stem: `固定复测题 ${id}`, options: [{ label: 'A', content: '选项' }] })) }
    },
  }
  const fixture = createHandler({ taskSource })
  const original = (fixture.handler as any).dependencies.questions.selectForLearningRound
  ;(fixture.handler as any).dependencies.questions.selectForLearningRound = async () => { selected += 1; return original() }
  const actor = { actorId: 'student:1', role: 'student' as const }
  const preview = await fixture.handler.read({ view: 'learning_round_preview', actor, context: context('retest-preview'), taskRef: 'daily-task:44' })
  const started = asRound(await fixture.handler.execute({ type: 'start_learning_round', actor, context: context('retest-start'), taskRef: 'daily-task:44', expectedGoalVersion: preview.goalVersion }))
  assert.equal(started.target.source, 'spaced_retest_task')
  assert.deepEqual(started.microAssessment?.questions.map(item => item.stem), ['固定复测题 1', '固定复测题 2', '固定复测题 3'])
  assert.equal(selected, 0)
})

test('a due spaced retest exposes its task-bound round through the safe answer workspace', async () => {
  const taskSource: InterventionLearningRoundTaskSource = {
    async resolveTaskGoalSource({ taskRef }) {
      return { taskRef, sourceKind: 'spaced_retest_task', lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:7', cycleRef: 'learning-evidence:9', sourceVersion: 'c'.repeat(64), completionPolicy: 'spaced_retest_causal' }
    },
    async readSpacedRetestQuestions() {
      return { questions: [1, 2, 3].map(id => ({ questionRef: `question:${id}`, type: 'single_choice', stem: `固定复测题 ${id}`, options: [{ label: 'A', content: '选项 A' }, { label: 'B', content: '选项 B' }] })) }
    },
  }
  const fixture = createHandler({ taskSource })
  const actor = { actorId: 'student:1', role: 'student' as const }
  const preview = await fixture.handler.read({ view: 'learning_round_preview', actor, context: context('retest-workspace-preview'), taskRef: 'daily-task:44' })
  const started = asRound(await fixture.handler.execute({ type: 'start_learning_round', actor, context: context('retest-workspace-start'), taskRef: 'daily-task:44', expectedGoalVersion: preview.goalVersion }))
  const workspace = await fixture.handler.read({
    view: 'learning_answer_workspace', actor, context: context('retest-workspace-read'),
    locator: { workspaceKind: 'spaced_retest', ownerRef: started.roundRef },
  })
  assert.equal(workspace.workspaceKind, 'spaced_retest')
  assert.equal(workspace.primaryAction.type, 'submit_spaced_retest')
  assert.equal(workspace.questions.length, 3)
})

test('a pending retest claim recovers only its exact durable owner receipt and then replays the bound round receipt', async () => {
  const taskSource: InterventionLearningRoundTaskSource = {
    async resolveTaskGoalSource({ taskRef }) {
      return { taskRef, sourceKind: 'spaced_retest_task', lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:7', cycleRef: 'learning-evidence:9', sourceVersion: 'c'.repeat(64), completionPolicy: 'spaced_retest_causal' }
    },
    async readSpacedRetestQuestions() {
      return { questions: [1, 2, 3].map(id => ({ questionRef: `question:${id}`, type: 'single_choice', stem: `固定复测题 ${id}`, options: [{ label: 'A', content: '选项' }] })) }
    },
    async acceptSpacedRetestEffect({ taskRef, cycleRef, lessonRef, knowledgePointRef, correlationId, effectRef }) {
      assert.equal(taskRef, 'daily-task:44')
      assert.equal(cycleRef, 'learning-evidence:9')
      assert.equal(lessonRef, 'lesson:10')
      assert.equal(knowledgePointRef, 'knowledge-point:7')
      assert.equal(correlationId, 'correlation-recovery-submit')
      assert.equal(effectRef, 'learning-evidence:18')
      return { afterSourceRevision: 'd'.repeat(64) }
    },
  }
  const fixture = createHandler({ taskSource })
  const actor = { actorId: 'student:1', role: 'student' as const }
  const preview = await fixture.handler.read({ view: 'learning_round_preview', actor, context: context('recovery-preview'), taskRef: 'daily-task:44' })
  const started = asRound(await fixture.handler.execute({ type: 'start_learning_round', actor, context: context('recovery-start'), taskRef: 'daily-task:44', expectedGoalVersion: preview.goalVersion }))
  const submit = {
    type: 'submit_learning_round_micro_assessment' as const,
    actor,
    context: context('recovery-submit'),
    roundRef: started.roundRef,
    expectedRoundVersion: started.roundVersion,
    selectionRef: started.microAssessment!.selectionRef,
    answers: ['选项', '选项', '选项'],
  }
  const claimed = await fixture.handler.prepareMicroAssessment(submit)
  assert.equal(claimed.kind, 'spaced_retest')
  const recovery = await fixture.handler.prepareSpacedRetestRecovery(submit)
  assert.equal(recovery?.kind, 'spaced_retest')
  const changed = await fixture.handler.prepareSpacedRetestRecovery({ ...submit, answers: ['错误', '选项', '选项'] })
  assert.equal(changed, undefined)

  const outcome = {
    unitId: 'lesson:10', correlationId: 'correlation-recovery-submit', stateVersion: 3, state: 'correcting' as const,
    retest: { taskRef: 'daily-task:44', total: 3, correct: 2, score: 67, items: [
      { questionRef: 'question:1', correct: true }, { questionRef: 'question:2', correct: false }, { questionRef: 'question:3', correct: true },
    ] },
    mastery: 'needs_reinforcement' as const, wrongQuestionRefs: ['wrong-question:1'],
    evidenceRefs: ['learning-evidence:18', 'learning-evidence:19'], nextAction: 'correction' as const,
  }
  await fixture.handler.completeSpacedRetest(submit, outcome)
  const replay = await fixture.handler.replaySpacedRetestReceipt(submit)
  assert.deepEqual(replay, outcome)
  const current = await fixture.handler.read({ view: 'learning_round', actor, context: context('recovery-read'), roundRef: started.roundRef })
  assert.equal(current.round?.phase, 'spaced_retest_reteach')
  assert.equal(current.round?.primaryAction.code, 'continue_explanation')
  fixture.setContentRevision('content-v2')
  await assert.rejects(
    () => fixture.handler.read({ view: 'learning_round', actor, context: context('recovery-stale-content'), roundRef: started.roundRef }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
})

test('round feature is closed by default before every owner or store call', async () => {
  const fixture = createHandler({ enabled: false })
  await assert.rejects(
    fixture.handler.read({
      view: 'learning_round_preview',
      actor: { actorId: 'student:1', role: 'student' },
      context: context('disabled-read'),
      lessonRef: 'lesson:10',
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'feature_disabled',
  )
  assert.equal(fixture.sourceCalls(), 0)
  assert.equal(fixture.store.writeCount, 0)
})

test('a wrong question enters correction through its existing owner, then rebinds to a fresh knowledge-point micro assessment', async () => {
  const fixture = createHandler()
  const actor = { actorId: 'student:1', role: 'student' as const }
  let lifecycle: any = {
    wrongQuestionRef: 'wrong-question:9', questionRef: 'question:9', contentRefs: ['lesson:10', 'question:9'],
    knowledgePointRefs: ['knowledge-point:7'], status: 'pending' as const, stateVersion: 1,
    sourceVersion: 'a'.repeat(64), errorOccurrenceCount: 1, lastOccurredAt: '2026-08-28T00:00:00.000Z',
    title: '原错题', question: { type: 'single_choice', stem: '原错题', options: [{ label: 'A', content: '选项 A' }, { label: 'B', content: '选项 B' }] }, action: 'submit_correction' as const,
  }
  ;(fixture.handler as any).dependencies.wrongQuestionBook = { readLifecycle: async () => ({ ...lifecycle, question: { ...lifecycle.question, options: lifecycle.question.options.map((option: { label: string; content: string }) => ({ ...option })) } }) }

  const preview = await fixture.handler.read({ view: 'learning_round_preview', actor, context: context('wrong-preview'), wrongQuestionRef: lifecycle.wrongQuestionRef })
  const started = asRound(await fixture.handler.execute({
    type: 'start_learning_round', actor, context: context('wrong-start'), wrongQuestionRef: lifecycle.wrongQuestionRef,
    expectedGoalVersion: preview.goalVersion,
  }))
  assert.equal(started.target.source, 'wrong_question')
  assert.equal(started.phase, 'correction')
  assert.equal(started.correction?.stem, '原错题')

  const command = { type: 'submit_learning_round_correction' as const, actor, context: context('wrong-correction'), roundRef: started.roundRef, expectedRoundVersion: started.roundVersion, answer: 'A' }
  await fixture.handler.prepareCorrection(command)
  lifecycle = { ...lifecycle, status: 'resolved' as const, stateVersion: 2, sourceVersion: 'b'.repeat(64), action: 'none' as const }
  await fixture.handler.completeCorrection(command, {
    unitId: 'wrong-question:9', correlationId: command.context.correlationId, stateVersion: 2, state: 'checking',
    correction: { wrongQuestionRef: 'wrong-question:9', questionRef: 'question:9', correct: true, correctAnswer: 'A', analysis: null, wrongCount: 0, resolved: true },
    evidenceRefs: ['learning-evidence:1'], effectRef: 'learning-evidence:1',
    beforeSourceRevision: 'a'.repeat(64), afterSourceRevision: 'b'.repeat(64), nextAction: 'repeat_micro_assessment',
  })
  const current = await fixture.handler.read({ view: 'learning_round', actor, context: context('wrong-current'), roundRef: started.roundRef })
  assert.equal(current.round?.phase, 'micro_assessment')
  assert.deepEqual(current.round?.microAssessment?.questions.map(item => item.ordinal), [1, 2, 3])
  assert.notEqual(current.round?.microAssessment?.questions[0].stem, '原错题')
})

test('a wrong question without a formal knowledge point is correction-only, and its resolved source cannot start a new round', async () => {
  const fixture = createHandler()
  const actor = { actorId: 'student:1', role: 'student' as const }
  let selections = 0
  const select = (fixture.handler as any).dependencies.questions.selectForLearningRound
  ;(fixture.handler as any).dependencies.questions.selectForLearningRound = async (...args: unknown[]) => {
    selections += 1
    return select(...args)
  }
  let lifecycle: any = {
    wrongQuestionRef: 'wrong-question:12', questionRef: 'question:12', contentRefs: ['lesson:10', 'question:12'], knowledgePointRefs: [],
    status: 'pending' as const, stateVersion: 1, sourceVersion: 'c'.repeat(64), errorOccurrenceCount: 1,
    lastOccurredAt: '2026-08-28T00:00:00.000Z', title: '没有正式知识点的错题',
    question: { type: 'single_choice', stem: '没有正式知识点的错题', options: [{ label: 'A', content: '选项 A' }] }, action: 'submit_correction' as const,
  }
  ;(fixture.handler as any).dependencies.wrongQuestionBook = { readLifecycle: async () => lifecycle }

  const preview = await fixture.handler.read({ view: 'learning_round_preview', actor, context: context('zero-kp-preview'), wrongQuestionRef: lifecycle.wrongQuestionRef })
  assert.equal(preview.target.kind, 'wrong_question_correction')
  const started = asRound(await fixture.handler.execute({
    type: 'start_learning_round', actor, context: context('zero-kp-start'), wrongQuestionRef: lifecycle.wrongQuestionRef,
    expectedGoalVersion: preview.goalVersion,
  }))
  assert.equal(started.phase, 'correction')
  assert.equal(started.microAssessment?.questions.length, 1)
  assert.equal(selections, 0)

  const command = { type: 'submit_learning_round_correction' as const, actor, context: context('zero-kp-correction'), roundRef: started.roundRef, expectedRoundVersion: started.roundVersion, answer: 'A' }
  await fixture.handler.prepareCorrection(command)
  lifecycle = { ...lifecycle, status: 'resolved' as const, stateVersion: 2, sourceVersion: 'd'.repeat(64), action: 'none' as const }
  await fixture.handler.completeCorrection(command, {
    unitId: lifecycle.wrongQuestionRef, correlationId: command.context.correlationId, stateVersion: 2, state: 'checking',
    correction: { wrongQuestionRef: lifecycle.wrongQuestionRef, questionRef: lifecycle.questionRef, correct: true, correctAnswer: 'A', analysis: null, wrongCount: 0, resolved: true },
    evidenceRefs: ['learning-evidence:12'], effectRef: 'learning-evidence:12', beforeSourceRevision: 'c'.repeat(64), afterSourceRevision: 'd'.repeat(64), nextAction: 'variant_practice',
  })
  const completed = await fixture.handler.read({ view: 'learning_round', actor, context: context('zero-kp-current'), roundRef: started.roundRef })
  assert.equal(completed.round?.phase, 'completed')
  assert.equal(selections, 0)

  const writesBeforeResolvedPreview = fixture.store.writeCount
  await assert.rejects(
    fixture.handler.read({ view: 'learning_round_preview', actor, context: context('zero-kp-resolved-preview'), wrongQuestionRef: lifecycle.wrongQuestionRef }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state' && (error.details as any).recoveryAction?.code === 'return_to_wrong_book',
  )
  assert.equal(fixture.store.writeCount, writesBeforeResolvedPreview)
})

test('a self-lesson round previews without writing, starts explicitly, pauses, resumes, and replays exactly', async () => {
  const { handler, store } = createHandler()
  const preview = await handler.read({
    view: 'learning_round_preview',
    actor: { actorId: 'student:1', role: 'student' },
    context: context('preview'),
    lessonRef: 'lesson:10',
  })
  assert.equal(preview.view, 'learning_round_preview')
  assert.equal(preview.recommendedKnowledgePointRef, 'knowledge-point:7')
  assert.equal(store.writeCount, 0)

  const started = asRound(await handler.execute({
    type: 'start_learning_round',
    actor: { actorId: 'student:1', role: 'student' },
    context: context('start'),
    lessonRef: 'lesson:10',
    knowledgePointRef: 'knowledge-point:7',
    expectedGoalVersion: preview.goalVersion,
  }))
  assert.equal(started.state, 'active')
  assert.equal(started.phase, 'explanation')
  assert.equal(started.primaryAction.code, 'continue_explanation')
  const writesAfterStart = store.writeCount
  assert.equal(writesAfterStart, 2, 'start persists its round and command receipt')

  const replay = await handler.execute({
    type: 'start_learning_round',
    actor: { actorId: 'student:1', role: 'student' },
    context: context('start'),
    lessonRef: 'lesson:10',
    knowledgePointRef: 'knowledge-point:7',
    expectedGoalVersion: preview.goalVersion,
  })
  assert.deepEqual(replay, started)
  assert.equal(store.writeCount, writesAfterStart, 'same idempotency key is a pure replay')

  const paused = await handler.execute({
    type: 'pause_learning_round',
    actor: { actorId: 'student:1', role: 'student' },
    context: context('pause'),
    roundRef: started.roundRef,
    expectedRoundVersion: started.roundVersion,
  })
  assert.equal(paused.state, 'paused')
  const resumed = asRound(await handler.execute({
    type: 'resume_learning_round',
    actor: { actorId: 'student:1', role: 'student' },
    context: context('resume'),
    roundRef: started.roundRef,
    expectedRoundVersion: paused.roundVersion,
  }))
  assert.equal(resumed.state, 'active')
  const pausedReplay = await handler.execute({
    type: 'pause_learning_round',
    actor: { actorId: 'student:1', role: 'student' },
    context: context('pause'),
    roundRef: started.roundRef,
    expectedRoundVersion: started.roundVersion,
  })
  assert.deepEqual(pausedReplay, paused, 'a later transition cannot invalidate an exact same-key replay')
  await assert.rejects(
    handler.execute({
      type: 'resume_learning_round',
      actor: { actorId: 'student:1', role: 'student' },
      context: context('pause'),
      roundRef: started.roundRef,
      expectedRoundVersion: paused.roundVersion,
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'idempotency_conflict',
  )
  const current = await handler.read({
    view: 'learning_round', actor: { actorId: 'student:1', role: 'student' }, context: context('current'),
  })
  assert.equal(current.view, 'learning_round')
  assert.equal(current.round?.roundRef, resumed.roundRef)
  assert.equal(current.round?.roundVersion, resumed.roundVersion)
  assert.equal(current.round?.state, 'active')
  assert.equal(current.round?.correlationId, 'correlation-current')
})

test('lesson-scoped current returns only the active round bound to that canonical lesson', async () => {
  const { handler } = createHandler()
  const actor = { actorId: 'student:1', role: 'student' as const }
  const preview = await handler.read({
    view: 'learning_round_preview', actor, context: context('scoped-current-preview'), lessonRef: 'lesson:10',
  })
  const started = asRound(await handler.execute({
    type: 'start_learning_round', actor, context: context('scoped-current-start'), lessonRef: 'lesson:10', expectedGoalVersion: preview.goalVersion,
  }))

  const otherLesson = await handler.read({
    view: 'learning_round', actor, context: context('scoped-current-other'), lessonRef: 'lesson:11',
  })
  const matchingLesson = await handler.read({
    view: 'learning_round', actor, context: context('scoped-current-match'), lessonRef: 'lesson:10',
  })

  assert.equal(otherLesson.round, null)
  assert.equal(matchingLesson.round?.roundRef, started.roundRef)
})

test('starting another target returns a server-confirmation contract and a stale confirmation cannot pause a newer active round', async () => {
  const fixture = createHandler()
  const preview = await fixture.handler.read({
    view: 'learning_round_preview', actor: { actorId: 'student:1', role: 'student' }, context: context('first-preview'), lessonRef: 'lesson:10',
  })
  const first = asRound(await fixture.handler.execute({
    type: 'start_learning_round', actor: { actorId: 'student:1', role: 'student' }, context: context('first-start'), lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:7', expectedGoalVersion: preview.goalVersion,
  }))
  const secondPreview = await fixture.handler.read({ view: 'learning_round_preview', actor: { actorId: 'student:1', role: 'student' }, context: context('second-preview'), lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:8' })
  const confirmation = await fixture.handler.execute({
    type: 'start_learning_round', actor: { actorId: 'student:1', role: 'student' }, context: context('switch-needs-confirmation'), lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:8', expectedGoalVersion: secondPreview.goalVersion,
  }) as any
  assert.equal(confirmation.view, 'learning_round_switch_confirmation')
  assert.equal(confirmation.activeRound.roundRef, first.roundRef)
  assert.equal(confirmation.action.code, 'confirm_switch')

  const paused = await fixture.handler.execute({
    type: 'pause_learning_round', actor: { actorId: 'student:1', role: 'student' }, context: context('advance-pause'), roundRef: first.roundRef, expectedRoundVersion: first.roundVersion,
  })
  const resumed = asRound(await fixture.handler.execute({
    type: 'resume_learning_round', actor: { actorId: 'student:1', role: 'student' }, context: context('advance-resume'), roundRef: first.roundRef, expectedRoundVersion: paused.roundVersion,
  }))
  const staleConfirmation = await fixture.handler.execute({
    type: 'start_learning_round', actor: { actorId: 'student:1', role: 'student' }, context: context('switch-confirm-stale'), lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:8', expectedGoalVersion: secondPreview.goalVersion,
    confirmSwitch: confirmation.action,
  }) as any
  assert.equal(staleConfirmation.view, 'learning_round_switch_confirmation')
  assert.equal(staleConfirmation.activeRound.roundVersion, resumed.roundVersion)
  assert.equal(fixture.store.rounds.find(round => round.roundRef === first.roundRef)?.state, 'active')

  const switched = await fixture.handler.execute({
    type: 'start_learning_round', actor: { actorId: 'student:1', role: 'student' }, context: context('switch-confirm-current'), lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:8', expectedGoalVersion: secondPreview.goalVersion,
    confirmSwitch: staleConfirmation.action,
  }) as any
  assert.equal(switched.state, 'active')
  assert.equal(fixture.store.rounds.find(round => round.roundRef === first.roundRef)?.state, 'paused')
})

test('preview reads its goal owners once and durable start receipt rechecks persisted binding before replay', async () => {
  const fixture = createHandler()
  const preview = await fixture.handler.read({
    view: 'learning_round_preview', actor: { actorId: 'student:1', role: 'student' }, context: context('single-snapshot'), lessonRef: 'lesson:10',
  })
  assert.equal(fixture.sourceReads(), 1)
  assert.equal(fixture.catalogReads(), 1)
  await fixture.handler.execute({
    type: 'start_learning_round', actor: { actorId: 'student:1', role: 'student' }, context: context('durable-start'), lessonRef: 'lesson:10', expectedGoalVersion: preview.goalVersion,
  })
  fixture.setSourceState('revoked')
  await assert.rejects(
    fixture.handler.execute({
      type: 'start_learning_round', actor: { actorId: 'student:1', role: 'student' }, context: context('durable-start'), lessonRef: 'lesson:10', expectedGoalVersion: preview.goalVersion,
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden',
  )
})

test('a start receipt rejects a current target revision instead of returning an old snapshot', async () => {
  const fixture = createHandler()
  const preview = await fixture.handler.read({
    view: 'learning_round_preview', actor: { actorId: 'student:1', role: 'student' }, context: context('revision-preview'), lessonRef: 'lesson:10',
  })
  await fixture.handler.execute({
    type: 'start_learning_round', actor: { actorId: 'student:1', role: 'student' }, context: context('revision-start'), lessonRef: 'lesson:10', expectedGoalVersion: preview.goalVersion,
  })
  fixture.setContentRevision('content-v2')
  await assert.rejects(
    fixture.handler.execute({
      type: 'start_learning_round', actor: { actorId: 'student:1', role: 'student' }, context: context('revision-start'), lessonRef: 'lesson:10', expectedGoalVersion: preview.goalVersion,
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state',
  )
})

test('persisted round reads and receipt replay preserve a bound-source missing as not_found recovery', async () => {
  const fixture = createHandler()
  const actor = { actorId: 'student:1', role: 'student' as const }
  const preview = await fixture.handler.read({
    view: 'learning_round_preview', actor, context: context('safe-preview'), lessonRef: 'lesson:10',
  })
  const start = {
    type: 'start_learning_round' as const, actor, context: context('safe-start'),
    lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:7', expectedGoalVersion: preview.goalVersion,
  }
  const round = asRound(await fixture.handler.execute(start))
  fixture.setSourceState('missing')

  for (const operation of [
    () => fixture.handler.read({ view: 'learning_round' as const, actor, context: context('safe-current') }),
    () => fixture.handler.read({ view: 'learning_round' as const, actor, context: context('safe-specific'), roundRef: round.roundRef }),
    () => fixture.handler.execute(start),
  ]) {
    await assert.rejects(operation, (error: unknown) => error instanceof LearningCoreError
      && error.code === 'not_found'
      && (error.details as any)?.recoveryAction?.code === 'return_to_lesson'
      && (error.details as any)?.recoveryAction?.lessonRef === 'lesson:10')
  }
})

test('all round command structure is rejected before a receipt can replay it', async () => {
  const fixture = createHandler()
  const actor = { actorId: 'student:1', role: 'student' as const }
  const preview = await fixture.handler.read({ view: 'learning_round_preview', actor, context: context('structure-preview'), lessonRef: 'lesson:10' })
  const command = {
    type: 'start_learning_round' as const,
    actor,
    context: context('structure-replay'),
    lessonRef: 'lesson:10',
    expectedGoalVersion: preview.goalVersion,
  }
  await fixture.handler.execute(command)
  for (const malformed of [
    { ...command, lessonRef: 'lesson:01' },
    { ...command, knowledgePointRef: '' },
    { ...command, expectedGoalVersion: 'not-a-hash' },
    { ...command, confirmSwitch: { code: 'confirm_switch', activeRoundRef: 'learning-round:01', expectedRoundVersion: 1 } },
  ]) {
    await assert.rejects(
      () => fixture.handler.execute(malformed as any),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
    )
  }
})

test('persisted round owner contracts fail closed for textbook/catalog mutations but preserve a display-only rename', async () => {
  const fixture = createHandler()
  const actor = { actorId: 'student:1', role: 'student' as const }
  const preview = await fixture.handler.read({ view: 'learning_round_preview', actor, context: context('owner-preview'), lessonRef: 'lesson:10' })
  const started = asRound(await fixture.handler.execute({
    type: 'start_learning_round', actor, context: context('owner-start'), lessonRef: 'lesson:10',
    knowledgePointRef: 'knowledge-point:7', expectedGoalVersion: preview.goalVersion,
  }))
  fixture.setCatalogCandidates([
    { knowledgePointRef: 'knowledge-point:7', title: '分数概念（新文案）', revision: 'point-7-v1' },
    { knowledgePointRef: 'knowledge-point:8', title: '分子与分母', revision: 'point-8-v1' },
  ])
  const renamed = await fixture.handler.read({ view: 'learning_round', actor, context: context('owner-rename'), roundRef: started.roundRef })
  assert.equal(renamed.round?.target.knowledgePointTitle, '分数概念（新文案）')

  fixture.setCatalogCandidates([{ knowledgePointRef: 'knowledge-point:8', title: '分子与分母', revision: 'point-8-v1' }])
  await assert.rejects(
    () => fixture.handler.read({ view: 'learning_round', actor, context: context('owner-kp-deleted'), roundRef: started.roundRef }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state'
      && (error.details as any)?.recoveryAction?.lessonRef === 'lesson:10',
  )
  fixture.setCatalogCandidates([
    { knowledgePointRef: 'knowledge-point:7', title: '分数概念（新文案）', revision: 'point-7-v1' },
    { knowledgePointRef: 'knowledge-point:8', title: '分子与分母', revision: 'point-8-v1' },
  ])
  fixture.setContentState('missing')
  await assert.rejects(
    () => fixture.handler.read({ view: 'learning_round', actor, context: context('owner-textbook-missing'), roundRef: started.roundRef }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state'
      && (error.details as any)?.recoveryAction?.lessonRef === 'lesson:10',
  )
  fixture.setContentState('revoked')
  await assert.rejects(
    () => fixture.handler.read({ view: 'learning_round', actor, context: context('owner-textbook-revoked'), roundRef: started.roundRef }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden'
      && (error.details as any)?.recoveryAction?.lessonRef === 'lesson:10',
  )
})

test('persisted target invalidates every version fact but not a display-only title', async () => {
  const fixture = createHandler()
  const actor = { actorId: 'student:1', role: 'student' as const }
  const preview = await fixture.handler.read({ view: 'learning_round_preview', actor, context: context('version-facts-preview'), lessonRef: 'lesson:10' })
  const started = asRound(await fixture.handler.execute({
    type: 'start_learning_round', actor, context: context('version-facts-start'), lessonRef: 'lesson:10',
    knowledgePointRef: 'knowledge-point:7', expectedGoalVersion: preview.goalVersion,
  }))
  const expectInvalid = async (suffix: string) => assert.rejects(
    () => fixture.handler.read({ view: 'learning_round', actor, context: context(`version-${suffix}`), roundRef: started.roundRef }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_state'
      && (error.details as any)?.recoveryAction?.lessonRef === 'lesson:10',
  )
  fixture.setLessonEligibilityRevision('lesson-eligible-v2')
  await expectInvalid('eligibility')
  fixture.setLessonEligibilityRevision('lesson-eligible-v1')
  fixture.setCatalogCandidates([
    { knowledgePointRef: 'knowledge-point:7', title: '分数表示的意义', revision: 'point-7-v2' },
    { knowledgePointRef: 'knowledge-point:8', title: '分子与分母', revision: 'point-8-v1' },
  ])
  await expectInvalid('selected-revision')
  fixture.setCatalogCandidates([
    { knowledgePointRef: 'knowledge-point:7', title: '分数概念（新文案）', revision: 'point-7-v1' },
    { knowledgePointRef: 'knowledge-point:8', title: '分子与分母', revision: 'point-8-v1' },
  ])
  const renamed = await fixture.handler.read({ view: 'learning_round', actor, context: context('version-rename'), roundRef: started.roundRef })
  assert.equal(renamed.round?.target.knowledgePointTitle, '分数概念（新文案）')
})

test('round commands require canonical context fields and normalize confirmation fingerprints independent of property order', async () => {
  const fixture = createHandler()
  const actor = { actorId: 'student:1', role: 'student' as const }
  const preview = await fixture.handler.read({ view: 'learning_round_preview', actor, context: context('context-preview'), lessonRef: 'lesson:10' })
  for (const brokenContext of [
    { ...context('bad-request'), requestId: ' ' },
    { ...context('bad-correlation'), correlationId: ' ' },
    { ...context('bad-key'), idempotencyKey: ' ' },
    { ...context('bad-time'), occurredAt: '2026-08-28T00:00:00Z' },
  ]) {
    await assert.rejects(
      () => fixture.handler.execute({ type: 'start_learning_round', actor, context: brokenContext, lessonRef: 'lesson:10', expectedGoalVersion: preview.goalVersion }),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
    )
  }
  const first = asRound(await fixture.handler.execute({
    type: 'start_learning_round', actor, context: context('fingerprint-first'), lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:7', expectedGoalVersion: preview.goalVersion,
  }))
  const nextPreview = await fixture.handler.read({ view: 'learning_round_preview', actor, context: context('fingerprint-preview'), lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:8' })
  const confirmation = await fixture.handler.execute({
    type: 'start_learning_round', actor, context: context('fingerprint-confirm'), lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:8', expectedGoalVersion: nextPreview.goalVersion,
  }) as any
  const switched = await fixture.handler.execute({
    type: 'start_learning_round', actor, context: context('fingerprint-confirm'), lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:8', expectedGoalVersion: nextPreview.goalVersion,
    confirmSwitch: { code: confirmation.action.code, activeRoundRef: first.roundRef, expectedRoundVersion: confirmation.action.expectedRoundVersion },
  })
  const replay = await fixture.handler.execute({
    type: 'start_learning_round', actor, context: context('fingerprint-confirm'), lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:8', expectedGoalVersion: nextPreview.goalVersion,
    confirmSwitch: { expectedRoundVersion: confirmation.action.expectedRoundVersion, activeRoundRef: first.roundRef, code: confirmation.action.code },
  })
  assert.deepEqual(replay, switched)
})

test('in-memory rollback for one learner cannot erase a committed round for another learner', async () => {
  const store = new InMemoryLearningRoundStore()
  let entered: () => void = () => undefined
  const enteredFirst = new Promise<void>(resolve => { entered = resolve })
  let release: () => void = () => undefined
  const releaseFirst = new Promise<void>(resolve => { release = resolve })
  const makeRound = (learnerRef: string) => ({
    learnerRef, source: 'self_lesson' as const, lessonRef: 'lesson:10', courseRef: 'course:2', knowledgePointRef: 'knowledge-point:7',
    goalVersion: 'a'.repeat(64), state: 'active' as const, phase: 'explanation' as const, roundVersion: 1,
    createdAt: '2026-08-28T00:00:00.000Z', updatedAt: '2026-08-28T00:00:00.000Z',
  })
  const first = store.transaction('student:1', async transaction => {
    await transaction.createRound(makeRound('student:1'))
    entered()
    await releaseFirst
    throw new Error('rollback-first')
  })
  await enteredFirst
  const second = store.transaction('student:2', transaction => transaction.createRound(makeRound('student:2')))
  release()
  await assert.rejects(first, /rollback-first/)
  await second
  assert.equal(store.rounds.length, 1)
  assert.equal(store.rounds[0].learnerRef, 'student:2')
})

test('in-memory transaction rolls back an old pause when creating the switched active round fails', async () => {
  const fixture = createHandler()
  const firstPreview = await fixture.handler.read({
    view: 'learning_round_preview', actor: { actorId: 'student:1', role: 'student' }, context: context('rollback-first-preview'), lessonRef: 'lesson:10',
  })
  const first = asRound(await fixture.handler.execute({
    type: 'start_learning_round', actor: { actorId: 'student:1', role: 'student' }, context: context('rollback-first-start'), lessonRef: 'lesson:10', expectedGoalVersion: firstPreview.goalVersion,
  }))
  const secondPreview = await fixture.handler.read({
    view: 'learning_round_preview', actor: { actorId: 'student:1', role: 'student' }, context: context('rollback-second-preview'), lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:8',
  })
  const confirmation = await fixture.handler.execute({
    type: 'start_learning_round', actor: { actorId: 'student:1', role: 'student' }, context: context('rollback-ask-confirm'), lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:8', expectedGoalVersion: secondPreview.goalVersion,
  }) as any
  ;(fixture.store as any).failNextCreateRound = true
  await assert.rejects(
    fixture.handler.execute({
      type: 'start_learning_round', actor: { actorId: 'student:1', role: 'student' }, context: context('rollback-confirm'), lessonRef: 'lesson:10', knowledgePointRef: 'knowledge-point:8', expectedGoalVersion: secondPreview.goalVersion, confirmSwitch: confirmation.action,
    }),
    /injected_create_failure/,
  )
  assert.equal(fixture.store.rounds.length, 1)
  assert.equal(fixture.store.rounds[0].roundRef, first.roundRef)
  assert.equal(fixture.store.rounds[0].state, 'active')
})
