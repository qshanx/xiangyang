import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import Ajv from 'ajv'
import { validPhotoChoiceAnswer } from '../src/student/photo-study/photo-choice-options'
import { PHOTO_PAGE_AGENT_TOOLS, PHOTO_TEACHING_PAGE_TOOLS } from '../src/student/photo-study/photo-agent-tools'
import { PhotoPageQuestionStream, readClosedPhotoPageQuestion, renderPhotoPageQuestion } from '../src/student/photo-study/photo-page-preview'
import {
  PHOTO_PROGRESS_CARD_SCHEMA, decodePhotoProgressCard, PHOTO_ASSESSMENT_SCHEMA, PHOTO_REVIEW_CARD_SCHEMA, PHOTO_TRANSCRIBE_COMMAND_SCHEMA, PHOTO_TRANSCRIBE_STREAM_COMMAND_SCHEMA, PHOTO_REVIEW_COMMAND_SCHEMA,
  PHOTO_SOURCE_SCHEMA, PHOTO_REVIEW_SCHEMA, PHOTO_PAGE_AGENT_SCHEMA, PHOTO_AGENT_VIEW_SCHEMA,
  PHOTO_SAVE_COMMAND_SCHEMA, PHOTO_COMPLETE_SELECTION_SCHEMA, PHOTO_SAVED_RESULT_SCHEMA, PHOTO_SAVED_LIST_SCHEMA,
  decodePhotoSaveCommand, decodePhotoCompleteSelection, decodePhotoSavedResult, decodePhotoSavedList,
  decodePhotoTranscribeCommand, decodePhotoTranscribeStreamCommand, decodePhotoAssessment, decodePhotoReviewCard, decodePhotoReviewCommand,
  type PhotoTranscribeCommand, type PhotoReviewCommand, type WholePageSource, type WholePageReview, type PhotoPageAgentView,
} from '../src/student/photo-study/photo-agent-contract'

const ajv = new Ajv({ strict: false })
const transcribe: PhotoTranscribeCommand = { expectedBatchRevision: 2, requestId: 'photo-request-1' }
const review: PhotoReviewCommand = {
  ...transcribe, expectedRevision: 1, decision: 'collect',
  card: { title: '计算 1 + 1', type: 'short_answer', subject: '数学', options: [], userAnswer: '3' },
  assessment: { verdict: 'wrong', correctAnswer: '2', analysis: '1 加 1 等于 2。' },
}
const source: WholePageSource = { kind: 'whole_page', pageId: '11111111-1111-4111-8111-111111111111', questionKey: 'q_1', questionNo: '1（1）' }
const assessment: WholePageReview = { model: review.assessment, current: review.assessment, decision: 'pending' }
const agent: PhotoPageAgentView = { status: 'ready', requestId: transcribe.requestId, deadlineAt: '2026-10-26T00:00:00.000Z', message: null }
const wire = (value: unknown) => JSON.parse(JSON.stringify(value))

test('compact multiple-choice references match individual labels without weakening cardinality or identity', () => {
  const card = { type: 'multiple_choice', options: ['A', 'B', 'C', 'D'].map(label => ({ label })) }
  for (const answer of ['ACD', 'acd', 'A,C,D', 'A C D', 'A、C、D']) assert.equal(validPhotoChoiceAnswer(card, answer), true, answer)
  for (const answer of ['AAC', 'A,A', 'ACE', '', null]) assert.equal(validPhotoChoiceAnswer(card, answer), false, String(answer))
  assert.equal(validPhotoChoiceAnswer({ ...card, type: 'single_choice' }, 'ACD'), false)
  assert.equal(validPhotoChoiceAnswer({ ...card, options: [{ label: 'AB' }, { label: 'CD' }] }, 'AB,CD'), true)
  assert.equal(validPhotoChoiceAnswer({ ...card, options: [{ label: 'AB' }, { label: 'CD' }] }, 'ABCD'), false)
})

test('saved-question wire commands, receipts and lists share exact schemas and decoders', () => {
  const id = source.pageId
  const command = { ...transcribe, expectedRevision: 1 }
  const complete = { expectedRevision: 1, requestId: transcribe.requestId }
  const result = { candidateId: id, savedQuestionId: id }
  const list = [{ id, notebookId: null, createdAt: agent.deadlineAt, batchId: id, batchRevision: 1, revision: 1, sessionId: null, card: review.card, assessment: review.assessment }]
  for (const [schema, decoder, value] of [[PHOTO_SAVE_COMMAND_SCHEMA, decodePhotoSaveCommand, command], [PHOTO_COMPLETE_SELECTION_SCHEMA, decodePhotoCompleteSelection, complete], [PHOTO_SAVED_RESULT_SCHEMA, decodePhotoSavedResult, result], [PHOTO_SAVED_LIST_SCHEMA, decodePhotoSavedList, list]] as const) {
    const validate = ajv.compile(schema)
    assert.equal(validate(wire(value)), true)
    assert.deepEqual(decoder(wire(value)), value)
    const invalid = Array.isArray(value) ? [{ ...value[0], privateBinding: {} }] : { ...value, privateBinding: {} }
    assert.equal(validate(invalid), false)
    assert.equal(decoder(invalid), null)
  }
})

test('finishing the remaining selection is an explicit optional boolean on the shared wire contract', () => {
  const validate = ajv.compile(PHOTO_COMPLETE_SELECTION_SCHEMA)
  const base = { expectedRevision: 2, requestId: 'finish-remaining-1' }
  for (const command of [base, { ...base, discardRemaining: false }, { ...base, discardRemaining: true }]) {
    assert.equal(validate(wire(command)), true, JSON.stringify(validate.errors))
    assert.deepEqual(decodePhotoCompleteSelection(wire(command)), command)
  }
  for (const command of [{ ...base, discardRemaining: null }, { ...base, discardRemaining: 'true' }, { ...base, discardRemaining: 1 }, { ...base, discardRemaining: true, extra: true }, { requestId: base.requestId, discardRemaining: true }]) {
    assert.equal(validate(wire(command)), false)
    assert.equal(decodePhotoCompleteSelection(wire(command)), null)
  }
})

test('page tools distinguish incomplete student answers from missing question conditions', () => {
  const tool = PHOTO_PAGE_AGENT_TOOLS.find(item => item.name === 'propose_page_questions')!
  const validate = ajv.compile(tool.parameters)
  const question = { questionKey: 'q1', questionNo: '1', card: review.card, assessment: { ...review.assessment, verdict: 'pending' }, answerStatus: 'partial', complete: true, missing: [] }
  const valid = { questions: [question] }
  assert.equal(validate(valid), true)
  assert.deepEqual(tool.decode(valid), valid)
  const contradictory = { questions: [{ ...question, missing: ['学生未写完答案'] }] }
  assert.equal(validate(contradictory), false)
  assert.equal(tool.decode(contradictory), null)
  const incomplete = { questions: [{ ...question, complete: false, missing: ['题目右侧条件被遮挡'] }] }
  assert.equal(validate(incomplete), true)
  assert.deepEqual(tool.decode(incomplete), incomplete)
})

test('whole-page calculation questions receive correction feedback when grouped into one card', () => {
  const tool = PHOTO_PAGE_AGENT_TOOLS.find(item => item.name === 'propose_page_questions')!
  const question = { questionKey: 'q1', questionNo: '1', card: { ...review.card, title: '计算（每小题10分）\n(1) (-48)÷8-(-5)×(-6)\n(2) (-3)×1/3÷(-1/3)×3-3' }, assessment: review.assessment, answerStatus: 'readable', complete: true, missing: [] }
  const grouped = { questions: [question] }
  assert.ok(tool.decode(grouped))
  assert.equal((tool.validate!(grouped) as any).error, 'combined_questions')
  const separate = { questions: Array.from({ length: 10 }, (_, i) => ({ ...question, questionKey: `q${i + 1}`, questionNo: `${i + 1}`, card: { ...question.card, title: `(${i + 1}) ${i + 1}+2` } })) }
  assert.ok(tool.decode(separate))
  assert.equal(tool.validate!(separate), null)
  const shared = { questions: [{ ...question, card: { ...question.card, title: '已知 x=3，解答下列问题：\n(1) 计算 x+1\n(2) 求 2x' } }] }
  assert.equal(tool.validate!(shared), null)
  const dependent = { questions: [{ ...question, card: { ...question.card, title: '已知 a=2，b=3（每小题5分）\n(1) 计算 a+b\n(2) 用(1)的结果计算 (a+b)×2' } }] }
  assert.equal(tool.validate!(dependent), null, '共享条件和前问依赖不得强制拆分')
  const sharedNumbers = { questions: [{ ...question, card: { ...question.card, title: '已知总数为10（每小题5分）\n(1) 10÷2\n(2) 10-2' } }] }
  assert.equal(tool.validate!(sharedNumbers), null, '共享条件不能仅因小题是算式就被丢弃')
  const ambiguousReference = { questions: [{ ...question, card: { ...question.card, title: '计算（每小题5分）\n(1) 2+3\n(2) (1)×2' } }] }
  assert.equal(tool.validate!(ambiguousReference), null, '含可能的前问引用时不强制拆分')
})

test('a word-form passage is held back when the tool returns only one of its numbered blanks', () => {
  const passage = 'Last summer I 1 (visit) my grandparents. We 2 (walk) to the lake. ' +
    'My cousin 3 (bring) a kite. We 4 (be) happy. Mum 5 (take) photos. We 6 (have) lunch. ' +
    'It 7 (start) to rain. We 8 (run) home. Dad 9 (make) tea. I 10 (enjoy) the day.'
  const assessment = { verdict: 'pending', correctAnswer: '', analysis: '' }
  const item = { questionKey: 'cloze', questionNo: 'III', card: { ...review.card, title: passage, type: 'fill_blank', subject: '英语', userAnswer: '' }, assessment, answerStatus: 'blank', complete: true, missing: [] }
  const split = { ...item, questionNo: '3', card: { ...item.card, title: passage + '\n\n3. ______' } }
  const splitMidStream = '{"questions":[' + JSON.stringify(split)
  const [closed] = new PhotoPageQuestionStream().read(splitMidStream)
  assert.ok(closed?.question)
  assert.equal(readClosedPhotoPageQuestion(closed.question), null)
  assert.equal(renderPhotoPageQuestion(closed.question, closed.index), '')

  for (const [tool] of [PHOTO_PAGE_AGENT_TOOLS, PHOTO_TEACHING_PAGE_TOOLS]) {
    const badOutput = tool.decode({ questions: [split] })
    assert.ok(badOutput)
    assert.equal((tool.validate!(badOutput) as { error: string }).error, 'split_cloze_passage')
    const answerSheet = Array.from({ length: 10 }, (_, index) => (index + 1) + '. ______').join('\n')
    const withAnswerSheet = { ...item, card: { ...item.card, title: passage + '\n\n' + answerSheet } }
    const sharedReading = { ...item, questionNo: '3', card: { ...item.card, title: passage + '\n\n3. Where did the family go? ______' } }
    const independent = { ...item, questionNo: '8', card: { ...item.card, title: '8. We usually ______ (walk) after dinner.' } }
    for (const question of [item, withAnswerSheet, sharedReading, independent]) {
      const value = { questions: [question] }
      const decoded = tool.decode(value)
      assert.ok(decoded)
      assert.equal(tool.validate!(decoded), null)
      assert.deepEqual(new PhotoPageQuestionStream().read(JSON.stringify(value)).map(({ question }) => readClosedPhotoPageQuestion(question)), [question])
    }
  }
})

test('photo wire schemas compile and accept all serialized public commands and view fields', () => {
  for (const [schema, value] of [
    [PHOTO_TRANSCRIBE_COMMAND_SCHEMA, transcribe], [PHOTO_REVIEW_COMMAND_SCHEMA, review],
    [PHOTO_ASSESSMENT_SCHEMA, review.assessment], [PHOTO_REVIEW_CARD_SCHEMA, review.card],
    [PHOTO_SOURCE_SCHEMA, source], [PHOTO_REVIEW_SCHEMA, assessment], [PHOTO_PAGE_AGENT_SCHEMA, agent],
    [PHOTO_AGENT_VIEW_SCHEMA, { id: 'batch-id', pages: [{ id: source.pageId, agent }], candidates: [{ id: 'candidate-id', source, review: assessment }] }],
    [PHOTO_AGENT_VIEW_SCHEMA, { pages: [{ agent: null }], candidates: [{ source: null, review: null }] }],
  ] as const) {
    const validate = ajv.compile(schema)
    assert.equal(validate(wire(value)), true, JSON.stringify(validate.errors))
  }
  assert.deepEqual(decodePhotoTranscribeCommand(wire(transcribe)), transcribe)
  assert.deepEqual(decodePhotoReviewCommand(wire(review)), review)
})

test('photo commands reject unexpected, incomplete, malformed and unbounded input at schema and decoder boundaries', () => {
  const transcribeCheck = ajv.compile(PHOTO_TRANSCRIBE_COMMAND_SCHEMA)
  for (const value of [null, [], {}, { ...transcribe, expectedBatchRevision: 0 }, { ...transcribe, expectedBatchRevision: 1.5 },
    { ...transcribe, expectedBatchRevision: '2' }, { ...transcribe, requestId: '' }, { ...transcribe, requestId: 'bad id' },
    { ...transcribe, requestId: 'x'.repeat(81) }, { ...transcribe, agentCapability: {} }]) {
    assert.equal(transcribeCheck(value), false)
    assert.equal(decodePhotoTranscribeCommand(value), null)
  }
  const reviewCheck = ajv.compile(PHOTO_REVIEW_COMMAND_SCHEMA)
  for (const value of [
    { ...review, expectedRevision: -1 }, { ...review, decision: ['excluded'] },
    { ...review, assessment: { ...review.assessment, verdict: ['wrong'] } },
    { ...review, card: { ...review.card, html: '<script/>' } },
    { ...review, card: { ...review.card, title: 'x'.repeat(16001) } },
    { ...review, card: { ...review.card, type: 'calculation' } },
    { ...review, card: { ...review.card, userAnswer: 'x'.repeat(8001) } },
    { ...review, card: { ...review.card, options: Array.from({ length: 9 }, () => ({ label: 'A', content: '一' })) } },
    { ...review, card: { ...review.card, options: [{ label: '', content: '一' }] } },
    { ...review, card: { ...review.card, options: [{ label: 'A', content: '一', selected: true }] } },
    { ...review, assessment: { ...review.assessment, analysis: 'x'.repeat(8001) } },
    { ...review, assessment: { ...review.assessment, verified: true } },
    { ...review, source: { kind: 'whole_page' } },
  ]) {
    assert.equal(reviewCheck(value), false)
    assert.equal(decodePhotoReviewCommand(value), null)
  }
  assert.equal(decodePhotoAssessment({ ...review.assessment, verdict: { toString: () => 'wrong' } }), null)
  assert.equal(decodePhotoReviewCard({ ...review.card, title: '   ' }), null)
})

test('stream command has an additive exact contract while the legacy command remains unchanged', () => {
  const command = { ...transcribe, stage: 'photo_transcribe', traceId: 'd5286f7b-caa1-4b9e-9f50-550ceec3a113' }
  const validate = ajv.compile(PHOTO_TRANSCRIBE_STREAM_COMMAND_SCHEMA)
  assert.equal(validate(command), true)
  assert.deepEqual(decodePhotoTranscribeStreamCommand(command), command)
  assert.equal(validate({ ...command, endAcquisition: true }), true)
  assert.deepEqual(decodePhotoTranscribeStreamCommand({ ...command, endAcquisition: true }), { ...command, endAcquisition: true })
  assert.equal(decodePhotoTranscribeCommand(command), null)
  for (const value of [{ ...command, traceId: 'bad' }, { ...command, stage: 'guide' }, { ...command, extra: true }, { ...command, endAcquisition: 'true' }, transcribe]) {
    assert.equal(validate(value), false)
    assert.equal(decodePhotoTranscribeStreamCommand(value), null)
  }
})

test('photo review decoder enforces human collection evidence beyond the structural schema', () => {
  for (const value of [
    { ...review, assessment: { ...review.assessment, verdict: 'pending' } },
    { ...review, assessment: { ...review.assessment, correctAnswer: ' ' } },
    { ...review, assessment: { ...review.assessment, analysis: ' ' } },
    { ...review, card: { ...review.card, userAnswer: ' ' } },
    { ...review, decision: 'correct' },
  ]) assert.equal(decodePhotoReviewCommand(value), null)
  const correct = { ...review, decision: 'correct', assessment: { ...review.assessment, verdict: 'correct' } }
  assert.deepEqual(decodePhotoReviewCommand(correct), correct)
  const excluded = { ...review, decision: 'excluded', card: { ...review.card, userAnswer: '' }, assessment: { verdict: 'pending', correctAnswer: '', analysis: '' } }
  assert.deepEqual(decodePhotoReviewCommand(excluded), excluded)
  const pending = { ...review, decision: 'pending', assessment: { verdict: 'pending', correctAnswer: '', analysis: '' } }
  assert.deepEqual(decodePhotoReviewCommand(pending), pending)
})

test('photo public projections reject private run state and unsupported statuses or source identities', () => {
  const sourceCheck = ajv.compile(PHOTO_SOURCE_SCHEMA), reviewCheck = ajv.compile(PHOTO_REVIEW_SCHEMA), agentCheck = ajv.compile(PHOTO_PAGE_AGENT_SCHEMA)
  for (const value of [{ ...source, kind: 'crop' }, { ...source, questionKey: 'bad key' }, { ...source, pageId: 'wrong' }, { ...source, revision: 1 }]) assert.equal(sourceCheck(value), false)
  for (const value of [{ ...assessment, decision: 'accepted' }, { ...assessment, model: { ...review.assessment, verdict: 'maybe' } }, { ...assessment, proof: {} }]) assert.equal(reviewCheck(value), false)
  for (const value of [{ ...agent, status: 'complete' }, { ...agent, deadlineAt: '' }, { ...agent, binding: { proof: 'private' } }, { ...agent, messages: [] }]) assert.equal(agentCheck(value), false)
  const viewCheck = ajv.compile(PHOTO_AGENT_VIEW_SCHEMA)
  assert.equal(viewCheck({ pages: [{ agent: { ...agent, binding: {} } }], candidates: [] }), false)
  assert.equal(viewCheck({ pages: [], candidates: [{ source, review: { ...assessment, decision: 'accepted' } }] }), false)
  assert.equal(viewCheck({ pages: [] }), false)
})

test('diagnostic schema and decoder reject private keys and invalid durations', () => {
  const { PHOTO_SERVER_TIMING_SCHEMA, decodePhotoServerTiming } = require('../src/student/photo-study/photo-agent-contract')
  const check = new Ajv().compile(PHOTO_SERVER_TIMING_SCHEMA)
  for (const value of [{ elapsedMs: 200, phases: { model_request_at: 20, model_headers_at: 100 } }, { elapsedMs: 0, phases: {} }]) {
    assert.equal(check(value), true); assert.deepEqual(decodePhotoServerTiming(value), value)
  }
  for (const value of [{ elapsedMs: -1, phases: {} }, { elapsedMs: 1, phases: { userId: 1 } }, { elapsedMs: 1, phases: {}, title: 'private' }, { elapsedMs: 1, phases: { model_headers_at: 0.5 } }]) {
    assert.equal(check(value), false); assert.equal(decodePhotoServerTiming(value), null)
  }
})


test('progress card requires at least two choice options', () => {
  const validate = ajv.compile(PHOTO_PROGRESS_CARD_SCHEMA)
  const value = { pageId: source.pageId, requestId: transcribe.requestId, questionKey: 'q1', questionNo: '1', answerStatus: 'blank', assessment: null, card: { ...review.card, type: 'single_choice', options: [{ label: 'A', content: '1' }, { label: 'B', content: '2' }] } }
  assert.equal(validate(wire(value)), true)
  assert.deepEqual(decodePhotoProgressCard(wire(value)), value)
  const incomplete = { ...value, card: { ...value.card, options: value.card.options.slice(0, 1) } }
  assert.equal(validate(wire(incomplete)), false)
  assert.equal(decodePhotoProgressCard(wire(incomplete)), null)
})
