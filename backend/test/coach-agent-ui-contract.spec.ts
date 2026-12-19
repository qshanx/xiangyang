import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import Ajv from 'ajv'
import {
  coachUiInputSchema, coachAgentUiSchema, coachUiSubmissionSchema, coachAgentUiEventSchema, coachAgentRequestExtensionSchema,
  decodeCoachUiInput, decodeCoachAgentUi, decodeCoachUiSubmission,
  validateCoachUiSubmission, coachUiAnswerText, coachUiText,
  type CoachUiInput, type CoachUiPresentation, type CoachUiSubmission,
} from '../src/learning-core/public/v1/coach-agent-ui'

const input: CoachUiInput = { layout: 'stack', blocks: [
  { id: 'diagnostic', type: 'choice', purpose: 'diagnostic', prompt: '卡在哪一步？', allowNotes: true,
    options: ['读题', '列式', '计算', '检验', '其他'].map((label, index) => ({ id: `option${index}`, label })) },
  { id: 'process', type: 'flow', title: '解题过程', nodes: [{ id: 'read', label: '读题' }, { id: 'solve', label: '列式' }], edges: [{ from: 'read', to: 'solve' }] },
  { id: 'steps', type: 'steps', title: '继续学习', items: [{ title: '尝试', description: '写出已知条件' }, { title: '检查', description: '核对题目要求' }] },
  { id: 'math', type: 'math', title: '几何示意', format: 'geometry', source: 'A=point(0,0)\nB=point(2,0)\nAB=line(A,B)' },
] }
const presentation = (): CoachUiPresentation => ({ ...structuredClone(input), id: 'ui-1', version: 1, afterTextOffset: 3, status: 'active', submissions: [] })
const answer = (): Extract<CoachUiSubmission, { version: 1 }> => ({ presentationId: 'ui-1', blockId: 'diagnostic', version: 1, requestId: 'submit-1', optionId: 'option1', notes: '不知道怎样找等量关系' })

test('Agent UI wire definitions compile as standard JSON Schema and accept the serialized five-choice mixed answer', () => {
  const ajv = new Ajv({ strict: false })
  assert.equal(ajv.compile(coachUiInputSchema)(JSON.parse(JSON.stringify(input))), true)
  assert.equal(ajv.compile(coachUiSubmissionSchema)(answer()), true)
  const wire = JSON.parse(JSON.stringify({ version: 1, presentations: [presentation()] }))
  assert.equal(ajv.compile(coachAgentUiSchema)(wire), true)
  assert.deepEqual(decodeCoachAgentUi(wire), wire)
  const event = { agentUi: wire, agentUiUpdates: [{ messageId: 1, agentUi: wire }] }
  assert.equal(ajv.compile(coachAgentUiEventSchema)(JSON.parse(JSON.stringify(event))), true)
})

test('model tool renderers see a typed layout and both supported layouts stay readable', () => {
  // Some tool renderers omit a top-level enum when its scalar type is absent.
  assert.equal(coachUiInputSchema.properties.layout.type, 'string')
  const check = new Ajv({ strict: false }).compile(coachUiInputSchema)
  for (const layout of ['stack', 'grid', 'vertical', 1]) {
    const candidate = { ...input, layout }
    const supported = layout === 'stack' || layout === 'grid'
    assert.equal(check(candidate), supported)
    assert.equal(!!decodeCoachUiInput(candidate), supported)
  }
})

test('Agent UI rejects extra executable fields, excessive size, unknown components, and incomplete input', () => {
  const invalid = [
    { ...input, html: '<script>alert(1)</script>' },
    { ...input, toString: 'not a schema property' },
    { layout: 'stack', blocks: [{ id: 'x', type: 'html', source: '<iframe/>' }] },
    { ...input, blocks: Array.from({ length: 9 }, () => input.blocks[0]) },
    { layout: 'stack', blocks: [{ ...input.blocks[0], options: [] }] },
    { layout: 'stack', blocks: [{ ...input.blocks[0], prompt: 'x'.repeat(2001) }] },
    { blocks: input.blocks }, null,
  ]
  const check = new Ajv({ strict: false }).compile(coachUiInputSchema)
  for (const value of invalid) {
    assert.equal(check(value), false)
    assert.equal(decodeCoachUiInput(value), null)
  }
})

test('Agent UI rejects duplicate identities and dangling flow edges beyond structural schema', () => {
  for (const id of ['__proto__', 'constructor', 'prototype']) {
    assert.equal(decodeCoachUiInput({ ...input, blocks: [{ ...input.blocks[0], id }] }), null)
    assert.equal(decodeCoachUiSubmission({ ...answer(), blockId: id }), null)
  }
  assert.equal(decodeCoachUiInput({ ...input, blocks: [input.blocks[0], input.blocks[0]] }), null)
  assert.equal(decodeCoachUiInput({ layout: 'stack', blocks: [{ ...input.blocks[0], options: [{ id: 'same', label: 'A' }, { id: 'same', label: 'B' }] }] }), null)
  assert.equal(decodeCoachUiInput({ layout: 'stack', blocks: [{ ...input.blocks[1], edges: [{ from: 'read', to: 'missing' }] }] }), null)
})

test('answers bind to stored option identities and never accept client labels or a different card/version', () => {
  const card = presentation()
  assert.equal(validateCoachUiSubmission(card, answer()), true)
  assert.match(coachUiAnswerText(card, answer()), /我的回答：列式/)
  assert.equal(decodeCoachUiSubmission({ ...answer(), label: 'client invented' }), null)
  for (const value of [
    { ...answer(), presentationId: 'another' }, { ...answer(), optionId: 'invented' },
    { ...answer(), blockId: 'process' }, { ...answer(), values: { injected: 'answer' } },
  ]) assert.equal(validateCoachUiSubmission(card, value), false)
  assert.equal(decodeCoachUiSubmission({ ...answer(), version: 2 }), null)
})

test('a saved receipt renders after reload but cannot be submitted twice or applied to a superseded card', () => {
  const card = presentation()
  card.submissions.push({ ...answer(), savedAt: '2026-10-22T15:00:00Z' })
  assert.ok(decodeCoachAgentUi({ version: 1, presentations: [card] }))
  assert.equal(validateCoachUiSubmission(card, answer()), false)
  card.status = 'superseded'
  assert.ok(decodeCoachAgentUi({ version: 1, presentations: [card] }))
  card.submissions = []
  assert.equal(validateCoachUiSubmission(card, answer()), false)
})

test('fill answers require exactly the stored fields and do not accept prototype keys', () => {
  const card: CoachUiPresentation = { ...presentation(), blocks: [{ id: 'blanks', type: 'fill_blank', purpose: 'practice', prompt: '填空', fields: [{ id: 'first', label: '第一空' }, { id: 'second', label: '第二空' }] }] }
  const value: CoachUiSubmission = { presentationId: card.id, blockId: 'blanks', version: 1, requestId: 'fill-1', values: { first: '2', second: '4' } }
  assert.equal(validateCoachUiSubmission(card, value), true)
  assert.equal(validateCoachUiSubmission(card, { ...value, values: { first: '2' } }), false)
  assert.equal(validateCoachUiSubmission(card, { ...value, values: { first: '2', second: ' ' } }), false)
  assert.equal(validateCoachUiSubmission(card, { ...value, notes: 'not allowed' }), false)
  assert.equal(decodeCoachUiSubmission(JSON.parse('{"presentationId":"ui-1","blockId":"blanks","version":1,"requestId":"x","values":{"__proto__":"bad"}}')), null)
})

test('public UI decoding rejects receipts referring to another card or duplicate submitted blocks', () => {
  const card = presentation()
  card.submissions = [{ ...answer(), presentationId: 'other', savedAt: 'now' }]
  assert.equal(decodeCoachAgentUi({ version: 1, presentations: [card] }), null)
  card.submissions = [{ ...answer(), savedAt: 'now' }, { ...answer(), requestId: 'again', savedAt: 'later' }]
  assert.equal(decodeCoachAgentUi({ version: 1, presentations: [card] }), null)
})

test('legacy text projection contains human-readable content without private geometry source or tool JSON', () => {
  const text = coachUiText(input)
  assert.match(text, /卡在哪一步/)
  assert.match(text, /读题 → 列式/)
  assert.match(text, /1\. 尝试/)
  assert.doesNotMatch(text, /point\(0,0\)|tool_call|option0/)
})

function groupFixture() {
  const card: CoachUiPresentation = { ...presentation(), version: 2, blocks: [...structuredClone(input.blocks), {
    id: 'numbers', type: 'fill_blank', purpose: 'practice', prompt: '写出两个数', fields: [{ id: 'left', label: '第一个' }, { id: 'right', label: '第二个' }],
  }] }
  const submission: Extract<CoachUiSubmission, { version: 2 }> = { presentationId: card.id, version: 2, requestId: 'group-1', answers: [
    { blockId: 'diagnostic', optionId: 'option1', notes: '请先解释列式' },
    { blockId: 'numbers', values: { left: '2', right: '4' } },
  ] }
  return { card, submission }
}

test('v2 groups serialize one complete answer set while v1 requests keep single-block semantics', () => {
  const { card, submission } = groupFixture()
  const ajv = new Ajv({ strict: false })
  assert.equal(ajv.compile(coachUiSubmissionSchema)(submission), true)
  assert.deepEqual(decodeCoachUiSubmission(JSON.parse(JSON.stringify(submission))), submission)
  assert.equal(validateCoachUiSubmission(card, submission), true)
  const request = ajv.compile(coachAgentRequestExtensionSchema)
  assert.equal(request({ agentUiVersion: 2, agentSubmission: submission }), true)
  assert.equal(request({ agentUiVersion: 2, agentSubmission: answer() }), true)
  assert.equal(request({ agentUiVersion: 1, agentSubmission: submission }), false)
  assert.equal(request({ agentUiVersion: 1, agentSubmission: answer() }), true)
  const text = coachUiAnswerText(card, { ...submission, answers: [...submission.answers].reverse() })
  assert.match(text, /卡在哪一步？\n我的回答：列式\n补充：请先解释列式/)
  assert.match(text, /写出两个数\n我的回答：第一个：2；第二个：4/)
  assert.ok(text.indexOf('卡在哪一步') < text.indexOf('写出两个数'), 'display follows stored questions, not client array order')
  assert.equal(ajv.compile(coachUiInputSchema)({ layout: card.layout, blocks: card.blocks }), true, 'existing model tool input stays reusable')
})

test('v2 group rejects incomplete, duplicated, foreign and stale answers without mutating the card', () => {
  const { card, submission } = groupFixture()
  const before = structuredClone(card)
  for (const answers of [
    [], [submission.answers[0]], [submission.answers[0], submission.answers[0]],
    [...submission.answers, { blockId: 'process', optionId: 'x' }],
    [submission.answers[0], { blockId: 'missing', values: { left: '2', right: '4' } }],
    [{ ...submission.answers[0], optionId: 'not-stored' }, submission.answers[1]],
    [submission.answers[0], { ...submission.answers[1], values: { left: '2' } }],
    [submission.answers[0], { ...submission.answers[1], notes: 'not allowed' }],
    [null, submission.answers[1]],
  ]) assert.equal(validateCoachUiSubmission(card, { ...submission, answers } as any), false)
  assert.equal(validateCoachUiSubmission(card, { ...submission, presentationId: 'foreign' }), false)
  assert.equal(validateCoachUiSubmission({ ...card, status: 'superseded' }, submission), false)
  assert.equal(validateCoachUiSubmission(presentation(), submission), false)
  assert.equal(validateCoachUiSubmission(card, answer()), false)
  assert.deepEqual(card, before)
  assert.equal(decodeCoachUiSubmission({ ...submission, answers: [submission.answers[0], submission.answers[0]] }), null)
  assert.equal(decodeCoachUiSubmission({ ...submission, blockId: 'diagnostic' }), null)
})

test('saved v2 group is one complete receipt and legacy partial receipts remain unchanged', () => {
  const { card, submission } = groupFixture()
  card.submissions.push({ ...submission, savedAt: '2026-10-28T15:00:00Z' })
  const wire = { version: 2, presentations: [card] }
  assert.equal(new Ajv({ strict: false }).compile(coachAgentUiSchema)(wire), true)
  assert.deepEqual(decodeCoachAgentUi(JSON.parse(JSON.stringify(wire))), wire)
  assert.equal(validateCoachUiSubmission(card, submission), false)
  assert.equal(validateCoachUiSubmission(card, submission, true), true)
  assert.equal(decodeCoachAgentUi({ ...wire, version: 1 }), null)
  assert.equal(decodeCoachAgentUi({ version: 2, presentations: [{ ...card, submissions: [...card.submissions, { ...submission, requestId: 'twice', savedAt: 'now' }] }] }), null)
  assert.equal(decodeCoachAgentUi({ version: 2, presentations: [{ ...card, submissions: [{ ...submission, answers: [submission.answers[0]], savedAt: 'now' }] }] }), null)
  const old = presentation()
  old.blocks.push({ id: 'another', type: 'choice', purpose: 'diagnostic', prompt: '还有哪处？', options: [{ id: 'yes', label: '有' }, { id: 'no', label: '没有' }] })
  old.submissions.push({ ...answer(), savedAt: 'now' })
  assert.ok(decodeCoachAgentUi({ version: 1, presentations: [old] }), 'old partly answered multi-block card stays readable')
  assert.equal(validateCoachUiSubmission(old, { presentationId: old.id, version: 1, blockId: 'another', requestId: 'legacy-next', optionId: 'yes' }), true)
  const pure: CoachUiPresentation = { ...card, submissions: [], blocks: input.blocks.filter(block => block.type !== 'choice') }
  assert.equal(validateCoachUiSubmission(pure, { ...submission, answers: [] }), false, 'read-only presentation has no empty group submit')
})
