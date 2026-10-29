import test from 'node:test'
import assert from 'node:assert/strict'
import { coachAgentParts, decodeCoachAgentUi, coachAgentDraftKey, readCoachAgentDraft, writeCoachAgentDraft, coachAgentSubmission, coachAgentGroupSubmission, readCoachAgentGroupDraft, applyCoachAgentUpdates } from '../src/modules/coach-agent-ui.ts'
import { coachUiAnswerText, coachUiText } from '../../backend/src/learning-core/public/v1/coach-agent-ui.ts'
import { renderRichMarkdown } from '../src/utils/richMarkdown.ts'
import { sendChatTurn } from '../src/modules/chat-turn.ts'
import { createWrongQuestionStream } from '../src/modules/wrong-question-stream.ts'

const presentation = (id = 'card-1', afterTextOffset = 2) => ({ id, version: 1, afterTextOffset, status: 'active', layout: 'stack', submissions: [], blocks: [{ id: 'choice-1', type: 'choice', purpose: 'diagnostic', prompt: '哪里不明白？', options: ['条件', '公式', '计算', '图形', '其他'].map((label, i) => ({ id: `option-${i}`, label })), allowNotes: true }] })
const ui = (...presentations) => ({ version: 1, presentations })
const event = (name, data) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`
const response = wire => new Response(wire, { headers: { 'Content-Type': 'text/event-stream' } })

test('text and multiple UI blocks preserve server offsets, including zero-text cards', () => {
  const result = coachAgentParts('前文后文', ui(presentation('later', 4), presentation('first', 2), presentation('also', 2)))
  assert.deepEqual(result.map(part => part.kind === 'text' ? part.text : part.presentation.id), ['前文', 'first', 'also', '后文', 'later'])
  assert.deepEqual(coachAgentParts('', ui(presentation('only', 0))).map(part => part.kind), ['ui'])
  assert.deepEqual(coachAgentParts('安全正文', { version: 9, presentations: [] }), [{ kind: 'text', text: '安全正文', key: 'text:0' }])
})

test('shared decoder rejects malformed UI and receipt identities instead of accepting arbitrary renderer data', () => {
  const card = presentation()
  assert.ok(decodeCoachAgentUi(ui(card)))
  assert.equal(decodeCoachAgentUi(ui({ ...card, blocks: [{ id: 'x', type: 'html', source: '<script/>' }] })), null)
  assert.equal(decodeCoachAgentUi(ui({ ...card, submissions: [{ presentationId: 'other', blockId: 'choice-1', version: 1, requestId: 'request', optionId: 'option-0', savedAt: '2026-10-23' }] })), null)
})

test('draft partitions prevent another actor, conversation or card version from inheriting answers', () => {
  const saved = new Map(), storage = { getItem: key => saved.get(key) || null, setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) }
  const card = presentation(), key = coachAgentDraftKey('1:student', 'chat:7', card, 'choice-1')
  const draft = { optionId: 'option-4', notes: '不是上面的情况', requestId: 'fixed-request' }
  assert.equal(writeCoachAgentDraft(storage, key, draft), true)
  assert.deepEqual(readCoachAgentDraft(storage, key), draft)
  for (const other of [coachAgentDraftKey('2:student', 'chat:7', card, 'choice-1'), coachAgentDraftKey('1:student', 'chat:8', card, 'choice-1'), coachAgentDraftKey('1:student', 'chat:7', { ...card, version: 2 }, 'choice-1')]) assert.deepEqual(readCoachAgentDraft(storage, other), {})
  const first = coachAgentSubmission(card, 'choice-1', draft), retry = coachAgentSubmission(card, 'choice-1', readCoachAgentDraft(storage, key))
  assert.deepEqual(first, retry)
  assert.equal(first.optionId, 'option-4')
  assert.equal('label' in first, false)
  assert.equal('prompt' in first, false)
  writeCoachAgentDraft(storage, key, null)
  assert.deepEqual(readCoachAgentDraft(storage, key), {})
})

test('only matching saved assistant messages receive receipt updates', () => {
  const card = presentation(), value = ui({ ...card, submissions: [{ presentationId: card.id, blockId: 'choice-1', version: 1, requestId: 'r1', optionId: 'option-2', notes: '说明', savedAt: '2026-10-23T00:00:00Z' }] })
  const messages = [{ id: 2, role: 'assistant', agentUi: ui(card) }, { id: 3, role: 'user' }]
  applyCoachAgentUpdates(messages, [{ messageId: 2, agentUi: value }, { messageId: 3, agentUi: value }, { messageId: 9, agentUi: value }])
  assert.equal(messages[0].agentUi.presentations[0].submissions.length, 1)
  assert.equal(messages[1].agentUi, undefined)
})

test('a published card binds its durable message identity from a saved receipt even when done failed', () => {
  const card = presentation(), message = { role: 'assistant', contentType: 'process_failed', agentUi: ui(card) }
  const saved = ui({ ...card, submissions: [{ presentationId: card.id, blockId: 'choice-1', version: 1, requestId: 'r1', optionId: 'option-2', savedAt: '2026-10-23T00:00:00Z' }] })
  applyCoachAgentUpdates([message], [{ messageId: 7, agentUi: saved }])
  assert.equal(message.id, 7); assert.equal(message.agentUi.presentations[0].submissions.length, 1)
  const ambiguous = [{ role: 'assistant', agentUi: ui(card) }, { role: 'assistant', agentUi: ui(card) }]
  applyCoachAgentUpdates(ambiguous, [{ messageId: 8, agentUi: saved }]); assert.ok(ambiguous.every(item => item.id === undefined))
})

test('ordinary streaming accepts UI-only success and mixed UI/text without treating progress as terminal', async () => {
  for (const text of ['', '继续说明']) {
    const value = ui(presentation('only', 0)), progress = []
    const wire = event('agent_ui', { agentUi: value }) + event('message', { t: text }) + event('done', { id: 8, agentUi: value })
    const result = await sendChatTurn({ signal: new AbortController().signal, stream: async () => response(wire), onText: content => progress.push(content), onAgentUi: data => progress.push(data), onFallback() { assert.fail('must not fall back') } })
    assert.equal(result.content, text)
    assert.deepEqual(result.agentUi, value)
    assert.deepEqual(progress, [value, text])
  }
})

test('wrong-question stream exposes UI progress and still waits for the final owner snapshot', async t => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => '' } })
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: () => '' } })
  const value = ui(presentation('only', 0)), snapshot = { wrongQuestionId: 7, conversation: { revision: 3 } }, progress = []
  const client = createWrongQuestionStream('/api/synthetic', async () => response(event('agent_ui', { agentUi: value }) + event('done', snapshot)))
  t.after(() => client.dispose())
  assert.deepEqual(await client.run(async () => ({ stage: 'guide', message: '你好' }), item => progress.push(item)), snapshot)
  assert.deepEqual(progress, [{ event: 'agent_ui', value: { agentUi: value } }])
})

test('both SSE readers apply cross-message replacement updates from the UI event before completion', async t => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => '' } })
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: () => '' } })
  const previous = presentation(), replacement = { ...presentation('replacement', 0), replaces: previous.id }
  const nextUi = ui(replacement), updates = [{ messageId: 2, agentUi: ui({ ...previous, status: 'superseded' }) }]
  const messages = () => [{ id: 2, role: 'assistant', agentUi: ui(previous) }]
  const ordinary = messages(), wrong = messages()
  let ordinaryProgress = false, wrongProgress = false
  await sendChatTurn({ signal: new AbortController().signal,
    stream: async () => response(event('agent_ui', { agentUi: nextUi, agentUiUpdates: updates }) + event('done', { id: 4, agentUi: nextUi })),
    onText() {}, onFallback() { assert.fail('must not fall back') },
    onAgentUi(value, updates) { ordinaryProgress = true; assert.deepEqual(value, nextUi); applyCoachAgentUpdates(ordinary, updates); assert.equal(ordinary[0].agentUi.presentations[0].status, 'superseded') },
  })
  const client = createWrongQuestionStream('/api/synthetic', async () => response(event('agent_ui', { agentUi: nextUi, agentUiUpdates: updates }) + event('done', { wrongQuestionId: 7, conversation: { revision: 3 } })))
  t.after(() => client.dispose())
  await client.run(async () => ({ stage: 'explain', message: '换一个角度' }), item => { if (item.event === 'agent_ui') { wrongProgress = true; assert.deepEqual(item.value.agentUi, nextUi); applyCoachAgentUpdates(wrong, item.value.agentUiUpdates); assert.equal(wrong[0].agentUi.presentations[0].status, 'superseded') } })
  assert.equal(ordinaryProgress && wrongProgress, true)
  assert.equal(replacement.status, 'active')
})

test('submission echo and legacy projection cannot activate inline or reference Markdown images', () => {
  const card = presentation(), block = card.blocks[0]
  const image = '![图](https://example.org/image.png)', reference = '![图][external]\n\n[external]: https://example.org/reference.png'
  block.prompt = image
  block.options[0].label = reference
  const answer = { presentationId: card.id, blockId: block.id, version: 1, requestId: 'image-safe', optionId: block.options[0].id, notes: image }
  const original = structuredClone({ card, answer })
  for (const text of [coachUiAnswerText(card, answer), coachUiText(card)]) {
    assert.doesNotMatch(renderRichMarkdown(text), /<img\b/i)
    assert.match(renderRichMarkdown(text), /图/)
  }
  assert.deepEqual({ card, answer }, original, 'raw labels and submitted notes remain intact')
  block.prompt = '$n!$ 与 $x^2$'
  assert.match(coachUiAnswerText(card, answer), /\$n!\$/)
})


test('v2 keeps two independent answers and one stable request in an isolated group draft', () => {
  const card = { ...presentation(), version: 2, blocks: [...presentation().blocks,
    { id: 'next-step', type: 'fill_blank', purpose: 'diagnostic', prompt: '准备怎么检查？', fields: [{ id: 'plan', label: '方法' }], allowNotes: true }] }
  const saved = new Map(), storage = { getItem: key => saved.get(key) || null, setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) }
  const key = coachAgentDraftKey('1:student', 'chat:7', card, '$group')
  const draft = { answers: { 'choice-1': { optionId: 'option-2', notes: '先看条件' }, 'next-step': { values: { plan: '代回验证' }, notes: '补充想法' } }, requestId: 'group-request' }
  assert.equal(writeCoachAgentDraft(storage, key, draft), true)
  const restored = readCoachAgentGroupDraft(storage, key)
  assert.equal(restored.requestId, 'group-request')
  const rawNotes = '  保留我的原话\n'
  assert.equal(coachAgentGroupSubmission(card, { ...restored, answers: { ...restored.answers, 'choice-1': { optionId: 'option-2', notes: rawNotes } } }).answers[0].notes, rawNotes)
  assert.equal(coachAgentSubmission({ ...card, version: 1 }, 'choice-1', { optionId: 'option-2', notes: rawNotes }).notes, rawNotes.trim(), 'v1 keeps its original pending-request payload')
  const submission = coachAgentGroupSubmission(card, restored)
  assert.deepEqual(submission, { presentationId: card.id, version: 2, requestId: 'group-request', answers: [
    { blockId: 'choice-1', optionId: 'option-2', notes: '先看条件' }, { blockId: 'next-step', values: { plan: '代回验证' }, notes: '补充想法' },
  ] })
  assert.deepEqual(coachAgentGroupSubmission(card, readCoachAgentGroupDraft(storage, key)), submission)
  for (const other of [coachAgentDraftKey('2:student', 'chat:7', card, '$group'), coachAgentDraftKey('1:student', 'chat:8', card, '$group'), coachAgentDraftKey('1:student', 'chat:7', { ...card, version: 1 }, '$group')]) assert.deepEqual(readCoachAgentGroupDraft(storage, other), { answers: {} })
  const receipt = { ...submission, savedAt: '2026-10-28T00:00:00Z' }
  assert.ok(decodeCoachAgentUi({ version: 2, presentations: [{ ...card, submissions: [receipt] }] }))
  assert.equal(decodeCoachAgentUi({ version: 2, presentations: [{ ...card, submissions: [{ ...receipt, answers: receipt.answers.slice(0, 1) }] }] }), null)
  writeCoachAgentDraft(storage, key, null)
  assert.deepEqual(readCoachAgentGroupDraft(storage, key), { answers: {} })
})

test('group drafts fail closed on corrupt storage and report unavailable writes', () => {
  for (const value of ['null', '{"answers":[]}', '{"answers":{"__proto__":{"optionId":"x"}}}', '{"answers":{"choice":{"optionId":9}}}', '{"answers":{},"requestId":99}']) assert.deepEqual(readCoachAgentGroupDraft({ getItem: () => value }, 'group'), { answers: {} })
  assert.equal(writeCoachAgentDraft({ setItem() { throw new Error('unavailable') }, removeItem() {} }, 'group', { answers: {} }), false)
})
