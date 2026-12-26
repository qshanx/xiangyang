import { execFile } from 'node:child_process'
import { createServer } from 'node:http'
import { promisify } from 'node:util'
import { resolve } from 'node:path'
import { syntheticAgentEvidence } from './fixtures/coach-agent-evidence'
import 'reflect-metadata'
import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { Prisma } from '@prisma/client'
import { Reflector } from '@nestjs/core'
import { AiModelsController } from '../src/ai-models/ai-models.controller'
import { AiModelsService } from '../src/ai-models/ai-models.service'
import { ActiveRoleGuard } from '../src/auth/guards/active-role.guard'
import { ACTIVE_ROLE_KEY } from '../src/auth/decorators/active-role.decorator'
import { PERMISSION_KEY } from '../src/auth/decorators/permission.decorator'
import { CoachAgentRunner, CoachToolCallCollector, COACH_AGENT_LIMITS, coachToolFingerprint, type CoachAgentRun, type CoachAgentEvent } from '../src/learning-core/coach-agent/coach-agent-runner'
import { sideComparison, triangleRanges } from '../src/rag/triangle-side-relation'
import { readingTool, COACH_LINKED_SCENE_TOOL, COACH_READING_TOOL, COACH_SEARCH_TOOL, COACH_UI_TOOL } from '../src/learning-core/coach-agent/coach-agent-tools'
import { compileScene, matchesMotionReading } from '../src/learning-core/coach-agent/diagram/coachScene'
import { PHOTO_PAGE_AGENT_TOOLS } from '../src/student/photo-study/photo-agent-tools'
import { AI_COACH_AGENT_INTERACTIVE_QUESTION_PROMPT, AI_COACH_INTERACTIVE_QUESTION_PROMPT } from '../src/rag/ai-learning-coach.prompt'
import { modelAgentFingerprint, readVerifiedCoachAgentCapability, readVerifiedCoachAgentBinding, sameCoachAgentBinding } from '../src/learning-core/coach-agent/coach-agent-capability'
import type { ChatCompletionPort, ChatCompletionRequest, ChatCompletionStreamEvent } from '../src/learning-core/ports/chat-completion.port'
import { HttpChatCompletionAdapter } from '../src/learning-core/adapters/ai-gateway/http-chat-completion.adapter'
import { probeCoachAgentCapability } from '../src/ai-models/coach-agent-capability-probe'
import { ChatGatewayRouting } from '../src/learning-core/adapters/ai-gateway/chat-gateway-routing'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { coachCalculator } from '../src/student/coach-calculator'
import { LlmService } from '../src/rag/llm.service'
import { coachAgentHistory, coachAgentJson, newCoachAgentState } from '../src/student/coach-agent-state'

const revision = 'a'.repeat(64)
test('Agent practice instructions route diagrams through the tool while legacy prompts keep fenced diagrams', () => {
  assert.match(AI_COACH_AGENT_INTERACTIVE_QUESTION_PROMPT, /先通过 present_learning_ui 工具绘制图形/)
  assert.doesNotMatch(AI_COACH_AGENT_INTERACTIVE_QUESTION_PROMPT, /输出一张完整的 `geometry`/)
  assert.match(AI_COACH_INTERACTIVE_QUESTION_PROMPT, /输出一张完整的 `geometry`/)
})
const card = { layout: 'stack' as const, blocks: [{ id: 'choice', type: 'choice' as const, purpose: 'diagnostic' as const, prompt: '哪里卡住了？', options: [{ id: 'one', label: '题意' }, { id: 'two', label: '步骤' }] }] }
const presentation = { ...card, id: 'present-1', version: 1 as const, afterTextOffset: 0, status: 'active' as const, submissions: [] }
const callEvents = (name: string, input: unknown, id = 'call-1'): ChatCompletionStreamEvent[] => [
  { content: '', toolCallDeltas: [{ index: 0, id, function: { name, arguments: JSON.stringify(input).slice(0, 8) } }] },
  { content: '', toolCallDeltas: [{ index: 0, function: { arguments: JSON.stringify(input).slice(8) } }] },
  { content: '', finishReason: 'tool_calls' },
]
function scripted(rounds: ChatCompletionStreamEvent[][]) {
  const requests: ChatCompletionRequest[] = []
  const port: ChatCompletionPort = { complete: async () => { throw new Error('unexpected completion') }, async *stream(request) {
    requests.push(structuredClone({ ...request, signal: undefined })); const events = rounds.shift(); assert.ok(events)
    for (const event of events) yield { model: 'synthetic-v1', ...event }
  } }
  return { port, requests }
}
function input(execute: CoachAgentRun['execute']): CoachAgentRun {
  return { runId: 'run-1', modelAlias: 'coach', routeRevision: revision, actualModel: 'synthetic-v1', messages: [{ role: 'user', content: '解释一下。' }], tools: [COACH_UI_TOOL, COACH_SEARCH_TOOL], maxTokens: 1000, execute }
}
async function collect(events: AsyncIterable<CoachAgentEvent>) { const result: CoachAgentEvent[] = []; for await (const event of events) result.push(event); return result }

test('学生未给数字时，教练自举的数值例子也在展示前逐项验算', async () => {
  const question = '请举例说明加法交换律。例子里写出完整的数值等式，等号右边要给出得数。'
  const c = coachCalculator(question)
  const valid = '例如，3 + 5 = 8，5 + 3 = 8。'
  const wrong = '例如，3 + 5 = 8，5 + 3 = 9。'
  assert.equal(c.checkText(valid), valid)
  assert.match(c.checkText(wrong), /还没能核实/)
  const explanation = coachCalculator('请解释关键关系').filter()
  const prose = '中间项为两数乘积的两倍，即 $2ab$。'
  assert.equal(explanation(prose), prose)
  assert.equal(explanation('再看 2+3=9。'), '')
  assert.match(explanation('', true), /还没能核实/)
  const filter = c.filter()
  assert.equal(filter('先交换加数。'), '先交换加数。')
  for (const ch of wrong) assert.doesNotMatch(filter(ch), /9/)
  assert.match(filter('', true), /还没能核实/)
  for (const viaTool of [false, true]) for (const text of [valid, wrong]) {
    const parts: ChatCompletionStreamEvent[] = viaTool ? callEvents('reply_in_text', { text })
      : [{ content: text.slice(0, 3) }, { content: text.slice(3, -2) }, { content: text.slice(-2), finishReason: 'stop' }]
    const ctx = viaTool ? desktopRun() : input(async () => assert.fail())
    const events = await collect(new CoachAgentRunner(scripted([parts]).port).run({
      ...ctx, calculator: c, messages: [ctx.messages[0], { role: 'user', content: question }],
    }))
    const done = events.at(-1)!
    assert.ok(done.type === 'completed')
    const streamed = events.map(e => e.type === 'text_delta' ? e.text : '').join('')
    assert.equal(streamed, done.content)
    assert.doesNotMatch(streamed + JSON.stringify(done.messages), /5 \+ 3 = 9/)
    if (text === valid) assert.equal(streamed, valid)
    else assert.match(streamed, /还没能核实/)
  }
})

test('查教材和配图前说过的引导语不会关闭后续举例核算，画面与保存一致', async () => {
  const question = '请举例讲讲加法交换律。'
  const wrong = '3+5=9。'
  const intro = '先看例子。'
  for (const search of [true, false]) {
    const first = search ? callEvents(COACH_SEARCH_TOOL.name, { query: '加法交换律' })
      : callEvents('draw_interactive_scene', { title: '图示', explanation: wrong,
        param: ['n', 1, 10, 5, '步长'], views: [{ axes: ['横轴', '纵轴'], marks: [['plot', 'n']] }] })
    const fake = scripted([[{ content: intro }, ...first], [{ content: wrong, finishReason: 'stop' }]])
    // A lookup-capable turn allows an introduction before a drawing.
    // The single UI tool protocol requires a tool choice before any prose.
    const ctx = search ? input(async () => ({ output: { excerpts: ['合成例题'] } }))
      : { ...desktopRun(), tools: [COACH_UI_TOOL, COACH_SEARCH_TOOL] }
    const events = await collect(new CoachAgentRunner(fake.port).run({
      ...ctx, calculator: coachCalculator(question, undefined, search),
      messages: [ctx.messages[0], { role: 'user', content: question }],
    }))
    const done = events.at(-1)!
    assert.ok(done.type === 'completed')
    const rendered = events.map(e => e.type === 'text_delta' ? e.text : '').join('')
    assert.equal(rendered, done.content)
    assert.match(rendered, /^先看例子。.*还没能核实/)
    assert.ok(!JSON.stringify(events).includes(wrong))
  }
})

test('合并同类项只核算可确定的系数和，不把待解方程当作恒等式', () => {
  const c = coachCalculator('为什么 x^2+10x+25=(x+5)^2？')
  for (const correct of ['5x+5x=10x', '-7x-7x=-14x', 'x+x=2x', '10x=5x+5x', '5\\cdot x + 5x = 10x']) {
    assert.equal(c.checkText(correct), correct)
  }
  for (const incorrect of ['5x+5x=11x', '-7x-7x=14x', 'x+x=3x', '11x=5x+5x', '5\\cdot x + 5x = 11x']) {
    assert.match(c.checkText(incorrect), /还没能核实/)
  }
  const solve = coachCalculator('解方程 2x+3x=6x')
  for (const line of ['2x+3x=6x', '6x=2x+3x', '5x=6x', 'x=0']) assert.equal(solve.checkText(line), line)
})

test('展开式中的乘积与常数也经数值代入核验，不把待解方程或无关例题当恒等式', () => {
  const c = coachCalculator('为什么 x^2-14x+49=(x-7)^2？')
  const correct = '$(x-7)^2=x^2-2\\cdot x\\cdot 7+7^2=x^2-14x+49$。'
  assert.equal(c.checkText(correct), correct)
  for (const bad of [
    correct.replace('14x', '15x'), correct.replace('49', '48'),
    correct.replace('2\\cdot', '3\\cdot'), correct.replace('7^2', '8^2'),
    'x²−14x+49=x²−2×x×7+7²=x²−13x+49',
    '(x-7)^2 = x^{2}-14x+50', 'x²−14x+49=(x−7)(x−6)',
    'x²−2×x×8+7²=x²−14x+7²=x²−14x+49',
    'x²−2×x×8+7²=x²−14x+7²。再合并，x²−14x+7²=x²−14x+49。',
  ]) assert.match(c.checkText(bad), /还没能核实/, bad)
  for (const other of ['另外，方程 x+3=2x 只在特定的值成立。', '再看方程 (x−7)²=x，它只对特定的 x 成立。',
    'x²−2×x×7+7²=x²−14x+7²=x²−14x+49', '求解 x=(x−7)^2。']) {
    assert.equal(c.checkText(other), other)
  }
  const solve = coachCalculator('解方程 x^2=2x')
  assert.equal(solve.checkText('x^2=2x，所以 x=0 或 x=2。'), 'x^2=2x，所以 x=0 或 x=2。')
})

test('无等号的代数式仍核验展开和系数，保留数字运算和单位', () => {
  for (const q of ['将 x^2-14x+49 因式分解', '分解因式 $x^{2} - 14x + 49$', 'x²−14x+49 怎么分解？']) {
    const c = coachCalculator(q)
    const factor = 'x^2-14x+49=(x-7)^2'
    assert.equal(c.checkText(factor), factor, q)
    assert.match(c.checkText('x^2-14x+49=(x-6)^2'), /还没能核实/)
    assert.match(c.checkText('7×7=48。' + factor), /还没能核实/)
    assert.equal(c.canCalculate, false)
  }
  const expanded = coachCalculator('展开 (x+4)^2')
  assert.match(expanded.checkText('(x+4)^2=x^2+9x+16'), /还没能核实/)
  assert.equal(coachCalculator('3m 和 4m 相加是多少米？').canCalculate, true)
  assert.equal(coachCalculator('A 组 2、4，B 组 3、5，分别求平均数').canCalculate, true)
  assert.equal(coachCalculator('Unit 8 每本 13 元，买 9 本多少钱？', undefined, true).canCalculate, true)
  assert.equal(coachCalculator('7/9 和 5/6 谁大？').canCalculate, true)
})

test('一元一次不等式由原式移项、除法和比较求解，不沿用模型写的数字或验算', () => {
  for (const [question, solution, sign] of [
    ['解不等式 2x+3>7', 'x>2', '方向不变'],
    ['解不等式 7<2x+3', 'x>2', '反向'],
    ['解不等式 7−2x ≥ 3', 'x≤2', '反向'],
    ['解 7 - 2x <= 3', 'x≥2', '反向'],
    ['解不等式 1<2x+3<7', '-1<x<2', '反向'],
    ['解 1≤2x+3<7', '-1≤x<2', '反向'],
    ['解 3x+1>2', 'x>1/3', '方向不变'],
    ['解 3x+5<5x+1', 'x>2', '反向'],
  ]) {
    const c = coachCalculator(question)
    const reply = c.checkText(solution)
    assert.ok(reply.endsWith('$' + solution + '$'), question + reply)
    assert.ok(reply.includes(sign), question + reply)
    for (const raw of ['x>3', '求解不等式要先移项，你试试看？', '7-3=5，所以 x<2。',
      '**第二步：两边同时除以 2**（$2>0$，不等号方向不变）\n\n$$x>2$$',
      '取 $x=1$，左边 $2\\times1+3=5>7$，不成立，符合 $x>2$ 的范围。',
      '取 $x=3$，左边 $7-6=1$，不满足 $1\\ge 3$，与解集一致。']) {
      assert.equal(c.checkText(raw), reply)
    }
  }
  const hint = coachCalculator('解不等式 2x+3>7，只给提示，不要说答案。')
  assert.doesNotMatch(hint.checkText('x>2'), /解集|x>2/)
  assert.doesNotMatch(coachCalculator('解不等式 2x+3>7，只要答案').checkText('x>2'), /移项/)
  assert.doesNotMatch(coachCalculator('解不等式 x^2>4').checkText('先看二次项。'), /移项合并/)
})

test('应用题内的符号片段不能屏蔽题面数量或启用纯代数回答', () => {
  const c = coachCalculator('三角形两边长为3和4，第三边 x 能否满足 x>7？')
  assert.ok(c.canCalculate)
  assert.match(c.checkText('可以，第三边能大于7。'), /还没能核实/)
  assert.match(c.render('{"triangleSide":{"sides":[3,4],"target":7}}'), /共线/)
  for (const question of ['三角形两边长为3和4，用 a<x<b 表示第三边 x 的范围。', '三角形两边长为三和四，用 a<x<b 表示第三边 x 的范围。']) {
    const tool = coachCalculator(question)
    assert.ok(tool.canCalculate)
    assert.match(tool.render('{"triangleSide":{"sides":[3,4]}}'), /1 < x < 7/)
  }
})

test('解方程时单侧变量不参与纯数字运算，独立数值步骤仍须核实', () => {
  for (const question of ['解方程 2x+3=7', '解方程 7=2x+3', '解方程 2x=4', '2×x + 3 = 7，求 x']) {
    const c = coachCalculator(question)
    const answer = '先移项。7-3=4，所以 2x=4，x=2。'
    assert.equal(c.checkText(answer), answer, question)
    assert.equal(c.checkText('x=2'), 'x=2')
    assert.match(c.checkText('x=3'), /还没能核实/)
    for (const math of ['\\boxed{x=3}', 'x=\\boxed{3}', '\\mathbf{\\boxed{x=3}}', '\\boxed{7-3=5}']) {
      assert.match(c.checkText(math), /还没能核实/, math)
    }
    const valid = '\\boxed{x=2}'
    assert.equal(c.checkText(valid), valid)
    assert.match(c.checkText('7-3=5，所以 x=2.5。'), /还没能核实/, question)
  }
  assert.match(coachCalculator('计算 3+4=6 对吗').checkText('正确。'), /不成立/)
})

test('百分数只格式化一次，题目中的实际乘数不因括号或末尾 100 消失', () => {
  const convert = (question: string, expression: string) => coachCalculator(question)
    .render(JSON.stringify({ expressions: [expression], percent: true }))
  for (const expr of ['0.03*100', '(0.03*100)', '100×0.03']) {
    assert.ok(convert('某数为0.03，扩大100倍后用百分数表示。', expr).endsWith('= **300%**'), expr)
  }
  assert.equal(convert('有80人，其中20人参加。求参加人数占比。', '20/80'), '20÷80 = **25%**')
  assert.equal(convert('0.03 用百分数表示是多少？', '0.03'), '0.03 = **3%**')
  assert.equal(convert('0.03 用百分数表示是多少？', '0.03*100'), '0.03 = **3%**')
  const scaled = coachCalculator('某数为0.03，扩大100倍后用百分数表示。')
  assert.match(scaled.calculationOnly!, /percent:true/)
  assert.equal(coachCalculator('百分数是什么意思？').calculationOnly, undefined)
  assert.equal(coachCalculator('0.03 用百分数表示，先只给提示。').calculationOnly, undefined)
  assert.equal(scaled.render('{"expressions":["0.03*100","0.03*100*100"],"percent":true}'), '0.03×100 = **300%**')
  assert.equal(scaled.render('{"expressions":["0.03*100","0.03*100/100"],"percent":true}'), '0.03×100 = **300%**')
  for (const expr of ['0.03*100/100', '(100*0.03)*100', '100*(0.03*100)']) {
    assert.equal(scaled.render(JSON.stringify({ expressions: [expr], percent: true })), '0.03×100 = **300%**')
  }
  assert.equal(convert('0.03 缩小 100 倍后用百分数表示。', '(0.03/100)*100'), '0.03÷100 = **0.03%**')
  assert.equal(convert('0.3 放大 4 倍后用百分数表示。', '0.3*4/100'), '0.3×4 = **120%**')
  assert.equal(convert('0.03×100 用百分数表示。', '(0.03*100)/100'), '0.03×100 = **300%**')
  assert.equal(convert('0.03×100÷100 用百分数表示。', '0.03*100/100'), '0.03×100÷100 = **3%**')
  assert.match(convert('某数为0.03，扩大100倍后用百分数表示。', '0.03*100/100+1'), /还没能核实/)
  assert.match(scaled.render('{"expressions":["0.03*100","0.03*100*100+1"],"percent":true}'), /还没能核实/)
  assert.match(convert('有80人，其中20人参加。求参加人数占比。', '20/80*100'), /还没能核实/)
})

test('显式标注的单项组按一个样本计算，不丢行、不补零、不把单价当组', () => {
  const a = { name: '甲组', values: [2, 4, 6] }, b = { name: '乙组', values: [5] }
  for (const [source, series] of [
    ['甲组 2、4、6，乙组 5。求两组平均数，用表格展示。', [a, b]],
    ['乙组为5，甲组为2、4、6。列表比较平均数、中位数和总体方差。', [b, a]],
    ['比较甲组和乙组：甲组 2、4、6，乙组 5。求平均数。', [b, a]],
    ['甲组 2、4、6，乙组只有 5。求平均数。', [a, b]],
    ['甲组 2、4、6，乙组数据为：5。求平均数。', [a, b]],
  ] as const) {
    const c = coachCalculator(source)
    const plan = { series, columns: ['mean', 'median', 'variance'], table: true }
    const result = c.render(JSON.stringify(plan))
    assert.ok(result.includes('| 乙组 | 5 | — | — | 5 | 5 | 0 |'), result)
    assert.ok(result.includes('| 甲组 | 2 | 4 | 6 | 4 | 4 |'), result)
    assert.match(c.render(JSON.stringify({ ...plan, series: [a] })), /还没能核实/)
    assert.equal(c.render(JSON.stringify({ ...plan, series: [...series].reverse() })), result)
    assert.match(c.render(JSON.stringify({ ...plan, series: [{ ...a, values: [5] }, { ...b, values: [2, 4, 6] }] })), /还没能核实/)
    const findings = c.render(JSON.stringify({ ...plan, findings: true }))
    assert.match(findings, /相邻增量.*甲组 2/)
    assert.doesNotMatch(findings, /乙组 ，/)
  }
  const both = coachCalculator('甲组 2，乙组 5。求平均数。')
    .render(JSON.stringify({ series: [{ ...a, values: [2] }, b], columns: ['mean'], table: true }))
  assert.ok(both.includes('| 甲组 | 2 | 2 |') && both.includes('| 乙组 | 5 | 5 |'), both)
  assert.equal(coachCalculator('每本书13元，买9本，求总价。').render('{"expressions":["13*9"],"unit":"元"}'), '13×9 = **117** 元')
})

test('已核教材开场只显示一次，正文和调用前的片段不能绕过计算工具', async () => {
  const textbookOpening = '教材依据：任意两边的和大于第三边。[S1]\n\n'
  const question = '三根木棒长3、4、8，能围成三角形吗？'
  for (const valid of [false, true]) {
    const { port, requests } = scripted([[{ content: '3+4=' }, { content: '8，第三边可以取8。' },
      ...valid ? callEvents('calculate', { triangleSide: { sides: [3, 4], target: 8 } }) : [{ content: '', finishReason: 'stop' } as const]]])
    const run = { ...input(async () => assert.fail()), textbookOpening,
      calculator: coachCalculator(question, undefined, true), messages: [{ role: 'user' as const, content: question }] }
    const events = await collect(new CoachAgentRunner(port).run(run))
    const done = events.at(-1)
    assert.ok(done?.type === 'completed')
    const visible = events.map(e => e.type === 'text_delta' ? e.text : '').join('')
    assert.ok(requests[0].tools?.some(t => t.function.name === 'calculate'))
    assert.equal(done.content, textbookOpening + visible)
    assert.doesNotMatch(done.content + JSON.stringify(done.messages), /3\+4=8|第三边可以取8/)
    assert.match(visible, valid ? /1 < 第三边 < 7/ : /还没能核实/)
  }
})

test('运算参数代表整道题，不能用题中的分数覆盖倒数或其他外层运算', async () => {
  assert.equal(coachCalculator('3+4=？').render('{"expressions":["3*4"]}'), '3+4 = **7**')
  for (const [question, expression, expected] of [
    ['求 3/4 的倒数', '4/3', '4/3'],
    ['求下面这个数的倒数：3/4', '1/(3/4)', '4/3'],
    ['(3+4) 的相反数是多少？', '-(3+4)', '-7'],
  ]) {
    const calculator = coachCalculator(question)
    const fake = scripted([callEvents('calculate', { expressions: [expression] })])
    const events = await collect(new CoachAgentRunner(fake.port).run({
      ...input(async () => assert.fail('不应走展示工具')), calculator,
      messages: [{ role: 'user', content: question }],
    }))
    const text = events.map(e => e.type === 'text_delta' ? e.text : '').join('')
    assert.ok(text.endsWith('**' + expected + '**'), text)
    assert.equal(events.find(e => e.type === 'completed')?.content, text)
    assert.match(calculator.checkText('答案就是 0.75。'), /还没能核实/)
    assert.match(calculator.checkText('答案是 4/3。'), /还没能核实/)
  }
})

test('错题里数值相同不等于引用原答，只有明确回看才核算旧题', () => {
  const original = { title: '求 3+4 的和。', studentOriginalAnswer: '6' }
  for (const [question, expression, expected] of [
    ['求6的倒数', '1/6', '1/6'], ['求六的倒数', '1/6', '1/6'], ['求 6 的平方', '6*6', '36'],
    ['刚才那题先不聊了，求二的倒数', '1/2', '0.5'],
  ]) {
    const c = coachCalculator(question, undefined, false, original)
    const answer = c.render(JSON.stringify({ expressions: [expression] }))
    assert.ok(answer.endsWith('**' + expected + '**'), answer)
    assert.match(c.render('{"original":true,"expressions":["3+4"]}'), /还没能核实/)
    const unchecked = c.checkText('答案是 7。')
    assert.ok(unchecked.includes('还没能核实') || unchecked.endsWith('**' + expected + '**'), unchecked)
  }
  for (const question of ['我写的6错在哪里？', '请再核对一遍原答', '请帮我重新算一遍原题，看看我写对了吗？']) {
    const c = coachCalculator(question, undefined, false, original)
    assert.equal(c.render('{"original":true,"expressions":["3+4"]}'), '3+4 = **7**\n\n原答 6 与核算结果不一致。')
  }
})

test('各组按自身样本量统计，表格只补占位符，不补数或强行配对', () => {
  const series = [{ name: '甲组', values: [2, 4, 6] }, { name: '乙组', values: [3, 5] }]
  const q = '甲组 2、4、6，乙组 3、5。求两组平均数，用表格展示。'
  const c = coachCalculator(q)
  const plan = { series, columns: ['mean'], table: true }
  const result = c.render(JSON.stringify(plan))
  for (const unlabelled of [q + '分别说明发现。', q.replace('5。求', '5 分别求'), '单位：分钟。' + q]) {
    assert.equal(coachCalculator(unlabelled).render(JSON.stringify({ ...plan, unit: '分', findings: true })),
      c.render(JSON.stringify({ ...plan, findings: true })))
  }
  for (const labelled of [q.replace('3、5。', '3、5 分。'), '两组成绩（单位：分）。' + q]) {
    assert.match(coachCalculator(labelled).render(JSON.stringify({ ...plan, unit: '分', findings: true })), /极差.*4、2 分/)
  }
  assert.match(result, /\| 甲组 \| 2 \| 4 \| 6 \| 4 \|/)
  assert.match(result, /\| 乙组 \| 3 \| 5 \| — \| 4 \|/)
  assert.match(c.render(JSON.stringify({ ...plan, series: [series[0], { name: '乙组', values: [3, 5, 0] }] })), /还没能核实/)
  const facts = c.render(JSON.stringify({ ...plan, formula: true, findings: true }))
  assert.doesNotMatch(facts, /甲组减乙组/)
  assert.ok(facts.includes('\\frac{') && facts.includes('}{n}'))
  const reversed = coachCalculator('乙组 3、5，甲组 2、4、6。求平均数、中位数和方差，列表示意并说明发现。')
    .render(JSON.stringify({ ...plan, series: [...series].reverse(), columns: ['mean', 'median', 'variance'], findings: true }))
  assert.match(reversed, /\| 乙组 \| 3 \| 5 \| — \| 4 \| 4 \| 1 \|/)
  assert.match(reversed, /乙组 4 = 4，甲组 4 = 4/)
  const practice = coachCalculator(q + '平均数留空。').render(JSON.stringify({ ...plan, findings: true }))
  assert.match(practice, /乙组 \| 3 \| 5 \| — \| 待求/)
  assert.doesNotMatch(practice, /极差|相差/)
})

test('带前言的查书轮不能解除数值核验，最后一轮也能用计算工具并禁止再次查书', async () => {
  for (const content of ['教材中每本 13 元，买 9 本需要多少钱？', '教材中每本十三元，买九本需要多少钱？']) {
    assert.match(coachCalculator(content, undefined, true).checkText('共需 118. 请核对。'), /还没能核实/)
    for (const count of [1, 3]) {
      const lookups = Array.from({ length: count }, (_, i) =>
        [{ content: '我先查阅教材。' }, ...callEvents(COACH_SEARCH_TOOL.name, { query: content }, 'lookup-' + i)])
      for (const useTool of [false, true]) {
        const fake = scripted([...lookups, useTool ? callEvents('calculate', { expressions: ['13*9'], unit: '元' })
          : [{ content: '13×9=118元。', finishReason: 'stop' }]])
        const events = await collect(new CoachAgentRunner(fake.port).run({
          ...input(async () => ({ output: { excerpts: ['合成例题'] } })), calculator: coachCalculator(content, undefined, true),
          independentQuestion: true, sceneSystem: () => '可用图示',
          messages: [{ role: 'system', content: '教学约定' }, { role: 'user', content }],
        }))
        const done = events.at(-1)
        assert.ok(done?.type === 'completed')
        const visible = events.map(e => e.type === 'text_delta' ? e.text : '').join('')
        assert.equal(visible, done.content)
        assert.doesNotMatch(JSON.stringify(done.messages) + visible, /118|我先查阅教材/)
        assert.match(visible, useTool ? /13×9 = \*\*117\*\* 元/ : /还没能核实/)
        const last = fake.requests.at(-1)!
        assert.ok(last.tools?.some(t => t.function.name === 'calculate'))
        assert.match(String(last.messages.at(-1)?.content), /回到学生的原问题.*调用 calculate.*缺口/)
        assert.doesNotMatch(JSON.stringify(done.messages), /回到学生的原问题/)
        assert.equal(fake.requests[0].messages.at(-1)?.content, content)
        if (count === 3) {
          assert.deepEqual(last.tools!.map(t => t.function.name), ['calculate'])
          assert.equal(last.toolChoice, 'auto')
        }
      }
    }
  }
})

test('查书后没有足够的原数时仍可询问缺失条件，不能用单元号代替', async () => {
  const content = 'Unit 8 中每本书 13 元，没给买书的数量。能确定一共要付多少钱吗？'
  const calculator = coachCalculator(content, undefined, true)
  assert.match(calculator.render('{"expressions":["13*8"]}'), /还没能核实/)
  const question = '缺少购买数量。你买了多少本书？'
  const fake = scripted([callEvents(COACH_SEARCH_TOOL.name, { query: content }), [{ content: question, finishReason: 'stop' }]])
  const events = await collect(new CoachAgentRunner(fake.port).run({
    ...input(async () => ({ output: { excerpts: ['每本书 13 元。'] } })), calculator,
    messages: [{ role: 'user', content }],
  }))
  const done = events.at(-1)
  assert.ok(done?.type === 'completed')
  assert.equal(done.content, question)
  assert.doesNotMatch(JSON.stringify(done.messages), /回到学生的原问题/)
})

test('汉字数量可以用阿拉伯数字复述，教学举例不被当作口算', () => {
  for (const [content, answer] of [['三角形有几个角？', '三角形有3个角。'], ['请举三个多音字。', '这3个字是行、长、重。'],
    ['请举三个多音字。', '1. 行\n2. 长\n3. 重']]) {
    assert.equal(coachCalculator(content).checkText(answer), answer)
  }
})

test('漏传结果单位时仅补上题面明确要求的最终单位', () => {
  const price = coachCalculator('一件衣服原价 320 元，先降价 25%，再涨价 10%。现在多少元？')
  assert.equal(price.render('{"expressions":["320*(1-25/100)","320*(1-25/100)*(1+10/100)"]}'),
    '320×(1-25÷100) = **240**\n\n320×(1-25÷100)×(1+10÷100) = **264** 元')
  assert.equal(coachCalculator('2.75 千米合多少米？').render('{"expressions":["2.75*1000"]}'), '2.75×1000 = **2750** 米')
  assert.equal(coachCalculator('买了 20 元的书，占 80 元的百分之几？').render('{"expressions":["20/80"],"percent":true}'),
    '20÷80 = **25%**')
})

test('计算工具按精确根式的符号和分母舍入，只在指定精度时取近似值', () => {
  for (const [q, expr, ending] of [
    ['√2，保留两位小数', 'sqrt(2)', '≈ **1.41**'],
    ['-√2，保留三位小数', '-sqrt(2)', '≈ **-1.414**'],
    ['√(2/3)，保留4位小数', 'sqrt(2/3)', '≈ **0.8165**'],
    ['√0.25，保留两位小数', 'sqrt(0.25)', '= **0.50**'],
    ['√2', 'sqrt(2)', '= **√(2)**'],
  ]) {
    const c = coachCalculator(q)
    const answer = c.render(JSON.stringify({ expressions: [expr] }))
    assert.ok(answer.endsWith(ending), answer)
    assert.ok(c.checkText('答案是 2。').endsWith(ending))
  }
  assert.match(coachCalculator('√(-2)，保留两位小数').render('{"expressions":["sqrt(-2)"]}'), /还没能核实/)
})

test('裸单价不能当成总价，缺数量时追问，完整的计算仍须执行', () => {
  for (const cited of [true, false]) {
    const c = coachCalculator((cited ? 'Unit 8 中' : '') + '每本书 13 元，没给买书的数量。能确定一共要付多少钱吗？', undefined, cited)
    const clarify = c.render('{"expressions":["13"]}')
    assert.match(clarify, /数量/)
    assert.doesNotMatch(clarify, /13|还没能核实/)
    assert.equal(c.checkText('@calculate{"expressions":["13"],"unit":"元"}'), clarify)
    for (const invented of ['13*1', '1*13', '13*2', '13*13', '13+0']) {
      assert.equal(c.render(JSON.stringify({ expressions: [invented], unit: '元' })), clarify)
    }
    assert.match(c.render('{"expressions":["26"]}'), /还没能核实/)
    assert.match(c.render('{"expressions":["13*8"]}'), /还没能核实/)
  }
  for (const content of ['每本书13元一共要付多少钱？', '只说单价为13元，能算出总价吗？']) {
    const c = coachCalculator(content)
    const clarify = c.render('{"expressions":["13*1"],"unit":"元"}')
    assert.match(clarify, /数量/)
    assert.equal(c.checkText('还差一个条件：一共买了几本书？知道本数后，用 13 乘本数就是总价。'), clarify)
    assert.equal(c.checkText('一共买几本书？总价为 13 元。'), clarify)
    assert.match(c.checkText('一共买几本书？总价为 26 元。'), /还没能核实/)
  }
  assert.equal(coachCalculator('每本书 13 元，买一本多少钱？').render('{"expressions":["13*1"],"unit":"元"}'), '13×1 = **13** 元')
  const priced = coachCalculator('每盒 8 元，买 5 盒多少钱？')
  assert.equal(priced.render('{"expressions":["8*5"],"unit":"元"}'), '8×5 = **40** 元')
  assert.match(priced.render('{"expressions":["8"]}'), /还没能核实/)
  assert.equal(coachCalculator('每盒 8 元，单价翻倍后多少元？').render('{"expressions":["8*2"],"unit":"元"}'), '8×2 = **16** 元')
  assert.equal(coachCalculator('每盒 8 元，合多少角？').render('{"expressions":["8*10"],"unit":"角"}'), '8×10 = **80** 角')
  assert.match(coachCalculator('每盒 8 元，单价减半后多少元？').render('{"expressions":["8*2"],"unit":"元"}'), /还没能核实/)
  const change = coachCalculator('每盒8元，单价翻倍后多少角？')
  assert.match(change.render('{"expressions":["8*2"],"unit":"角"}'), /还没能核实/)
  assert.match(change.render('{"expressions":["8*2"],"unit":"元"}'), /还没能核实/)
  assert.equal(change.render('{"expressions":["8*2*10"],"unit":"角"}'), '8×2×10 = **160** 角')
  assert.equal(change.render('{"expressions":["8*2*10"]}'), '8×2×10 = **160** 角')
  assert.match(coachCalculator('我有 8 元。').render('{"expressions":["8"]}'), /还没能核实/)
})

test('词中的一不是读数，同一句中的价格、百分数和独立数字仍然受核验', () => {
  const explanation = coachCalculator('为什么经过同一个地方时刻会不同？')
  assert.ok(explanation.canCalculate)
  assert.match(explanation.render('{"expressions":["1*2"]}'), /还没能核实/)
  const item = coachCalculator('Unit 8 中每本 13 元，没说买几本。能算出总价吗？', undefined, true)
  const ask = '题目缺少购买数量这一必要条件，无法算出一共要付多少钱。请补充买了几本书。'
  assert.equal(item.checkText(ask), ask)
  const clarify = '这道题缺少一个必要条件：买书的数量。总价 = 每本书的价钱 × 数量，题目只给了单价，没有给数量，所以无法确定一共要付多少钱。请补充买了几本书，我再帮你算。'
  for (const cited of [true, false]) {
    const question = coachCalculator('每本书 13 元，没给买书的数量。能确定一共要付多少钱吗？', undefined, cited)
    assert.equal(question.checkText(clarify), clarify)
    const rate = '不能确定。总价 = 每本书的价钱 × 买书的数量，题目只给了每本书 13 元，没有给买了几本，缺少“数量”这个条件，所以算不出总价。请补充买书的数量。'
    assert.equal(question.checkText(rate), rate)
    for (const bad of ['每套书 13 元', '每本书 14 元', '每本书 13 角', '一共 13 元', '13 元', '每本书 13 元，总价为 13 元']) {
      assert.match(question.checkText(rate.replace('每本书 13 元', bad)), /还没能核实/)
    }
    const stream = question.filter()
    assert.equal(stream(clarify.slice(0, 9)) + stream(clarify.slice(9)) + stream('', true), clarify)
    for (const claim of ['总价 = 13 元。', '一共是一元。', '只买了一个。']) {
      assert.match(question.checkText(clarify + claim), /还没能核实/)
    }
  }
  for (const answer of ['一共要付一元。', '缺少这一条件，总价是 13 元。', '一共 13 元。', '一元。', '一共是百分之一。']) {
    assert.match(item.checkText(answer), /还没能核实/)
  }
})

test('题面有明确换算单位时不能因省略标签、中文副词或来源序号而丢失单位对', () => {
  for (const question of ['2天是几小时？', '2天一共是多少小时？', '请把2天换算成小时。', '用小时表示2天。', 'Unit 8 中，2天是几小时？']) {
    const c = coachCalculator(question, undefined, true)
    assert.equal(c.render('{"expressions":["2*24"]}'), '2×24 = **48** 小时', question)
    assert.match(c.render('{"expressions":["2*60"]}'), /还没能核实/, question)
    assert.match(c.render('{"expressions":["2*24"],"unit":"天"}'), /还没能核实/, question)
  }
})

test('纯显示精度的追问绑定原式，追加操作和精度时不能恢复旧结果', () => {
  for (const q of ['再保留3位小数', '请把刚才的结果保留三位小数。', '再保留3位小数吧',
    '麻烦将这个数精确到小数点后3位，谢谢！', '上一题的结果保留3位小数', '把前一道题的结果精确到小数点后3位。']) {
    const c = coachCalculator(q, '13/9')
    assert.equal(c.render('{"previous":true,"expressions":["1/9"]}'), '13÷9 ≈ **1.444**')
    assert.equal(c.render('{"previous":true,"expressions":["13*9"]}'), '13÷9 ≈ **1.444**')
    assert.equal(c.checkText('约为0.111。'), '13÷9 ≈ **1.444**')
  }
  const prior = coachCalculator('求上一题的倒数，保留两位小数。', '13/9')
  assert.match(prior.render('{"previous":true,"expressions":["9/13"]}'), /≈ [*][*]0[.]69[*][*]/)
  assert.match(prior.render('{"previous":true,"expressions":["1/9"]}'), /还没能核实/)
  const next = coachCalculator('一小时等于几分钟？', '13/9')
  assert.match(next.render('{"previous":true,"expressions":["1/9"]}'), /还没能核实/)
  assert.match(next.render('{"expressions":["1*60"],"unit":"分钟"}'), /[*][*]60[*][*] 分钟/)
  const count = coachCalculator('有一个苹果，翻倍后有几个？', '13/9')
  assert.match(count.render('{"expressions":["1*2"],"unit":"个"}'), /[*][*]2[*][*] 个/)
  const c = coachCalculator('求刚才结果的倒数，结果保留两位小数。', '13/9')
  assert.match(c.checkText('约 0.69。'), /还没能核实/)
  assert.match(c.render('{"previous":true,"expressions":["1/(13/9)"]}'), /≈ [*][*]0[.]69[*][*]/)
  assert.match(c.render('{"previous":true,"expressions":["1/9"]}'), /还没能核实/)
  assert.match(c.render('{"previous":true,"expressions":["13/9"]}'), /还没能核实/)
})

test('标准换算由题面的原单位和目标单位约束，常数不能挪用或反向套用', () => {
  for (const [q, expr, unit, expected] of [
    ['2天是多少小时？', '2*24', '小时', '48'],
    ['36 小时合多少天？', '36/24', '天', '1.5'],
    ['三周等于几天？', '3*7', '天', '21'],
    ['1.5 天是多少分钟？', '1.5*24*60', '分钟', '2160'],
    ['2.75 千米合多少米？', '2.75*1000', '米', '2750'],
    ['20 毫米折合几厘米？', '20/10', '厘米', '2'],
  ]) {
    const answer = coachCalculator(q).render(JSON.stringify({ expressions: [expr], unit }))
    assert.ok(answer.endsWith('**' + expected + '** ' + unit), answer)
  }
  for (const [q,expr,unit] of [
    ['2本书共多少元？', '2*24', '元'], ['2天合多少小时？', '2/24', '小时'],
    ['2天合多少小时？', '2*60', '小时'], ['2米合多少厘米？', '2*24', '厘米'],
  ]) assert.match(coachCalculator(q).render(JSON.stringify({ expressions: [expr], unit })), /还没能核实/)
})

test('追问用上轮原式作操作数，不能覆盖新运算或把无关数带进来', () => {
  const c = coachCalculator('求刚才结果的倒数', '13/9')
  assert.match(c.render('{"previous":true,"expressions":["1/(13/9)"]}'), /\*\*9\/13\*\*/)
  assert.match(c.render('{"previous":true,"expressions":["9/13"]}'), /\*\*9\/13\*\*/)
  assert.match(c.render('{"previous":true,"expressions":["1/19"]}'), /还没能核实/)
  assert.match(c.checkText('倒数还是 13。'), /还没能核实/)
  const rounded = coachCalculator('求刚才结果的倒数，保留两位小数。', '13/9，保留2位小数')
  assert.match(rounded.render('{"previous":true,"expressions":["1/(13/9)"]}'), /≈ \*\*0\.69\*\*/)
  assert.match(rounded.checkText('结果约 1.44。'), /还没能核实/)
  assert.match(coachCalculator('求刚才结果的相反数', '3+4').render('{"previous":true,"expressions":["-(3+4)"]}'), /\*\*-7\*\*/)
})

test('数值与输入相同也要核验数字结论，普通话术、量词、标点和分片不能放行', async () => {
  for (const [q,answer] of [
    ['有80人，其中20人参加。求参加人数占比。', '参加人数占比为20%。'],
    ['每本13元，买9本，求总价。', '总价为13元。'],
    ['每本十三元，买九本，求总价。', '总价是 十三 元。'],
    ['每本13元，买9本，求总价。', '13。'],
    ['有80人，其中20人参加。求参加人数占比。', '参加人数占比为２０％。'],
    ['六个苹果翻倍后有几个？', '有 6 个。'],
    ['有两个苹果，再买两个，求总数。', '两个。'],
  ]) {
    for (const cited of [false, true]) {
      const c = coachCalculator(q, undefined, cited)
      assert.match(c.checkText(answer), /还没能核实/, answer)
      const filter = c.filter()
      const emitted = [...answer].map(char => filter(char)).join('') + filter('', true)
      assert.equal(emitted, c.checkText(answer))
    }
  }
  const q = '有80人，其中20人参加。求参加人数占比。'
  const calculator = coachCalculator(q)
  assert.equal(calculator.render('{"expressions":["20/80"],"percent":true}'), '20÷80 = **25%**')
  const fake = scripted([[{ content: '参加人数占比为' }, { content: '20' }, { content: '%。', finishReason: 'stop' }]])
  const events = await collect(new CoachAgentRunner(fake.port).run({
    ...input(async () => assert.fail()), calculator, messages: [{ role: 'user', content: q }],
  }))
  const done = events.at(-1)
  assert.ok(done?.type === 'completed')
  assert.match(done.content, /还没能核实/)
  assert.doesNotMatch(JSON.stringify(events), /20%/)
})

test('单个中文数量也要核算，教材标签和量词均不能放行口算', () => {
  for (const [count, value] of [['六', 6], ['两', 2], ['一', 1]] as const) {
    for (const cited of [false, true]) {
      const q = (cited ? 'Unit 8 中' : '') + count + '个苹果翻倍后有多少个？'
      const calculator = coachCalculator(q, undefined, cited)
      const unchecked = '有' + (2 * value + 1) + '个。'
      assert.match(calculator.checkText(unchecked), /还没能核实/)
      assert.equal(calculator.hold, true)
      assert.match(calculator.checkText('有十三个。'), /还没能核实/)
      const filter = calculator.filter()
      const visible = [filter('有'), filter(unchecked.slice(1, 2)), filter(unchecked.slice(2)), filter('', true)].join('')
      assert.match(visible, /还没能核实/)
      assert.doesNotMatch(visible, /[0-9]/)
      const args = JSON.stringify({ expressions: [value + '*2'], unit: '个' })
      assert.equal(calculator.render(args), value + '×2 = **' + (2 * value) + '** 个')
    }
  }
  for (const measure of ['种', '道', '组', '条', '步']) {
    assert.match(coachCalculator('六' + measure + '翻倍后有多少' + measure + '？').checkText('有13' + measure + '。'), /还没能核实/)
  }
  const switched = coachCalculator('改聊语文，举三个多音字。', '甲组 2、4、6，乙组 3、5。求两组平均数。')
  for (const reply of [
    '三个常见的多音字：\n\n1. 长\n2. 行\n3. 重\n\n同一个字在不同词语里读音不同。',
    '长、行、重。一个字可以有两个读音。',
  ]) assert.equal(switched.checkText(reply), reply)
  assert.match(coachCalculator('六个苹果翻倍后有多少？').checkText('还是 6。'), /还没能核实/)
  const apples = coachCalculator('六个苹果翻倍后有多少个？')
  assert.match(apples.checkText('只有两个。'), /还没能核实/)
  assert.match(apples.checkText('还是六个。'), /还没能核实/)
  assert.match(apples.checkText('有6个。'), /还没能核实/)
  assert.equal(apples.render('{"expressions":["6*2"]}'), '6×2 = **12** 个')
  for (const cited of [false, true]) {
    const count = coachCalculator((cited ? 'Unit 8 中' : '') + '六个苹果翻倍后有多少个？', undefined, cited)
    for (const answer of ['有 6 个。', '有 6\n个。', '只有两 个。', '**6** 个。', '还是 6。', '有六（个）。']) {
      assert.match(count.checkText(answer), /还没能核实/)
    }
    const stream = count.filter()
    assert.equal(stream('有'), '')
    assert.equal(stream(' 6'), '')
    assert.equal(stream(' 个。'), '')
    assert.equal(stream('', true), count.checkText('有 6 个。'))
  }
  const teaching = coachCalculator('请举一个教材里的活动。', undefined, true).filter()
  assert.equal(teaching('例如'), '例如')
  const tail = teaching('练书法 [S') + teaching('1]。') + teaching('', true)
  assert.equal(tail, '练书法 [S1]。')
})

test('页码题号保留查书工具，含变量的恒等式保留教学解释', async () => {
  const reading = coachCalculator('每天读13页，4天共读多少页？')
  assert.equal(reading.render('{"expressions":["13*4"],"unit":"页"}'), '13×4 = **52** 页')
  assert.equal(coachCalculator('请给出 Unit 2 可点开的同版教材原页。', undefined, true).hold, false)
  const mixed = coachCalculator('Unit 8 中每本 13 元，买 9 本需要多少钱？', undefined, true)
  assert.equal(mixed.render('{"expressions":["13*9"],"unit":"元"}'), '13×9 = **117** 元')
  assert.match(mixed.render('{"expressions":["8*9"],"unit":"元"}'), /还没能核实/)
  assert.match(mixed.checkText('共需 118 元。'), /还没能核实/)
  const content = '请讲解第3页的第4题'
  const explanation = '第 3 页第 4 题先找出已知条件，再看题目让你求什么。'
  const fake = scripted([callEvents(COACH_SEARCH_TOOL.name, { query: content }), [{ content: explanation, finishReason: 'stop' }]])
  const events = await collect(new CoachAgentRunner(fake.port).run({
    ...input(async () => ({ output: { excerpts: ['合成例题'] } })), calculator: coachCalculator(content, undefined, true),
    messages: [{ role: 'user', content }],
  }))
  assert.ok(fake.requests[0].tools?.some(t => t.function.name === COACH_SEARCH_TOOL.name))
  assert.equal(events.find(e => e.type === 'completed')?.content, explanation)
  for (const question of ['为什么 x^2-14x+49=(x-7)^2？', '为什么 x ^ 2 - 14 x + 49 = ( x - 7 ) ^ 2？',
    '请讲解第3页的第4题', '比较第 3 章和第 4 章的重点']) {
    const service = coachCalculator(question)
    assert.ok(!service.terminal && !service.required, question)
    const reply = '看等号两边的结构，先辨认 x²、-14x 和 49。'
    assert.equal(service.checkText(reply), reply)
  }
})

test('代数讲解保留含变量的项，单独的数值计算逐个核对，错误等式不能流出或保存', async () => {
  const question = '为什么 x^2-14x+49=(x-7)^2？'
  const c = coachCalculator(question)
  const text = '先展开 $x^2-14x+49=(x-7)^2$，常数项为 $(-7)\\times(-7)=49$，中间项系数为 -7-7=-14。'
  assert.equal(c.checkText(text), text)
  for (const correct of ['展开后：\n- $7^2=49$', '1. $5+5=10$', '$$\n- 7 + 2 = -5\n$$', '\\[\n- 7 + 2 = -5\n\\]', '系数：$-2\\cdot 7 = -14$']) {
    assert.equal(c.checkText(correct), correct)
  }
  for (const valid of ['$$3\\quad+5=8$$', '$$3 +\\qquad 5=8$$', '$$3+5=8\\quad 4+4=8$$']) {
    assert.equal(c.checkText(valid), valid)
    assert.match(c.checkText(valid.replace('=8', '=9')), /还没能核实/)
  }
  for (const [operation, answer] of [['\\times', '15'], ['\\cdot', '15'], ['\\div', '0.6']]) {
    const formula = '$$3' + operation + '\\quad 5='
    assert.equal(c.checkText(formula + answer + '$$'), formula + answer + '$$')
    assert.match(c.checkText(formula + '5$$'), /还没能核实/)
  }
  for (const example of ['$2\\times 1\\times 5=10$（$x$ 的系数是 1）', '$2\\times 5$ = $10$']) {
    assert.equal(c.checkText(example), example)
    assert.match(c.checkText(example.replace('10', '12')), /还没能核实/)
  }
  const spaced = '$$0^2+10\\times 0+25=25,\\qquad (0+5)^2=5^2=25$$'
  for (const gap of ['\\qquad', '\\quad', '\\;', '\\,']) {
    const display = spaced.replace('\\qquad', gap)
    assert.equal(c.checkText(display), display)
    assert.match(c.checkText(display.replace('5^2=25', '5^2=24')), /还没能核实/)
  }
  const wrong = text.replace('=49$', '=48$')
  for (const reply of [wrong, text.replace('=-14。', '=-12。'), '取 x = 3+4 = 6。', '这里 2×3=6，另外 1÷0=1。',
    '常数项为 $$7^2=\n48$$。', '常数项为 $$7^2\n=48$$。', '常数项为 $7^2 &= 48$。', '$\\begin{aligned}7^2 &= 48\\end{aligned}$', '展开后：\n- $5+5=11$']) {
    assert.match(c.checkText(reply), /还没能核实/)
    const filter = c.filter()
    assert.equal(filter(reply.slice(0, -3)), '')
    assert.equal(filter(reply.slice(-3)), '')
    assert.equal(filter('', true), c.checkText(reply))
  }
  const fake = scripted([[{ content: wrong.slice(0, 15) }, { content: wrong.slice(15), finishReason: 'stop' }]])
  const events = await collect(new CoachAgentRunner(fake.port).run({
    ...input(async () => ({ output: {} })), calculator: c, messages: [{ role: 'user', content: question }],
  }))
  const last = events.at(-1)!
  assert.ok(last.type === 'completed')
  assert.equal(last.content, c.checkText(wrong))
  assert.equal(last.messages.at(-1)?.content, last.content)
  assert.equal(events.map(e => e.type === 'text_delta' ? e.text : '').join(''), last.content)
  assert.doesNotMatch(JSON.stringify(events), /48/)
})

test('留空练习不信任模型错填的待求列，隐藏答案也不能出现在发现和公式中', () => {
  const calculator = coachCalculator('甲组 2、3、4。平均值留空。')
  const request = { series: [{ name: '甲组', values: [2, 3, 4] }], table: true, columns: ['mean'], findings: true, formula: true }
  for (const columns of [undefined, []]) {
    const response = calculator.render(JSON.stringify({ series: request.series, columns, blanks: ['mean'] }))
    assert.match(response, /平均值.*\n.*\n.*2 \| 3 \| 4 \| 待求 \|$/)
  }
  const synonym = coachCalculator('甲组 2、3、4。平均数留空。')
  const overreach = synonym.render(JSON.stringify({ ...request, columns: ['sum', 'count'], blanks: ['总和'] }))
  assert.match(overreach, /平均值.*\n.*\n.*2 \| 3 \| 4 \| 待求 \|$/)
  assert.doesNotMatch(overreach, /总和|个数|极差/)
  for (const blanks of [['sum'], ['sum', 'mean'], ['mean'], ['平均值'], undefined]) {
    const reply = calculator.render(JSON.stringify({ ...request, blanks }))
    assert.match(reply, /平均值.*\n.*\n.*2 \| 3 \| 4 \| 待求 \|$/)
    assert.doesNotMatch(reply, /总和|增量|极差|\\frac/)
  }
})

test('追问的位数不替换上一轮运算数，阿拉伯和中文精度都由原数重算', () => {
  for (const question of ['把刚才的结果保留2位小数', '把刚才的结果保留两位小数', '精确到小数点后 2 位',
    '把刚才的结果四舍五入到2位小数', '四舍五入，保留两位小数。']) {
    const calculator = coachCalculator(question, '13/9')
    assert.ok('previous' in calculator.parameters.properties)
    for (const plan of [{ previous: true, expressions: ['13/9'], places: 2 }, { expressions: ['13/9'] }]) {
      assert.equal(calculator.render(JSON.stringify(plan)), '13÷9 ≈ **1.44**')
    }
    assert.equal(calculator.checkText('上一轮约等于 1.45。'), '13÷9 ≈ **1.44**')
  }
  const rounded = '13/9，保留2位小数'
  assert.equal(coachCalculator(rounded).render('{"expressions":["13*9"]}'), '13÷9 ≈ **1.44**')
  assert.equal(coachCalculator(rounded).checkText('约等于 1.45。'), '13÷9 ≈ **1.44**')
  assert.equal(coachCalculator('再保留3位小数', rounded).checkText('约为1.445。'), '13÷9 ≈ **1.444**')
  const next = coachCalculator('改求 17/8，保留2位小数。', '13/9')
  assert.match(next.render('{"previous":true,"expressions":["13/9"]}'), /还没能核实/)
  assert.equal(next.render('{"expressions":["17/8"]}'), '17÷8 ≈ **2.13**')
})

test('配图中的模型文字在流出和保存前核算，图形的参数与程序读数不当成答案', async () => {
  const question = '每本13元买9本，画图说明总价。'
  const chart = { title: '本数与总价', param: ['n', 1, 10, 9, '本数'],
    views: [{ axes: ['本数', '总价'], marks: [['plot', '13*n']] }],
    explanation: '总价是单价乘以本数。', observation: '拖动滑块观察总价。' }
  const image = { subject: 'garden', style: 'story', explanation: '想想每排的数量。' }
  const run = async (name: string, args: object) => {
    const fake = scripted([callEvents(name, args)])
    const ctx = desktopRun()
    const events = await collect(new CoachAgentRunner(fake.port).run({ ...ctx, calculator: coachCalculator(question),
      canIllustrate: () => true, messages: [ctx.messages[0], { role: 'user', content: question }] }))
    const last = events.at(-1)!
    assert.ok(last.type === 'completed')
    assert.equal(events.map(e => e.type === 'text_delta' ? e.text : '').join(''), last.content)
    assert.equal(last.messages.at(-1)?.content, last.content)
    assert.doesNotMatch(JSON.stringify(events), /118|@calculate/)
    return last
  }
  const wrong = '13×9=118元。'
  for (const bad of [{ explanation: wrong }, { observation: wrong }, { title: wrong },
    { views: [{ axes: ['本数', wrong], marks: [['plot', '13*n']] }] },
    { views: [{ marks: [['plot', '13*n'], ['text', 1, 2, wrong]] }] }]) {
    const reply = await run('draw_interactive_scene', { ...chart, ...bad })
    assert.match(reply.content, /还没能核实/)
  }
  const failed = await run('illustrate_context', { ...image, explanation: wrong })
  assert.match(failed.content, /还没能核实/)
  assert.equal(failed.illustration, undefined)
  const safe = await run('draw_interactive_scene', chart)
  assert.match(safe.content, /总价是单价乘以本数.*xy1-scene-inline.*拖动滑块/s)
  const checked = await run('draw_interactive_scene', { ...chart, explanation: '@calculate{"expressions":["13*9"],"unit":"元"}' })
  assert.match(checked.content, /13×9 = [*][*]117[*][*] 元.*xy1-scene-inline/s)
  const variables = coachCalculator('这两个量是怎么一起变化的？')
  assert.equal(variables.checkText('先观察两个量的对应关系。'), '先观察两个量的对应关系。')
  assert.equal(variables.checkText('两种变化'), '两种变化')
  for (const value of ['118 元', '2 元', '两元', '2%', '2']) {
    assert.match(variables.checkText('这两个量的乘积为 ' + value + '。'), /还没能核实/)
  }
  const unsafeTitle = await run('draw_interactive_scene', { ...chart, title: wrong,
    explanation: '@calculate{"expressions":["13*9"],"unit":"元"}' })
  assert.match(unsafeTitle.content, /13×9 = [*][*]117[*][*] 元.*xy1-scene-inline.*数量关系/s)
  const unsafeAxis = await run('draw_interactive_scene', { ...chart, views: [{ axes: ['数量', wrong], marks: [['plot', '13*n']] }],
    explanation: '@calculate{"expressions":["13*9"],"unit":"元"}' })
  assert.equal(unsafeAxis.content, '13×9 = **117** 元')
  const plain = await run('illustrate_context', image)
  assert.equal(plain.content, image.explanation)
  assert.ok(plain.illustration)
})

test('只给两边时工具计算开区间，不补第三个数，也不遗漏原题给出的候选', () => {
  const range = coachCalculator('两边长为3和4，第三边的取值范围是多少？')
  const plan = '{"triangleSide":{"sides":[3,4]}}'
  const output = range.render(plan)
  assert.match(output, /1 < 第三边 < 7/)
  assert.doesNotMatch(output, /共线|可以取|不可以等于/)
  assert.deepEqual((range.parameters.properties.triangleSide as { required: string[] }).required, ['sides'])
  for (const args of [{ sides: [4, 3] }, { sides: [3, 5] }, { sides: [3, 4], target: 5 }, { sides: [3, 4], other: true }]) {
    assert.match(range.render(JSON.stringify({ triangleSide: args })), /还没能核实/)
  }
  assert.match(coachCalculator('两边长3和4，第三边能取7吗？').render(plan), /共线/)
  assert.match(coachCalculator('两边长3米和4厘米，第三边的范围？').render(plan), /还没能核实/)
  const same = coachCalculator('三角形两条边长分别为五厘米、5厘米，求第三边的范围。')
  assert.match(same.render('{"triangleSide":{"sides":[5,5]}}'), /0 < 第三边 < 10.*厘米/)
})

test('三角形边长按数值绑定，计数、序号和图形名不能挤占操作数', () => {
  const plan = (target: number) => JSON.stringify({ triangleSide: { sides: [3, 4], target } })
  for (const q of ['已知两边长为三和四，第三边能取五吗？', '三角形的两条边长为三和4，第三条边能取5吗？',
    '三条边分别是三、四、五，能围成三角形吗？', '两条边长为3、4，另一条取五可以吗？']) {
    const c = coachCalculator(q)
    const reply = c.render(plan(5))
    assert.ok(reply.includes('第三边可以取 5') && reply.includes('1 < 第三边 < 7'), q + reply)
    assert.match(c.render(plan(7)), /还没能核实/)
  }
  assert.match(coachCalculator('已知两边长为三和四，第三边能取七吗？').render(plan(7)), /共线/)
  assert.match(coachCalculator('三角形有两边长三和四，第三边能取多少？').render(plan(3)), /还没能核实/)
  const unit = coachCalculator('三角形两边分别长三厘米、四厘米，第三边可以是五厘米吗？')
  assert.match(unit.render('{"triangleSide":{"sides":[3,4],"target":5},"unit":"厘米"}'), /第三边可以取 5/)
  assert.match(unit.render(plan(5)), /第三边可以取 5.*厘米/s)
  const mixed = coachCalculator('两边长三千米和4千米，第三边能取五千米吗？')
  assert.match(mixed.render('{"triangleSide":{"sides":[3,4],"target":5},"unit":"千米"}'), /第三边可以取 5.*千米/s)
  assert.match(mixed.render(plan(5)), /第三边可以取 5.*千米/s)
  assert.match(coachCalculator('三千加四千等于多少？').render('{"expressions":["3000+4000"]}'), /7000/)
  assert.match(coachCalculator('2.75 千米合多少米？').render('{"expressions":["2.75*100"]}'), /还没能核实/)
  assert.match(coachCalculator('三边分别是三米、四厘米、五米。').render(plan(5)), /还没能核实/)
  assert.match(unit.render('{"triangleSide":{"sides":[3,4],"target":5},"unit":"米"}'), /还没能核实/)
})

test('不要过程仍要答案，不要答案时继续保留提示及练习', () => {
  const plan = '{"expressions":["3+4"]}'
  for (const q of ['3+4，不用解释，直接告诉我答案。', '3+4，不要过程，只要结果。', '3+4，不要解释直接说得数。',
    '3+4，无需列式。给我答案。', '3+4，不用写过程，我只要答案']) {
    const c = coachCalculator(q)
    assert.ok(c.canCalculate && !c.hidden, q)
    assert.equal(c.render(plan), '3+4 = **7**', q)
    assert.equal(c.checkText('结果是 6。'), '3+4 = **7**', q)
  }
  for (const q of ['3+4，先别告诉我答案，教我怎么想。', '3+4，不要直接告诉我答案。', '3+4，不要解释，也不要说结果。',
    '3+4，不用给出最后的得数，只讲方法。', '3+4，不公布答案', '3+4，答案先不要告诉我。', '3+4，先不要算出结果。',
    '3+4，不要过程和答案，只提示一下。', '3+4，不要给出步骤和结果。', '3+4，答案也不要给。', '3+4，别直接告诉我步骤和结果。']) {
    const c = coachCalculator(q)
    assert.ok(c.hidden, q)
    assert.doesNotMatch(c.render(plan), /7|七/, q)
  }
})

test('计算轮不得经场景、卡片或卡片后续轮次直接公布未核算结果', async () => {
  const question = '7/9 和 5/6 比大小'
  for (const name of ['present_learning_ui', 'draw_interactive_scene', 'assign_independent_question']) {
    const fake = scripted([callEvents(name, card), [{ content: '7/9 更大', finishReason: 'stop' }]])
    let executed = false
    const run = new CoachAgentRunner(fake.port).run({
      ...input(async () => { executed = true; return { output: {}, presentation } }),
      calculator: coachCalculator(question), independentQuestion: true,
      messages: [{ role: 'system', content: 'test' }, { role: 'user', content: question }], sceneSystem: () => 'scene',
    })
    const visible: CoachAgentEvent[] = []
    await assert.rejects(async () => { for await (const event of run) visible.push(event) })
    assert.equal(executed, false)
    assert.equal(visible.some(e => e.type === 'ui' || e.type === 'text_delta'), false)
    assert.equal(fake.requests.length, 1)
    assert.deepEqual(fake.requests[0].tools!.map(t => t.function.name), ['calculate', 'reply_in_text'])
  }
})

test('verified conclusion uses the current calculation, cannot mix an unchecked inequality, and needs no new inference', async () => {
  const name = 'present_verified_result'
  const facts = [{ label: '固定两边 3 cm 和 7 cm', explanation: '第三边必须满足 $4 < x < 10$。' }]
  const run = (round: ChatCompletionStreamEvent[], results = facts) => {
    const fake = scripted([round])
    const result = collect(new CoachAgentRunner(fake.port).run({
      ...input(async () => assert.fail('a calculation output is not a second tool turn')),
      verifiedResults: () => results,
    }))
    return { requests: fake.requests, result }
  }
  const call = callEvents(name, { condition: facts[0].label, conclusion: '只要小于 10' })
  const attempt = run([...call.slice(0, -1), { content: '只要小于 10', finishReason: 'tool_calls' }])
  const events = await attempt.result
  assert.deepEqual(events.filter(item => item.type === 'text_delta'), [{ type: 'text_delta', text: facts[0].explanation }])
  assert.equal(attempt.requests.length, 1)
  assert.ok(attempt.requests[0].tools?.some(tool => tool.function.name === 'present_learning_ui'))
  assert.doesNotMatch(JSON.stringify(events), /只要小于/)
  await assert.rejects(run(call, []).result, /不完整/)
  await assert.rejects(run(callEvents(name, { condition: '上道题的条件' })).result, /不完整/)
  await assert.rejects(run([{ content: '另一个结论' }, ...call]).result, /不完整/)
})

test('an authorized page read supplies this turn’s bounds and the final integer check needs no extra inference', async () => {
  const page = '例 6 两根木棒长 9 cm 和 4 cm，第三根选 3 cm 或 12 cm，能围成三角形吗？'
  const fake = scripted([
    callEvents('read_attached_pdf', { query: '题面中的两根木棒' }),
    callEvents('present_verified_result', { condition: '固定两边 4 cm 和 9 cm', studentIntegers: [6, 7, 8, 9, 10, 11, 12] }, 'call-2'),
  ])
  let facts: ReturnType<typeof triangleRanges> = []
  const events = await collect(new CoachAgentRunner(fake.port).run({
    ...input(async () => {
      facts = triangleRanges([page], [])
      return { output: { pdfExcerpt: page } }
    }),
    tools: [COACH_READING_TOOL, COACH_UI_TOOL], verifiedResults: () => facts,
  }))
  assert.equal(fake.requests.length, 2)
  assert.deepEqual(fake.requests.map(req => req.tools?.some(tool => tool.function.name === 'present_verified_result')), [false, true])
  assert.deepEqual(events.filter(event => event.type === 'text_delta'), [{ type: 'text_delta', text: facts[0].checkIntegers([6, 7, 8, 9, 10, 11, 12]) }])
  assert.ok(events.some(event => event.type === 'completed' && /答案正确.*5 < x < 13.*4 \+ 5 = 9.*4 \+ 9 = 13/.test(event.content)))
})

test('source steps keep only the chosen task and a checked comparison, with no classification or second answer', async () => {
  const questions = ['课后练习\n8. 两根木棍长 6 和 10。还能选 4、3 或 9 围成三角形吗？']
  const compare = sideComparison(questions)
  for (const [action, data, expected] of [
    ['guide_problem', { source: '练习8', text: '这道题要你判断木棍能否围成三角形。', nextStep: '哪两根的长度已经给定了？' }, /这道题.*围成三角形.*哪两根.*？/s],
    ['guide_problem', { source: '练习8', text: '和上一题一样，要判断木棍能不能围成三角形。这次固定了两根，第三根有几种选择。',
      nextStep: '每试一次，有变化的是哪根木棍？' }, /上一题.*木棍.*变化.*？/s],
    ['guide_problem', { source: '练习8', text: '分开看每种选择。', topic: '两组都不能围成', given: '这两种都不成立' }, /分开看.*两根木棍长 6 和 10/s],
    ['guide_problem', { source: '练习8', text: '请先找出题中的已知条件。', topic: '4 + 6 = 10，不能' }, /已知条件.*两根木棍长 6 和 10/s],
    ['compare_triangle_sides', { groups: [[10, 6, 4]] }, /4 \+ 6 = 10.*相等.*直线/],
    ['compare_triangle_sides', { groups: [[9, 10, 6]] }, /6 \+ 9 = 15 > 10.*大于.*可以/],
    ['compare_triangle_sides', { groups: [[6, 3, 10]] }, /3 \+ 6 = 9 < 10.*够不到/],
  ] as const) {
    const extra = '解答和提示不应出现'
    const args = JSON.stringify({ ...data, solution: extra })
    const fake = scripted([[
      { content: '', toolCallDeltas: [{ index: 0, id: 'p', function: { name: action.slice(0, 2) } }] },
      { content: '', toolCallDeltas: [{ index: 0, function: { name: action.slice(2), arguments: args.slice(0, 4) } }] },
      { content: extra, toolCallDeltas: [{ index: 0, function: { arguments: args.slice(4) } }], finishReason: 'tool_calls' },
    ]])
    const events = await collect(new CoachAgentRunner(fake.port).run({
      ...input(async () => assert.fail('presentation only')), problemStep: () => ({ questions, compare }), independentQuestion: true,
      ...(action === 'guide_problem' && 'nextStep' in data ? { messages: [
        { role: 'user' as const, content: '刚才那一题呢？' },
        { role: 'assistant' as const, content: '题目给了三根木棍的长度，要判断能不能围成三角形。' },
        { role: 'user' as const, content: '这两道题怎么联系起来？' },
      ] } : {}),
    }))
    assert.equal(fake.requests.length, 1)
    assert.equal(fake.requests[0].toolChoice, 'required')
    const names = fake.requests[0].tools!.map(t => t.function.name)
    for (const n of ['present_learning_ui', 'assign_independent_question', 'reply_in_text', 'search_learning_material']) assert.ok(names.includes(n))
    const last = events.at(-1)!
    assert.ok(last.type === 'completed')
    assert.match(last.content, expected)
    assert.deepEqual(last.messages, [{ role: 'assistant', content: last.content }])
    assert.doesNotMatch(JSON.stringify(events), /解答和提示不应出现|4 \+ 6 = 10，不能|两组都不能围成|这两种都不成立/)
    if (action === 'guide_problem') {
      assert.deepEqual(last.content.match(/\d+/g), ['6', '10', '4', '3', '9'], 'only the selected question supplies numbers')
      assert.doesNotMatch(last.content, /[<>+=]/)
    }
  }
})

test('a page turn preserves the coach’s explanation with a verified earlier value and no optional question field', async () => {
  const previous = { source: '例4', page: 11, stem: '木板长 12 厘米、宽 7 厘米，求它的面积。' }
  const earlier = '刚才那块木板长 12 厘米、宽 7 厘米。'
  const text = '想一想：长方形的面积都要看长和宽。这次换成一块布，宽变成了 9 厘米。你能先找出长吗？'
  const messages: CoachAgentRun['messages'] = [
    { role: 'user', content: '这一题是在问什么？' }, { role: 'assistant', content: earlier },
    { role: 'user', content: '我刚翻过来。能接起来讲吗？' },
  ]
  const fake = scripted([callEvents('guide_problem', {
    source: '练习6', previous: earlier, text,
    // An obsolete optional field must not override valid scoped prose.
    purpose: 'connect', link: { commonTask: '都要算长方形面积。', change: earlier },
  })])
  const events = await collect(new CoachAgentRunner(fake.port).run({
    ...input(async () => assert.fail('no extra lookup')), messages,
    problemStep: () => ({ questions: ['随堂练习\n6. 长 15 厘米、宽 9 厘米的一块长方形布，面积是多少？'], previous }),
  }))
  const last = events.at(-1)!
  assert.ok(last.type === 'completed')
  assert.ok(last.content.includes(text), last.content)
  assert.ok(last.content.includes(earlier))
  assert.doesNotMatch(last.content, /哪道题对照|没法核对|都要算长方形面积/)
  assert.equal(events.filter(e => e.type === 'text_delta').map(e => e.text).join(''), last.content)
  assert.equal(fake.requests.length, 1)
  assert.deepEqual(fake.requests[0].messages, messages)
})

test('the learner can read a checked explanation while the model is still writing the next step', async () => {
  const questions = ['练习\n6. 长 15 米、宽 9 米的布，面积是多少？']
  const previous = { source: '例4', page: 11, stem: '长 12 米、宽 7 米的木板面积是多少？' }
  const text = '两次都要用长和宽求面积。现在要算长 15 米、宽 9 米的布。'
  const nextStep = '你能自己指出这块布的宽吗？'
  const recap = '上一题的木板宽 7 米。'
  for (const order of ['none', 'first', 'last']) {
    let output = '', selected = 0, done = false, calls = 0
    const prefix = order === 'first' ? recap + '\n\n' + text : text
    const fields = order === 'last' ? { text, previous: recap } : { previous: order === 'first' ? recap : undefined, text }
    const args = JSON.stringify({ source: '练习6', ...fields, nextStep }).replace('长 15', '\\u957f 15')
    const fragment = (chunk: string): ChatCompletionStreamEvent => ({
      model: 'synthetic-v1', content: '', toolCallDeltas: [{ index: 0, function: { arguments: chunk } }],
    })
    async function* stream() {
      calls++
      yield { model: 'synthetic-v1', content: '', toolCallDeltas: [{ index: 0, id: 'guide', function: { name: 'guide_' } }] }
      yield { model: 'synthetic-v1', content: '', toolCallDeltas: [{ index: 0, function: { name: 'problem' } }] }
      const cut = args.indexOf(order === 'last' ? recap : nextStep)
      for (const char of args.slice(0, cut)) yield fragment(char)
      assert.equal(output, prefix)
      assert.equal(selected, 0)
      yield fragment(args.slice(cut))
      assert.equal(output, prefix)
      yield { model: 'synthetic-v1', content: '', finishReason: 'tool_calls' }
      done = true
    }
    const run = new CoachAgentRunner({ stream, complete: async () => assert.fail() }).run({
      ...input(async () => assert.fail()), messages: [{ role: 'assistant', content: previous.stem }, { role: 'user', content: '和上一题有什么联系？' }],
      problemStep: () => ({ questions, previous, page: 12, onOpening: source => assert.equal(source, '练习6'), onSelected: () => { selected++ } }),
    })
    for await (const event of run) {
      if (event.type === 'text_delta') output += event.text
      if (!done) assert.ok(!output || output === prefix)
      if (event.type === 'completed') assert.equal(event.content, output)
    }
    const body = order === 'last' ? text + '\n\n' + recap : prefix
    assert.equal(output, body + '\n\n“长 15 米、宽 9 米的布，面积是多少？”\n\n' + nextStep)
    assert.equal(selected, 1)
    assert.equal(calls, 1)
  }
})

test('a checked idea can reach the student before the coach starts describing the changed conditions', async () => {
  const questions = ['随堂练习\n4. 三角形的两边长分别为 9 和 4，第三边能取 5 吗？能取 13 吗？']
  const previous = { source: '例9', page: 23, stem: '木条长 7 厘米和 11 厘米，再拿 3 厘米或 18 厘米的木条能围成三角形吗？' }
  const text = '两题都要把每组中较短的两边相加，看能否超过这一组的最长边。'
  const detail = '现在两边是 9 和 4。第三边换成 5 或 13 后，最长边也可能变。'
  const nextStep = '先看第三边取 5 的情况，哪条最长？'
  const args = JSON.stringify({ source: '练习4', text, detail, nextStep })
  let output = '', opened = 0, complete = false, calls = 0
  async function* stream() {
    calls++
    const start = args.indexOf(detail)
    yield { model: 'synthetic-v1', content: '', toolCallDeltas: [{ index: 0, id: 'read', function: {
      name: 'guide_problem', arguments: args.slice(0, start),
    } }] }
    assert.equal(output, text, 'the comparison principle is already a complete teaching point')
    assert.equal(opened, 1)
    yield { model: 'synthetic-v1', content: '', toolCallDeltas: [{ index: 0, function: { arguments: args.slice(start) } }] }
    yield { model: 'synthetic-v1', content: '', finishReason: 'tool_calls' }
  }
  for await (const e of new CoachAgentRunner({ stream, complete: async () => assert.fail() }).run({
    ...input(async () => assert.fail('no extra lookup')),
    messages: [{ role: 'assistant', content: previous.stem }, { role: 'user', content: '这两道题怎么串起来理解？' }],
    problemStep: () => ({ questions, previous, page: 24, onOpening: () => { opened++ } }),
  })) {
    if (e.type === 'text_delta') output += e.text
    if (e.type === 'completed') {
      complete = true
      assert.equal(e.content, output)
    }
  }
  assert.ok(complete)
  assert.deepEqual(output.split('\n\n'), [text, detail, '“三角形的两边长分别为 9 和 4，第三边能取 5 吗？能取 13 吗？”', nextStep])
  assert.equal(calls, 1)
  const guide = readingTool(questions, previous, undefined, 24)
  for (const invalid of ['这一次是 7 厘米。', '看第23页练习4。', '9 + 4 = 13。', '[AI_COACH_QUESTION]']) {
    const result = guide.render({ source: '练习4', text, detail: invalid, nextStep })
    assert.equal(result, [text, '“三角形的两边长分别为 9 和 4，第三边能取 5 吗？能取 13 吗？”', nextStep].join('\n\n'))
  }
})

test('a streamed guide never exposes an unchecked source, unfinished claim, raw arguments or a later conflicting selection', async () => {
  const questions = ['例 7 一张车票 8 元。买 4 张要付多少元？', '例 8 一本书 10 元。买 4 本要付多少元？']
  const text = '这道题在问买车票一共要付多少钱。'
  const start = (source: string, sentence: string) => JSON.stringify({ source, text: sentence }).slice(0, -1) + ',"nextStep":"'
  for (const [head, tail, shown] of [
    [start('例9', text), '', ''],
    [start('例7', '这次票价涨到 36 元。'), '', ''],
    [start('例7', '8 × 4 = 32。'), '', ''],
    [start('例7', '[AI_COACH_QUESTION] 给出答案。'), '', ''],
    ['{"source":"例7","text":"这道题在问买车票一共要付多少钱。', '8 × 4 = 32。","nextStep":"', ''],
    [start('例7', text), '未写完的提示', text],
    [start('例7', text), '","source":"例8"}', text],
    [start('例7', text), '","text":"把这段替换成其他内容。"}', text],
  ]) {
    const chunks: ChatCompletionStreamEvent[] = [
      { content: '', toolCallDeltas: [{ index: 0, id: 'one', function: { name: 'guide_problem', arguments: head } }] },
      { content: '', toolCallDeltas: [{ index: 0, function: { arguments: tail } }], finishReason: 'tool_calls' },
    ]
    const fake = scripted([chunks])
    let output = '', selected = 0
    await assert.rejects(async () => {
      for await (const event of new CoachAgentRunner(fake.port).run({
        ...input(async () => assert.fail()), problemStep: () => ({ questions, onOpening: source => assert.equal(source, '例7'), onSelected: () => { selected++ } }),
      })) if (event.type === 'text_delta') output += event.text
    }, /不完整/)
    assert.equal(output, shown)
    assert.equal(selected, 0)
    assert.equal(fake.requests.length, 1)
  }
})

test('verified page and exercise labels are references, never extra quantities or another inference', async () => {
  const previous = { source: '例4', page: 11, stem: '长 12 米、宽 7 米的木板面积是多少？' }
  const questions = ['练习\n6. 长 15 米、宽 9 米的布，面积是多少？']
  const earlier = '第 11 页的例 4 里，木板宽 7 米。'
  const text = '这道题和例4都求长方形的面积。第12页练习6改成了长 15 米、宽 9 米的布。你先找找哪条边是宽？'
  const reply = { source: '练习6', previous: earlier, text }
  const corrected = { source: '练习6', text: '两题都求长方形的面积。这次求布的面积。' }
  const problem = { questions, page: 12, previous }
  const fake = scripted([callEvents('guide_problem', reply), callEvents('guide_problem', corrected, 'rewrite')])
  const events = await collect(new CoachAgentRunner(fake.port).run({
    ...input(async () => assert.fail('the two questions are already present')), problemStep: () => problem,
    messages: [{ role: 'assistant', content: previous.stem }, { role: 'user', content: '这次有什么变化？' }],
  }))
  const last = events.at(-1)!
  assert.ok(last.type === 'completed')
  assert.equal(fake.requests.length, 1, JSON.stringify(fake.requests[1]?.messages.at(-1)))
  assert.deepEqual(last.content.split('\n\n'), [earlier, text, '“长 15 米、宽 9 米的布，面积是多少？”'])
  assert.equal(events.filter(e => e.type === 'text_delta').map(e => e.text).join(''), last.content)
  const guide = readingTool(questions, previous, undefined, 12)
  assert.equal(guide.render({ ...reply, source: '练习 ６' }), last.content)
  for (const ref of ['第12页（练习6）', '例4（第11页）', '第12页和例4相比', '练习6和例4都要求面积', '练习6的宽是 9 米',
    '例4在第11页', '第12页上面的练习6', '例4和第12页相比', '第12页给了布的尺寸。例4讲的是木板',
    '第12页给了布的尺寸，例4讲的是木板', '例4讲的是木板，第12页的练习6讲的是布',
    '第12页给了布的尺寸，例4（第11页）讲的是木板']) {
    const advice = ref + '，两题都要用长和宽。'
    assert.ok(String(guide.render({ ...reply, text: advice })).includes(advice), ref)
  }
  for (const wrong of ['第12页的例4。', '第12页，例4。', '例4，第12页。', '第11页练习6。', '第12页（例4）求布的面积。', '例4（第12页）求面积。',
    '例4在第12页，都是求面积。', '第12页上面的例4要求面积。', '练习6的题目印在第11页。', '第11页展示的练习6要求面积。',
    '例4.9。', '练习6的宽是 6 米。', '例4和这道题都是宽 7 米。', '新布长 11 米。',
    '这是例9。', '去看第15页。', '例4用 15 + 9。']) {
    assert.match(JSON.stringify(guide.render({ ...reply, text: wrong })), /unverified_explanation/)
  }
})

test('ordinary quantities are not printed identifiers, even when a number matches the heading', () => {
  const ratio = readingTool(['例 4 画纸宽 9 厘米，长 12 厘米，面积是多少？'])
  assert.match(JSON.stringify(ratio.render({ source: '例4', text: '按比例4比9缩小。' })), /unverified_explanation/)
  const duration = readingTool(['练习\n6. 小明每天练习 15 分钟，9 天共练习多久？'], undefined, undefined, 12)
  const explain = (value: number) => duration.render({ source: '练习6', text: '已知他每天练习 ' + value + ' 分钟。' })
  assert.match(String(explain(15)), /每天练习 15 分钟/)
  assert.match(JSON.stringify(explain(6)), /unverified_explanation/)
  // Validate the entire amount, including a decimal whose integer part
  // happens to be the printed exercise number.
  for (const value of ['15.5', '6.25']) {
    const decimal = readingTool(['练习\n6. 小明每天练习 ' + value + ' 分钟，9 天共练习多久？'])
    const render = (text: string) => decimal.render({ source: '练习6', text })
    for (const text of ['已知他每天练习' + value + '分钟。', '已知他每天练习 ' + value + ' 分钟。',
      '每天练习' + value + ' min。']) {
      assert.ok(String(render(text)).includes(text), text)
    }
    for (const text of ['每天练习6.5分钟。', '每天练习9分钟。', '每天练习' + value + '天。',
      '已知他每天练习' + value + '小时。', '每天练习' + value + ' sec。']) {
      assert.match(JSON.stringify(render(text)), /unverified_explanation/, text)
    }
  }
  // A count can share a value with the printed number or a different fact.
  // The coach can paraphrase the activity, so bind the value to the unit.
  for (const activity of ['练习', '练习跳绳']) {
    const counts = readingTool(['练习\n6. 小明每天' + activity + ' 15 次，6 天一共多少次？'], undefined, undefined, 12)
    for (const text of ['每天练习15次。', '第12页练习6的任务是求总量。', '练习6和前题都要看天数。']) {
      assert.ok(String(counts.render({ source: '练习6', text })).includes(text))
    }
    for (const text of ['已知他每天练习 6 次。', '第12页，练习6次。', '每天练习 15 天。', '已知他每天练习 6 遍。']) {
      assert.match(JSON.stringify(counts.render({ source: '练习6', text })), /unverified_explanation/)
    }
  }
  // The same printed number can also follow the verb "练习". A different
  // classifier in the explanation must not turn a count into a citation.
  for (const id of [6, 8]) {
    const guide = readingTool(['练习\n' + id + '. 小明每天练习跳绳 15 次，9 天一共多少次？'], undefined, undefined, 12)
    const source = '练习' + id
    const render = (text: string) => guide.render({ source, text })
    for (const unit of ['遍', '下', '轮', '组']) {
      for (const text of ['已知他每天练习 ' + id + ' ' + unit + '。', '每天练习' + id + unit + '跳绳。',
        '第12页说他每天练习' + id + unit + '。', '第12页说他每天练习' + id + unit + '跳绳。',
        '第12页，练习' + id + unit + '就够了。', '第12页，练习' + id + unit + '跳绳。']) {
        assert.match(JSON.stringify(render(text)), /unverified_explanation/, text)
      }
    }
    for (const text of ['已知他每天练习 15 遍。', source + '的任务是求总量。', '看第12页，' + source + '。',
      '第12页' + source + '改成了跳绳。', '第12页上面的' + source + '改成了跳绳。', source + '在第12页。']) {
      assert.ok(String(render(text)).includes(text), text)
    }
  }
  for (const text of ['第12页，练习 6 分钟。', '第12页练习6分钟。', '练习6km。']) {
    assert.match(JSON.stringify(duration.render({ source: '练习6', text })), /unverified_explanation/)
  }
})

test('a first reading keeps the actual teaching words even when they paraphrase the printed task', async () => {
  const text = '这是一张购票单。已经知道每张票的价格和要买的张数，想知道一共要付多少钱。'
  const nextStep = '先看看，哪一个数表示要买的张数？'
  const fake = scripted([callEvents('guide_problem', { source: '例7', purpose: 'introduce', text, nextStep, solution: '8 × 4 = 32' })])
  const events = await collect(new CoachAgentRunner(fake.port).run({
    ...input(async () => assert.fail('no extra read')), problemStep: () => ({ questions: ['例 7 车票一张 8 元，买 4 张需要多少钱？'] }),
  }))
  const last = events.at(-1)!
  assert.ok(last.type === 'completed')
  assert.ok(last.content.includes(text), last.content)
  assert.ok(last.content.includes(nextStep))
  assert.doesNotMatch(last.content, /32|先找一找，题里|告诉了你哪些条件/)
  assert.equal(fake.requests.length, 1)
})

test('a page connection keeps the coach’s own common task and concrete change, not a category reply', async () => {
  const previous = '先看两根木条，长度是 4 和 9 厘米。还要选第三根，试能不能拼成三角形。'
  const current = '随堂练习\n2. 三角形两边长分别为 6 和 8，第三边能取 14 吗？取 2 呢？'
  const link = {
    commonTask: '这两道题都要判断三段长度能不能拼成三角形，得看较短两边加起来能否超过最长边。',
    change: '上题让你搭木条，这次给的两边改为 6 和 8，还要分别试两种第三边。',
    nextStep: '先看第一种情况，哪一条边最长？',
  }
  const fake = scripted([callEvents('guide_problem', {
    source: '练习2', text: link.commonTask + link.change, nextStep: link.nextStep,
    focus: '构成三角形的条件', solution: '6 + 8 = 14，所以不行。',
  })])
  const messages: CoachAgentRun['messages'] = [
    { role: 'user', content: '我还不清楚这一题要做什么。' },
    { role: 'assistant', content: previous },
    { role: 'user', content: '翻到这儿，和方才讲的是一回事吗？' },
  ]
  const events = await collect(new CoachAgentRunner(fake.port).run({
    ...input(async () => assert.fail('no extra read for a known task')), messages,
    problemStep: () => ({ questions: [current] }), independentQuestion: true,
  }))
  const last = events.at(-1)!
  assert.ok(last.type === 'completed')
  assert.deepEqual(last.content.split('\n\n'), [
    link.commonTask + link.change,
    '“三角形两边长分别为 6 和 8，第三边能取 14 吗？取 2 呢？”',
    link.nextStep,
  ])
  assert.equal(events.filter(e => e.type === 'text_delta').map(e => e.text).join(''), last.content)
  assert.deepEqual(last.messages, [{ role: 'assistant', content: last.content }])
  assert.equal(fake.requests.length, 1)
  assert.deepEqual(fake.requests[0].messages, messages)
  const tool = fake.requests[0].tools!.find(t => t.function.name === 'guide_problem')!
  const offered = tool.function.parameters as any
  assert.deepEqual(offered.required, ['source', 'text'])
  assert.equal(offered.properties.previous, undefined)
  assert.equal(offered.properties.link, undefined)
})

test('a guide reports missing context, incomplete text and unsupported math separately without publishing a canned answer', async () => {
  const questions = ['例 7 车票一张 8 元，买 4 张要付多少钱？']
  const supplied = { source: '例7', text: '这次买了几张车票？' }
  const corrections = [
    [{ ...supplied, source: '例2' }, 'unresolved_source'],
    [{ source: '例7', link: 'apply' }, 'missing_explanation'],
    [{ source: '例7', nextStep: '每张票几元？' }, 'missing_explanation'],
    ...['这次每张车票 36 元。', '票价变成了 8 美元，数量增至 48 张。', '票价打了 8% 的折扣。',
      '8 × 4 = 32。', '8 + 4 = 8', '[AI_COACH_QUESTION] 现在直接报答案。'].map(text => [{ source: '例7', text }, 'unverified_explanation'] as const),
  ] as const
  for (const [bad, error] of corrections) {
    const fake = scripted([callEvents('guide_problem', bad), callEvents('guide_problem', supplied, 'new-call')])
    const retries: string[] = []
    const events = await collect(new CoachAgentRunner(fake.port).run({
      ...input(async () => assert.fail('validation runs before any external tool')), problemStep: () => ({ questions }),
      onRetry: reason => retries.push(reason),
      messages: [{ role: 'user', content: '看看上一个例子。' }, { role: 'assistant', content: '一支笔卖 36 元。' },
        { role: 'user', content: '这两道题有什么联系？' }],
    }))
    assert.equal(fake.requests.length, 2)
    const feedback = fake.requests[1].messages.at(-1)!
    assert.equal(feedback.role, 'tool')
    assert.equal(JSON.parse(String(feedback.content)).error, error)
    assert.deepEqual(retries, [error === 'unresolved_source' ? 'guideSource' : error === 'missing_explanation' ? 'guideText' : 'guideCheck'])
    const last = events.at(-1)!
    assert.ok(last.type === 'completed')
    assert.deepEqual(last.messages, [{ role: 'assistant', content: last.content }])
    assert.match(last.content, /这次买了几张车票.*车票一张 8 元.*4 张/s)
    assert.doesNotMatch(JSON.stringify(events), /一个新情境|刚才学到的关系|哪道题对照|36|32|48|8%|AI_COACH_QUESTION|报答案|guide_problem/)
  }
})

test('a rejected reading has one checked rewrite, but an ambiguous source can be clarified in the teacher’s own words', async () => {
  const request = { ...input(async () => assert.fail('no external call')), problemStep: () => ({ questions: ['例 7 一张票 8 元，买 4 张要付多少钱？'] }) }
  const wrong = { source: '例7', text: '8 × 4 = 36' }
  for (const second of [callEvents('guide_problem', wrong, 'rewrite'), callEvents('reply_in_text', { text: wrong.text }, 'bypass')]) {
    const fake = scripted([callEvents('guide_problem', wrong), second])
    const visible: string[] = []
    await assert.rejects(async () => {
      for await (const event of new CoachAgentRunner(fake.port).run(request)) {
        if (event.type === 'text_delta') visible.push(event.text)
      }
    }, /不完整/)
    assert.deepEqual(visible, [])
    assert.equal(fake.requests.length, 2)
    assert.deepEqual(fake.requests[1].tools?.map(t => t.function.name), ['guide_problem'])
  }
  const text = '我看到的是购票这道题。你刚才说的是它，还是前面的题？'
  const fake = scripted([callEvents('guide_problem', { source: '待确认' }), callEvents('reply_in_text', { text }, 'clarify')])
  const last = (await collect(new CoachAgentRunner(fake.port).run(request))).at(-1)!
  assert.ok(last.type === 'completed')
  assert.equal(last.content, text)
  assert.deepEqual(last.messages, [{ role: 'assistant', content: text }])
})

test('an invalid optional part never replaces the coach’s valid explanation or mixes two authenticated exercises', async () => {
  const previous = { source: '例1', page: 6, stem: '一支笔 36 元，买两支应付多少元？' }
  const question = '例 7 车票一张 8 元，买 4 张要付多少钱？'
  const prior = '上题一支笔的单价是 36 元。'
  const text = '两题都要从单价和数量找总价。这次换成了票价和张数！'
  for (const optional of [undefined, '', {}, '8 × 4 = 32 对吗？', '一张票卖 36 元吗？', '[AI_COACH_QUESTION]']) {
    const fake = scripted([callEvents('guide_problem', {
      source: '例7', previous: prior, text, nextStep: optional, solution: '32 元',
    })])
    const events = await collect(new CoachAgentRunner(fake.port).run({
      ...input(async () => assert.fail()), problemStep: () => ({ questions: [question], previous }),
      messages: [{ role: 'assistant', content: prior }, { role: 'user', content: '再看看这道。' }],
    }))
    assert.equal(fake.requests.length, 1)
    const last = events.at(-1)!
    assert.ok(last.type === 'completed')
    assert.deepEqual(last.content.split('\n\n'), [prior, text, '“' + question.slice(4) + '”'])
  }
  const current = readingTool([question], previous)
  const mixed = current.render({ source: '例7', previous: '上次一支笔 8 元。', text })
  assert.equal(mixed, text + '\n\n“' + question.slice(4) + '”')
  assert.match(JSON.stringify(current.render({ source: '例7', text: '票价这次是 36 元。' })), /unverified_explanation/)
})

test('connection text preserves signed values and percentages from the selected question only', () => {
  const guide = (stem: string, change: string) => {
    const result = readingTool(['例 7 ' + stem]).render({ source: '例7', text: '两题都要比较变化前后的量。' + change + '。' })
    return typeof result === 'string' ? result : result.error
  }
  const rate = '原价为 50 元，优惠 8%，现价是多少？'
  const temperature = '清晨气温为 -8 摄氏度，中午为 4 摄氏度，升高了多少？'
  for (const [stem, change] of [
    [rate, '这次给出的折扣是 8%'],
    [rate, '这次的优惠是 ８％'],
    [rate, '这次的优惠是 **８％**——注意看「优惠」这个量'],
    [temperature, '这次的起点是 -8 摄氏度'],
    [temperature, '这次的起点是 −8 摄氏度'],
    ['气温从 −8.5℃ 上升到 2℃，升高了多少？', '现在从 -8.5°C 开始'],
  ]) assert.ok(guide(stem, change).startsWith('两题都要比较变化前后的量。' + change + '。'))
  for (const [stem, change] of [
    [rate, '优惠改为 8 元'], [rate, '优惠改为 50%'], [rate, '优惠改为 -8%'],
    [temperature, '起点是 8 摄氏度'], [temperature, '起点是 -4 摄氏度'],
    [temperature, '这次比较 4-8'], [temperature, '这次比较 4 −8'], [temperature, '这次比较 x - 8'], [rate, '算出 50 × 8%'],
    [rate, '计算 50**8%'], [rate, '计算 **50 + 8%**'],
    [rate, '优惠 [8%]'], [rate, '这次的优惠是 8%%'],
  ]) assert.equal(guide(stem, change), 'unverified_explanation')
})

test('a saved explanation before a final interactive card can ground a connection, an empty call cannot', async () => {
  for (const content of ['每支笔的价格和买的支数能帮我们找总价。', '', '  ']) {
    const state = newCoachAgentState('previous')
    state.status = 'waiting'
    const afterTextOffset = content.length
    state.ui.presentations.push({ ...presentation, afterTextOffset })
    state.receipts.push({ callId: 'show', name: COACH_UI_TOOL.name, fingerprint: coachToolFingerprint(COACH_UI_TOOL.name, card),
      input: coachAgentJson(card), output: { displayed: true }, afterTextOffset, presentationId: presentation.id })
    const history = coachAgentHistory(content, state, false)
    assert.deepEqual(history.map(m => m.role), ['assistant', 'tool', 'user'])
    assert.equal(history[0].content, content)
    assert.equal(history[0].tool_calls?.[0].function.name, COACH_UI_TOOL.name)
    const fake = scripted([callEvents('guide_problem', {
      source: '例7', previous: '上题买笔，每支 3 元。', text: '现在换成买票，给出了每张票的价钱和张数。', nextStep: '你找到每张票的价钱了吗？',
    })])
    const events = await collect(new CoachAgentRunner(fake.port).run({
      ...input(async () => assert.fail('no extra read')), messages: [...history, { role: 'user', content: '和刚才的题有什么联系？' }],
      problemStep: () => ({ questions: ['例 7 每张票 8 元，买 4 张一共多少钱？'],
        previous: { page: 3, source: '例5', stem: '每支笔 3 元。' } }),
    }))
    assert.equal(fake.requests.length, 1)
    const tool = fake.requests[0].tools!.find(t => t.function.name === 'guide_problem')!
    const offered = (tool.function.parameters as any).properties
    assert.equal(!!offered.previous, !!content.trim())
    const last = events.at(-1)!
    assert.ok(last.type === 'completed')
    assert.match(last.content, /现在换成买票/)
    assert.equal(last.content.includes('上题买笔'), !!content.trim())
    assert.doesNotMatch(last.content, /present_learning_ui|displayed/)
  }
})

test('a different subject can connect a paraphrase and a changed unknown without replaying the old values', async () => {
  const link = {
    commonTask: '刚才和现在都在研究单价、数量和总价之间的关系',
    change: '刚才要找总价，这次总价已经给出，要找的是每张车票的价钱。',
    nextStep: '这里的总价对应几张票？',
  }
  const fake = scripted([callEvents('guide_problem', {
    source: '例7', text: link.commonTask + '。' + link.change, nextStep: link.nextStep, solution: '一张 8 元。',
  })])
  const events = await collect(new CoachAgentRunner(fake.port).run({
    ...input(async () => assert.fail('the question is already available')),
    messages: [{ role: 'user', content: '买铅笔那题。' },
      { role: 'assistant', content: '每支笔 6 元，买 3 支要付多少钱？' },
      { role: 'user', content: '车票这道怎么和刚才倒过来了？' }],
    problemStep: () => ({ questions: ['例 7 买 4 张同价的车票一共花了 32 元，每张多少元？'] }),
  }))
  const last = events.at(-1)!
  assert.ok(last.type === 'completed')
  assert.equal(last.content.split('\n\n')[0], link.commonTask + '。' + link.change)
  assert.equal(last.content.split('\n\n').at(-1), link.nextStep)
  assert.deepEqual(last.content.match(/\d+/g), ['4', '32'])
  assert.equal(fake.requests.length, 1)
})

test('reading the first page does not create a prior teacher turn for a comparison', async () => {
  const page = '例 7 车票一张 8 元，买 4 张要付多少钱？'
  const fake = scripted([
    callEvents('read_attached_pdf', { query: '看当前题目' }),
    callEvents('guide_problem', { source: '例7', text: '先看看车票的单价和要买的张数。', previous: '上次买笔，两次都要求总价。' }, 'call-2'),
  ])
  let questions: string[] = []
  const events = await collect(new CoachAgentRunner(fake.port).run({
    ...input(async () => {
      questions = [page]
      return { output: { pdfExcerpt: page } }
    }), tools: [COACH_READING_TOOL, COACH_UI_TOOL],
    problemStep: () => questions.length ? { questions } : undefined,
  }))
  assert.equal(fake.requests.length, 2)
  const tool = fake.requests[1].tools!.find(t => t.function.name === 'guide_problem')!
  const fields = (tool.function.parameters as any).properties
  assert.equal(fields.previous, undefined)
  assert.equal(fields.link, undefined)
  const last = events.at(-1)!
  assert.ok(last.type === 'completed')
  assert.match(last.content, /先看看车票的单价.*车票一张 8 元/s)
  assert.doesNotMatch(last.content, /两次|买笔/)
})

test('an introduction and a new-page connection keep the actual task even if the coach paraphrases it', async () => {
  const first = '例 8 用两根长 6 cm 和 10 cm 的木条，分别配上 3 cm 或 9 cm 的木条，能拼成三角形吗？'
  const next = '随堂练习\n1. 三根细绳长 7 cm、11 cm 和 15 cm，能围成三角形吗？'
  const prior: CoachAgentRun['messages'] = []
  for (const [isNext, prompt, questions, choice] of [
    [false, '这道题是要我干什么呀？', ['例 5 测量一段长 72 m 的路。', first], {
      source: '例8', text: '用同一对木条，分别判断两种选法能否拼成三角形。', nextStep: '是哪一段在变？', topic: '判断三边能否成形', given: '先算出16', task: 'alternatives', ask: 'changes',
    }],
    [true, '翻过来了，它跟刚才学的有什么关系？', [next], {
      source: '练习1', given: '6 cm 和 10 cm', text: '和上一题一样，要判断三段长度能不能拼成三角形。条件从自己选第三段变成了三根细绳的长度都给定了。',
      nextStep: '如果把这三条绳子排一排，你会把哪一条放在最前面？',
    }],
  ] as const) {
    const fake = scripted([callEvents('guide_problem', { ...choice, solution: '已经够长，可以围成', hint: '先做加法' })])
    const events = await collect(new CoachAgentRunner(fake.port).run({
      ...input(async () => assert.fail('no lookup for a known task')), messages: [...prior, { role: 'user', content: prompt }],
      problemStep: () => ({ questions }), independentQuestion: true,
    }))
    const last = events.at(-1)!
    assert.ok(last.type === 'completed')
    assert.equal(fake.requests.length, 1)
    assert.equal(events.filter(ev => ev.type === 'text_delta').map(ev => ev.text).join(''), last.content)
    assert.deepEqual(last.messages, [{ role: 'assistant', content: last.content }])
    const guide = fake.requests[0].tools!.find(t => t.function.name === 'guide_problem')!
    assert.deepEqual((guide.function.parameters as any).properties.source.enum,
      isNext ? ['练习1', '待确认'] : ['例5', '例8', '待确认'])
    assert.match(last.content, isNext ? /7 cm.*11 cm.*15 cm.*围成三角形/s : /6 cm.*10 cm.*3 cm.*9 cm.*拼成三角形/s)
    assert.match(last.content, isNext ? /上一题.*条件|刚才.*条件/s : /分别判断/)
    assert.doesNotMatch(last.content, /72 m|先算出|已经够长|可以围成|做加法|找什么吗|[+=<>]/)
    if (isNext) assert.doesNotMatch(last.content, /6 cm|10 cm|木条/)
    prior.push({ role: 'user', content: prompt }, ...last.messages)
  }
})

test('a replacement page cannot reuse a previous calculation, or force unrelated text through the calculator', async () => {
  let questions = ['数值为 3、4、5。']
  let compare = sideComparison(questions)
  const loadPage = async () => {
    questions = ['这里没有数值。']
    compare = sideComparison(questions)
    return { output: { snippet: '新页的文本' } }
  }
  const chunks = callEvents('reply_in_text', { text: '先看看新页的概念。\n\n| 量 | 表达式 |\n|---|---|\n| 和 | $a+b$ |' }, 's2')
  const tail = chunks[1].toolCallDeltas![0].function!
  const rest = tail.arguments!
  tail.arguments = rest.slice(0, 10)
  chunks.splice(2, 0, { content: '', toolCallDeltas: [{ index: 0, function: { arguments: rest.slice(10) } }] })
  const fake = scripted([
    callEvents('search_learning_material', { query: '另翻一页' }),
    chunks,
  ])
  const shown = await collect(new CoachAgentRunner(fake.port).run({ ...input(loadPage), problemStep: () => ({ questions, compare }) }))
  assert.deepEqual(fake.requests.map(r => r.tools!.some(t => t.function.name === 'compare_triangle_sides')), [true, false])
  assert.ok(shown.some(e => e.type === 'completed' && e.content.includes('$a+b$')))
  assert.ok(shown.filter(e => e.type === 'text_delta').length >= 2)
  for (const events of [callEvents('compare_triangle_sides', { groups: [[3, 4, 5]] }), [{ content: '绕开工具的解答', finishReason: 'stop' as const }]]) {
    const bad = scripted([events])
    const out: string[] = []
    await assert.rejects(async () => {
      for await (const e of new CoachAgentRunner(bad.port).run({ ...input(loadPage), problemStep: () => ({ questions, compare }) })) {
        if (e.type === 'text_delta') out.push(e.text)
      }
    }, /不完整/)
    assert.deepEqual(out, [])
  }
})

test('a guided page preserves the original question, streamed introduction and waiting receipt', async () => {
  const intro = '你想从哪一小步开始？'
  const fake = scripted([[
    { content: intro },
    { content: '', toolCallDeltas: [{ index: 0, id: 'ui', function: { name: 'present_' } }] },
    { content: '', toolCallDeltas: [{ index: 0, function: {
      name: 'learning_ui', arguments: JSON.stringify(card),
    } }], finishReason: 'tool_calls' },
  ]])
  const events = await collect(new CoachAgentRunner(fake.port).run({
    ...input(async call => {
      assert.equal(call.name, 'present_learning_ui')
      assert.equal(call.assistantMessage.content, intro)
      assert.equal(call.afterTextOffset, intro.length)
      return { output: {}, presentation, waiting: true }
    }),
    problemStep: () => ({ questions: ['练习题干'] }),
  }))
  assert.deepEqual(events.filter(e => e.type === 'text_delta'), [{ type: 'text_delta', text: intro }])
  assert.ok(events.some(e => e.type === 'ui'))
  assert.ok(events.some(e => e.type === 'completed' && e.waiting && e.content === intro))
  assert.equal(fake.requests.length, 1)
})

test('a split present_ tool name preserves ordinary UI prose and withholds unchecked calculations', async () => {
  const facts = [{ label: '待核条件', explanation: '已核对结论' }]
  for (const ui of [true, false]) {
    const fake = scripted([[
      { content: '同帧正文', toolCallDeltas: [{ index: 0, id: 'split', function: { name: 'present_' } }] },
      { content: '继续', toolCallDeltas: [{ index: 0, function: {
        name: ui ? 'learning_ui' : 'verified_result', arguments: JSON.stringify(ui ? card : { condition: facts[0].label }),
      } }], finishReason: 'tool_calls' },
    ]])
    const result = await collect(new CoachAgentRunner(fake.port).run({
      ...input(async call => {
        assert.equal(call.assistantMessage.content, '同帧正文继续')
        assert.equal(call.afterTextOffset, '同帧正文继续'.length)
        return { output: {}, presentation, waiting: true }
      }),
      verifiedResults: () => facts,
    }))
    const expected = ui ? '同帧正文继续' : facts[0].explanation
    assert.deepEqual(result.filter(event => event.type === 'text_delta'), [{ type: 'text_delta', text: expected }])
    assert.ok(result.some(event => event.type === 'completed' && event.content === expected))
    assert.equal(result.some(event => event.type === 'ui'), ui)
  }
})

test('independent exercise is one clean turn, never mixed with existing content or advice', async () => {
  const exercise = 'assign_independent_question'
  const stem = '有 24 本书，平均放到 4 个格子中，每格放几本？'
  const run = (rounds: ChatCompletionStreamEvent[][], initialContent = '') => {
    const fake = scripted(rounds)
    return collect(new CoachAgentRunner(fake.port).run({
      ...input(async () => ({ output: {}, presentation })), independentQuestion: true, initialContent,
    }))
  }
  const call = callEvents(exercise, { stem })
  await assert.rejects(run([[{ content: '可以先想除法。' }, ...call]]), /不完整/)
  await assert.rejects(run([call], '刚才的提示'), /不完整/)
  await assert.rejects(run([callEvents('present_learning_ui', card), call]), /不完整/)
  for (const invalid of [stem + '\n先想除法。', '有 24 本书。\n\n每格放几本？']) {
    await assert.rejects(run([callEvents(exercise, { stem: invalid })]), /不完整/)
  }
  const events = await run([callEvents(exercise, { stem, solution: '6' })])
  assert.deepEqual(events, [
    { type: 'text_delta', text: stem },
    { type: 'completed', content: stem, waiting: false, messages: [{ role: 'assistant', content: stem }] },
  ])
})

test('ordinary Agent drains an active real Gateway response beyond the response-header deadline', async () => {
  const parts = Array.from({ length: 10 }, (_, index) => `第${index + 1}步。`)
  const upstream = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-AI-Route-Revision': revision })
    const write = (delta: object, finishReason: string | null = null) => {
      response.write(`data: ${JSON.stringify({ model: 'synthetic-v1', choices: [{ delta, finish_reason: finishReason }] })}\n\n`)
    }
    write({ content: parts[0] })
    let next = 1
    const timer = setInterval(() => {
      if (next < parts.length) { write({ content: parts[next++] }); return }
      clearInterval(timer)
      write({}, 'stop')
      response.end('data: [DONE]\n\n')
    }, 120)
    response.on('close', () => clearInterval(timer))
  })
  await new Promise<void>(resolve => upstream.listen(0, '127.0.0.1', resolve))
  try {
    const address = upstream.address()
    assert.ok(address && typeof address !== 'string')
    const port = new HttpChatCompletionAdapter({ baseUrl: `http://127.0.0.1:${address.port}`, accessSecret: 'synthetic', timeoutMs: 750 })
    const events = await collect(new CoachAgentRunner(port).run({ ...input(async () => { assert.fail('plain teaching text does not need a tool') }), allowLongStreaming: true }))
    const deltas = events.flatMap(event => event.type === 'text_delta' ? [event.text] : [])
    assert.deepEqual(deltas, parts)
    assert.deepEqual(events.at(-1), { type: 'completed', messages: [{ role: 'assistant', content: parts.join('') }], waiting: false, content: parts.join('') })
  } finally {
    upstream.closeAllConnections()
    await new Promise<void>(resolve => upstream.close(() => resolve()))
  }
})

test('a stalled non-success Gateway body still has an HTTP deadline', { timeout: 5000 }, async () => {
  const upstream = createServer((_request, response) => {
    response.writeHead(503, { 'Content-Type': 'application/json' })
    response.write('{')
  })
  await new Promise<void>(resolve => upstream.listen(0, '127.0.0.1', resolve))
  try {
    const address = upstream.address()
    assert.ok(address && typeof address !== 'string')
    const port = new HttpChatCompletionAdapter({ baseUrl: `http://127.0.0.1:${address.port}`, accessSecret: 'synthetic', timeoutMs: 750 })
    const result = new CoachAgentRunner(port).run(input(async () => { assert.fail('Gateway error cannot execute a tool') }))
    const deadline = AbortSignal.timeout(2000)
    const stillPending = new Promise((_, reject) => deadline.addEventListener('abort', () => reject(new Error('error response lost its HTTP deadline')), { once: true }))
    await assert.rejects(Promise.race([collect(result), stillPending]), { name: 'AbortError' })
  } finally {
    upstream.closeAllConnections()
    await new Promise<void>(resolve => upstream.close(() => resolve()))
  }
})

test('Agent allows zero tools and returns only this turn transcript', async () => {
  const fake = scripted([[{ content: '你好。' }, { content: '', finishReason: 'stop' }]])
  const events = await collect(new CoachAgentRunner(fake.port).run(input(async () => { throw new Error('must not execute') })))
  assert.deepEqual(events.at(-1), { type: 'completed', messages: [{ role: 'assistant', content: '你好。' }], waiting: false, content: '你好。' })
  assert.equal(fake.requests[0].expectedRouteRevision, revision)
})

function desktopRun() {
  return { ...input(async () => assert.fail('a final answer must not execute a business tool')),
    tools: [COACH_UI_TOOL], sceneSystem: () => '教学业务约束',
    messages: [{ role: 'system' as const, content: '教学业务约束' }, { role: 'user' as const, content: '能再解释一下吗？' }] }
}

test('desktop construction derives fixed lengths, extrema and strict inequality from one angle', async () => {
  for (const [a, b, direction] of [[8, 5, 0], [5, 8, -72], [2.5, 2.5, 90], [3, 4, 270], [.2, .3, -360]]) {
    const fake = scripted([callEvents('draw_interactive_scene', {
      construction: { lengths: [a, b], direction, goal: direction ? 'distance' : 'path' },
    })])
    const events = await collect(new CoachAgentRunner(fake.port).run(desktopRun()))
    assert.equal(fake.requests.length, 1)
    assert.match(JSON.stringify(fake.requests[0].tools?.[0]), /"construction"/)
    const last = events.at(-1)!
    assert.ok(last.type === 'completed' && !last.waiting)
    assert.match(last.content, /共线/)
    assert.match(last.content, /线段.*最短/)
    assert.match(last.content, /BA \+ AC > BC/)
    assert.match(last.content, /任意一边/)
    const scene = compileScene(last.content.match(/\[xy1-scene-inline\]: #xy '(.*)'/)![1])
    assert.ok(scene?.param)
    assert.equal(scene.param.min, 0)
    assert.equal(scene.param.max, 360)
    const equal = (actual: number, wanted: number) => assert.ok(Math.abs(actual-wanted) < 1e-9)
    const radians = (deg: number) => deg * Math.PI / 180
    for (let t = 0; t <= 360; t++) {
      const [shape, [plot]] = scene.at(t)!
      const [x, y] = shape.find(m => m.label === 'B')!.values
      const [u, v] = shape.find(m => m.label === 'C')!.values
      equal(x, a*Math.cos(radians(direction)))
      equal(y, a*Math.sin(radians(direction)))
      equal(Math.hypot(u, v), b)
      equal(shape.find(m => m.kind === 'circle')!.values[2], b)
      equal(plot.values[1], Math.hypot(x-u, y-v))
      if (t % 180 === 0) {
        equal(x*v-y*u, 0)
        equal(plot.values[1], t === 180 ? a+b : Math.abs(a-b))
      } else assert.ok(plot.values[1] > Math.abs(a-b) && plot.values[1] < a+b)
    }
  }
})

test('checked scenes reject false or unreachable comparisons and preserve legacy plots and text', () => {
  const render = (input: object) => COACH_LINKED_SCENE_TOOL.render(JSON.stringify(input), '')
  const fields = { title: '长度', param: ['a', 0, 5, 1, '输入'], views: [{ axes: ['输入', '输出'], marks: [['plot', 'a^2']] }] }
  const legacy = { ...fields, explanation: '原话', observation: '试一试。' }
  assert.match(render(legacy)!, /^原话\n\n\[xy1-scene-inline\].*试一试。$/s)
  assert.match(render({ ...fields, inspect: { at: [1,3], relation: 'higher' } })!, /两次读数.*xy1-scene-inline/s)
  for (const inspect of [{ at: [1,6], relation: 'higher' }, { at: [1,3], relation: 'lower' }, { at: [1,1], relation: 'equal' }]) {
    const reply = render({ ...legacy, inspect })!
    assert.doesNotMatch(reply, /xy1-scene-inline/)
    assert.match(reply, /原话/)
    assert.match(reply, /未显示/)
  }
  for (const lengths of [[0, 5], [8], [8, -3], ['8', 5], [8, 5, 2], [1, 1.0001], [1.0001, 1], [1.0015, 1]]) {
    assert.doesNotMatch(render({ construction: { lengths, goal: 'path' } })!, /xy1-scene-inline/)
  }
  const construction = { lengths: [8,5], goal: 'distance' }
  assert.doesNotMatch(render({ construction, ...fields })!, /xy1-scene-inline/)
  assert.equal(render({ construction, explanation: '[AI_COACH_QUESTION]' }), undefined)
  assert.equal(COACH_LINKED_SCENE_TOOL.render('{"construction":{},"construction":{}}', ''), undefined)
})

test('checked readings must be distinguishable and reproducible on the same controls as the graph', () => {
  const compare = (expression: string, at: number[], relation: string) => COACH_LINKED_SCENE_TOOL.render(JSON.stringify({
    param: ['x', 0, 10, 1, '输入'], title: '两个位置', views: [{ axes: ['输入', '读数'], marks: [['plot', expression]] }],
    inspect: { at, relation },
  }), '')!
  for (const [expression, at, relation] of [
    ['3*x', [.5, 2], 'higher'], ['2*x+1', [1,3], 'higher'], ['(x-2)^2', [3,2], 'lower'],
    ['cos(x*pi/4)', [1,7], 'equal'], ['sin(x*pi/4)', [0,4], 'equal'],
  ] as const) {
    assert.match(compare(expression, [...at], relation), /两次读数.*xy1-scene-inline.*输入/s)
  }
  assert.doesNotMatch(compare('x', [1,1.00001], 'higher'), /xy1-scene-inline/)
  assert.doesNotMatch(compare('x^3', [0,.01], 'higher'), /xy1-scene-inline/)
  assert.doesNotMatch(compare('x-x+7', [0,6], 'higher'), /xy1-scene-inline/)
  assert.doesNotMatch(compare('1/(x-3.1234)', [0,6], 'higher'), /xy1-scene-inline/)
})

test('desktop agent links a moving point and its graph to one ground reference, without a second call', async () => {
  const explanation = '比较不同的时刻。', observation = '两边的数值是否相同？'
  const inspect = async (extra: object) => {
    const args = { explanation, observation, motion: 'vertical_circle', ...extra }
    const fake = scripted([callEvents('draw_interactive_scene', args)])
    const events = await collect(new CoachAgentRunner(fake.port).run(desktopRun()))
    assert.equal(fake.requests.length, 1)
    assert.equal(fake.requests[0].toolChoice, 'required')
    assert.match(JSON.stringify(fake.requests[0].tools?.find(t => t.function.name === 'draw_interactive_scene')), /vertical_circle/)
    assert.deepEqual(events.map(e => e.type), ['text_delta', 'completed'])
    const last = events.at(-1)!
    assert.ok(last.type === 'completed' && !last.waiting)
    assert.deepEqual(last.messages, [{ role: 'assistant', content: last.content }])
    return last.content
  }
  const scale = { radius: 3, bottom: 2, period: 20 }
  for (const [params, period, low, radius] of [
    [{}, 1, 0, 1], [{ scale }, 20, 2, 3], [{ scale: { radius: 1, bottom: 2, period: 12 } }, 12, 2, 1],
  ] as const) {
    const answer = await inspect(params)
    const [reading, boundary, declaration, source, first, last] = answer.split('\n\n')
    assert.match(reading, /每个时刻.*唯一.*函数/)
    assert.ok(reading.includes('scale' in params ? '第 ' + period / 4 + ' 秒和第 ' + period * 3 / 4 + ' 秒' : '0.25 个周期和 0.75 个周期'))
    assert.match(boundary, /只有中间高度.*最高点和最低点各.*首尾.*不同.*同一/)
    assert.equal(source, '#### 查看 AI 原讲解（可能有误）')
    assert.equal(first, explanation)
    assert.equal(last, observation)
    assert.ok(answer.endsWith(explanation + '\n\n' + observation))
    const spec = declaration.match(/^\[xy1-scene-inline\]: #xy '(.*)'$/)![1]
    const plain = reading.replaceAll('**', '')
    assert.equal(matchesMotionReading(spec, plain, boundary), true)
    assert.equal(matchesMotionReading(spec, plain, '其他文字'), false)
    assert.equal(matchesMotionReading(spec.replace('1-cos(a)', '1+cos(a)'), plain, boundary), false)
    const scene = compileScene(spec)
    assert.ok(scene?.param)
    assert.match(scene.title, /示意.*地面/)
    assert.equal(scene.views[0].axes?.[1], scene.views[1].axes?.[1])
    assert.match(scene.views[1].axes![1], 'scale' in params ? /米/ : /半径/)
    const [ground, baseline] = scene.at(0)!.map(marks => marks.find(m => m.kind === 'line')!.values)
    assert.equal(ground[1], 0)
    assert.equal(ground[3], 0)
    assert.equal(ground[2] - ground[0], low + 2 * radius)
    assert.deepEqual(baseline, [0, 0, period, 0])
    assert.equal(scene.param.max, period)
    for (const [i, factor] of [0, 1, 2, 1, 0].entries()) {
      const [left, right] = scene.at(i * period / 4)!
      const [x, y] = left.find(m => m.kind === 'trace')!.values
      const [time, h] = right.find(m => m.kind === 'plot')!.values
      assert.equal(time, i * period / 4)
      assert.equal(y, h)
      assert.ok(Math.abs(h - (low + radius * factor)) < 1e-9)
      if (i === 1 || i === 3) assert.ok(Math.abs(x - (i === 1 ? radius : -radius)) < 1e-9)
    }
    for (const [a, b] of scene.samples) {
      assert.equal(a.find(m => m.kind === 'trace')!.values[1], b.find(m => m.kind === 'plot')!.values[1])
    }
  }
  const title = '题'.repeat(40)
  assert.ok((await inspect({ title })).includes(title))
  for (const bad of [{ motion: 'unknown' }, { title: null }, { title: title + '外' }, { scale: { radius: 5 } }, { scale: null },
    { scale: { ...scale, period: 0 } }, { scale: { ...scale, bottom: -1 } },
    { scale: { ...scale, radius: '1+1' } }, { scale: { ...scale, extra: 1 } },
    { views: [] }, { let: { h: 't' } }, { title: '<img>' }]) {
    assert.equal(await inspect(bad), explanation)
  }
})

test('a single height plot and the linked view share a period, extrema and distinct endpoint times', async () => {
  const build = async (arg: object) => {
    const fake = scripted([callEvents('draw_interactive_scene', {
      explanation: '原始说明。', observation: '自己比较一下。', ...arg,
    })])
    const last = (await collect(new CoachAgentRunner(fake.port).run(desktopRun()))).at(-1)
    assert.equal(fake.requests.length, 1)
    assert.ok(last?.type === 'completed' && !last.waiting)
    const raw = last.content.match(/^\[xy1-scene-inline\]: #xy '(.*)'$/m)?.[1]
    if (!raw) assert.equal(last.content, '原始说明。')
    else if ('motion' in arg) {
      assert.match(last.content, /^\*\*图上核对\*\*.*唯一.*函数/)
      assert.ok(last.content.endsWith('#### 查看 AI 原讲解（可能有误）\n\n原始说明。\n\n自己比较一下。'))
    } else assert.equal(last.content, '原始说明。\n\n' + "[xy1-scene-inline]: #xy '" + raw + "'\n\n自己比较一下。")
    return raw && compileScene(raw)
  }
  for (const scale of [undefined, { period: 30, radius: 2.5, bottom: 0.5 }]) {
    const p = scale?.period ?? 1, r = scale?.radius ?? 1, b = scale?.bottom ?? 0
    const single = await build({ motion: 'vertical_height', scale })
    const linked = await build({ motion: 'vertical_circle', scale })
    assert.ok(single && single.param && linked && linked.param)
    assert.equal(single.views.length, 1)
    assert.deepEqual(single.param, linked.param)
    assert.deepEqual(single.views[0].axes, linked.views[1].axes)
    assert.equal(single.param.label, single.views[0].axes![0])
    assert.match(single.param.label, scale ? /秒/ : /周期/)
    const readings = Array.from({ length: 121 }, (_, i) => {
      const t = p * i / 120, marks = single.at(t)![0]
      assert.deepEqual(marks, linked.at(t)![1])
      const [time, h] = marks.find(m => m.kind === 'plot')!.values
      assert.equal(time, t)
      assert.ok(Math.abs(h - (b + r * (1 - Math.cos(2 * Math.PI * i / 120)))) < 1e-9)
      return h
    })
    // Count a geometric revolution on [0, p), then check its endpoint separately.
    const occurrences = (h: number) => readings.slice(0, -1).filter(n => Math.abs(n - h) < 1e-9).length
    assert.equal(occurrences(b), 1)
    assert.equal(occurrences(b + 2 * r), 1)
    for (const h of readings.slice(1, 60)) assert.equal(occurrences(h), 2)
    assert.equal(readings[0], readings[120])
    assert.deepEqual(single.at(0)![0].filter(m => m.kind === 'text').map(m => m.label), ['起点（最低）', '最高', '终点（最低）'])
  }
  const plot = (label: string, x: string) => build({
    title: '示意', param: ['u', 0, 4, 1, label], views: [{ axes: [x, '位移'], marks: [['plot', 'sin(u)']] }],
  })
  assert.equal(await plot('时间 t（弧度）', '时间 t'), undefined)
  assert.equal(await plot('转角（rad）', '经过时间'), undefined)
  for (const [slider, axis] of [
    ['t（秒）', '转角（弧度）'], ['时间（秒）', '转角（度）'], ['t（分钟）', '相位（rad）'],
    ['u（周期数）', 'θ (deg)'], ['t(s)', '转角 (rad)'],
  ]) assert.equal(await plot(slider, axis), undefined)
  assert.ok(await plot('转角（弧度）', '角度'))
  assert.ok(await plot('相位（度）', '转角（度）'))
  assert.ok(await plot('时间（秒）', '速度'))
  assert.ok(await build({
    title: '位置轨迹', param: ['u', 0, 4, 1, '时间（秒）'],
    views: [{ axes: ['转角（度）', '位移'], marks: [['trace', 'u', 'sin(u)']] }],
  }))
})

test('desktop selection preserves the independent stem and the existing verified-result route', async () => {
  const stem = '写一个负数，并说明理由。'
  const fake = scripted([callEvents('assign_independent_question', { stem })])
  const events = await collect(new CoachAgentRunner(fake.port).run({ ...desktopRun(), independentQuestion: true }))
  assert.equal(fake.requests.length, 1)
  assert.equal(fake.requests[0].toolChoice, 'required')
  assert.deepEqual(events.filter(e => e.type === 'text_delta'), [{ type: 'text_delta', text: stem }])
  const facts = [{ label: '给定条件', explanation: '已核算。' }]
  const verified = scripted([callEvents('present_verified_result', { condition: facts[0].label })])
  const result = await collect(new CoachAgentRunner(verified.port).run({ ...desktopRun(), verifiedResults: () => facts }))
  assert.equal(verified.requests.length, 1)
  assert.equal(verified.requests[0].toolChoice, 'auto')
  assert.ok(!verified.requests[0].tools?.some(t => t.function.name === 'reply_in_text'))
  assert.deepEqual(result.filter(e => e.type === 'text_delta'), [{ type: 'text_delta', text: facts[0].explanation }])
})

test('desktop text is a one-call answer, streaming just its decoded text before the last fragment', async () => {
  const text = '先读“**定义**”。\n公式 $\\frac{2}{3}$，反斜杠\\，引号 "A"。🌱'
  const raw = JSON.stringify({ text }).replace('🌱', '\\ud83c\\udf31')
  let early = '', requests = 0
  const port: ChatCompletionPort = { complete: async () => assert.fail(), async *stream(request) {
    assert.equal(++requests, 1)
    assert.equal(request.toolChoice, 'required')
    assert.deepEqual(request.tools?.map(t => t.function.name).sort(), ['draw_interactive_scene', 'present_learning_ui', 'reply_in_text'])
    yield { model: 'synthetic-v1', content: '', toolCallDeltas: [{ index: 0, id: 't', function: { name: 'reply_in_' } }] }
    for (let i = 0; i < raw.length; i++) {
      yield { content: '', toolCallDeltas: [{ index: 0, function: { name: i ? '' : 'text', arguments: raw[i] } }] }
      if (i === 15) assert.ok(early.startsWith('先读'))
    }
    yield { content: '', finishReason: 'tool_calls' }
  } }
  const events: CoachAgentEvent[] = []
  for await (const e of new CoachAgentRunner(port).run(desktopRun())) {
    events.push(e)
    if (e.type === 'text_delta') {
      assert.doesNotMatch(e.text, /[\uD800-\uDFFF]/u)
      early += e.text
      assert.ok(text.startsWith(early))
    }
  }
  assert.equal(early, text)
  assert.deepEqual(events.at(-1), { type: 'completed', content: text, messages: [{ role: 'assistant', content: text }], waiting: false })
  assert.ok(events.slice(0, -1).every(e => e.type === 'text_delta'))
})

test('a desktop terminal reply reports the upstream model only for a verified visible answer and a complete stream', async () => {
  const text = callEvents('reply_in_text', { text: 'PRIVATE_ANSWER' })
  const drawing = callEvents('draw_interactive_scene', { title: '示意', param: ['a', 0, 2, 1, '输入'],
    views: [{ marks: [['plot', 'a*a']] }], explanation: 'PRIVATE_ANSWER', observation: '试一试。' })
  for (const [kind, parts, success] of [
    ['text', text, true], ['illustrated', drawing, true], ['empty', [], false],
    ['partial', text.slice(0, 2), false], ['broken', callEvents('reply_in_text', { text: 'PRIVATE_ANSWER', extra: 1 }), false],
    ['waiting', callEvents('present_learning_ui', card), false], ['interrupted', text, false], ['cancelled', text, false],
    ['diagram interrupted', drawing, false], ['diagram cancelled', drawing, false],
  ] as const) {
    const rows: unknown[][] = []
    const service = new LlmService({ $executeRaw: async (_sql: unknown, ...values: unknown[]) => rows.push(values) } as any, {} as any, scripted([]).port)
    const controller = new AbortController()
    async function* upstream() {
      for (const part of parts) yield { model: 'synthetic-v1', ...part }
      if (kind.endsWith('interrupted')) throw new Error('no DONE')
      if (kind.endsWith('cancelled')) controller.abort()
    }
    let visible = false
    const runner = new CoachAgentRunner({ complete: async () => assert.fail(), stream: () =>
      service.observeCoachGatewayStream(upstream(), 'gpt-6-2-sol', { traceId: 'synthetic', attempt: 'primary' },
        controller.signal, () => visible) })
    let output = ''
    const consume = async () => {
      for await (const event of runner.run({ ...desktopRun(), signal: controller.signal,
        onFinalReplyValidated: () => { visible = true },
        execute: async () => ({ output: { saved: true }, presentation, waiting: true }) })) {
        if (event.type === 'text_delta') output += event.text
      }
    }
    if (success || kind === 'waiting') await consume()
    else await assert.rejects(consume)
    assert.equal(output.includes('[xy1-scene-inline]'), kind === 'illustrated', kind)
    // On cancellation the runner closes the upstream iterator asynchronously.
    await new Promise<void>(resolve => setImmediate(resolve))
    assert.equal(rows.length, 1, kind)
    assert.equal(rows[0][5], success ? 'success' : kind.endsWith('cancelled') ? 'cancelled' : 'failed', kind)
    const details = JSON.parse(String(rows[0][9]))
    assert.equal(details.modelStatus, success ? 'reported' : 'incomplete', kind)
    assert.equal(details.upstreamModel, success ? 'synthetic-v1' : undefined, kind)
    assert.doesNotMatch(JSON.stringify(rows), /PRIVATE_|reply_in_text|draw_interactive_scene/)
  }
})

test('malformed, unauthorized or mixed final answers never execute tools, complete or start another call', async () => {
  for (const [raw, mode] of [
    ['{"text":"未结束', 'partial'], ['{"text":"x","text":"y"}', 'duplicate'], ['{"other":"x"}', 'unknown'],
    ['{"text":1}', 'number'], ['{"text":" "}', 'blank'], ['{"text":"x"}', 'revoked'], ['{"text":"x"}', 'mixed'],
    ['{"text":"x"}', 'second'], ['{"text":"x"}', 'unavailable'],
    ['{"text":"\\ud800a"}', 'unpaired-high'], ['{"text":"\\udf31"}', 'unpaired-low'],
  ]) {
    const fake = scripted([[
      { content: mode === 'mixed' ? '前缀' : '', toolCallDeltas: [{ index: 0, id: 't', function: { name: 'reply_in_text', arguments: raw } }] },
      ...(mode === 'second' ? [{ content: '', toolCallDeltas: [{ index: 1, id: 'u', function: { name: 'present_learning_ui', arguments: '{}' } }] }] : []),
      { content: '', finishReason: mode === 'length' ? 'length' : 'tool_calls' },
    ]])
    let active = mode !== 'unavailable'
    const run = { ...desktopRun(), sceneSystem() {
      const allowed = active
      if (mode === 'revoked') active = false
      return allowed ? '教学业务约束' : undefined
    } }
    await assert.rejects(() => collect(new CoachAgentRunner(fake.port).run(run)), /不完整/, mode)
    assert.equal(fake.requests.length, 1)
  }
})

test('a desktop choice rejects a raw envelope, nested canvas, unknown or multiple calls before executing or continuing', async () => {
  for (const events of [
    [{ content: '{"text":"直接返回的参数"}', finishReason: 'stop' }],
    callEvents('not_available', {}),
    [{ content: '', toolCallDeltas: [0, 1].map(index => ({ index, id: 'c' + index,
      function: { name: 'present_learning_ui', arguments: JSON.stringify(card) } })), finishReason: 'tool_calls' }],
    [{ content: '', toolCallDeltas: [{ index: 0, id: 'c', function: { name: 'reply_in_text', arguments: '{"text":"一段解释。\\n[xy1-scen' } }] },
      { content: '', toolCallDeltas: [{ index: 0, function: { arguments: 'e-inline]: #xy ..."}' } }], finishReason: 'tool_calls' }],
  ]) {
    const fake = scripted([events])
    let visible = ''
    await assert.rejects(async () => {
      for await (const event of new CoachAgentRunner(fake.port).run(desktopRun())) {
        if (event.type === 'text_delta') visible += event.text
      }
    }, /不完整/)
    assert.doesNotMatch(visible, /xy1-scene-inline|直接返回的参数/)
    assert.equal(fake.requests.length, 1)
  }
})

test('grounded final tools validate the receipt before EOF but publish only after a clean stream', async () => {
  const questions = ['例 7 三条边分别长 6 cm、10 cm、4 cm，能围成三角形吗？']
  const compare = sideComparison(questions)
  const guide = callEvents('guide_problem', { source: '例7', text: '先圈出已知的三条边长。' })
  const check = callEvents('compare_triangle_sides', { groups: [[4, 10, 6]] })
  for (const [label, parts, good] of [
    ['guide', guide, true], ['check', check, true],
    ['exercise', callEvents('assign_independent_question', { stem: '小明有 3 张卡片，又得到 2 张，现在有多少张？' }), true],
    ['result', callEvents('present_verified_result', { condition: '已核条件' }), true],
    ['interrupted', guide, false], ['cancelled', check, false],
    ['invalid', callEvents('compare_triangle_sides', { groups: [[4, 5, 6]] }), false],
    ['missing finish', guide.slice(0, -1), false],
  ] as const) {
    let verified = 0, output = ''
    const rows: unknown[][] = []
    const service = new LlmService({ $executeRaw: async (_sql: unknown, ...values: unknown[]) => rows.push(values) } as any, {} as any, scripted([]).port)
    const controller = new AbortController()
    async function* upstream() {
      for (const part of parts) yield { model: 'synthetic-v1', ...part }
      assert.equal(output, '', 'do not publish a final result before EOF')
      if (label === 'interrupted') throw Error('no DONE')
      if (label === 'cancelled') controller.abort()
    }
    const run = new CoachAgentRunner({ complete: async () => assert.fail(), stream: () =>
      service.observeCoachGatewayStream(upstream(), 'gpt-6-2-sol', { traceId: 'synthetic', attempt: 'primary' },
        controller.signal, () => verified > 0) }).run({
      ...input(async () => assert.fail()), signal: controller.signal, independentQuestion: true,
      verifiedResults: () => [{ label: '已核条件', explanation: '核对过的结论。' }],
      problemStep: () => ({ questions, compare }), onFinalReplyValidated: () => { verified++ },
    })
    const consume = async () => { for await (const e of run) if (e.type === 'text_delta') output += e.text }
    if (good) await consume()
    else await assert.rejects(consume)
    await new Promise<void>(resolve => setImmediate(resolve))
    assert.equal(!!output, good, label)
    assert.equal(rows.length, 1, label)
    assert.equal(rows[0][5], good ? 'success' : label === 'cancelled' ? 'cancelled' : 'failed', label)
    assert.equal(JSON.parse(String(rows[0][9])).modelStatus, good ? 'reported' : 'incomplete', label)
    assert.doesNotMatch(JSON.stringify(rows), /三角形|6 cm|guide_problem|compare_triangle_sides/)
    if (good) assert.equal(verified, 1)
  }
})

test('a grounded plain explanation continues once with only decoded text, never tool arguments or a held card', async () => {
  const start = '先看第一行。\n| 项 | 值 |\n|---|---|\n| 长度 | '
  const tail = '$a+b$ |'
  const problemStep = () => ({ questions: ['例 7 把两个量填入表格。'] })
  const length = (raw: string): ChatCompletionStreamEvent => ({ content: '', finishReason: 'length',
    toolCallDeltas: [{ index: 0, id: 't', function: { name: 'reply_in_text', arguments: raw } }] })
  const prefix = JSON.stringify({ text: start }).slice(0, -2)
  for (const fragment of [prefix, prefix + '\\u7', prefix + '"}']) {
    const fake = scripted([[length(fragment)], [{ content: tail, finishReason: 'stop' }]])
    const events = await collect(new CoachAgentRunner(fake.port).run({
      ...input(async () => assert.fail()), allowLongStreaming: true, problemStep,
    }))
    assert.deepEqual(fake.requests.map(r => r.toolChoice), ['required', 'none'])
    assert.deepEqual(fake.requests[1].messages.at(-2), { role: 'assistant', content: start })
    assert.deepEqual(events.filter(e => e.type === 'text_delta').map(e => e.text), [start, tail])
    const last = events.at(-1)
    assert.ok(last?.type === 'completed' && last.content === start + tail)
  }
  for (const fragment of [prefix + '[AI_COACH_QUESTION]{"', prefix + '","unexpected":3}', prefix + '\\q']) {
    const fake = scripted([[length(fragment)]])
    const run = new CoachAgentRunner(fake.port).run({ ...input(async () => assert.fail()), allowLongStreaming: true, problemStep })
    await assert.rejects(collect(run))
    assert.equal(fake.requests.length, 1)
  }
})

test('a truncated text decision keeps the received prose and never extends incomplete JSON as another turn', async () => {
  const fake = scripted([[{ content: '', toolCallDeltas: [{ index: 0, id: 't', function: {
    name: 'reply_in_text', arguments: '{"text":"已经显示的解释。' } }], finishReason: 'length' }]])
  const iterator = new CoachAgentRunner(fake.port).run({ ...desktopRun(), allowLongStreaming: true })[Symbol.asyncIterator]()
  assert.deepEqual((await iterator.next()).value, { type: 'text_delta', text: '已经显示的解释。' })
  await assert.rejects(iterator.next(), { code: 'budget_exceeded' })
  assert.equal(fake.requests.length, 1)
})

test('cancelling a partial desktop explanation never releases the parameter envelope or the next fragment', async () => {
  const controller = new AbortController()
  const fake = scripted([[
    { content: '', toolCallDeltas: [{ index: 0, id: 't', function: { name: 'reply_in_text', arguments: '{"text":"第一句。\\u' } }] },
    { content: '', toolCallDeltas: [{ index: 0, function: { arguments: '7b2c二句。"}' } }] },
    { content: '', finishReason: 'tool_calls' },
  ]])
  const iterator = new CoachAgentRunner(fake.port).run({ ...desktopRun(), signal: controller.signal })[Symbol.asyncIterator]()
  assert.deepEqual((await iterator.next()).value, { type: 'text_delta', text: '第一句。' })
  controller.abort()
  await assert.rejects(iterator.next(), { name: 'AbortError' })
  assert.equal(fake.requests.length, 1)
})

test('a desktop decision preserves existing waiting cards, tool continuation and resume rules', async () => {
  for (const waiting of [true, false]) {
    const fake = scripted([callEvents('present_learning_ui', card), [{ content: '接着看下一步。', finishReason: 'stop' }]])
    const events = await collect(new CoachAgentRunner(fake.port).run({ ...desktopRun(),
      execute: async () => ({ output: { saved: true }, presentation, waiting }) }))
    assert.deepEqual(fake.requests.map(r => r.toolChoice), waiting ? ['required'] : ['required', 'auto'])
    assert.equal(events.filter(e => e.type === 'ui').length, 1)
    const end = events.at(-1)
    assert.ok(end?.type === 'completed' && end.waiting === waiting)
    if (!waiting) assert.deepEqual(fake.requests[1].tools?.map(t => t.function.name), ['present_learning_ui'])
  }
  const fake = scripted([[{ content: '继续。', finishReason: 'stop' }]])
  await collect(new CoachAgentRunner(fake.port).run({ ...desktopRun(), initialContent: '上次内容' }))
  assert.equal(fake.requests[0].toolChoice, 'auto')
  assert.deepEqual(fake.requests[0].tools?.map(t => t.function.name), ['present_learning_ui'])
})

test('ordinary Agent continues once after a provider length finish and completes the same answer', async () => {
  const fake = scripted([
    [{ content: '先把两边同时加', finishReason: 'length' }],
    [{ content: '上 2。' }, { content: '', finishReason: 'stop' }],
  ])
  const events = await collect(new CoachAgentRunner(fake.port).run({ ...input(async () => { assert.fail('plain answer cannot execute a tool') }), allowLongStreaming: true }))
  assert.equal(fake.requests.length, 2)
  assert.equal(fake.requests[1].maxTokens, fake.requests[0].maxTokens)
  assert.equal(fake.requests[1].toolChoice, 'none')
  assert.deepEqual(fake.requests[1].messages.at(-2), { role: 'assistant', content: '先把两边同时加' })
  assert.equal(fake.requests[1].messages.at(-1)?.role, 'user')
  assert.deepEqual(events.filter(event => event.type === 'text_delta'), [
    { type: 'text_delta', text: '先把两边同时加' }, { type: 'text_delta', text: '上 2。' },
  ])
  const completed = events.filter(event => event.type === 'completed')
  assert.equal(completed.length, 1)
  assert.equal(completed[0].content, '先把两边同时加上 2。')
})

test('ordinary Agent keeps partial text and does not open a third generation after another length finish', async () => {
  const fake = scripted([
    [{ content: '前段' }, { content: '', finishReason: 'length' }],
    [{ content: '后段' }, { content: '', finishReason: 'length' }],
  ])
  const seen: CoachAgentEvent[] = []
  const collectFailed = async () => {
    for await (const event of new CoachAgentRunner(fake.port).run({ ...input(async () => { assert.fail('unexpected tool') }), allowLongStreaming: true })) seen.push(event)
  }
  await assert.rejects(collectFailed, /输出上限/)
  assert.equal(fake.requests.length, 2)
  assert.deepEqual(seen, [{ type: 'text_delta', text: '前段' }, { type: 'text_delta', text: '后段' }])
})

test('a model cannot execute a tool instead of finishing the plain-text continuation', async () => {
  const fake = scripted([
    [{ content: '这是前段。' }, { content: '', finishReason: 'length' }],
    callEvents(COACH_UI_TOOL.name, card),
  ])
  let executed = 0
  const run = new CoachAgentRunner(fake.port).run({ ...input(async () => { executed++; return { output: {} } }), allowLongStreaming: true })
  await assert.rejects(() => collect(run), /不完整/)
  assert.equal(executed, 0)
})

test('an empty continuation does not mark the known partial answer as complete', async () => {
  const fake = scripted([
    [{ content: '这只是前段。' }, { content: '', finishReason: 'length' }],
    [{ content: '  ' }, { content: '', finishReason: 'stop' }],
  ])
  const events: CoachAgentEvent[] = []
  const run = new CoachAgentRunner(fake.port).run({ ...input(async () => { assert.fail('unexpected tool') }), allowLongStreaming: true })
  await assert.rejects(async () => { for await (const event of run) events.push(event) }, /续写未返回内容/)
  assert.equal(events.some(event => event.type === 'completed'), false)
})

test('Agent recovery retains saved text in completion and subsequent UI offsets without emitting it twice', async () => {
  const fake = scripted([[{ content: '继续。' }, ...callEvents(COACH_UI_TOOL.name, card)]])
  const events = await collect(new CoachAgentRunner(fake.port).run({ ...input(async request => {
    assert.equal(request.afterTextOffset, '已保存。继续。'.length)
    return { output: {}, presentation: { ...presentation, afterTextOffset: request.afterTextOffset }, waiting: true }
  }), initialContent: '已保存。' }))
  assert.deepEqual(events.filter(event => event.type === 'text_delta'), [{ type: 'text_delta', text: '继续。' }])
  assert.equal((events.at(-1) as any).content, '已保存。继续。')
})

test('Agent persists before publishing pure UI and ends waiting without invented text', async () => {
  const fake = scripted([callEvents(COACH_UI_TOOL.name, card)])
  let committed = false
  const events = await collect(new CoachAgentRunner(fake.port).run(input(async request => {
    assert.equal(request.callId, 'call-1'); assert.equal(request.call.function.arguments, JSON.stringify(card))
    assert.deepEqual(request.assistantMessage.tool_calls, [request.call]); assert.equal(request.transcript.length, 1)
    committed = true; return { output: { status: 'persisted', presentationId: presentation.id }, presentation, waiting: true }
  })))
  assert.equal(committed, true)
  assert.equal(events.filter(event => event.type === 'ui').length, 1)
  const done = events.at(-1)
  assert.equal(done?.type, 'completed')
  if (done?.type === 'completed') { assert.equal(done.content, ''); assert.equal(done.waiting, true); assert.equal(done.messages[1].tool_call_id, 'call-1') }
})

test('Agent returns search result to model and continues mixed text without early completion', async () => {
  const fake = scripted([[{ content: '我来查一下。' }, ...callEvents(COACH_SEARCH_TOOL.name, { query: '方程' })], [{ content: '资料说先移项。' }, { content: '', finishReason: 'stop' }]])
  const events = await collect(new CoachAgentRunner(fake.port).run(input(async request => {
    assert.equal(request.afterTextOffset, '我来查一下。'.length)
    return { output: { excerpts: ['先移项。'] } }
  })))
  assert.equal(fake.requests.length, 2)
  assert.equal(fake.requests[1].messages.at(-1)?.role, 'tool')
  assert.match(String(fake.requests[1].messages.at(-1)?.content), /先移项/)
  assert.equal(events.filter(event => event.type === 'completed').length, 1)
})

test('three textbook lookups leave the last round for a grounded answer, even after a streamed opening', async () => {
  const intro = '先选学习单元。我查一下目录。'
  const answer = '只核实到第一章，其余章节还不能确认。你想学哪一节？'
  const lookups = ['目录', '章节', '其余单元'].map((query, i) => callEvents(COACH_SEARCH_TOOL.name, { query }, `book-${i}`))
  lookups[0].unshift({ content: intro })
  const fake = scripted([...lookups, [{ content: answer, finishReason: 'stop' }]])
  const receipts: string[] = []
  const events = await collect(new CoachAgentRunner(fake.port).run({
    ...input(async call => {
      receipts.push(call.callId)
      return { output: { excerpts: call.callId === 'book-0' ? ['第一章'] : [] } }
    }),
    sceneSystem: () => '可用图示', messages: [{ role: 'system', content: '教学约定' }, { role: 'user', content: '开始学习本册。' }],
  }))
  assert.deepEqual(receipts, ['book-0', 'book-1', 'book-2'])
  assert.deepEqual(fake.requests.map(r => r.toolChoice), ['auto', 'auto', 'auto', 'none'])
  const final = fake.requests.at(-1)!.messages
  assert.deepEqual(final.filter(m => m.role === 'tool').map(m => m.tool_call_id), receipts)
  assert.match(String(final.at(-1)?.content), /不重复/)
  assert.match(String(final.at(-1)?.content), /不足/)
  const done = events.at(-1)
  assert.ok(done?.type === 'completed')
  assert.equal(done.content, intro + answer)
  assert.deepEqual(events.filter(e => e.type === 'text_delta').map(e => e.text), [intro, answer])
  assert.equal(done.messages.filter(m => m.role === 'user').length, 0)
})

test('a textbook closing round cannot execute a fourth search or accept only the progress prefix', async () => {
  for (const last of [callEvents(COACH_SEARCH_TOOL.name, { query: '再查' }, 'unexpected'), [{ content: '', finishReason: 'stop' as const }]]) {
    const lookups = [1, 2, 3].map(i => callEvents(COACH_SEARCH_TOOL.name, { query: '目录' }, `search-${i}`))
    lookups[0].unshift({ content: '我查一下。' })
    const fake = scripted([...lookups, last])
    let calls = 0
    const run = new CoachAgentRunner(fake.port).run(input(async () => { calls++; return { output: {} } }))
    await assert.rejects(() => collect(run), { code: last.length === 1 ? 'empty_response' : 'invalid_response' })
    assert.equal(calls, 3)
  }
})

test('a non-textbook PDF can still present a waiting card on the last round', async () => {
  const pages = [1, 2, 3].map(i => callEvents(COACH_READING_TOOL.name, { query: '读图' }, `pdf-${i}`))
  const fake = scripted([...pages, callEvents(COACH_UI_TOOL.name, card)])
  const events = await collect(new CoachAgentRunner(fake.port).run({
    ...input(async call => call.name === COACH_UI_TOOL.name ? { output: {}, presentation, waiting: true } : { output: {} }),
    tools: [COACH_READING_TOOL, COACH_UI_TOOL],
  }))
  assert.equal(fake.requests.at(-1)?.toolChoice, 'auto')
  const done = events.at(-1)
  assert.ok(done?.type === 'completed' && done.waiting)
  assert.equal(events.filter(event => event.type === 'ui').length, 1)
})

test('Agent rejects truncated calls before any execution', async () => {
  const fake = scripted([[{ content: '先看题。' }, ...callEvents(COACH_UI_TOOL.name, card).slice(0, -1), { content: '', finishReason: 'length' }]])
  let calls = 0
  await assert.rejects(() => collect(new CoachAgentRunner(fake.port).run({ ...input(async () => { calls++; return { output: {} } }), allowLongStreaming: true })), /不完整/)
  assert.equal(calls, 0)
  assert.equal(fake.requests.length, 1)
})

test('Agent invalid/unknown tools return correction data without executing', async () => {
  for (const [name, value] of [['missing', {}], [COACH_UI_TOOL.name, { ...card, arbitraryHtml: '<script>' }]] as const) {
    const fake = scripted([callEvents(name, value), [{ content: '请补充问题。' }, { content: '', finishReason: 'stop' }]])
    await collect(new CoachAgentRunner(fake.port).run(input(async () => { throw new Error('must not execute') })))
    assert.match(String(fake.requests[1].messages.at(-1)?.content), /unknown_tool|invalid_arguments/)
  }
})

test('invalid geometry returns feedback without saving, then accepts a corrected diagram', async () => {
  const diagram = (source: string) => ({ layout: 'stack', blocks: [{ id: 'triangle', type: 'math', title: '直角三角形', format: 'geometry', source }] })
  const points = 'A=point(0,4)\nB=point(6,0)\nC=point(0,0)\nAC=line(A,C)\nBC=line(B,C)\nAB=line(A,B)'
  const invalid = diagram(`${points}\nmark(right,C,A,B)`)
  const corrected = diagram(`${points}\nmark(right,A,C,B)`)
  const fake = scripted([callEvents(COACH_UI_TOOL.name, invalid, 'bad'), callEvents(COACH_UI_TOOL.name, corrected, 'good'), [{ content: '这是直角三角形。', finishReason: 'stop' }]])
  const executed: string[] = []
  const events = await collect(new CoachAgentRunner(fake.port).run(input(async request => {
    executed.push(request.callId)
    return { output: { saved: true }, presentation: { ...corrected, id: 'p', version: 2, afterTextOffset: 0, status: 'active', submissions: [] } as any }
  })))
  assert.deepEqual(executed, ['good'])
  assert.match(String(fake.requests[1].messages.at(-1)?.content), /invalid_diagram/)
  assert.match(String(fake.requests[1].messages.at(-1)?.content), /中间点 A 为角的顶点/)
  assert.match(String(fake.requests[1].messages.at(-1)?.content), /mark\(right,A,C,B\)/)
  assert.equal(events.filter(event => event.type === 'ui').length, 1)
  assert.equal((events.at(-1) as any).type, 'completed')
})

test('Agent rejects chart payloads which would silently omit invalid shapes', () => {
  const chart = (source: unknown) => ({ layout: 'stack', blocks: [{ id: 'chart', type: 'math', title: '坐标图', format: 'math-diagram', source: JSON.stringify(source) }] })
  assert.equal(COACH_UI_TOOL.validate!(chart({ xRange: [0, 5], yRange: [0, 5], lines: [{ from: [0, 0], to: [2, 2] }] })), null)
  assert.equal((COACH_UI_TOOL.validate!(chart({ xRange: [0, 5], yRange: [0, 5], lines: [{ from: [0, 0], to: [2, 2] }, { from: [0, 0], to: [9, 9] }] })) as any).error, 'invalid_diagram')
  assert.equal((COACH_UI_TOOL.validate!(chart({ points: [{ x: 1, y: 2 }], unexpected: true })) as any).error, 'invalid_diagram')
})

test('Agent tells the model that geometry source is a DSL rather than JSON', () => {
  const value = { layout: 'stack', blocks: [{ id: 'g', type: 'math', title: '三角形', format: 'geometry', source: '{"points":{"A":[0,0]}}' }] }
  assert.match(String((COACH_UI_TOOL.validate!(value) as any).message), /逐行几何语句，不能是 JSON/)
  assert.match(COACH_UI_TOOL.description, /A=point\(0,3\)/)
})

test('Agent points out repeated geometry variable names', () => {
  const source = 'A=point(0,0)\nT=text(0,1,"4")\nT=text(1,0,"6")'
  const value = { layout: 'stack', blocks: [{ id: 'g', type: 'math', title: '图', format: 'geometry', source }] }
  assert.match(String((COACH_UI_TOOL.validate!(value) as any).message), /名称 T 已定义/)
})

test('whole-page grouped calculations are not committed and the model can resubmit separate candidates', async () => {
  const tool = PHOTO_PAGE_AGENT_TOOLS[0]
  const candidate = { questionKey: 'q1', questionNo: '1', card: { title: '计算（每小题10分）\n(1) 1+2\n(2) 3-4', type: 'short_answer', subject: '数学', options: [], userAnswer: '' }, assessment: { verdict: 'pending', correctAnswer: '', analysis: '' }, answerStatus: 'blank', complete: true, missing: [] }
  const grouped = { questions: [candidate] }
  const separate = { questions: [1, 2].map(n => ({ ...candidate, questionKey: `q${n}`, questionNo: `${n}`, card: { ...candidate.card, title: `(${n}) ${n}+1` } })) }
  const fake = scripted([callEvents(tool.name, grouped, 'grouped'), callEvents(tool.name, separate, 'separate'), [{ content: '请核对。', finishReason: 'stop' }]])
  const executed: string[] = []
  await collect(new CoachAgentRunner(fake.port).run({ ...input(async request => { executed.push(request.callId); return { output: { saved: true } } }), tools: PHOTO_PAGE_AGENT_TOOLS }))
  assert.deepEqual(executed, ['separate'])
  assert.match(String(fake.requests[1].messages.at(-1)?.content), /combined_questions/)
})

test('Agent cancellation after asynchronous tool cannot publish late UI', async () => {
  const fake = scripted([callEvents(COACH_UI_TOOL.name, card)]), controller = new AbortController(), events: CoachAgentEvent[] = []
  await assert.rejects(async () => {
    for await (const event of new CoachAgentRunner(fake.port).run({ ...input(async () => { controller.abort(); return { output: {}, presentation, waiting: true } }), signal: controller.signal })) events.push(event)
  })
  assert.equal(events.some(event => event.type === 'ui' || event.type === 'completed'), false)
})

test('Agent 持续输出超过执行预算时仍能完成', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const releases: Array<() => void> = [], notices: Array<() => void> = []
  const gates = Array.from({ length: 3 }, () => new Promise<void>(resolve => { releases.push(resolve) }))
  const entered = Array.from({ length: 3 }, () => new Promise<void>(resolve => { notices.push(resolve) }))
  const port: any = { stream: async function* () {
    yield { content: '先解释。', model: 'synthetic-v1' }
    for (let i = 0; i < gates.length; i++) {
      notices[i](); await gates[i]
      yield { content: `继续${i}。` }
    }
    yield { content: '', finishReason: 'stop' }
  } }
  const running = collect(new CoachAgentRunner(port).run({ ...input(async () => { throw new Error('unexpected tool') }), allowLongStreaming: true }))
  const observed = running.then(value => ({ value }), error => ({ error }))
  for (let i = 0; i < gates.length; i++) {
    await entered[i]
    t.mock.timers.tick(31_000)
    releases[i]()
  }
  const result = await observed
  assert.equal('error' in result, false, '多次有效输出时不能被总时长截断')
  assert.equal((result as any).value.at(-1).content, '先解释。继续0。继续1。继续2。')
})

test('Agent total deadline rejects a blocked tool and never publishes its late UI', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const fake = scripted([callEvents(COACH_UI_TOOL.name, card)])
  let ready!: () => void, release!: () => void
  const entered = new Promise<void>(r => { ready = r }), gate = new Promise<void>(r => { release = r })
  const seen: CoachAgentEvent[] = []
  const running = (async () => { for await (const event of new CoachAgentRunner(fake.port).run({ ...input(async () => { ready(); await gate; return { output: {}, presentation, waiting: true } }), allowLongStreaming: true })) seen.push(event) })()
  const rejected = assert.rejects(running, (error: any) => error.code === 'budget_exceeded')
  await entered
  t.mock.timers.tick(COACH_AGENT_LIMITS.milliseconds)
  await rejected
  release(); await Promise.resolve()
  assert.equal(seen.some(event => event.type === 'ui' || event.type === 'completed'), false)
})

test('Agent executes multiple calls sequentially and preserves their result identities', async () => {
  const fake = scripted([[{ content: '', toolCallDeltas: [0, 1].map(index => ({ index, id: `call-${index}`, function: { name: COACH_SEARCH_TOOL.name, arguments: JSON.stringify({ query: `查询${index}` }) } })) }, { content: '', finishReason: 'tool_calls' }], [{ content: '找到资料。', finishReason: 'stop' }]])
  const order: string[] = []; let active = false
  await collect(new CoachAgentRunner(fake.port).run(input(async request => { assert.equal(active, false); active = true; await Promise.resolve(); order.push(request.callId); active = false; return { output: {} } })))
  assert.deepEqual(order, ['call-0', 'call-1'])
  assert.deepEqual(fake.requests[1].messages.filter(message => message.role === 'tool').map(message => message.tool_call_id), order)
})

test('Agent collector rejects duplicate IDs and oversized fragmented parameters', () => {
  const duplicate = new CoachToolCallCollector()
  duplicate.add([0, 1].map(index => ({ index, id: 'same', function: { name: 'search', arguments: '{}' } })))
  assert.throws(() => duplicate.finish('tool_calls'))
  assert.throws(() => new CoachToolCallCollector().add([{ index: 0, function: { arguments: 'x'.repeat(32_001) } }]))
  assert.equal(coachToolFingerprint('tool', { a: 1, b: 2 }), coachToolFingerprint('tool', { b: 2, a: 1 }))
})

test('Agent refuses a changed actual model before calling tools or emitting text', async () => {
  const fake = scripted([[{ content: 'unexpected', model: 'changed-model', finishReason: 'stop' }]])
  const seen: CoachAgentEvent[] = []
  await assert.rejects(async () => { for await (const event of new CoachAgentRunner(fake.port).run(input(async () => { throw new Error('must not execute') }))) seen.push(event) })
  assert.deepEqual(seen, [])
})

test('Agent ends a repeated correction loop within the round budget', async () => {
  const fake = scripted(Array.from({ length: 4 }, (_, index) => callEvents('unknown_tool', {}, `unknown-${index}`)))
  await assert.rejects(() => collect(new CoachAgentRunner(fake.port).run(input(async () => { throw new Error('must not execute') }))), (error: any) => error.code === 'budget_exceeded')
  assert.equal(fake.requests.length, 4)
})

test('Agent capabilities fail closed on protocol, model configuration, alias or vision mismatch', () => {
  const model: any = { provider: 'openai', modelCode: 'synthetic', encryptedApiKey: 'synthetic-encrypted' }
  model.agentCapability = { protocolVersion: 1, alias: 'coach', routeRevision: revision, configFingerprint: modelAgentFingerprint(model), verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: 'synthetic-v1', evidence: syntheticAgentEvidence('synthetic', 'synthetic-v1') }
  assert.ok(readVerifiedCoachAgentCapability(model, 'coach'))
  assert.equal(readVerifiedCoachAgentCapability(model, 'coach', true), null)
  assert.equal(readVerifiedCoachAgentCapability(model, 'other'), null)
  assert.equal(readVerifiedCoachAgentCapability({ ...model, modelCode: 'changed' }, 'coach'), null)
})

test('同一错题已绑定 Agent 仅在引导和讲解使用较长等待策略', async () => {
  const modes = ['guide', 'explain', 'practice', 'review']
  const fake = scripted(modes.map(() => [{ content: '合成讲解', finishReason: 'stop' }]))
  const model: any = { id: 7, isActive: 1, provider: 'openai', modelCode: 'synthetic', capability: 'chat' }
  model.agentCapability = {
    protocolVersion: 1, alias: 'coach', routeRevision: revision, configFingerprint: modelAgentFingerprint(model),
    verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: 'synthetic-v1',
    evidence: syntheticAgentEvidence('synthetic', 'synthetic-v1'),
  }
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => [model] } } as any,
    {} as any, fake.port, new ChatGatewayRouting(true, { 'openai:synthetic': 'coach' }),
  )
  for (const mode of modes) {
    const prepared = await service.prepareConversationAgent({ mode, messages: [{ role: 'user', content: '解释这道合成题。' }] })
    assert.ok(prepared, '必须命中已验证绑定')
    const events = await collect(service.runConversationAgent(prepared, {
      runId: `run-${mode}`, execute: async () => { throw new Error('unexpected tool') },
    }))
    assert.equal(events.at(-1)?.type, 'completed')
  }
  assert.deepEqual(fake.requests.map(request => request.streamTiming), ['wrong-question-guidance', 'wrong-question-guidance', undefined, undefined])
  assert.ok(fake.requests.every(request => request.expectedRouteRevision === revision))
})

test('HTTP Agent transport preserves fragments, terminal reason and route lock', async () => {
  const request: ChatCompletionRequest = { modelAlias: 'coach', expectedRouteRevision: revision, messages: [{ role: 'user', content: 'synthetic' }], maxTokens: 100, temperature: 0, tools: [{ type: 'function', function: { name: 'echo', description: 'echo', parameters: {} } }] }
  const adapter = new HttpChatCompletionAdapter({ baseUrl: 'https://gateway.example', accessSecret: 'synthetic' }, async (_url, options) => {
    assert.equal((options?.headers as Record<string, string>)['X-AI-Expected-Route-Revision'], revision)
    assert.equal(JSON.parse(String(options?.body)).tools[0].function.name, 'echo')
    const lines = [{ model: 'test-v1', choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'echo', arguments: '{' } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '}' } }] }, finish_reason: 'tool_calls' }] }]
    return new Response(lines.map(line => `data: ${JSON.stringify(line)}\n\n`).join('') + 'data: [DONE]\n\n', { headers: { 'x-ai-route-revision': revision } })
  })
  const events: ChatCompletionStreamEvent[] = []; for await (const event of adapter.stream(request)) events.push(event)
  assert.equal(events[0].routeRevision, revision)
  assert.equal(events.at(-1)?.finishReason, 'tool_calls')
  assert.equal(events[1].toolCallDeltas?.[0].function?.arguments, '{')
})

test('HTTP transport accepts pure tool completion and rejects stale gateway route', async () => {
  const request: ChatCompletionRequest = { modelAlias: 'coach', expectedRouteRevision: revision, messages: [], maxTokens: 100, temperature: 0 }
  const response = () => new Response(JSON.stringify({ model: 'test', choices: [{ message: { content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'echo', arguments: '{}' } }] }, finish_reason: 'tool_calls' }] }), { headers: { 'x-ai-route-revision': revision } })
  const adapter = new HttpChatCompletionAdapter({ baseUrl: 'https://gateway.example', accessSecret: 'synthetic' }, async () => response())
  const result = await adapter.complete(request); assert.equal(result.content, ''); assert.equal(result.toolCalls?.[0].id, 'c1')
  await assert.rejects(() => adapter.complete({ ...request, expectedRouteRevision: 'b'.repeat(64) }), (error: any) => error.code === 'route_revision_mismatch')
})

test('Capability probe verifies text or image together with streaming tool roundtrip', async () => {
  for (const vision of [false, true]) {
    let round = 0
    const port: ChatCompletionPort = {
      async *stream(request) {
        assert.equal(Array.isArray(request.messages[0].content), vision)
        if (vision) {
          const parts = request.messages[0].content as any[]
          assert.match(parts[1].image_url.url, /^data:image\/png;base64,/)
          assert.ok(request.tools?.length)
        }
        yield { content: '', routeRevision: revision, model: 'synthetic-v1' }
        if (round++ === 0) {
          const nonce = ((request.tools![0].function.parameters as any).properties.value.enum)[0]
          for (const event of callEvents('agent_probe_echo', { value: nonce, ...(vision ? { color: 'RED' } : {}) })) yield event
        } else {
          assert.equal(request.expectedRouteRevision, revision)
          const proof = JSON.parse(String(request.messages.at(-1)?.content)).proof
          yield { content: proof, finishReason: 'stop', model: 'synthetic-v1' }
        }
      },
      async complete() { throw new Error('probe must verify the combined streaming protocol') },
    }
    const result = await probeCoachAgentCapability(port, 'coach', 'c'.repeat(64), vision, { configuredModel: 'synthetic', environment: 'configured-gateway' })
    assert.equal(result.tools, true); assert.equal(result.vision, vision); assert.equal(round, 2)
  }
})

test('Capability probe rejects a provider supporting vision and tools only separately', async () => {
  const port: ChatCompletionPort = {
    async *stream(request) {
      if (request.tools?.length && request.messages.some(message => Array.isArray(message.content))) throw new Error('combined_image_tools_unsupported')
      yield { content: '', routeRevision: revision, model: 'synthetic-v1' }
      if (request.toolChoice === 'required') {
        const nonce = ((request.tools![0].function.parameters as any).properties.value.enum)[0]
        for (const event of callEvents('agent_probe_echo', { value: nonce })) yield event
      } else yield { content: JSON.parse(String(request.messages.at(-1)?.content)).proof, finishReason: 'stop' }
    },
    async complete() { return { content: 'RED', model: 'synthetic-v1', finishReason: 'stop' } },
  }
  const standaloneImage = await port.complete({ modelAlias: 'coach', messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:image/png;base64,synthetic' } }] }], maxTokens: 64, temperature: 0 })
  assert.equal(standaloneImage.content, 'RED')
  assert.equal((await probeCoachAgentCapability(port, 'coach', 'c'.repeat(64), false, { configuredModel: 'synthetic', environment: 'configured-gateway' })).tools, true)
  await assert.rejects(() => probeCoachAgentCapability(port, 'coach', 'c'.repeat(64), true, { configuredModel: 'synthetic', environment: 'configured-gateway' }), /combined_image_tools_unsupported/)
})

test('Agent capability revocation is restricted to the active super administrator', () => {
  const handler = AiModelsController.prototype.revokeAgentCapability
  assert.equal(Reflect.getMetadata(ACTIVE_ROLE_KEY, handler), 'admin_super')
  assert.deepEqual(Reflect.getMetadata(PERMISSION_KEY, handler), ['ai_model:edit'])
  const guard = new ActiveRoleGuard(new Reflector())
  const context = (activeRole?: string) => ({ getHandler: () => handler, getClass: () => AiModelsController,
    switchToHttp: () => ({ getRequest: () => ({ user: { activeRole, roles: ['admin_super'] } }) }) }) as any
  assert.equal(guard.canActivate(context('admin_super')), true)
  for (const role of ['student', 'teacher', 'admin', undefined]) assert.throws(() => guard.canActivate(context(role)))
})

test('Agent capability revocation clears only model evidence and audits in the same transaction', async () => {
  const writes: any[] = [], audits: any[] = []
  const tx: any = {
    aiModel: { updateMany: async (input: any) => { writes.push(input); return { count: 1 } } },
    auditLog: { create: async (input: any) => { audits.push(input); return input } },
  }
  const prisma: any = { $transaction: async (work: (store: any) => Promise<unknown>) => work(tx) }
  const result = await new AiModelsService(prisma, {} as any).revokeAgentCapability(7, 9, '127.0.0.1')
  assert.equal(result.success, true); assert.equal(result.capability, null)
  assert.deepEqual(writes, [{ where: { id: 7 }, data: { agentCapability: Prisma.JsonNull } }])
  assert.equal(audits.length, 1); assert.equal(audits[0].data.action, 'revoke_agent')
  assert.equal(audits[0].data.userId, 9); assert.equal(audits[0].data.targetId, 7)
  tx.aiModel.updateMany = async () => ({ count: 0 })
  await assert.rejects(() => new AiModelsService(prisma, {} as any).revokeAgentCapability(8, 9, '127.0.0.1'), /AI模型不存在/)
  assert.equal(audits.length, 1)
})


test('A0 actual Adapter/Gateway HTTP contracts with independent synthetic primary and backup', { timeout: 60_000 }, async t => {
  // Node suppresses a nested --test run when it inherits its parent's test context.
  const { NODE_TEST_CONTEXT: _parentTestContext, ...env } = process.env
  const result = await promisify(execFile)(process.execPath, ['--test', '--test-reporter=tap', resolve(__dirname, 'fixtures/coach-agent-roundtrip.cjs')], { timeout: 55_000, env })
  assert.match(result.stdout, /^# tests 8$/m)
  assert.match(result.stdout, /^# pass 8$/m)
  assert.match(result.stdout, /^# fail 0$/m)
  assert.match(result.stdout, /^# skipped 0$/m)
  t.diagnostic(result.stdout)
})


test('A0 provenance and independent backup proof gate admission and recovery snapshots', () => {
  const primary: any = { id: 1, provider: 'synthetic', modelCode: 'primary', fallbackModelId: 2 }
  const backup: any = { id: 2, provider: 'synthetic', modelCode: 'backup' }
  const prove = (model: any) => ({ protocolVersion: 1, alias: model.modelCode, routeRevision: revision, configFingerprint: modelAgentFingerprint(model), verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: true, actualModel: model.modelCode, evidence: syntheticAgentEvidence(model.modelCode) })
  primary.agentCapability = prove(primary); backup.agentCapability = prove(backup)
  assert.equal(readVerifiedCoachAgentBinding(primary, 'primary', backup, 'backup'), null)
  primary.agentCapability.backup = { modelId: 2, alias: 'backup', configFingerprint: backup.agentCapability.configFingerprint, evidenceId: backup.agentCapability.evidence.id }
  const binding = readVerifiedCoachAgentBinding(primary, 'primary', backup, 'backup')!
  assert.ok(binding); assert.ok(sameCoachAgentBinding(JSON.parse(JSON.stringify(binding)), binding))
  assert.equal(sameCoachAgentBinding(undefined, binding), false)
  for (const patch of [{ evidence: undefined }, { evidence: { ...primary.agentCapability.evidence, version: 1 } },
    { evidence: { ...primary.agentCapability.evidence, probeVersion: 'old' } }, { evidence: { ...primary.agentCapability.evidence, sampleVersion: 'old' } },
    { evidence: { ...primary.agentCapability.evidence, configuredModel: 'different' } }, { evidence: { ...primary.agentCapability.evidence, environment: 'local-synthetic-http-only' } },
    { evidence: { ...primary.agentCapability.evidence, modelVersion: { source: 'configuration', assurance: 'immutable', value: 'primary' } } }]) {
    assert.equal(readVerifiedCoachAgentBinding({ ...primary, agentCapability: { ...primary.agentCapability, ...patch } }, 'primary', backup, 'backup'), null)
  }
  for (const changed of [{ ...backup, modelCode: 'new' }, { ...backup, isActive: 0 }, { ...backup, agentCapability: null }, { ...backup, agentCapability: prove(backup) }]) {
    assert.equal(readVerifiedCoachAgentBinding(primary, 'primary', changed, 'backup'), null)
  }
  assert.equal(readVerifiedCoachAgentBinding(primary, 'primary', backup, 'primary'), null)
  assert.equal(readVerifiedCoachAgentBinding({ ...primary, fallbackModelId: 3 }, 'primary', backup, 'backup'), null)
  primary.agentCapability = { ...primary.agentCapability, evidence: syntheticAgentEvidence('primary') }
  assert.equal(sameCoachAgentBinding(binding, readVerifiedCoachAgentBinding(primary, 'primary', backup, 'backup')!), false)
})


test('A0 pair shares one probe deadline and does not start another upstream after budget expiry', async () => {
  const port: ChatCompletionPort = { complete: async () => { throw new Error('unexpected upstream') }, async *stream() { throw new Error('unexpected upstream') } }
  await assert.rejects(probeCoachAgentCapability(port, 'backup', 'c'.repeat(64), false,
    { configuredModel: 'synthetic', environment: 'configured-gateway' }, Date.now() - 1), /probe_deadline_exceeded/)
})


test('Agent admission rejects a non-chat primary or backup even with a fresh matching proof', () => {
  const primary: any = { id: 1, capability: 'chat', provider: 'synthetic', modelCode: 'primary', fallbackModelId: 2 }
  const backup: any = { id: 2, capability: 'chat', provider: 'synthetic', modelCode: 'backup' }
  const proof = (model: any) => ({ protocolVersion: 1, alias: model.modelCode, routeRevision: revision, configFingerprint: modelAgentFingerprint(model), verifiedAt: new Date().toISOString(), tools: true, streaming: true, vision: false, actualModel: model.modelCode, evidence: syntheticAgentEvidence(model.modelCode) })
  primary.agentCapability = proof(primary); backup.agentCapability = proof(backup)
  primary.agentCapability.backup = { modelId: 2, alias: 'backup', configFingerprint: backup.agentCapability.configFingerprint, evidenceId: backup.agentCapability.evidence.id }
  assert.ok(readVerifiedCoachAgentBinding(primary, 'primary', backup, 'backup'))
  for (const model of [primary, backup]) {
    const changed = { ...model, capability: 'transcription' }
    assert.notEqual(modelAgentFingerprint(model), modelAgentFingerprint(changed))
    changed.agentCapability = proof(changed)
    assert.equal(readVerifiedCoachAgentCapability(changed, changed.modelCode), null)
  }
  assert.equal(readVerifiedCoachAgentBinding({ ...primary, capability: 'transcription' }, 'primary', backup, 'backup'), null)
  assert.equal(readVerifiedCoachAgentBinding(primary, 'primary', { ...backup, capability: 'transcription' }, 'backup'), null)
})

test('only a fresh authorized desktop choice can request one separate contextual illustration', async () => {
  const run = { ...desktopRun(), canIllustrate: () => true }
  const standalone = { subject: 'garden', style: 'story', explanation: '叶片能接受阳光。' }
  const sameQuestion = async (value: object, settings: CoachAgentRun = run) => {
    const fake = scripted([callEvents('illustrate_context', value)])
    const events = await collect(new CoachAgentRunner(fake.port).run(settings))
    assert.equal(fake.requests.length, 1)
    assert.equal(fake.requests[0].toolChoice, 'required')
    assert.deepEqual(fake.requests[0].tools?.map(item => item.function.name),
      ['draw_interactive_scene', 'present_learning_ui', 'reply_in_text', 'illustrate_context'])
    const directions = String(fake.requests[0].messages[0].content)
    assert.match(directions, /illustrate_context.*外观.*精确/)
    assert.match(directions, /draw_interactive_scene.*读数/)
    assert.doesNotMatch(directions, /优先选 draw_interactive_scene/)
    const end = events.at(-1)!
    assert.ok(end.type === 'completed' && !end.waiting)
    assert.equal(end.content, events.map(ev => ev.type === 'text_delta' ? ev.text : '').join(''))
    assert.doesNotMatch(end.content, /illustrate_context|imageId|subject|style|private/)
    return end
  }
  const image = await sameQuestion(standalone)
  assert.equal(image.content, standalone.explanation)
  assert.deepEqual(image.illustration, { subject: 'garden', style: 'story' })
  for (const available of [false, true]) {
    const fake = scripted([callEvents('reply_in_text', { text: '请先找到窗扇和滑轨。' })])
    const events = await collect(new CoachAgentRunner(fake.port).run({ ...run, canIllustrate: () => available }))
    assert.equal(fake.requests.length, 1)
    assert.equal(String(fake.requests[0].messages[0].content).includes('illustrate_context'), available)
    assert.equal(fake.requests[0].tools?.some(item => item.function.name === 'illustrate_context'), available)
    const end = events.at(-1)!
    assert.ok(end.type === 'completed' && end.content === '请先找到窗扇和滑轨。' && !end.illustration)
  }
  const joint = await sameQuestion({ subject: 'observation_wheel', style: 'simple', explanation: '看座舱的高度。', motion: 'vertical_circle', observation: '比较一圈内多个时刻。' })
  assert.ok(joint.illustration)
  assert.match(joint.content, /图上核对.*xy1-scene-inline.*看座舱的高度/s)
  const arms = await sameQuestion({ subject: 'hinged_rods', style: 'simple', explanation: '想象两根铰接木条。', construction: { lengths: [8,5], goal: 'distance' } })
  assert.match(arms.content, /3 < BC < 13/)
  const guided = { subject: 'hinged_rods', style: 'simple', explanation: '两段可以绕连接点转动。',
    construction: { lengths: [7, 3], goal: 'distance' }, observation: '尝试缩小夹角，比较自由端的距离。' }
  const annotated = await sameQuestion(guided)
  assert.deepEqual(annotated.illustration, { subject: guided.subject, style: guided.style })
  assert.match(annotated.content, /xy1-scene-inline.*4 < BC < 10.*AI 原说明/s)
  assert.ok(annotated.content.endsWith(`${guided.explanation}\n\n${guided.observation}`))
  for (const invalid of [{ observation: {} }, { observation: '长'.repeat(1001) }, { extra: true }, { motion: 'vertical_circle' }]) {
    const invalidResult = await sameQuestion({ ...guided, ...invalid })
    assert.equal(invalidResult.illustration, undefined)
    assert.doesNotMatch(invalidResult.content, /xy1-scene-inline/)
  }
  for (const value of [{ ...standalone, prompt: 'private' }, { ...standalone, subject: 'private' }, { ...standalone, style: '__proto__' },
    { ...standalone, construction: { lengths: [8,5], goal: 'distance' } }, { ...standalone, subject: 'hinged_rods', construction: { lengths: [0,5], goal: 'distance' } }]) {
    const result = await sameQuestion(value)
    assert.match(result.content, /叶片/)
    assert.doesNotMatch(result.content, /xy1-scene-inline/)
    assert.equal(result.illustration, undefined)
  }
  await assert.rejects(sameQuestion({ ...standalone, explanation: '[AI_COACH_QUESTION]' }))
  await assert.rejects(sameQuestion(standalone, desktopRun()), /不完整/)
  let authorized = true
  const fake = scripted([callEvents('illustrate_context', standalone)])
  const events = await collect(new CoachAgentRunner(fake.port).run({ ...run, canIllustrate: () => authorized, onFinalReplyValidated: () => { authorized = false } }))
  assert.ok(events.some(event => event.type === 'completed' && !event.illustration && event.content === standalone.explanation))
})

test('an earlier assistant scene supports a one-step explanation or a new drawing without guessing intent from the question', async () => {
  const previous = COACH_LINKED_SCENE_TOOL.render(JSON.stringify({ construction: { lengths: [7, 4], goal: 'distance' } }), '')!
  const original = { ...desktopRun(), independentQuestion: true }
  const run = async (assistant: string, question: string, draw = false) => {
    const messages: CoachAgentRun['messages'] = [
      { role: 'system', content: '教学阶段保持不变' }, { role: 'user', content: '距离如何改变？' },
      { role: 'assistant', content: assistant }, { role: 'user', content: question },
    ]
    const fake = scripted([draw
      ? callEvents('draw_interactive_scene', { construction: { lengths: [4, 4], goal: 'distance' } })
      : callEvents('reply_in_text', { text: '让它们排成一条直线。你读到了多少？' })])
    const events = await collect(new CoachAgentRunner(fake.port).run({ ...original, messages }))
    assert.equal(fake.requests.length, 1)
    const request = fake.requests[0]
    assert.equal(request.toolChoice, 'required')
    assert.deepEqual(request.messages.slice(1), messages.slice(1))
    const end = events.at(-1)!
    assert.ok(end.type === 'completed' && !end.waiting)
    if (draw) assert.match(end.content, /0 < BC < 8/)
    else assert.equal(end.content, '让它们排成一条直线。你读到了多少？')
    return request
  }
  const reuse = await run(previous, '我卡在这里了。')
  assert.match(String(reuse.messages[0].content), /已有交互图.*reply_in_text/)
  assert.doesNotMatch(String(reuse.messages[0].content), /优先选 draw_interactive_scene/)
  const tools = reuse.tools!.map(t => t.function)
  assert.deepEqual(tools.map(t => t.name).sort(), ['assign_independent_question', 'draw_interactive_scene', 'present_learning_ui', 'reply_in_text'])
  assert.match(tools.find(t => t.name === 'reply_in_text')!.description, /已有图/)
  const changed = await run(previous, '换成两段都是四呢？', true)
  assert.deepEqual(changed.tools, reuse.tools)
  const line = previous.split('\n').find(line => line.includes('[xy1-scene-inline]'))!
  for (const unusable of ['没有图', "[xy1-scene-inline]: #xy '{}'", '```\n' + previous + '\n```',
    previous + '\n' + previous, line, line + '\n123', previous + '字'.repeat(12000),
    previous.replace(line, line + ' '.repeat(1024)), previous + '\n~~~geometry\nA=point(1,2)\n~~~',
    previous + '\n{"kind":"box-plot","groups":[{"label":"一","values":[1,2,3,4,5]}]}']) {
    const control = await run(unusable, previous)
    assert.doesNotMatch(String(control.messages[0].content), /已有交互图/)
    assert.deepEqual(control.tools!.map(t => t.function.name).sort(), tools.map(t => t.name).sort())
  }
})

test('follow-up choice uses context without a student keyword switch and cannot grant an image on restricted paths', async () => {
  const followup: CoachAgentRun = { ...desktopRun(), canIllustrate: () => true, messages: [
    { role: 'system', content: '规则' }, { role: 'user', content: '哪条路最近？' }, { role: 'assistant', content: '先找起点和终点。' },
    { role: 'user', content: '这句我懂了，到这里就好。' },
  ] }
  const fake = scripted([callEvents('reply_in_text', { text: '好，今天到这里。' })])
  const result = await collect(new CoachAgentRunner(fake.port).run(followup))
  assert.match(String(fake.requests[0].messages[0].content), /结合前一轮.*明确结束就停止/)
  assert.deepEqual(fake.requests[0].messages.slice(1), followup.messages.slice(1))
  assert.ok(result.some(e => e.type === 'completed' && !e.illustration && e.content === '好，今天到这里。'))
  for (const change of [{ initialContent: '' }, { sceneSystem: undefined }, { directText: true }, { tools: [] }, { tools: [COACH_UI_TOOL, COACH_SEARCH_TOOL] }]) {
    const raw = scripted([[{ content: '仍按当前阶段。' }, { content: '', finishReason: 'stop' }]])
    await collect(new CoachAgentRunner(raw.port).run({ ...followup, ...change }))
    assert.equal(raw.requests[0].tools?.some(t => t.function.name === 'illustrate_context') ?? false, false)
    assert.doesNotMatch(String(raw.requests[0].messages[0].content), /结合前一轮/)
  }
})

test('an illustration needs a funded grant and a matching completed reply, spends one persistent slot, and refresh only reads', async t => {
  const { mkdtemp, rm } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { prepareIllustration, readIllustration } = await import('../src/student/coach-illustration')
  const { decodeCoachAgentUi, coachReplyVersion, COACH_COMPONENTS_WITH_FIGURES, COACH_COMPONENT_VERSION } = await import('../src/learning-core/public/v1/coach-agent-ui')
  const { transportReady } = await import('../src/student/coach-image-transport')
  const sharp = require('sharp')
  const png: Buffer = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#dff2ec' } }).png().toBuffer()
  const dir = await mkdtemp(resolve(tmpdir(), 'xy-illustration-'))
  const route = 'agent:coach:synthetic-v1:' + revision
  const grant = { id: 'test-batch', provider: 'approved', userIds: [77], verifiedModel: 'synthetic-image', verifiedRevision: revision,
    expiresAt: Math.floor(Date.now()/1000) + 300, maxImages: 1 }
  const proof = { protocol: 'xiangyang-sol-image-v1', provider: grant.provider, model: grant.verifiedModel, revision,
    origin: 'http://127.0.0.1:39120', expiresAt: grant.expiresAt, billing: true, n: 1, retries: 0 }
  const env = {
    AI_GATEWAY_URL: '', AI_GATEWAY_SECRET: '', COACH_IMAGE_GATEWAY_URL: proof.origin, COACH_IMAGE_STORAGE_DIR: dir,
    COACH_IMAGE_GATEWAY_SECRET: 'synthetic', COACH_ILLUSTRATION_GRANT: JSON.stringify(grant),
    COACH_IMAGE_VERIFIED_ROUTE: JSON.stringify(proof),
    STUDENT_COACH_PRESENTATION_V1_ENABLED: 'true', STUDENT_COACH_COMPONENTS_V1_ENABLED: 'true',
    WRONG_COACH_PRESENTATION_V1_ENABLED: 'true', WRONG_COACH_COMPONENTS_V1_ENABLED: 'true',
    COACH_COMPONENTS_V1_AUDIENCE: 'all', COACH_COMPONENTS_V1_VERIFIED_ROUTES: route,
  }
  const before = Object.keys(env).map(k => [k, process.env[k]] as const)
  const originalFetch = globalThis.fetch
  t.after(async () => {
    globalThis.fetch = originalFetch
    for (const [key, value] of before) if (value === undefined) delete process.env[key]; else process.env[key] = value
    await rm(dir, { force: true, recursive: true })
  })
  Object.assign(process.env, env)
  let generation = 0, failure = false
  const sent: unknown[] = []
  globalThis.fetch = async input => {
    generation++
    assert.ok(input instanceof Request)
    assert.equal(input.method, 'POST')
    assert.equal(input.redirect, 'error')
    assert.equal(input.headers.get('Authorization'), 'Bearer synthetic')
    assert.equal(input.url, proof.origin + '/v1/images/generations')
    sent.push(await input.json())
    return new Response(failure ? new Uint8Array([137,80,78,71]) : new Uint8Array(png), { headers: { 'content-type': 'image/png' } })
  }
  delete process.env.COACH_IMAGE_STORAGE_DIR
  assert.equal(transportReady(), true)
  Object.assign(process.env, env)
  const state: any = {
    version: 1, runId: 'turn', status: 'running', ui: { version: 2, presentations: [] }, receipts: [],
    binding: { primary: { capability: { alias: 'coach', actualModel: 'synthetic-v1', routeRevision: revision } } },
  }
  const message = { role: 'assistant', status: 'complete', agentState: state }
  const db = {
    chatMessage: { findFirst: async ({ where }: any) => where.session.userId === 77 && where.sessionId === 5 &&
      where.agentState.equals === state.ui.illustration ? message : null },
    wrongQuestion: { findFirst: async ({ where }: any) => where.userId === 77 && where.id === 5 ?
      { coachingState: { conversation: { messages: [message] } } } : null },
  } as any
  const owner = { userId: 77, coach: 'learning' as const, target: 5, turn: 8, routes: [route] }
  for (const value of [undefined, '{', JSON.stringify({ ...grant, maxImages: 0 }),
    JSON.stringify({ ...grant, expiresAt: grant.expiresAt - 600 }), JSON.stringify({ ...grant, expiresAt: Date.now() - 60_000 })]) {
    if (value === undefined) delete process.env.COACH_ILLUSTRATION_GRANT
    else process.env.COACH_ILLUSTRATION_GRANT = value
    assert.equal(await prepareIllustration(db, owner), undefined)
  }
  Object.assign(process.env, env)
  assert.equal(await prepareIllustration(db, { ...owner, userId: 78 }), undefined)
  assert.equal(await prepareIllustration(db, { ...owner, routes: [route, 'unverified'] }), undefined)
  for (const url of ['https://example.invalid', 'http://127.0.0.1:39120/other', 'invalid']) {
    process.env.COACH_IMAGE_GATEWAY_URL = url
    assert.equal(transportReady(), false)
    assert.equal(await prepareIllustration(db, owner), undefined)
  }
  Object.assign(process.env, env)
  assert.equal(generation, 0)
  process.env.COACH_ILLUSTRATION_GRANT = JSON.stringify({ ...grant, verifiedRevision: '5'.repeat(64) })
  assert.equal(await prepareIllustration(db, owner), undefined)
  assert.equal(generation, 0)
  Object.assign(process.env, env)
  for (const mismatch of [undefined, { provider: 'unknown' }, { origin: proof.origin + '/other' }, { protocol: 'other' },
    { model: 'another' }, { billing: false }, { n: 2 }, { retries: 1 }, { expiresAt: proof.expiresAt - 600 }]) {
    process.env.COACH_IMAGE_VERIFIED_ROUTE = mismatch ? JSON.stringify({ ...proof, ...mismatch }) : ''
    assert.equal(await prepareIllustration(db, owner), undefined)
  }
  assert.equal(generation, 0)
  Object.assign(process.env, env)
  const job = await prepareIllustration(db, owner)
  assert.ok(job)
  state.ui.illustration = job.reference
  for (const input of ['请用文字就好', '用文字就好', '只给提示', '不用图', '别画图', '我不想要图片，只讲原理。',
    '请用纯文字讲解', '讲一下就好。用纯文本解释。', '为什么会这样？请用纯文字讲解。', '我还有点疑惑\n用文字就好',
    '上一步：请用纯文字讲解', '可以用纯文字讲吗？', '只看文字。', '请只用\n文字讲解', '不要直接告诉我\n答案',
    '请用纯\n文本讲解', '我不想\n要图片', '给我一\n点提示']) {
    assert.equal(coachReplyVersion(COACH_COMPONENTS_WITH_FIGURES, input), COACH_COMPONENT_VERSION, input)
  }
  for (const input of ['我不是不想要图片，我想先明白它是怎么转的。', '不要只用文字，你觉得怎么讲合适？', '不用纯文字讲解。',
    '我不想只看文字。', '不要\n只用文字', '我不是\n不想要图片']) {
    assert.equal(coachReplyVersion(COACH_COMPONENTS_WITH_FIGURES, input), COACH_COMPONENTS_WITH_FIGURES, input)
  }
  assert.ok(decodeCoachAgentUi(state.ui))
  assert.equal(decodeCoachAgentUi({ ...state.ui, illustration: '../../path' }), null)
  assert.equal(decodeCoachAgentUi({ ...state.ui, version: 1 }), null)
  assert.equal(decodeCoachAgentUi({ ...state.ui, presentations: [presentation] }), null)
  const subject = { subject: 'garden' as const, style: 'story' as const }
  await job.start(subject)
  assert.equal(generation, 0)
  state.status = 'completed'
  const validBinding = state.binding
  state.binding = {}
  assert.equal(await readIllustration(db, 77, job.reference), undefined)
  await job.start(subject)
  assert.equal(generation, 0)
  state.binding = validBinding
  process.env.COACH_IMAGE_VERIFIED_ROUTE = JSON.stringify({ ...proof, revision: '0'.repeat(64) })
  assert.equal(job.allowed(), false)
  await job.start(subject)
  Object.assign(process.env, env)
  process.env.COACH_IMAGE_GATEWAY_SECRET = 'rotated'
  assert.equal(job.allowed(), false)
  await job.start(subject)
  assert.equal(generation, 0)
  Object.assign(process.env, env)
  assert.equal(await readIllustration(db, 77, job.reference.replace('.5.', '.9999999999.')), undefined)
  assert.equal(await readIllustration(db, 77, job.reference), 'pending')
  for (const malformed of [{ ...subject, prompt: 'private' }, { ...subject, n: 2 }, { ...subject, subject: ['garden'] },
    { ...subject, subject: '__proto__' }, { ...subject, style: 'constructor' }]) await job.start(malformed as any)
  assert.equal(generation, 0)
  await Promise.all([job.start(subject), job.start(subject)])
  assert.equal(generation, 1)
  assert.deepEqual(sent, [{ prompt: '清晰的水彩绘本。一株幼苗从松软的土中长出，叶片朝向阳光。情境用图，背景简洁。不要人物、标注、文字、公式、数字、徽标、水印或图表。' }])
  for (let i = 0; i < 2; i++) assert.ok(Buffer.isBuffer(await readIllustration(db, 77, job.reference)))
  assert.equal(await readIllustration(db, 78, job.reference), undefined)
  assert.equal(await readIllustration(db, 77, job.reference.replace('.5.', '.4.')), undefined)
  // The owner can revoke a grant while an authorized read is still awaiting its row.
  const revoked = { chatMessage: { findFirst: async () => { delete process.env.COACH_ILLUSTRATION_GRANT; return message } } } as any
  assert.equal(await readIllustration(revoked, 77, job.reference), undefined)
  Object.assign(process.env, env)
  assert.equal(await prepareIllustration(db, owner), undefined)
  assert.equal(await prepareIllustration(db, { ...owner, turn: 9 }), undefined)
  assert.equal(generation, 1)
  assert.equal(await prepareIllustration(db, { ...owner, coach: 'wrong' }), undefined)
  process.env.COACH_ILLUSTRATION_GRANT = JSON.stringify({ ...grant, id: 'test-batch-2', maxImages: 2 })
  assert.equal(job.allowed(), false)
  const wrong = await prepareIllustration(db, { ...owner, coach: 'wrong' })
  assert.ok(wrong)
  state.ui.illustration = wrong.reference
  failure = true
  await wrong.start(subject)
  assert.equal(await readIllustration(db, 77, wrong.reference), undefined)
  await wrong.start(subject)
  assert.equal(generation, 2)
  assert.equal(await prepareIllustration(db, { ...owner, coach: 'wrong', target: 6, turn: 9 }), undefined)
  assert.ok(await prepareIllustration(db, { ...owner, turn: 9 }))
  process.env.COACH_ILLUSTRATION_GRANT = JSON.stringify({ ...grant, id: 'test-batch-3' })
  const later = await prepareIllustration(db, { ...owner, coach: 'wrong', turn: 22 })
  assert.ok(later)
  state.ui.illustration = later.reference
  delete process.env.COACH_ILLUSTRATION_GRANT
  await later.start(subject)
  assert.equal(await readIllustration(db, 77, later.reference), undefined)
  assert.equal(generation, 2)
})
