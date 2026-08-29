import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearningUnit } from '../src/learning-core/adapters/in-memory/in-memory-learning-unit'
import { InMemoryPaperAssessmentOcr } from '../src/learning-core/adapters/in-memory/in-memory-paper-assessment-ocr'
import { InMemoryLearningEvidence } from '../src/learning-core/evidence/adapters/in-memory-learning-evidence'
import type { PaperAssessmentAttemptStore, PaperAssessmentOcrPort } from '../src/learning-core/implementation/ports'
import { InMemoryPaperAssessmentAttemptStore } from '../src/learning-core/adapters/in-memory/in-memory-paper-assessment-attempt-store'
import { InMemoryQuestionSupply } from '../src/learning-core/content/adapters/in-memory-question-supply'

const context = {
  requestId: 'paper-request-1', idempotencyKey: 'paper-upload-1', correlationId: 'paper-cycle-1', occurredAt: '2026-08-26T08:00:00.000Z',
}
const upload = { storageKey: 'paper-101.png', fileName: '数学试卷.png', mimeType: 'image/png', contentHash: 'a'.repeat(64) }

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
    view: 'paper_assessment', attemptRef: 'paper-assessment:1', unitRef: 'lesson:41', state: 'review_required',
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
    { message: '无权读取该试卷识别结果' },
  )
})

test('teacher needs a class authorization, and an OCR failure has one stable preparation result', async () => {
  const cleaned: string[] = []
  const learningUnit = new InMemoryLearningUnit({ content: 'unused' }, {
    paperAssessmentOcr: new InMemoryPaperAssessmentOcr({ status: 'failed' }),
    paperAssessmentAccess: { authorize: async () => undefined, authorizeStudent: async () => 'self' },
    paperAssessmentUploads: {
      verify: async () => true,
      cleanup: async request => { cleaned.push(request.storageKey) },
    },
  })
  await assert.rejects(
    () => learningUnit.execute({
      type: 'prepare_paper_assessment', actor: { actorId: 'teacher:7', role: 'teacher' }, learnerRef: 'student:8', context,
      unitRef: 'lesson:41', upload, source: 'teacher_collected_upload',
    }),
    { message: '无权代学生上传或确认试卷' },
  )
  assert.deepEqual(cleaned, [upload.storageKey])
})

test('a teacher-confirmed paper delegates to the normal micro-assessment evidence and replays once', async () => {
  const evidence = new InMemoryLearningEvidence()
  const learningUnit = new InMemoryLearningUnit({ content: 'unused' }, {
    paperAssessmentOcr: new InMemoryPaperAssessmentOcr({ status: 'completed', candidates: [] }),
    paperAssessmentAccess: { authorize: async () => 'teacher_class', authorizeStudent: async () => 'self' },
    evidence,
    microAssessmentGrader: {
      grade: async request => ({
        items: request.responses.map(response => ({ ...response, correct: response.answer === 'A', correctAnswer: 'A' })),
        knowledgePointRefs: ['knowledge-point:3'],
      }),
    },
  })
  const prepared = await learningUnit.execute({
    type: 'prepare_paper_assessment', actor: { actorId: 'teacher:7', role: 'teacher' }, learnerRef: 'student:8', context,
    unitRef: 'lesson:41', upload: { ...upload, storageKey: 'paper-102.png' }, source: 'teacher_collected_upload',
  })
  const confirmation = { ...context, requestId: 'paper-confirm-1', idempotencyKey: 'paper-confirm-1' }
  const command = {
    type: 'confirm_paper_assessment' as const, actor: { actorId: 'teacher:7', role: 'teacher' as const }, context: confirmation,
    attemptRef: prepared.attemptRef,
    responses: [{ questionRef: 'question:1', answer: 'A' }, { questionRef: 'question:2', answer: 'B' }, { questionRef: 'question:3', answer: 'A' }],
  }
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

test('concurrent confirmation preserves one paper evidence fact', async () => {
  const evidence = new InMemoryLearningEvidence()
  const attempts = new InMemoryPaperAssessmentAttemptStore()
  const learningUnit = new InMemoryLearningUnit({ content: 'unused' }, {
    paperAssessmentAttempts: attempts,
    paperAssessmentOcr: new InMemoryPaperAssessmentOcr({ status: 'completed', candidates: [] }), evidence,
    microAssessmentGrader: { grade: async request => ({ items: request.responses.map(response => ({ ...response, correct: true })) }) },
  })
  const prepared = await learningUnit.execute({ type: 'prepare_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', context: { ...context, idempotencyKey: 'upload-concurrent' }, unitRef: 'lesson:41', upload: { ...upload, storageKey: 'concurrent.png', contentHash: 'b'.repeat(64) }, source: 'student_self_upload' })
  const command = { type: 'confirm_paper_assessment' as const, actor: { actorId: 'student:8', role: 'student' as const }, context: { ...context, idempotencyKey: 'confirm-concurrent' }, attemptRef: prepared.attemptRef, responses: [{ questionRef: 'question:1', answer: 'A' }, { questionRef: 'question:2', answer: 'A' }, { questionRef: 'question:3', answer: 'A' }] }
  await Promise.all([learningUnit.execute(command), learningUnit.execute(command)])
  assert.equal((await evidence.query({ learnerRef: 'student:8', sourceRef: prepared.attemptRef })).records.length, 1)
})

test('a finalize failure resumes the claimed confirmation without a second evidence fact', async () => {
  const evidence = new InMemoryLearningEvidence()
  const base = new InMemoryPaperAssessmentAttemptStore()
  let failFinalize = true
  const attempts: PaperAssessmentAttemptStore = {
    begin: request => base.begin(request), completeOcr: request => base.completeOcr(request), failOcr: request => base.failOcr(request), find: ref => base.find(ref), recordReviewedSelection: request => base.recordReviewedSelection(request), claimConfirmation: request => base.claimConfirmation(request),
    finalizeConfirmation: async request => { if (failFinalize) { failFinalize = false; throw new Error('transient_finalize_failure') }; return base.finalizeConfirmation(request) },
  }
  const learningUnit = new InMemoryLearningUnit({ content: 'unused' }, { paperAssessmentAttempts: attempts, paperAssessmentOcr: new InMemoryPaperAssessmentOcr({ status: 'completed', candidates: [] }), evidence, microAssessmentGrader: { grade: async request => ({ items: request.responses.map(response => ({ ...response, correct: true })) }) } })
  const prepared = await learningUnit.execute({ type: 'prepare_paper_assessment', actor: { actorId: 'student:8', role: 'student' }, learnerRef: 'student:8', context: { ...context, idempotencyKey: 'upload-finalize' }, unitRef: 'lesson:41', upload: { ...upload, storageKey: 'finalize.png', contentHash: 'c'.repeat(64) }, source: 'student_self_upload' })
  const command = { type: 'confirm_paper_assessment' as const, actor: { actorId: 'student:8', role: 'student' as const }, context: { ...context, idempotencyKey: 'confirm-finalize' }, attemptRef: prepared.attemptRef, responses: [{ questionRef: 'question:1', answer: 'A' }, { questionRef: 'question:2', answer: 'A' }, { questionRef: 'question:3', answer: 'A' }] }
  await assert.rejects(() => learningUnit.execute(command))
  await learningUnit.execute(command)
  assert.equal((await evidence.query({ learnerRef: 'student:8', sourceRef: prepared.attemptRef })).records.length, 1)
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
    unitRef: 'lesson:41', upload: { ...upload, storageKey: 'reviewed.png', contentHash: 'd'.repeat(64) }, source: 'student_self_upload',
  })
  const projection = await learningUnit.read({ view: 'paper_assessment', actor: { actorId: 'student:8', role: 'student' }, attemptRef: prepared.attemptRef, context: { requestId: 'reviewed-read', correlationId: 'paper-cycle-1', occurredAt: context.occurredAt } })
  const command = {
    type: 'select_reviewed_paper_assessment' as const, actor: { actorId: 'student:8', role: 'student' as const }, context: { ...context, idempotencyKey: 'reviewed-selection' }, attemptRef: prepared.attemptRef,
    choices: projection.candidates.map(candidate => ({ candidateRef: candidate.candidateRef, suggestionRef: candidate.suggestions[0].suggestionRef, answer: 'A' })),
  }
  const [firstSelection, replayedSelection] = await Promise.all([learningUnit.execute(command), learningUnit.execute(command)])
  assert.deepEqual(replayedSelection, firstSelection)
  assert.match(firstSelection.selectionRef, /^question-selection:/)
  questions[0].reviewStatus = 'retired'
  questions[0].correctAnswer = 'B'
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
})
