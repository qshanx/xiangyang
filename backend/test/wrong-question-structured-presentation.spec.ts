import type { CoachAgentEvent } from '../src/learning-core/coach-agent/coach-agent-runner'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { AI_COACH_INTERACTIVE_QUESTION_PROMPT } from '../src/rag/ai-learning-coach.prompt'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { modelAgentFingerprint } from '../src/learning-core/coach-agent/coach-agent-capability'
import type { ChatCompletionMessage, ChatCompletionPort, ChatCompletionRequest } from '../src/learning-core/ports/chat-completion.port'
import { syntheticAgentEvidence } from './fixtures/coach-agent-evidence'

function fixture(content: string, repaired = content) {
  const requests: any[] = []
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => [{ id: 1, provider: 'openai', modelCode: 'fixture' }] } } as any,
    {} as any,
    {
      complete: async (request: any) => { requests.push(request); return { content: requests.length === 1 ? content : repaired } },
      stream: async function* (request: any) { requests.push(request); yield { content } },
    } as any,
    { resolve: () => 'fixture' } as any,
  )
  return { service, requests }
}

test('错题同步计算只请求完整算式，拒收绕过计算工具的口算回复', async () => {
  for (const [question, expression, answer] of [
    ['求 3/4 的倒数', '1/(3/4)', '4/3'],
    ['(3+4) 的相反数是多少？', '-(3+4)', '-7'],
    ['某数为0.03，扩大100倍后用百分数表示。', '0.03*100', '300%'],
    ['0.03 用百分数表示是多少？', '0.03', '3%'],
  ]) {
    const input = { mode: 'guide', messages: [{ role: 'user', content: question }] }
    const { service, requests } = fixture(JSON.stringify({ calculation: { expressions: [expression], percent: answer.endsWith('%') } }))
    const result = await service.discussLearning(input, false, 'wrong-question')
    assert.ok(result.reply.endsWith('**' + answer + '**'), result.reply)
    const system = requests[0].messages[0].content
    assert.match(system, /"calculation"/)
    assert.doesNotMatch(system, /"reply"|错题讲解后的自由对话/)
    const oral = fixture(JSON.stringify({ reply: '答案为 0.75。' }))
    assert.match((await oral.service.discussLearning(input, false, 'wrong-question')).reply, /还没能核实/)
  }
  const { service, requests } = fixture(JSON.stringify({ reply: '先看等号两边的结构。' }))
  const input = { mode: 'guide', messages: [{ role: 'user', content: '为什么 x^2-14x+49=(x-7)^2？' }] }
  assert.equal((await service.discussLearning(input, false, 'wrong-question')).reply, '先看等号两边的结构。')
  assert.match(requests[0].messages[0].content, /解不等式/)
  assert.match(requests[0].messages[0].content, /"reply"/)
})

test('错题同步的直接工具参数与包裹参数经过同一核算，额外结论和改数不能通过', async () => {
  const content = '如果两边分别是 3 和 4，第三边可以等于 7 吗？为什么？'
  const input = { mode: 'guide', messages: [{ role: 'user', content }] }
  const call = async (args: unknown) => (await fixture(JSON.stringify(args)).service.discussLearning(input, false, 'wrong-question')).reply
  const plan = { triangleSide: { sides: [3, 4], target: 7 } }
  const checked = await call(plan)
  assert.equal(checked, await call({ calculation: plan }))
  assert.match(checked, /1 < 第三边 < 7/)
  assert.match(checked, /不能围成三角形/)
  assert.match(await call({ ...plan, reply: '能围成三角形。' }), /还没能核实/)
  assert.match(await call({ triangleSide: { sides: [3, 5], target: 7 } }), /还没能核实/)
})

test('错题教练只给两边求范围时不用指定候选长度，也不接收模型自算的区间', async () => {
  const content = '两边长为3和4，第三边的取值范围是多少？'
  const input = { mode: 'guide', messages: [{ role: 'user', content }] }
  const call = async (args: unknown) => (await fixture(JSON.stringify(args)).service.discussLearning(input, false, 'wrong-question')).reply
  const plan = { triangleSide: { sides: [3, 4] } }
  const reply = await call({ calculation: plan })
  assert.match(reply, /1 < 第三边 < 7/)
  assert.equal(await call(plan), reply)
  assert.match(await call({ reply: '0 < 第三边 < 8' }), /还没能核实/)
  assert.match(await call({ triangleSide: { sides: [3, 4], target: 7 } }), /还没能核实/)
})

test('同步算式修复仍只提交参数，切到语文不再要求解旧题', async () => {
  const broken = fixture('{', '{"calculation":{"expressions":["1/(3/4)"]}}')
  const input = { mode: 'guide', messages: [{ role: 'user', content: '求 3/4 的倒数' }] }
  const fixed = await broken.service.discussLearning(input, false, 'wrong-question')
  assert.match(fixed.reply, /\*\*4\/3\*\*/)
  assert.equal(broken.requests.length, 2)
  const repair = broken.requests[1].messages.at(-1).content
  assert.match(repair, /calculation/)
  assert.doesNotMatch(repair, /"reply"/)

  const examples = '三个例子是行、长、重。'
  const normal = fixture(JSON.stringify({ reply: examples }))
  const originalAnswers = { title: '求 3+4 的和。', studentOriginalAnswer: '6', referenceAnswer: '7' }
  const messages = [{ role: 'user', content: '原题资料：\n' + JSON.stringify(originalAnswers) },
    { role: 'user', content: '刚才那题先不聊了，改聊语文，举三个多音字。' }]
  const reply = await normal.service.discussLearning({ mode: 'guide', messages, originalAnswers }, false, 'wrong-question')
  assert.equal(reply.reply, examples)
  assert.match(normal.requests[0].messages[0].content, /"reply"/)
})

test('错题流式另问同一个量，先交运算参数，不发布自由讲解中的口算', async () => {
  const originalAnswers = { title: '求 3 + 4 的和。', studentOriginalAnswer: '6', referenceAnswer: '7' }
  const messages = [{ role: 'user', content: '原题资料：\n' + JSON.stringify(originalAnswers) },
    { role: 'user', content: '求6的倒数' }]
  for (const [response, expected] of [['@calculate{"expressions":["1/6"]}', '**1/6**'], ['6 的倒数是 1/7。', '还没能核实']]) {
    const { service, requests } = fixture(response)
    let visible = ''
    for await (const delta of service.discussLearningStream({ targetKind: 'wrong-question', mode: 'guide', originalAnswers, messages })) {
      visible += delta
      assert.doesNotMatch(visible, /原答|@calculate|1\/7/)
    }
    assert.ok(visible.includes(expected), visible)
    assert.equal(requests.length, 1)
    assert.match(requests[0].messages[0].content, /不涉及运算时才直接输出/)
  }
})

test('错题自然追问使用与普通对话相同的工具，核算前不发布模型数值', async () => {
  const messages = [{ role: 'user', content: '请核对 3 + 4 等于多少。' }]
  for (const [raw, expected] of [
    ['@calculate{"expressions":["3+4"]}', '3 + 4 = **7**'],
    ['3 + 4 = 6', '3 + 4 = **7**'],
    ['答案是六。', '3 + 4 = **7**'],
  ]) {
    const { service, requests } = fixture(raw)
    let response = ''
    for await (const delta of service.discussLearningStream({ targetKind: 'wrong-question', mode: 'guide', messages })) {
      assert.doesNotMatch(delta, /@calculate|= 6/)
      response += delta
    }
    assert.ok(response.includes(expected), response)
    assert.match(requests[0].messages[0].content, /@calculate/)
  }
})

test('复杂题接受按实际推理组织的短标题，完整保留条件、步骤和结论', async () => {
  const content = '### 对应已知边角\n\n由 **AB=AC**、**BD=CE**，结合已知夹角相等，得到两组三角形全等。\n\n### 使用对应关系\n\n根据全等三角形对应边相等，得到所求线段相等。检查时仍需按顶点顺序对应，不能仅凭图形外观。'
  const { service, requests } = fixture(content)
  const events: any[] = []
  for await (const event of service.learningMapStream({ difficulty: 3, title: '几何证明题' })) events.push(event)
  assert.equal(events.at(-1).content, content)
  const prompt = requests[0].messages[0].content
  assert.match(prompt, /不固定栏目、段落数或顺序/)
  assert.match(prompt, /图形题保留题干已确认的点线关系、条件和关键依据/)
  assert.doesNotMatch(prompt, /只写两段|按下列顺序使用标题|## 最终答案/)
})

test('难度值不强制标题，英语规则对比表按原文保存', async () => {
  const content = '主语 **My brother and I** 表示复数，因此使用 **are**。\n\n| 主语 | be 动词 |\n| --- | --- |\n| I | am |\n| he / she / it | is |\n| we / you / they | are |\n\n可以把 My brother and I 换成 we 来检查。'
  for (const difficulty of [1, 3]) {
    const { service } = fixture(content)
    const events: any[] = []
    for await (const event of service.learningMapStream({ difficulty, subject: '英语' })) events.push(event)
    assert.equal(events.at(-1).content, content)
  }
})

test('原题完整讲解请求英语多小题表格，保留原号和可查证的标志词', async () => {
  const question = {
    subject: '英语',
    title: '2. I ____ home yesterday.\n5. She ____ (be) my sister.',
  }
  const content = [
    '| 原题号 | 正确答案 | 标志词 | 简要理由 |',
    '| --- | --- | --- | --- |',
    '| 2 | went | **yesterday** | 昨天发生的动作，用一般过去时。 |',
    '| 5 | is | — | 主语 She 是第三人称单数。 |',
  ].join('\n')
  const { service, requests } = fixture(content)
  const events: any[] = []
  for await (const event of service.learningMapStream(question)) events.push(event)
  assert.equal(events.at(-1).content, content)

  const messages = [{ role: 'user', content: JSON.stringify(question) }, { role: 'user', content: '请直接生成这道原题的完整学习地图' }]
  let guide = ''
  for await (const chunk of service.discussLearningStream({ mode: 'guide', messages })) guide += chunk
  assert.equal(guide, content)

  for (const request of requests) {
    const instruction = request.messages[0].content
    assert.match(instruction, /只在完整订正包含多个独立小题的英语原题时/)
    assert.match(instruction, /原题号 \| 正确答案 \| 标志词 \| 简要理由/)
    assert.match(instruction, /题干中实际出现的.{0,35}Markdown 加粗/)
    assert.match(instruction, /不存在明确标志词时写“—”/)
    assert.match(instruction, /沿用原题号和顺序，不重新编号/)
  }
})

test('一句提示只输出一句，排版规则不补造小节或答案', async () => {
  const content = '观察中间项的符号。'
  const { service, requests } = fixture(content)
  let result = ''
  for await (const chunk of service.discussLearningStream({ mode: 'practice', messages: [{ role: 'user', content: '给点提示' }] })) result += chunk
  assert.equal(result, content)
  const prompt = requests[0].messages[0].content
  assert.match(prompt, /一句提示直接回答，不凑小节/)
  assert.match(prompt, /只有比较、对应或归纳能明显帮助理解时才用简洁 Markdown 表格/)
  assert.match(prompt, /不公布选项字母、最终表达式/)
  assert.doesNotMatch(prompt, /原题号 \| 正确答案 \| 标志词 \| 简要理由/)
})

async function practiceRequests(agent: boolean, content: ChatCompletionMessage['content'], unsolicitedTool = false, prior?: ChatCompletionMessage[],
  answer = '中间项的符号是什么？', published: string[] = [], rejectedFirst?: string) {
  const model = { id: 7, isActive: 1, provider: 'openai', modelCode: 'synthetic' }
  const routeRevision = 'a'.repeat(64)
  const agentCapability = {
    protocolVersion: 1, alias: 'coach', routeRevision, configFingerprint: modelAgentFingerprint(model),
    verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: true,
    actualModel: model.modelCode, evidence: syntheticAgentEvidence(model.modelCode),
  }
  const requests: ChatCompletionRequest[] = []
  const port: ChatCompletionPort = {
    async complete() { throw new Error('unexpected completion') },
    async *stream(request) {
      requests.push(structuredClone({ ...request, signal: undefined }))
      if (unsolicitedTool && requests.length === 1) {
        const card = { layout: 'stack', blocks: [{ id: 'choice', type: 'choice', purpose: 'diagnostic',
          prompt: '哪里卡住了？', options: [{ id: 'one', label: '题意' }, { id: 'two', label: '步骤' }] }] }
        yield { model: model.modelCode, content: '', toolCallDeltas: [{ index: 0, id: 'call-1',
          function: { name: 'present_learning_ui', arguments: JSON.stringify(card) } }], finishReason: 'tool_calls' }
        return
      }
      yield { model: model.modelCode, content: requests.length === 1 && rejectedFirst ? rejectedFirst : answer, finishReason: 'stop' }
    },
  }
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => [{ ...model, agentCapability }] } } as any,
    {} as any, port, new ChatGatewayRouting(true, { 'openai:synthetic': 'coach' }),
  )
  const messages: ChatCompletionMessage[] = [
    ...(prior ?? [{ role: 'user' as const, content: '给点提示' }, { role: 'assistant' as const, content: '先看看已知条件。' }]),
    { role: 'user', content },
  ]
  if (agent) {
    const prepared = await service.prepareConversationAgent({ mode: 'practice', messages })
    assert.ok(prepared, '保留已验证的 Agent 绑定')
    const events: CoachAgentEvent[] = []
    for await (const event of service.runConversationAgent(prepared, {
      runId: 'practice-hint', execute: async () => assert.fail('提示轮不得执行出卡工具'),
    })) {
      if (event.type === 'text_delta') published.push(event.text)
      events.push(event)
    }
    const last = events.at(-1)
    assert.ok(last?.type === 'completed' && !last.waiting && last.content === answer)
    assert.ok(events.every(event => event.type !== 'ui' && event.type !== 'tool_status'))
    assert.ok(requests.every(request => request.expectedRouteRevision === routeRevision))
  } else {
    let result = ''
    for await (const chunk of service.discussLearningStream({ mode: 'practice', targetKind: 'wrong-question', messages })) { published.push(chunk); result += chunk }
    assert.equal(result, answer)
  }
  assert.equal(requests.length, unsolicitedTool || rejectedFirst ? 2 : 1)
  if (!prior?.some(row => String(row.content).includes('[AI_COACH_QUESTION]'))) assert.deepEqual(requests[0].messages.slice(1), messages)
  return requests
}

test('#1593 分步在首字前发生可恢复超时仍可换候选模型', async () => {
  const { WrongQuestionAnalysisUnavailableError } = await import('../src/student/wrong-question-ai-errors')
  const { service } = fixture('')
  const models = [{ id: 1 }, { id: 2 }].map(row => ({ ...row, modelCode: 'fixture', provider: 'openai' }))
  const seen: number[] = []
  Object.assign(service, {
    uploadedCoachModels: async () => models,
    async *streamLearningMapContent(model: { id: number }) {
      seen.push(model.id)
      if (model.id === 1) throw new WrongQuestionAnalysisUnavailableError('超时', 'first_content_timeout')
      yield '你先看哪一项？'
    },
  })
  let answer = ''
  for await (const chunk of service.discussLearningStream({ mode: 'practice', targetKind: 'wrong-question',
    messages: [{ role: 'user', content: '一步一步带着我做。' }] })) answer += chunk
  assert.equal(answer, '你先看哪一项？')
  assert.deepEqual(seen, [1, 2])
})

for (const agent of [false, true]) {
  test(`#1593 ${agent ? 'Agent' : '流式'}换题后不模仿旧题解法，错答不泄露纠正和下一步`, async () => {
    const card = { id: 'current', type: 'single_choice', stem: '将 x²+10x+25 因式分解。',
      options: [{ label: 'A', text: '(x-5)²' }, { label: 'B', text: '(x+5)²' }] }
    const prior: ChatCompletionMessage[] = [
      { role: 'assistant', content: '第一步看36，第二步看中间项，所以结果是(x-6)²。' },
      { role: 'user', content: '换一道' },
      { role: 'assistant', content: '[AI_COACH_QUESTION]' + JSON.stringify(card) + '[/AI_COACH_QUESTION]' },
      { role: 'user', content: '这道题我还是不会，先给我一点提示。' },
      { role: 'assistant', content: '看看中间项的符号？' },
    ]
    const step = '我还是没理解，你一步一步带着我做。'
    const diagram = '```geometry\n{"points":["P","Q"]}\n```\n'
    const illustrated = prior.map((row, i) => i === 2 ? { ...row, content: diagram + row.content } : row)
    const illustratedRequests = await practiceRequests(agent, step, false, illustrated)
    assert.ok(String(illustratedRequests[0].messages[1].content).includes(diagram))
    const requests = await practiceRequests(agent, step, false, prior)
    const history = JSON.stringify(requests[0].messages.slice(1))
    assert.ok(history.includes(card.stem) && history.includes(step))
    assert.doesNotMatch(history, /第一步看36|AI_COACH_QUESTION/)
    assert.ok(history.includes('(x+5)²'))
    const published: string[] = []
    await assert.rejects(practiceRequests(agent, step, false, prior, '第一步看25。第二步看符号。所以答案是(x+5)²。', published), /超出一步/)
    prior.push({ role: 'user', content: step }, { role: 'assistant', content: '中间项是什么符号？' })
    await assert.rejects(practiceRequests(agent, '我觉得是减号。', false, prior, '应该是加号，再看看常数项是多少？', published), /超出一步/)
    for (const bad of ['结果不正确。', '已完成提交。', '25是5的平方，那中间项是什么符号？', '选B对吗？', 'B对吗？', '(x+5)^2 对吗？', '25可以写成5的平方，那中间项是什么符号？']) {
      await assert.rejects(practiceRequests(agent, '我猜4。', false, prior, bad, published), /超出一步/)
    }
    assert.deepEqual(published, [])
    const safe = '你会怎样检验自己的猜测？'
    await practiceRequests(agent, '我觉得是减号。', false, prior, safe, published, '应该是加号，再看看常数项是多少？')
    assert.deepEqual(published, [safe])
    const finalTurn = await practiceRequests(agent, '我都核对过了。', false, prior, '这些条件都核对完了，可以提交本题作答。')
    assert.match(String(finalTurn[0].messages[0].content), /所有条件已核对正确时只简短确认完成/)
    for (const valid of ['完全正确，这道题完成了。', '完成。', '完成，结果正确。', '很好。再看中间项，它和已知数有什么关系？', '一次项是正号还是负号？', '4×4是多少？', '你觉得应该是哪个数？', '你怎样检验括号里用减号时，展开后的中间项是否与题目一致？']) {
      await practiceRequests(agent, '我猜4。', false, prior, valid)
    }
  })
}

test('#1593 错题同题连续作答第 5、6、7、12 轮仍保留带做', async t => {
  const key = 'WRONG_COACH_PRESENTATION_V1_ENABLED'
  const previous = process.env[key]
  t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
  process.env[key] = 'true'
  const prior: ChatCompletionMessage[] = [{ role: 'user', content: '一步一步带着我做。' }]
  for (let i = 1; i <= 12; i++) {
    prior.push({ role: 'assistant', content: '观察常数项。' }, { role: 'user', content: '我算的是6' })
    if (![5, 6, 7, 12].includes(i)) continue
    const [request] = await practiceRequests(false, '是7吗？', false, [...prior, { role: 'assistant', content: '再想想。' }])
    assert.match(String(request.messages[0].content), /本轮逐步引导/)
    const [easier] = await practiceRequests(false, '我还是不懂。', false, prior)
    assert.match(String(easier.messages[0].content), /降低难度/)
    assert.doesNotMatch(String(easier.messages[0].content), /\[AI_COACH_QUESTION\]/)
  }
})

const hintCases: [string, boolean, boolean?][] = [
  ['这道题我还是不会，先给我一点提示。', true], ['我还是没理解，你一步一步带着我做。', false],
  ['不要只给提示，请给答案。', false], ['不用一步一步带着我做，给我答案。', false],
  ['给点提示', true], ['提示一下', true], ['只给提示', true], ['给点提示，不要告诉我答案', true],
  ['给点提示但不要告诉我答案', true], ['给我一个小提示', true], ['提示一下但别直接给答案', true],
  ['我不会，请直接给答案', false], ['我不会，别提示', false], ['我不要一点提示', false],
  ['只要提示，不要答案', true], ['能提示我一下吗？', true], ['给我一点点提示', true],
  ['给我一个思路提示', true], ['这一小题我不会', true], ['我不会，换一道', false],
  ['我不想让你给我提示', false], ['不用你给提示，换一道题', false], ['先不给提示，出道题', false],
  ['我没让你给提示，请再出一道题', false], ['给我一个简单的提示', true], ['请给我一个解题提示', true],
  ['不要告诉我答案只给提示', true], ['我不会，不要说答案', true], ['别给答案只提示一下', true],
  ['我不会', true], ['我不是不会', false], ['请再出一道变式题', false], ['只给提示', true, true],
]
for (const agent of [false, true]) {
  for (const [text, hint, image] of hintCases) {
    test(`错题练习${agent ? ' Agent' : '普通流式'}按本轮${image ? '图文' : '文字'}选择${hint ? '提示' : '练习'}请求「${text}」`, async t => {
      const key = 'WRONG_COACH_PRESENTATION_V1_ENABLED'
      const previous = process.env[key]
      t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
      process.env[key] = 'true'
      const [request] = await practiceRequests(agent, image
        ? [{ type: 'text', text }, { type: 'image_url', image_url: { url: 'data:image/png;base64,c3ludGhldGlj' } }] : text)
      const system = String(request.messages[0].content)
      const tools = request.tools?.map(tool => tool.function.name) ?? []
      if (hint) {
        assert.deepEqual(system.match(/OUT-\d{2}/g), ['OUT-01', 'OUT-04', 'OUT-15', 'OUT-17', 'OUT-18'])
        assert.match(system, /只输出一句[^\n]*最多40字/)
        assert.match(system, /不得提供公式、代入、结论、选项字母或答案的同义描述/)
        assert.doesNotMatch(system, /\[AI_COACH_QUESTION\]|自主决定直接回复或调用 present_learning_ui/)
        assert.deepEqual(tools, [])
      } else if (text === '我还是没理解，你一步一步带着我做。') {
        assert.match(system, /每轮只引导一个最小步骤/)
        assert.match(system, /答错留在这一步，没理解就降低难度，答对才前进一小步/)
        assert.match(system, /不把同一道题当新变式/)
        assert.doesNotMatch(system, /\[AI_COACH_QUESTION\]|本轮是只给提示的请求/)
        assert.deepEqual(tools, [])
      } else {
        if (text.startsWith('不要只给') || text.startsWith('不用一步')) assert.doesNotMatch(system, /本轮仅给一个必要线索|本轮逐步引导/)
        assert.match(system, /OUT-16｜/)
        assert.doesNotMatch(system, /本轮是只给提示的请求/)
        assert.match(system, /\[AI_COACH_QUESTION\]/)
        assert.deepEqual(tools, agent ? ['present_learning_ui'] : [])
      }
    })
  }
}

test('错题提示轮拒绝模型自行发起的有效出卡调用，后续仍不开放工具', async t => {
  const key = 'WRONG_COACH_PRESENTATION_V1_ENABLED'
  const previous = process.env[key]
  t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
  process.env[key] = 'true'
  const requests = await practiceRequests(true, '给点提示', true)
  assert.ok(requests.every(request => !request.tools?.length))
  const receipt = requests[1].messages.at(-1)
  assert.equal(receipt?.role, 'tool')
  assert.equal(receipt?.tool_call_id, 'call-1')
  assert.deepEqual(JSON.parse(String(receipt?.content)), { error: 'unknown_tool' })
})

test('未闭合公式、只有标题和过短内容不保存成完整地图', async () => {
  for (const content of ['### 观察条件\n\n### 找到关系\n\n### 得出最终结论', '只有答案', '先将已知量代入，得到关键等式，然后整理：\n\n$$x+1=2']) {
    const { service } = fixture(content)
    const events: any[] = []
    await assert.rejects(async () => {
      for await (const event of service.learningMapStream({ difficulty: 3 })) events.push(event)
    }, /学习地图内容不完整/)
    assert.equal(events.some(event => event.type === 'completed'), false)
  }
})

test('四题型生成示例使用合法JSON，不把参考答案或解析放进学生题卡', () => {
  const cards = [...AI_COACH_INTERACTIVE_QUESTION_PROMPT.matchAll(/\[AI_COACH_QUESTION\]([\s\S]*?)\[\/AI_COACH_QUESTION\]/g)].map(match => JSON.parse(match[1]))
  assert.deepEqual(new Set(cards.map(card => card.type)), new Set(['single_choice', 'multiple_choice', 'true_false', 'fill_blank']))
  for (const card of cards) {
    assert.match(card.id, /^[A-Za-z0-9:_-]{1,100}$/)
    assert.ok(card.stem.length > 0 && card.stem.length <= 2000)
    assert.ok(!('correctAnswer' in card) && !('analysis' in card) && !('rubric' in card))
    if (card.type.endsWith('choice')) assert.deepEqual(card.options.map((option: any) => option.label), ['A', 'B', 'C', 'D'])
    if (card.blanks) assert.equal(new Set(card.blanks.map((blank: any) => blank.id)).size, card.blanks.length)
  }
})
