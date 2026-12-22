import 'reflect-metadata'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { coachSelfAssessment, missingMaterialAnswer, StudentCoachAgentOwner } from '../src/student/student-coach-agent'
import { applyAgentSubmission, coachAgentHistory, newCoachAgentState, publicCoachAgentMessage, readCoachAgentState, submissionFingerprint } from '../src/student/coach-agent-state'
import { CoachAgentRunner, coachToolFingerprint, type CoachAgentExecution } from '../src/learning-core/coach-agent/coach-agent-runner'
import { COACH_UI_TOOL } from '../src/learning-core/coach-agent/coach-agent-tools'
import { WrongQuestionConversationSession } from '../src/student/wrong-question-conversation'
import type { CoachUiInput, CoachUiSubmission } from '../src/learning-core/public/v1/coach-agent-ui'

const card: CoachUiInput = { layout: 'stack', blocks: [{ id: 'difficulty', type: 'choice', purpose: 'diagnostic', prompt: '卡在哪一步？',
  options: ['读题', '条件', '公式', '计算', '检查'].map((label, index) => ({ id: `o${index}`, label })), allowNotes: true }] }
function call(signal = new AbortController().signal): CoachAgentExecution {
  const tool = { id: 'call-1', type: 'function' as const, function: { name: COACH_UI_TOOL.name, arguments: JSON.stringify(card) } }
  const assistant = { role: 'assistant' as const, content: '', tool_calls: [tool] }
  return { runId: 'run-1', callId: tool.id, name: COACH_UI_TOOL.name, input: card, inputFingerprint: coachToolFingerprint(COACH_UI_TOOL.name, card),
    call: tool, assistantMessage: assistant, transcript: [assistant], afterTextOffset: 0, signal }
}
function ownerFixture(uiVersion: 1 | 2 = 1) {
  let rows: any[] = [{ id: 11, sessionId: 7, role: 'assistant', content: '', contentType: 'process_pending', agentState: newCoachAgentState('run-1', uiVersion) }]
  let failCommit = false
  const table = (values: any[]) => ({
    findFirst: async ({ where }: any) => values.find(row => row.sessionId === where.sessionId && (!where.id || row.id === where.id)
      && (!where.contentType || row.contentType === where.contentType) && (!where.agentState || row.agentState.ui.presentations.some((item: any) => item.id === where.agentState.array_contains[0].id))) || null,
    update: async ({ where, data }: any) => Object.assign(values.find(row => row.id === where.id), structuredClone(data)),
  })
  const prisma: any = { $transaction: async (work: any) => {
    const copy = structuredClone(rows)
    const result = await work({ chatSession: { updateMany: async ({ where }: any) => ({ count: where.userId === 8 && where.id === 7 ? 1 : 0 }) }, chatMessage: table(copy) })
    if (failCommit) throw new Error('simulated commit failure')
    rows = copy; return result
  } }
  return { prisma, owner: new StudentCoachAgentOwner(prisma, 8, 7, 11, 'run-1', '[]'), rows: () => rows,
    failCommit: () => { failCommit = true }, tx: () => ({ chatMessage: table(rows) }) }
}

test('UI 内容、调用凭证同事务保存；同一工具调用重放不新增卡片', async () => {
  const f = ownerFixture(), invocation = call()
  const first = await f.owner.execute(invocation, async () => assert.fail('no search'))
  const replay = await f.owner.execute(invocation, async () => assert.fail('no search'))
  assert.deepEqual(replay, first)
  assert.equal(f.rows()[0].agentState.receipts.length, 1)
  assert.equal(f.rows()[0].agentState.ui.presentations.length, 1)
  assert.equal(first.waiting, true)
  const history = coachAgentHistory('', f.rows()[0].agentState)
  assert.equal(history[0].tool_calls?.[0].id, 'call-1')
  assert.equal(history[1].tool_call_id, 'call-1')
  const publicMessage = publicCoachAgentMessage(f.rows()[0])
  assert.equal('agentState' in publicMessage, false)
  assert.ok(publicMessage.agentUi)
  await assert.rejects(f.owner.execute({ ...invocation, inputFingerprint: 'changed' }, async () => null), /身份冲突/)
})

test('查书前的过渡语和失败的呈现不能代替实际回答，续传沿用同一回执', async () => {
  const preface = '让我查一下。'
  for (const name of ['search_learning_material', 'read_attached_pdf']) {
    const f = ownerFixture()
    const state = () => readCoachAgentState(f.rows()[0].agentState)!
    assert.equal(missingMaterialAnswer(state(), preface), false)
    const input = { query: '查询题目' }
    const read = { ...call(), name, input, inputFingerprint: coachToolFingerprint(name, input), afterTextOffset: preface.length }
    const material = async () => ({ sources: [], pdfExcerpt: '已核实的条件' })
    await f.owner.execute(read, material)
    const resumed = state()
    resumed.runId = 'retry'
    assert.equal(missingMaterialAnswer(resumed, preface + '  '), true)
    assert.equal(missingMaterialAnswer(resumed, preface + '已知两条边的长度。'), false)
    // A rejected diagram has no presentation. A real card at the same
    // text position answers the request even when there is no more prose.
    resumed.receipts.push({ ...resumed.receipts[0], name: 'present_learning_ui', callId: 'rejected', presentationId: 'not-saved' })
    assert.equal(missingMaterialAnswer(resumed, preface), true)
    await f.owner.execute({ ...call(), callId: 'shown', afterTextOffset: preface.length }, async () => null)
    assert.equal(missingMaterialAnswer(state(), preface), false)
    const next = state()
    next.receipts.push({ ...next.receipts[0], callId: 'another-read' })
    assert.equal(missingMaterialAnswer(next, preface, true), false)
    assert.equal(missingMaterialAnswer(next, preface, false), true)
    const steps: CoachUiInput = { layout: 'stack', blocks: [{ id: 'steps', type: 'steps', title: '检查',
      items: [{ title: '读题', description: '先看条件。' }] }] }
    const g = ownerFixture()
    await g.owner.execute({ ...call(), input: steps, inputFingerprint: coachToolFingerprint(COACH_UI_TOOL.name, steps),
      afterTextOffset: preface.length }, async () => null)
    await g.owner.execute({ ...read, callId: 'read-after-steps' }, material)
    const afterSteps = readCoachAgentState(g.rows()[0].agentState)!
    assert.equal(missingMaterialAnswer(afterSteps, preface), true)
    assert.equal(missingMaterialAnswer(afterSteps, preface, true), true)
    next.receipts[next.receipts.length - 1].afterTextOffset++
    assert.equal(missingMaterialAnswer(next, preface + '。', true), true)
  }
})

test('saved search receipts replay and conflicting identities reject before another search', async () => {
  const f = ownerFixture(), input = { query: '检索等量关系' }, invocation = { ...call(), name: 'search_learning_material', input,
    inputFingerprint: coachToolFingerprint('search_learning_material', input) }
  let reads = 0
  const first = await f.owner.execute(invocation, async () => { reads++; return { sources: [] } })
  const unavailable = async () => { reads++; throw new Error('retrieval unavailable') }
  assert.deepEqual(await f.owner.execute(invocation, unavailable), first)
  await assert.rejects(f.owner.execute({ ...invocation, input: { query: '另一查询' }, inputFingerprint: 'changed' }, unavailable), /身份冲突/)
  assert.equal(reads, 1)
  assert.equal(f.rows()[0].agentState.receipts.length, 1)
})

test('repeated searches reuse immutable source labels but preserve distinct versions and pages', async () => {
  const f = ownerFixture()
  const source = { citationLabel: 'S1', knowledgeBaseId: 56, knowledgeBaseName: '八上数学', documentId: 392,
    documentVersionId: 21, documentVersionRef: 'document-version:392:3', chunkId: 2683, fileHash: 'a'.repeat(64),
    documentName: '八上数学.pdf', fileType: 'pdf', sectionCode: '4-1', pageStart: 94, pageEnd: 94, snippet: '四边形ABCD平移到EFGH' }
  f.rows()[0].agentState.sourceCitations = [source]
  const input = { query: '图4-2的对应点' }, invocation = { ...call(), name: 'search_learning_material', input,
    inputFingerprint: coachToolFingerprint('search_learning_material', input) }
  const first = await f.owner.execute(invocation, async () => ({ sources: [source,
    { ...source, documentVersionId: 22, documentVersionRef: 'document-version:392:4' },
    { ...source, pageStart: 95, pageEnd: 95 }, source] }))
  assert.deepEqual((first.output as any).sources.map((item: any) => item.citationLabel), ['S1', 'S2', 'S3'])
  assert.deepEqual((first.output as any).sources[0], {
    citationLabel: 'S1', documentName: '八上数学.pdf', documentVersionRef: 'document-version:392:3',
    sectionCode: '4-1', pdfPhysicalPageStart: 94, pdfPhysicalPageEnd: 94, snippet: '四边形ABCD平移到EFGH',
  })
  assert.equal(f.rows()[0].agentState.sourceCitations.length, 3)
  assert.equal(f.rows()[0].agentState.sourceCitations[0].documentVersionId, 21)
  assert.equal(f.rows()[0].agentState.sourceCitations[1].documentVersionId, 22)
  assert.deepEqual(await f.owner.execute(invocation, async () => assert.fail('receipt replay must not search')), first)
})

test('two verified problems on one page retain distinct excerpts and reusing the same one is idempotent', async () => {
  const f = ownerFixture()
  const first = { citationLabel: 'S1', knowledgeBaseId: 4, knowledgeBaseName: '数学', documentId: 21, documentVersionId: 7,
    chunkId: 0, documentName: '课本.pdf', fileType: 'pdf', fileHash: 'b'.repeat(64), pageStart: 9, pageEnd: 9,
    verifiedPdfPage: true as const, snippet: '例1 已知三条线段' }
  const next = { ...first, snippet: '例2 已知三个角' }
  f.rows()[0].agentState.sourceCitations = [first]
  const input = { query: '第二个例题' }
  const result = await f.owner.execute({ ...call(), name: 'search_learning_material', input,
    inputFingerprint: coachToolFingerprint('search_learning_material', input) }, async () => ({ sources: [next, next] }))
  assert.deepEqual((result.output as any).sources.map((row: any) => [row.citationLabel, row.snippet]), [['S2', next.snippet]])
  assert.deepEqual(f.rows()[0].agentState.sourceCitations.map((row: any) => row.snippet), [first.snippet, next.snippet])
})

test('figure tool context is bounded and replayed privately, and requires a resolved source', async () => {
  const f = ownerFixture(), input = { query: '图4-2的对应点' }
  const invocation = { ...call(), name: 'search_learning_material', input, inputFingerprint: coachToolFingerprint('search_learning_material', input) }
  const source = { citationLabel: 'S1', knowledgeBaseId: 56, knowledgeBaseName: '合成教材', documentId: 392,
    documentName: '合成教材.pdf', fileType: 'pdf', fileHash: 'a'.repeat(64), chunkId: 2683, snippet: 'A与E是对应点。' }
  const figureContext = '原页入口及图像边界。'.repeat(1000)
  const result = await f.owner.execute(invocation, async () => ({ sources: [source], figureContext }))
  assert.equal((result.output as any).figureContext, figureContext.slice(0, 6000))
  assert.equal('figureContext' in f.rows()[0].agentState.sourceCitations[0], false)
  assert.deepEqual(await f.owner.execute(invocation, async () => assert.fail('receipt replay must not search')), result)
  const unavailable = ownerFixture()
  unavailable.rows()[0].agentState.sourceCitations = [source]
  const empty = await unavailable.owner.execute(invocation, async () => ({ sources: [], figureContext }))
  assert.equal('figureContext' in (empty.output as any), false, 'unresolved material cannot enter the model as figure context')
})

test('提交事务失败或运行失效时，不留下卡片或执行凭证', async () => {
  const failed = ownerFixture(); failed.failCommit()
  await assert.rejects(failed.owner.execute(call(), async () => null), /commit failure/)
  assert.equal(failed.rows()[0].agentState.receipts.length, 0)
  assert.equal(failed.rows()[0].agentState.ui.presentations.length, 0)
  const stopped = ownerFixture(); stopped.rows()[0].contentType = 'process_stopped'
  await assert.rejects(stopped.owner.execute(call(), async () => null), /已结束/)
  assert.equal(stopped.rows()[0].agentState.ui.presentations.length, 0)
  const abort = new AbortController(); abort.abort()
  await assert.rejects(ownerFixture().owner.execute(call(abort.signal), async () => null))
})

test('同一 run 不能再次替换已被替代的卡片，也不新增凭证', async () => {
  const f = ownerFixture(), invocation = call()
  const first = await f.owner.execute(invocation, async () => null)
  const input = { ...card, replaces: first.presentation!.id }
  const replacement = { ...invocation, callId: 'call-2', input, inputFingerprint: coachToolFingerprint(invocation.name, input) }
  await f.owner.execute(replacement, async () => null)
  assert.equal(f.rows()[0].agentState.ui.presentations[0].status, 'superseded')
  await assert.rejects(f.owner.execute({ ...replacement, callId: 'call-3' }, async () => null), /要替换的卡片已变化/)
  assert.equal(f.rows()[0].agentState.receipts.length, 2)
  assert.equal(f.rows()[0].agentState.ui.presentations.length, 2)
})

test('提交从持久卡片还原原话，同键重放且异输入/失效版本/跨会话拒绝', async () => {
  const f = ownerFixture()
  const created = await f.owner.execute(call(), async () => null)
  const submission = { presentationId: created.presentation!.id, blockId: 'difficulty', version: 1 as const, requestId: 'submission-1', optionId: 'o3', notes: '总是算错符号' }
  const first = await StudentCoachAgentOwner.submit(f.tx(), 7, submission)
  const replay = await StudentCoachAgentOwner.submit(f.tx(), 7, submission)
  assert.deepEqual(replay, first)
  assert.match(first.content, /我的回答：计算/)
  assert.match(first.content, /总是算错符号/)
  assert.equal(first.update.agentUi.presentations[0].submissions.length, 1)
  await assert.rejects(StudentCoachAgentOwner.submit(f.tx(), 7, { ...submission, optionId: 'o0' }), /不同回答/)
  await assert.rejects(StudentCoachAgentOwner.submit(f.tx(), 9, submission), /无权/)
  assert.throws(() => applyAgentSubmission(f.rows()[0].agentState, { ...submission, requestId: 'submission-2', version: 2 as any }), /已变化/)
})

function wrongFixture(input: CoachUiInput = card) {
  const row: any = { id: 7, userId: 8, coachingState: null, userAnswer: '', question: { title: '合成数学题', options: [] } }
  const prisma: any = { wrongQuestion: {
    findFirst: async ({ where }: any) => where.id === 7 && where.userId === 8 ? structuredClone(row) : null,
    updateMany: async ({ where, data }: any) => {
      const expected = where.coachingState.equals
      if ((row.coachingState !== null || expected && expected.constructor?.name !== 'DbNull') && JSON.stringify(row.coachingState) !== JSON.stringify(expected)) return { count: 0 }
      Object.assign(row, structuredClone(data)); return { count: 1 }
    },
  }, studentWrongQuestionSourceImage: { findFirst: async () => null } }
  let calls = 0
  const inputs: any[] = []
  const port: any = { stream: async function* (request: any) {
    calls++; inputs.push(request)
    yield { content: '', model: 'test-model' }
    if (calls === 1) {
      yield { content: '', toolCallDeltas: [{ index: 0, id: 'call-1', function: { name: COACH_UI_TOOL.name, arguments: JSON.stringify(input) } }] }
      yield { content: '', finishReason: 'tool_calls' }
    } else { yield { content: '我们一起检查符号。' }; yield { content: '', finishReason: 'stop' } }
  } }
  const ai: any = {
    prepareConversationAgent: async ({ messages }: any) => ({ messages, modelAlias: 'test', actualModel: 'test-model', routeRevision: 'verified', maxTokens: 1000 }),
    runConversationAgent: (prepared: any, run: any) => new CoachAgentRunner(port).run({ ...prepared, ...run, tools: [COACH_UI_TOOL] }),
    discussLearningStream: async function* () { assert.fail('opt-in verified path should use runner') },
  }
  return { row, inputs, service: new WrongQuestionConversationSession(prisma, ai), calls: () => calls }
}

test('错题自然对话支持零正文卡片、原始提交接续、刷新与重复提交，不泄露内部账本', async () => {
  const f = wrongFixture()
  const request = { action: 'conversation_send', stage: 'guide', message: '帮我看看哪里卡住', requestId: 'request-first', agentUiVersion: 1 }
  await f.service.action(8, 7, request)
  const first = await f.service.read(8, 7)
  const assistant = first.messages.find(message => message.role === 'assistant')!
  assert.equal(assistant.status, 'complete')
  assert.equal(assistant.content, '')
  assert.equal('agentState' in assistant, false)
  const presentation = assistant.agentUi!.presentations[0]
  const submission = { presentationId: presentation.id, blockId: 'difficulty', version: 1, requestId: 'submission-first', optionId: 'o3', notes: '符号不会' }
  // Even a valid-looking old assessment marker cannot redirect an Agent submission.
  const second = { ...request, requestId: submission.requestId, message: '[AI_COACH_ANSWER]{"questionId":"legacy","questionMessageId":"legacy-message","questionType":"single_choice","answer":"A"}[/AI_COACH_ANSWER]', agentSubmission: submission }
  await f.service.action(8, 7, second)
  const result = await f.service.read(8, 7)
  assert.match(result.messages.at(-2)!.content, /我的回答：计算/)
  assert.equal(result.messages.at(-1)!.content, '我们一起检查符号。')
  assert.equal(result.messages[1].agentUi!.presentations[0].submissions.length, 1)
  assert.equal(f.inputs[1].messages.some((message: any) => message.role === 'tool' && message.tool_call_id === 'call-1'), true)
  const count = f.calls(); await f.service.action(8, 7, second); assert.equal(f.calls(), count)
  await assert.rejects(f.service.action(9, 7, second), /错题不存在/)
  assert.equal(f.row.coachingState.conversation.practiceSubmissions, undefined)
})

test('错题停止和过期恢复同步私有运行状态，保留已提交工具凭证', async () => {
  const f = wrongFixture()
  await f.service.action(8, 7, { action: 'conversation_send', stage: 'guide', message: '帮我定位', requestId: 'status-first', agentUiVersion: 1 })
  let assistant = f.row.coachingState.conversation.messages[1]
  assistant.status = 'streaming'; assistant.agentState.status = 'running'
  await f.service.action(8, 7, { action: 'conversation_stop', stage: 'guide', message: '', requestId: 'status-stopped' })
  assistant = f.row.coachingState.conversation.messages[1]
  assert.equal(assistant.status, 'stopped'); assert.equal(assistant.agentState.status, 'stopped')
  assistant.status = 'streaming'; assistant.agentState.status = 'running'; assistant.updatedAt = Date.now() - 111_000
  await f.service.read(8, 7)
  assistant = f.row.coachingState.conversation.messages[1]
  assert.equal(assistant.status, 'failed'); assert.equal(assistant.agentState.status, 'failed')
  assert.equal(assistant.agentState.receipts.length, 1)
})

const groupCard: CoachUiInput = { layout: 'grid', blocks: [...card.blocks,
  { id: 'plan', type: 'fill_blank', purpose: 'diagnostic', prompt: '准备如何检查？', fields: [{ id: 'method', label: '方法' }, { id: 'why', label: '理由' }], allowNotes: true },
  { id: 'steps', type: 'steps', title: '检查', items: [{ title: '读题', description: '先看条件。' }] },
] }
function groupSubmission(presentationId: string, requestId = 'group-submit'): CoachUiSubmission & { version: 2 } {
  return { presentationId, version: 2, requestId, answers: [
    { blockId: 'difficulty', optionId: 'o3', notes: '负号' },
    { blockId: 'plan', values: { method: '逐步代入', why: '核对条件' }, notes: '保留原话' },
  ] }
}
test('v2 group owner saves one complete receipt, replays order independent answers, and rejects all partial/extra/stale/conflicting writes', async () => {
  const f = ownerFixture(2), input = groupCard
  const created = await f.owner.execute({ ...call(), input, inputFingerprint: coachToolFingerprint(COACH_UI_TOOL.name, input) }, async () => null)
  assert.equal(created.presentation!.version, 2)
  const submission = groupSubmission(created.presentation!.id)
  for (const invalid of [
    { ...submission, answers: submission.answers.slice(0, 1) },
    { ...submission, answers: [...submission.answers, { blockId: 'steps', optionId: 'o3' }] },
    { ...submission, answers: [submission.answers[0], submission.answers[0]] },
    { ...submission, answers: [submission.answers[0], { ...submission.answers[1], values: { method: '逐步代入' } }] },
    { ...submission, version: 1, blockId: 'difficulty', optionId: 'o3', answers: undefined },
  ]) {
    await assert.rejects(StudentCoachAgentOwner.submit(f.tx(), 7, invalid as any))
    assert.equal(f.rows()[0].agentState.ui.presentations[0].submissions.length, 0)
  }
  const first = await StudentCoachAgentOwner.submit(f.tx(), 7, submission)
  assert.match(first.content, /我的回答：计算/); assert.match(first.content, /方法：逐步代入；理由：核对条件/); assert.match(first.content, /保留原话/)
  const reordered = { ...submission, answers: [
    { ...submission.answers[1], values: { why: '核对条件', method: '逐步代入' } }, submission.answers[0],
  ] }
  assert.equal(submissionFingerprint(submission), submissionFingerprint(reordered))
  assert.deepEqual(await StudentCoachAgentOwner.submit(f.tx(), 7, reordered), first)
  await assert.rejects(StudentCoachAgentOwner.submit(f.tx(), 7, { ...submission, answers: [submission.answers[0], { ...submission.answers[1], notes: 'changed' }] }), /不同回答/)
  await assert.rejects(StudentCoachAgentOwner.submit(f.tx(), 7, { ...submission, requestId: 'another-group' }), /已变化/)
  await assert.rejects(StudentCoachAgentOwner.submit(f.tx(), 9, submission), /无权/)
  const state = f.rows()[0].agentState
  assert.equal(state.ui.presentations[0].submissions.length, 1); assert.ok(readCoachAgentState(state))
  state.status = 'failed'; state.submission = submission
  for (const version of [false, 1] as const) {
    const plain = publicCoachAgentMessage(f.rows()[0], version)
    assert.equal('agentUi' in plain, false); assert.equal('agentRetry' in plain, false)
    assert.match(plain.content!, /逐步代入/); assert.match(plain.content!, /保留原话/)
  }
  assert.deepEqual(publicCoachAgentMessage(f.rows()[0], 2).agentRetry, submission)
})

test('v2 wrong conversation validates complete group before CAS, saves one logical turn and restores all original answers', async () => {
  const f = wrongFixture(groupCard)
  const request = { action: 'conversation_send', stage: 'guide', message: '一起看看', requestId: 'group-first', agentUiVersion: 2 }
  await f.service.action(8, 7, request)
  const initial = await f.service.read(8, 7), presentation = initial.messages[1].agentUi!.presentations[0]
  assert.equal(presentation.version, 2)
  const submission = groupSubmission(presentation.id)
  const before = structuredClone(f.row.coachingState)
  await assert.rejects(f.service.action(8, 7, { ...request, requestId: submission.requestId, message: '', agentSubmission: { ...submission, answers: submission.answers.slice(1) } }))
  assert.deepEqual(f.row.coachingState, before)
  const submit = { ...request, requestId: submission.requestId, message: '', agentSubmission: submission }
  await f.service.action(8, 7, submit)
  const saved = await f.service.read(8, 7)
  assert.equal(saved.messages.length, 4); assert.equal(saved.messages[1].agentUi!.presentations[0].submissions.length, 1)
  assert.match(saved.messages[2].content, /逐步代入/); assert.match(saved.messages[2].content, /保留原话/)
  assert.match(JSON.stringify(f.inputs[1]), /逐步代入/); assert.match(JSON.stringify(f.inputs[1]), /核对条件/)
  const calls = f.calls(); await f.service.action(8, 7, { ...submit, agentSubmission: { ...submission, answers: [...submission.answers].reverse() } })
  assert.equal(f.calls(), calls); assert.equal((await f.service.read(8, 7)).messages.length, 4)
  await assert.rejects(f.service.action(8, 7, { ...submit, agentSubmission: { ...submission, answers: [submission.answers[0], { ...submission.answers[1], notes: 'changed' }] } }), /不同回答/)
  assert.equal(f.row.coachingState.conversation.practiceSubmissions, undefined)
})


test('self-reported difficulties retain the model options without making them gradable exercises', () => {
  const options = ['读题', '理解相等的情况', '计算'].map((text, index) => ({ label: 'ABC'[index], text }))
  const reply = (stem: string, type = 'single_choice') => '接着聊。\n[AI_COACH_QUESTION]' +
    JSON.stringify({ id: 'reflection-1', type, stem, options }) + '[/AI_COACH_QUESTION]'
  const stem = '在判断三根木棒能否构成三角形时，你觉得哪个知识点最需要我详细讲解？'
  const assessment = coachSelfAssessment(reply(stem))
  assert.equal(assessment?.content, '接着聊。')
  assert.deepEqual(assessment?.input.blocks, [{ id: 'reflection', type: 'choice', purpose: 'diagnostic',
    prompt: stem, options: options.map(({ label, text }) => ({ id: label, label: text })), allowNotes: true }])
  assert.ok(coachSelfAssessment(reply('刚才哪一步你还没懂？')))
  assert.ok(coachSelfAssessment(reply('在判断哪组边长能构成三角形时，你最不确定的是哪一步？')))
  assert.equal(coachSelfAssessment(reply('在判断三角形时，你觉得以下哪组边长能构成三角形？')), undefined)
  assert.equal(coachSelfAssessment(reply('你认为哪项说法正确？')), undefined)
  assert.equal(coachSelfAssessment(reply('你觉得哪个选项符合题意？')), undefined)
  assert.equal(coachSelfAssessment(reply('你最不确定的是哪一步？', 'multiple_choice')), undefined)
  assert.equal(coachSelfAssessment(reply(stem).slice(0, -2)), undefined)
})

test('short spoken checks of understanding stay ungraded without swallowing a real question', () => {
  const reply = (stem: string, texts: string[]) => '[AI_COACH_QUESTION]' +
    JSON.stringify({ id: 'reflection-2', type: 'single_choice', stem,
      options: texts.map((text, i) => ({ label: 'ABC'[i], text })) }) + '[/AI_COACH_QUESTION]'
  const feelings = ['我听懂了', '还有一点没懂', '需要再讲一次']
  const current = ['你现在听懂了吗？', '讲到这儿，你学会了吗？', '这一步你明白了吗？', '还有哪里卡住了？', '这一步你能理解吗？', '听懂了吗？']
  const actual = current.map(stem => coachSelfAssessment(reply(stem, feelings))?.input.blocks[0]?.type ?? 'grade')
  assert.deepEqual(actual, current.map(() => 'choice'))
  const objective = ['5+8>13', '5+8=13', '5+8<13']
  for (const stem of ['你听懂了吗？以下哪个关系成立？', '你学会了吗？5 和 8 的和与 13 怎么比？', '比较长度时，你认为哪种做法正确？',
    '你觉得哪里卡住了？5 和 8 的和与 13 怎么比？', '你明白了吗？请选择图中相交的线段。']) {
    assert.equal(coachSelfAssessment(reply(stem, objective)), undefined)
  }
})

test('the coach can read only the attached source, reuse the tool receipt on resume and retain the answer without old material', async () => {
  const f = ownerFixture()
  const input = { query: '请核对刚才的图' }
  const invocation = { ...call(), name: 'read_attached_pdf', input, inputFingerprint: coachToolFingerprint('read_attached_pdf', input) }
  let reads = 0
  const page = await f.owner.execute(invocation, async query => {
    assert.equal(query, input.query)
    reads++
    return { sources: [], pdfExcerpt: '本页印刷题干' }
  })
  assert.equal(reads, 1)
  assert.deepEqual(page.output, { pdfExcerpt: '本页印刷题干' })
  assert.deepEqual((await f.owner.execute(invocation, async () => assert.fail('duplicate PDF read'))).output, page.output)
  const state = f.rows()[0].agentState
  assert.match(JSON.stringify(coachAgentHistory('', state)), /本页印刷题干/)
  const next = coachAgentHistory('你之前举了两组反例。', state, false)
  assert.deepEqual(next, [{ role: 'assistant', content: '你之前举了两组反例。' }])
  assert.doesNotMatch(JSON.stringify(publicCoachAgentMessage({ agentState: state })), /本页印刷题干/)
})

test('a verified edition preserves the previous coach response without replaying stale search output or labels', async () => {
  const f = ownerFixture(), input = { query: '补全条件' }
  const invocation = { ...call(), name: 'search_learning_material', input, inputFingerprint: coachToolFingerprint('search_learning_material', input) }
  const source = { citationLabel: 'S1', knowledgeBaseId: 4, knowledgeBaseName: '数学', documentId: 21, documentVersionId: 7,
    chunkId: 100, documentName: '课本.pdf', fileType: 'pdf', fileHash: 'b'.repeat(64), snippet: '只留在回执里的内容' }
  await f.owner.execute(invocation, async () => ({ sources: [source] }))
  const state = f.rows()[0].agentState
  const reply = '你可以先排好长短。[S1]'
  assert.deepEqual(coachAgentHistory(reply, state, false), [])
  assert.deepEqual(coachAgentHistory(reply, state, false, true), [{ role: 'assistant', content: '你可以先排好长短。' }])
  for (const status of ['failed', 'stopped']) {
    const partial = { ...state, status }
    assert.deepEqual(coachAgentHistory(reply, partial, false, true), [])
    assert.ok(JSON.stringify(coachAgentHistory(reply, partial)).includes(reply))
  }
  const wrong = { ...state, sourceCitations: [{ ...source, snippet: '换了材料' }] }
  assert.deepEqual(coachAgentHistory(reply, wrong, false, true), [])
})
