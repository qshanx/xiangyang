import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import Ajv from 'ajv'
import {
  coachUiInputSchema, coachAgentUiSchema, coachUiSubmissionSchema, coachAgentUiEventSchema,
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
const answer = (): CoachUiSubmission => ({ presentationId: 'ui-1', blockId: 'diagnostic', version: 1, requestId: 'submit-1', optionId: 'option1', notes: '不知道怎样找等量关系' })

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
