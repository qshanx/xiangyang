process.env.LEARNING_EVIDENCE_SOURCE_VERSION_SECRET ||= 'test-learning-evidence-source-version-secret'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { InMemoryLearningUnit } from '../src/learning-core/adapters/in-memory/in-memory-learning-unit'
import { InMemoryPaperAssessmentOcr } from '../src/learning-core/adapters/in-memory/in-memory-paper-assessment-ocr'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import type { PaperAssessmentAttemptStore, PaperAssessmentOcrPort } from '../src/learning-core/implementation/ports'
import { InMemoryPaperAssessmentAttemptStore } from '../src/learning-core/adapters/in-memory/in-memory-paper-assessment-attempt-store'
import { InMemoryQuestionSupply } from '../src/learning-core/content/adapters/in-memory-question-supply'
import { PaperAssessmentHandler } from '../src/learning-core/implementation/paper-assessment-handler'

const context = {
  requestId: 'paper-request-1', idempotencyKey: 'paper-upload-1', correlationId: 'paper-cycle-1', occurredAt: '2026-08-26T08:00:00.000Z',
}
const upload = { assetRef: '4a60d9d3-02ac-4e92-b674-adbeebdb57cb' }

test('student paper OCR creates a confirmation-required intake but no learning fact', async () => {
  const evidence = new InMemoryLearningEvidence()
  const ocr: PaperAssessmentOcrPort = new InMemoryPaperAssessmentOcr({ status: 'completed', candidates: [{ candidateRef: 'ocr-candidate:1', text: 'A', confidence: 0.91 }] })
  const learningUnit = new InMemoryLearningUnit({ content: 'unused' }, { paperAssessmentOcr: ocr, evidence })

  const outcome = await learningUnit.execute({
    type: 'prepare_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', context,
    unitRef: 'lesson:41', upload, source: 'student_self_upload',
  })

  assert.deepEqual(outcome, {
    attemptRef: 'paper-assessment:1', learnerRef: 'student:8', unitRef: 'lesson:41', source: 'student_self_upload', authorizationScope: 'self',
    ocr: { status: 'completed', candidates: [{ candidateRef: 'ocr-candidate:1', text: 'A', clarity: 'clear' }], confirmationRequired: true },
  })
  assert.deepEqual(await evidence.query({ learnerRef: 'student:8' }), { records: [] })
})

test('student can safely re-read their OCR candidates and lesson-scoped reviewed suggestions without learning facts', async () => {
  const evidence = new InMemoryLearningEvidence()
  const supply = new InMemoryQuestionSupply([{
    questionRef: 'question:1', chapterRef: 'chapter:41', primaryKnowledgePointRef: 'knowledge-point:3',
    sourceLabel: '已审核校本题库', origin: 'manual', analysis: '解析', type: 'choice', difficulty: 1,
    stem: '计算 1 + 1', options: [{ label: 'A', content: '2' }, { label: 'B', content: '3' }],
    correctAnswer: 'A', reviewStatus: 'approved', reviewVersion: 1,
  }])
  const learningUnit = new InMemoryLearningUnit({ content: 'unused' }, {
    paperAssessmentOcr: new InMemoryPaperAssessmentOcr({ status: 'completed', candidates: [{ candidateRef: 'ocr-candidate:1', text: '计算 1 + 1', confidence: 0.93, page: 1 }] }),
    paperQuestionSuggestions: supply,
    evidence,
  })
  const prepared = await learningUnit.execute({
    type: 'prepare_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', context,
    unitRef: 'lesson:41', upload, source: 'student_self_upload',
  })
  const projection = await learningUnit.read({
    view: 'paper_assessment', actor: { actorId: 'student:8', role: 'student' }, attemptRef: prepared.attemptRef,
    context: { requestId: 'paper-read-1', correlationId: 'paper-cycle-1', occurredAt: context.occurredAt },
  })

  assert.deepEqual(projection, {
    view: 'paper_assessment', attemptRef: 'paper-assessment:1', unitRef: 'lesson:41', candidateVersion: 1, state: 'review_required',
    candidates: [{ candidateRef: 'ocr-candidate:1', text: '计算 1 + 1', clarity: 'clear', page: 1, suggestions: [{
      suggestionRef: projection.candidates[0].suggestions[0].suggestionRef,
      sourceLabel: '已审核校本题库', type: 'choice', stem: '计算 1 + 1', options: [{ label: 'A', content: '2' }, { label: 'B', content: '3' }],
    }]},
    ],
  })
  assert.equal('confidence' in projection.candidates[0], false)
  assert.equal('questionRef' in projection.candidates[0].suggestions[0], false)
  assert.equal('correctAnswer' in projection.candidates[0].suggestions[0], false)
  assert.deepEqual(await evidence.query({ learnerRef: 'student:8' }), { records: [] })
  await assert.rejects(
    () => learningUnit.read({ view: 'paper_assessment', actor: { actorId: 'student:9', role: 'student' }, attemptRef: prepared.attemptRef, context: { requestId: 'paper-read-2', correlationId: 'paper-cycle-1', occurredAt: context.occurredAt } }),
    { code: 'forbidden', message: '学生只能操作自己的试卷' },
  )
})

test('teacher needs a current class/lesson authorization before an opaque asset can start OCR', async () => {
  const learningUnit = new InMemoryLearningUnit({ content: 'unused' }, {
    paperAssessmentOcr: new InMemoryPaperAssessmentOcr({ status: 'failed' }),
    paperAssessmentAccess: { authorizeTeacher: async () => undefined, authorizeStudent: async () => 'self' },
  })
  await assert.rejects(
    () => learningUnit.execute({
      type: 'prepare_paper_assessment', actor: { actorId: 'teacher:7', role: 'teacher' }, learnerRef: 'student:8', context,
      unitRef: 'lesson:41', upload: { assetRef: '4a60d9d3-02ac-4e92-b674-adbeebdb57cb' }, source: 'teacher_collected_upload', teacherScope: { classRef: 'class:1' },
    }),
    { message: '无权代学生上传或确认试卷' },
  )
})

test('teacher safe selection delegates to the normal micro-assessment evidence and never accepts client question refs', async () => {
  const evidence = new InMemoryLearningEvidence()
  const learningUnit = new InMemoryLearningUnit({ content: 'unused' }, {
    paperAssessmentOcr: new InMemoryPaperAssessmentOcr({ status: 'completed', candidates: [{ candidateRef: 'ocr-candidate:1', text: '1' }, { candidateRef: 'ocr-candidate:2', text: '2' }, { candidateRef: 'ocr-candidate:3', text: '3' }] }),
    paperAssessmentAccess: { authorizeTeacher: async () => ({ classRef: 'class:1', teachingScopeRef: 'course-content-binding:11111111-1111-4111-8111-111111111111', teachingScopeVersion: 1 }), authorizeStudent: async () => 'self' },
    evidence,
    paperQuestionSuggestions: new InMemoryQuestionSupply([1, 2, 3].map(id => ({ questionRef: `question:${id}`, chapterRef: 'chapter:41', primaryKnowledgePointRef: 'knowledge-point:3', sourceLabel: '已审核题库', origin: 'manual', analysis: '解析', type: 'choice', difficulty: 1, stem: String(id), options: [{ label: 'A', content: '甲' }, { label: 'B', content: '乙' }], correctAnswer: 'A', reviewStatus: 'approved', reviewVersion: 1 }))),
    paperQuestionSelection: new InMemoryQuestionSupply([1, 2, 3].map(id => ({ questionRef: `question:${id}`, chapterRef: 'chapter:41', primaryKnowledgePointRef: 'knowledge-point:3', sourceLabel: '已审核题库', origin: 'manual', analysis: '解析', type: 'choice', difficulty: 1, stem: String(id), options: [{ label: 'A', content: '甲' }, { label: 'B', content: '乙' }], correctAnswer: 'A', reviewStatus: 'approved', reviewVersion: 1 }))),
    paperSelectionGrader: { grade: async ({ responses }) => responses.map(response => ({ ...response, correct: response.answer === 'A', correctAnswer: 'A' })) },
    microAssessmentGrader: {
      grade: async request => ({
        items: request.responses.map(response => ({ ...response, correct: response.answer === 'A', correctAnswer: 'A' })),
        knowledgePointRefs: ['knowledge-point:3'],
      }),
    },
  })
  const prepared = await learningUnit.execute({
    type: 'prepare_paper_assessment', actor: { actorId: 'teacher:7', role: 'teacher' }, learnerRef: 'student:8', context,
    unitRef: 'lesson:41', upload: { assetRef: '4a60d9d3-02ac-4e92-b674-adbeebdb57cb' }, source: 'teacher_collected_upload', teacherScope: { classRef: 'class:1' },
  })
  const confirmation = { ...context, requestId: 'paper-confirm-1', idempotencyKey: 'paper-confirm-1' }
  const projection = await learningUnit.read({ view: 'paper_assessment', actor: { actorId: 'teacher:7', role: 'teacher' }, attemptRef: prepared.attemptRef, context: { requestId: 'paper-read-teacher', correlationId: context.correlationId, occurredAt: context.occurredAt } })
  await learningUnit.execute({ type: 'select_reviewed_paper_assessment', actor: { actorId: 'teacher:7', role: 'teacher' }, context: { ...confirmation, idempotencyKey: 'paper-selection-1' }, attemptRef: prepared.attemptRef, choices: projection.candidates.map(candidate => ({ candidateRef: candidate.candidateRef, suggestionRef: candidate.suggestions[0].suggestionRef, answer: candidate.candidateRef === 'ocr-candidate:2' ? 'B' : 'A' })) })
  const command = { type: 'confirm_reviewed_paper_assessment' as const, actor: { actorId: 'teacher:7', role: 'teacher' as const }, context: confirmation, attemptRef: prepared.attemptRef }
  const first = await learningUnit.execute(command)
  const replay = await learningUnit.execute(command)

  assert.equal(first.assessment.correct, 2)
  assert.equal(first.nextAction, 'correction')
  assert.equal(first.operatorRef, 'teacher:7')
  assert.deepEqual(replay, first)
  const facts = await evidence.query({ learnerRef: 'student:8', sourceRef: prepared.attemptRef })
  assert.equal(facts.records.length, 1)
  assert.equal(facts.records[0].behaviorType, 'practice_submitted')
})

test('confirmed paper reads return only the transition state and never re-project OCR or question suggestions', async () => {
  let suggestionCalls = 0
  const learningUnit = new InMemoryLearningUnit({ content: 'unused' }, {
    paperAssessmentOcr: new InMemoryPaperAssessmentOcr({ status: 'completed', candidates: [
      { candidateRef: 'ocr-candidate:1', text: '题目一' },
      { candidateRef: 'ocr-candidate:2', text: '题目二' },
      { candidateRef: 'ocr-candidate:3', text: '题目三' },
    ] }),
    paperQuestionSuggestions: { suggestForPaperCandidate: async () => { suggestionCalls++; return [] } },
    paperQuestionSelection: {
      fixPaperSelection: async () => ({
        selectionRef: `question-selection:${'a'.repeat(40)}`,
        items: [1, 2, 3].map(id => ({
          questionRef: `question:${id}`,
          snapshotRef: `question-snapshot:${id}`,
          snapshotHash: 'a'.repeat(64),
          chapterRef: 'lesson:41',
          primaryKnowledgePointRef: 'knowledge-point:3',
          sourceLabel: '已审核题库',
          type: 'choice',
          difficulty: 1 as const,
          stem: `题目${id}`,
          options: [],
        })),
      }),
    },
    paperSelectionGrader: { grade: async ({ responses }) => responses.map(response => ({ ...response, correct: true, correctAnswer: 'A' })) },
  })
  const prepared = await learningUnit.execute({
    type: 'prepare_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', context,
    unitRef: 'lesson:41', upload, source: 'student_self_upload',
  })
  const selection = await learningUnit.read({
    view: 'paper_assessment', actor: { actorId: 'student:8', role: 'student' }, attemptRef: prepared.attemptRef,
    context: { requestId: 'paper-select-read', correlationId: context.correlationId, occurredAt: context.occurredAt },
  })
  await learningUnit.execute({
    type: 'select_reviewed_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, attemptRef: prepared.attemptRef,
    context: { ...context, idempotencyKey: 'paper-select-confirmed' },
    choices: selection.candidates.map(candidate => ({ candidateRef: candidate.candidateRef, suggestionRef: `paper-question-suggestion:${'a'.repeat(40)}`, answer: 'A' })),
  })
  await learningUnit.execute({
    type: 'confirm_reviewed_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, attemptRef: prepared.attemptRef,
    context: { ...context, idempotencyKey: 'paper-confirmed-read' },
  })
  suggestionCalls = 0
  const projection = await learningUnit.read({
    view: 'paper_assessment', actor: { actorId: 'student:8', role: 'student' }, attemptRef: prepared.attemptRef,
    context: { requestId: 'paper-confirmed-read', correlationId: context.correlationId, occurredAt: context.occurredAt },
  })

  assert.deepEqual(projection, {
    view: 'paper_assessment', attemptRef: prepared.attemptRef, unitRef: 'lesson:41', candidateVersion: 1,
    state: 'confirmed', candidates: [],
  })
  assert.equal(suggestionCalls, 0)
})

test('legacy teacher attempts remain restricted to their original operator before any OCR projection is read', async () => {
  const learningUnit = new InMemoryLearningUnit({ content: 'unused' }, {
    paperAssessmentOcr: new InMemoryPaperAssessmentOcr({ status: 'failed' }),
    paperAssessmentAccess: { authorize: async () => 'teacher_class', authorizeTeacher: async () => assert.fail('unexpected scoped teacher intake'), authorizeStudent: async () => assert.fail('unexpected student intake') },
  })
  const prepared = await learningUnit.execute({
    type: 'prepare_paper_assessment', actor: { actorId: 'teacher:7', role: 'teacher' }, learnerRef: 'student:8', context,
    unitRef: 'lesson:41', upload: { storageKey: 'paper-101.png', fileName: '数学试卷.png', mimeType: 'image/png', contentHash: 'a'.repeat(64) }, source: 'teacher_collected_upload',
  })

  await assert.rejects(
    () => learningUnit.read({
      view: 'paper_assessment', actor: { actorId: 'teacher:9', role: 'teacher' }, attemptRef: prepared.attemptRef,
      context: { requestId: 'paper-read-other-teacher', correlationId: context.correlationId, occurredAt: context.occurredAt },
    }),
    { message: '仅原代收教师可继续未确认试卷' },
  )
  const own = await learningUnit.read({
    view: 'paper_assessment', actor: { actorId: 'teacher:7', role: 'teacher' }, attemptRef: prepared.attemptRef,
    context: { requestId: 'paper-read-original-teacher', correlationId: context.correlationId, occurredAt: context.occurredAt },
  })
  assert.equal(own.state, 'ocr_failed')
})

test('concurrent confirmation preserves one paper evidence fact', async () => {
  const evidence = new InMemoryLearningEvidence()
  const attempts = new InMemoryPaperAssessmentAttemptStore()
  const learningUnit = new InMemoryLearningUnit({ content: 'unused' }, {
    paperAssessmentAttempts: attempts,
    paperAssessmentOcr: new InMemoryPaperAssessmentOcr({ status: 'completed', candidates: [] }), evidence,
    microAssessmentGrader: { grade: async request => ({ items: request.responses.map(response => ({ ...response, correct: true })) }) },
  })
  const prepared = await learningUnit.execute({ type: 'prepare_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', context: { ...context, idempotencyKey: 'upload-concurrent' }, unitRef: 'lesson:41', upload: upload, source: 'student_self_upload' })
  const command = { type: 'confirm_paper_assessment' as const, actor: { actorId: 'student:8', role: 'student' as const }, context: { ...context, idempotencyKey: 'confirm-concurrent' }, attemptRef: prepared.attemptRef, responses: [{ questionRef: 'question:1', answer: 'A' }, { questionRef: 'question:2', answer: 'A' }, { questionRef: 'question:3', answer: 'A' }] }
  await Promise.all([learningUnit.execute(command), learningUnit.execute(command)])
  assert.equal((await evidence.query({ learnerRef: 'student:8', sourceRef: prepared.attemptRef })).records.length, 1)
})

test('legacy confirmation cannot claim after a reviewed selection wins the claim race', async () => {
  const evidence = new InMemoryLearningEvidence()
  const base = new InMemoryPaperAssessmentAttemptStore()
  const attempts: PaperAssessmentAttemptStore = {
    begin: request => base.begin(request), completeOcr: request => base.completeOcr(request), failOcr: request => base.failOcr(request), find: ref => base.find(ref), reviewCandidate: request => base.reviewCandidate(request), recordReviewedSelection: request => base.recordReviewedSelection(request),
    claimConfirmation: async request => {
      await base.recordReviewedSelection({
        attemptRef: request.attemptRef,
        selectionRef: `question-selection:${'a'.repeat(40)}`,
        responses: [1, 2, 3].map(id => ({ candidateRef: `ocr-candidate:${id}`, questionRef: `question:${id}`, answer: 'A' })),
        knowledgePointRefs: ['knowledge-point:3'],
        candidateVersion: 1,
      })
      return base.claimConfirmation(request)
    },
    claimReviewedConfirmation: request => base.claimReviewedConfirmation(request), finalizeConfirmation: request => base.finalizeConfirmation(request),
    listRecoverableReviewedConfirmations: request => base.listRecoverableReviewedConfirmations(request),
    claimReviewedRecoveryLease: request => base.claimReviewedRecoveryLease(request), renewReviewedRecoveryLease: request => base.renewReviewedRecoveryLease(request),
    commitReviewedMicroAssessment: request => base.commitReviewedMicroAssessment(request), releaseReviewedPreCommit: request => base.releaseReviewedPreCommit(request), retryReviewedRecovery: request => base.retryReviewedRecovery(request), finalizeReviewedRecovery: request => base.finalizeReviewedRecovery(request),
  }
  const learningUnit = new InMemoryLearningUnit({ content: 'unused' }, {
    paperAssessmentAttempts: attempts,
    paperAssessmentOcr: new InMemoryPaperAssessmentOcr({ status: 'completed', candidates: [] }),
    evidence,
    microAssessmentGrader: { grade: async request => ({ items: request.responses.map(response => ({ ...response, correct: true })) }) },
  })
  const prepared = await learningUnit.execute({
    type: 'prepare_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8',
    context: { ...context, idempotencyKey: 'upload-selection-race' }, unitRef: 'lesson:41',
    upload: upload, source: 'student_self_upload',
  })

  await assert.rejects(
    () => learningUnit.execute({
      type: 'confirm_paper_assessment', actor: { actorId: 'student:8', role: 'student' },
      context: { ...context, idempotencyKey: 'legacy-selection-race' }, attemptRef: prepared.attemptRef,
      responses: [1, 2, 3].map(id => ({ questionRef: `question:${id}`, answer: 'A' })),
    }),
    { message: '已选择安全三题的试卷只能使用安全确认入口' },
  )
  assert.deepEqual(await evidence.query({ learnerRef: 'student:8', sourceRef: prepared.attemptRef }), { records: [] })
})

test('a finalize failure resumes the claimed confirmation without a second evidence fact', async () => {
  const evidence = new InMemoryLearningEvidence()
  const base = new InMemoryPaperAssessmentAttemptStore()
  let failFinalize = true
  const attempts: PaperAssessmentAttemptStore = {
    begin: request => base.begin(request), completeOcr: request => base.completeOcr(request), failOcr: request => base.failOcr(request), find: ref => base.find(ref), reviewCandidate: request => base.reviewCandidate(request), recordReviewedSelection: request => base.recordReviewedSelection(request), claimConfirmation: request => base.claimConfirmation(request), claimReviewedConfirmation: request => base.claimReviewedConfirmation(request),
    finalizeConfirmation: async request => { if (failFinalize) { failFinalize = false; throw new Error('transient_finalize_failure') }; return base.finalizeConfirmation(request) },
    listRecoverableReviewedConfirmations: request => base.listRecoverableReviewedConfirmations(request),
    claimReviewedRecoveryLease: request => base.claimReviewedRecoveryLease(request),
    renewReviewedRecoveryLease: request => base.renewReviewedRecoveryLease(request),
    commitReviewedMicroAssessment: request => base.commitReviewedMicroAssessment(request),
    releaseReviewedPreCommit: request => base.releaseReviewedPreCommit(request),
    retryReviewedRecovery: request => base.retryReviewedRecovery(request),
    finalizeReviewedRecovery: request => base.finalizeReviewedRecovery(request),
  }
  const learningUnit = new InMemoryLearningUnit({ content: 'unused' }, { paperAssessmentAttempts: attempts, paperAssessmentOcr: new InMemoryPaperAssessmentOcr({ status: 'completed', candidates: [] }), evidence, microAssessmentGrader: { grade: async request => ({ items: request.responses.map(response => ({ ...response, correct: true })) }) } })
  const prepared = await learningUnit.execute({ type: 'prepare_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', context: { ...context, idempotencyKey: 'upload-finalize' }, unitRef: 'lesson:41', upload: upload, source: 'student_self_upload' })
  const command = { type: 'confirm_paper_assessment' as const, actor: { actorId: 'student:8', role: 'student' as const }, context: { ...context, idempotencyKey: 'confirm-finalize' }, attemptRef: prepared.attemptRef, responses: [{ questionRef: 'question:1', answer: 'A' }, { questionRef: 'question:2', answer: 'A' }, { questionRef: 'question:3', answer: 'A' }] }
  await assert.rejects(() => learningUnit.execute(command))
  await learningUnit.execute(command)
  assert.equal((await evidence.query({ learnerRef: 'student:8', sourceRef: prepared.attemptRef })).records.length, 1)
})

test('reviewed confirmation finalizes its persisted outcome after a finalize retry without a grader', async () => {
  const persistedOutcome = {
    unitId: 'lesson:41', correlationId: context.correlationId, stateVersion: 1, state: 'checking' as const,
    assessment: { assessmentRef: 'paper-assessment:1', total: 3, correct: 3, score: 100, items: [1, 2, 3].map(id => ({ questionRef: `question:${id}`, correct: true })) },
    mastery: 'awaiting_teachback' as const, wrongQuestionRefs: [], evidenceRefs: ['learning-evidence:1'], nextAction: 'explain_reasoning' as const,
  }
  const selection = {
    selectionRef: `question-selection:${'a'.repeat(40)}`,
    responses: [1, 2, 3].map(id => ({ candidateRef: `ocr-candidate:${id}`, questionRef: `question:${id}`, answer: 'A' })),
    knowledgePointRefs: ['knowledge-point:3'], candidateVersion: 1,
  }
  const payloadHash = createHash('sha256').update(JSON.stringify({
    attemptRef: 'paper-assessment:1', selectionRef: selection.selectionRef, responses: selection.responses, confirmedByRef: 'student:8',
  })).digest('hex')
  const claimed: any = {
    attemptRef: 'paper-assessment:1', operatorRef: 'student:8', learnerRef: 'student:8', unitRef: 'lesson:41',
    source: 'student_self_upload', authorizationScope: 'self', upload, ocr: { status: 'completed', candidates: [] }, candidateVersion: 1,
    reviewedSelection: selection,
    confirmation: { state: 'claimed', idempotencyKey: 'reviewed-finalize-retry', payloadHash, confirmedByRef: 'student:8' },
    reviewedRecovery: {
      phase: 'micro_assessment_committed', attempts: 1, retryAt: context.occurredAt, context: { ...context, idempotencyKey: 'reviewed-finalize-retry' },
      microAssessment: { outcome: persistedOutcome, outcomeHash: 'c'.repeat(64), outcomeRef: 'learning-evidence:1' },
    },
  }
  let finalized: any
  const handler = new PaperAssessmentHandler({
    find: async () => claimed,
    claimReviewedConfirmation: async () => claimed,
    finalizeConfirmation: async (request: any) => {
      finalized = request
      return { ...claimed, confirmation: { ...claimed.confirmation, state: 'confirmed', outcome: persistedOutcome } }
    },
  } as any, {} as any, {} as any, {
    authorizeStudent: async () => 'self',
  } as any)

  const outcome = await handler.confirmReviewed({
    type: 'confirm_reviewed_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, attemptRef: claimed.attemptRef,
    context: { ...context, idempotencyKey: 'reviewed-finalize-retry' },
  })

  assert.equal(finalized.outcome, persistedOutcome)
  assert.equal(outcome.assessment.score, 100)
})

test('first reviewed confirmation requires a grader before claiming durable state', async () => {
  const selection = {
    selectionRef: `question-selection:${'a'.repeat(40)}`,
    responses: [1, 2, 3].map(id => ({ candidateRef: `ocr-candidate:${id}`, questionRef: `question:${id}`, answer: 'A' })),
    knowledgePointRefs: ['knowledge-point:3'], candidateVersion: 1,
  }
  const attempt: any = {
    attemptRef: 'paper-assessment:1', operatorRef: 'student:8', learnerRef: 'student:8', unitRef: 'lesson:41',
    source: 'student_self_upload', authorizationScope: 'self', upload, ocr: { status: 'completed', candidates: [] }, candidateVersion: 1,
    reviewedSelection: selection,
  }
  let claimCalls = 0
  const handler = new PaperAssessmentHandler({
    find: async () => attempt,
    claimReviewedConfirmation: async () => { claimCalls++; return attempt },
  } as any, {} as any, {} as any, { authorizeStudent: async () => 'self' } as any)

  await assert.rejects(
    () => handler.confirmReviewed({
      type: 'confirm_reviewed_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, attemptRef: attempt.attemptRef,
      context: { ...context, idempotencyKey: 'reviewed-missing-grader' },
    }),
    { message: '试卷题目判分服务暂不可用' },
  )
  assert.equal(claimCalls, 0)
})

test('reviewed selection fixes three server-owned questions and safe confirmation replays one fact', async () => {
  const evidence = new InMemoryLearningEvidence()
  const questions = [1, 2, 3].map(id => ({
    questionRef: `question:${id}`, chapterRef: 'chapter:41', primaryKnowledgePointRef: 'knowledge-point:3',
    sourceLabel: '已审核校本题库', origin: 'manual', analysis: '解析', type: 'choice' as const, difficulty: 1 as const,
    stem: `题目 ${id}`, options: [{ label: 'A', content: '对' }, { label: 'B', content: '错' }], correctAnswer: 'A', reviewStatus: 'approved' as 'pending_review' | 'approved' | 'rejected' | 'retired', reviewVersion: 1,
  }))
  const supply = new InMemoryQuestionSupply(questions)
  const selectionSnapshotAnswers = new Map(questions.map(question => [question.questionRef, question.correctAnswer]))
  const learningUnit = new InMemoryLearningUnit({ content: 'unused' }, {
    evidence,
    paperAssessmentOcr: new InMemoryPaperAssessmentOcr({ status: 'completed', candidates: [1, 2, 3].map(id => ({ candidateRef: `ocr-candidate:${id}`, text: `题目 ${id}` })) }),
    paperQuestionSuggestions: supply,
    paperQuestionSelection: supply,
    paperSelectionGrader: { grade: async ({ responses }) => responses.map(response => ({
      questionRef: response.questionRef,
      correct: response.answer === selectionSnapshotAnswers.get(response.questionRef),
      correctAnswer: selectionSnapshotAnswers.get(response.questionRef)!,
    })) },
  })
  const prepared = await learningUnit.execute({
    type: 'prepare_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', context: { ...context, idempotencyKey: 'reviewed-upload' },
    unitRef: 'lesson:41', upload: upload, source: 'student_self_upload',
  })
  const projection = await learningUnit.read({ view: 'paper_assessment', actor: { actorId: 'student:8', role: 'student' }, attemptRef: prepared.attemptRef, context: { requestId: 'reviewed-read', correlationId: 'paper-cycle-1', occurredAt: context.occurredAt } })
  const command = {
    type: 'select_reviewed_paper_assessment' as const, actor: { actorId: 'student:8', role: 'student' as const }, context: { ...context, idempotencyKey: 'reviewed-selection' }, attemptRef: prepared.attemptRef,
    choices: projection.candidates.map(candidate => ({ candidateRef: candidate.candidateRef, suggestionRef: candidate.suggestions[0].suggestionRef, answer: 'A' })),
  }
  const [firstSelection, replayedSelection] = await Promise.all([learningUnit.execute(command), learningUnit.execute(command)])
  assert.deepEqual(replayedSelection, firstSelection)
  assert.match(firstSelection.selectionRef, /^question-selection:/)
  const review = {
    type: 'review_paper_assessment_candidate' as const, actor: command.actor, context: { ...context, idempotencyKey: 'candidate-review' },
    attemptRef: prepared.attemptRef, candidateRef: 'ocr-candidate:1', expectedCandidateVersion: 1,
    text: '  题目　1 ', options: [{ label: 'A', content: ' 对 ' }, { label: 'B', content: '错' }], answer: ' A ',
  }
  const reviewed = await learningUnit.execute(review)
  assert.deepEqual(reviewed, { attemptRef: prepared.attemptRef, candidateRef: 'ocr-candidate:1', candidateVersion: 2, selectionInvalidated: true })
  assert.deepEqual(await learningUnit.execute(review), reviewed)
  await assert.rejects(() => learningUnit.execute({ ...review, text: '不同题面' }), { message: '试卷候选核对幂等键与已有提交冲突' })
  await assert.rejects(() => learningUnit.execute({ ...review, actor: { actorId: 'student:9', role: 'student' }, context: { ...review.context, idempotencyKey: 'other-candidate-review' } }), { message: '学生只能操作自己的试卷' })
  await assert.rejects(() => learningUnit.execute({ ...review, context: { ...review.context, idempotencyKey: 'stale-candidate-review' } }), { message: '试卷候选版本已变化，请重新读取' })
  await assert.rejects(() => learningUnit.execute({ type: 'confirm_reviewed_paper_assessment', actor: command.actor, context: { ...context, idempotencyKey: 'confirm-invalidated' }, attemptRef: prepared.attemptRef }), { message: '请先完成三题选择' })
  assert.deepEqual(await evidence.query({ learnerRef: 'student:8', sourceRef: prepared.attemptRef }), { records: [] })
  const editedProjection = await learningUnit.read({ view: 'paper_assessment', actor: command.actor, attemptRef: prepared.attemptRef, context: { requestId: 'reviewed-read-2', correlationId: 'paper-cycle-1', occurredAt: context.occurredAt } })
  assert.equal(editedProjection.candidateVersion, 2)
  assert.deepEqual(editedProjection.candidates[0].options, [{ label: 'A', content: '对' }, { label: 'B', content: '错' }])
  assert.equal(editedProjection.candidates[0].answer, 'A')
  const reselected = await learningUnit.execute({ ...command, context: { ...command.context, idempotencyKey: 'reviewed-selection-after-edit' }, choices: editedProjection.candidates.map(candidate => ({ candidateRef: candidate.candidateRef, suggestionRef: candidate.suggestions[0].suggestionRef, answer: candidate.answer || 'A' })) })
  assert.equal(reselected.selectedCount, 3)
  const legacy = {
    type: 'confirm_paper_assessment' as const, actor: command.actor, context: { ...context, idempotencyKey: 'legacy-after-selection' }, attemptRef: prepared.attemptRef,
    responses: [{ questionRef: 'question:1', answer: 'A' }, { questionRef: 'question:2', answer: 'A' }, { questionRef: 'question:3', answer: 'A' }],
  }
  await assert.rejects(() => learningUnit.execute(legacy), { message: '已选择安全三题的试卷只能使用安全确认入口' })
  await assert.rejects(
    () => learningUnit.execute({ ...command, actor: { actorId: 'student:9', role: 'student' }, context: { ...command.context, idempotencyKey: 'other-student' } }),
    { message: '学生只能操作自己的试卷' },
  )
  await assert.rejects(
    () => learningUnit.execute({ ...command, context: { ...command.context, idempotencyKey: 'tampered-selection' }, choices: [{ ...command.choices[0], suggestionRef: 'paper-question-suggestion:0000000000000000000000000000000000000000' }, ...command.choices.slice(1)] }),
    { message: '试卷题目选择已变化' },
  )
  const confirm = { type: 'confirm_reviewed_paper_assessment' as const, actor: command.actor, context: { ...context, idempotencyKey: 'reviewed-confirm' }, attemptRef: prepared.attemptRef }
  const concurrent = await Promise.allSettled([learningUnit.execute(confirm), learningUnit.execute(legacy)])
  assert.equal(concurrent[0].status, 'fulfilled')
  assert.equal(concurrent[1].status, 'rejected')
  const first = (concurrent[0] as PromiseFulfilledResult<any>).value
  const replay = await learningUnit.execute(confirm)
  assert.deepEqual(replay, first)
  assert.equal(first.assessment.correct, 3)
  assert.deepEqual(first.assessment.items.map(item => item.questionRef), ['question:1', 'question:2', 'question:3'])
  assert.equal((await evidence.query({ learnerRef: 'student:8', sourceRef: prepared.attemptRef })).records.length, 1)
  await assert.rejects(() => learningUnit.execute({ ...review, context: { ...review.context, idempotencyKey: 'after-confirm-review' }, expectedCandidateVersion: 2 }), { message: '试卷当前不能核对候选' })
})

test('reviewed confirmation claim is mutually exclusive with candidate edits', async () => {
  const start = async (store: InMemoryPaperAssessmentAttemptStore, key: string) => {
    const attempt = (await store.begin({
      operatorRef: 'student:8', learnerRef: 'student:8', unitRef: 'lesson:41', source: 'student_self_upload', authorizationScope: 'self',
      upload: { ...upload, storageKey: `${key}.png`, contentHash: key.padEnd(64, 'a').slice(0, 64) }, idempotencyKey: key, payloadHash: 'b'.repeat(64),
    })).attempt
    await store.completeOcr({ attemptRef: attempt.attemptRef, candidates: [{ candidateRef: 'ocr-candidate:1', text: '题目 1' }] })
    const selection = { selectionRef: `question-selection:${'c'.repeat(40)}`, responses: [{ candidateRef: 'ocr-candidate:1', questionRef: 'question:1', answer: 'A' }, { candidateRef: 'ocr-candidate:2', questionRef: 'question:2', answer: 'A' }, { candidateRef: 'ocr-candidate:3', questionRef: 'question:3', answer: 'A' }], knowledgePointRefs: ['knowledge-point:3'], candidateVersion: 1 }
    const prepared = await store.recordReviewedSelection({ attemptRef: attempt.attemptRef, ...selection })
    return { attemptRef: attempt.attemptRef, selection: prepared.reviewedSelection! }
  }
  const editWins = new InMemoryPaperAssessmentAttemptStore()
  const first = await start(editWins, 'interleave-edit')
  await editWins.reviewCandidate({ attemptRef: first.attemptRef, candidateRef: 'ocr-candidate:1', expectedCandidateVersion: 1, text: '修订题面', answer: 'A', idempotencyKey: 'edit-wins', payloadHash: 'd'.repeat(64) })
  await assert.rejects(
    () => editWins.claimReviewedConfirmation({ attemptRef: first.attemptRef, expectedCandidateVersion: 1, expectedReviewedSelection: first.selection, idempotencyKey: 'confirm-late', payloadHash: 'e'.repeat(64), confirmedByRef: 'student:8', context, claimedAt: context.occurredAt }),
    { message: '试卷三题选择已失效，请重新选择' },
  )
  assert.equal((await editWins.find(first.attemptRef))!.confirmation, undefined)

  const confirmWins = new InMemoryPaperAssessmentAttemptStore()
  const second = await start(confirmWins, 'interleave-confirm')
  await confirmWins.claimReviewedConfirmation({ attemptRef: second.attemptRef, expectedCandidateVersion: 1, expectedReviewedSelection: second.selection, idempotencyKey: 'confirm-wins', payloadHash: 'f'.repeat(64), confirmedByRef: 'student:8', context, claimedAt: context.occurredAt })
  await assert.rejects(
    () => confirmWins.reviewCandidate({ attemptRef: second.attemptRef, candidateRef: 'ocr-candidate:1', expectedCandidateVersion: 1, text: '不应写入', answer: 'A', idempotencyKey: 'edit-late', payloadHash: '1'.repeat(64) }),
    { message: '试卷当前不能核对候选' },
  )
})
