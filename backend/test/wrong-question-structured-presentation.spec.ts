import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { StudentWrongQuestionAiAnalysisService } from '../src/student/student-wrong-question-ai-analysis.service'
import { AI_COACH_INTERACTIVE_QUESTION_PROMPT } from '../src/rag/ai-learning-coach.prompt'

function fixture(content: string) {
  const requests: any[] = []
  const service = new StudentWrongQuestionAiAnalysisService(
    { aiModel: { findMany: async () => [{ id: 1, provider: 'openai', modelCode: 'fixture' }] } } as any,
    {} as any,
    { stream: async function* (request: any) { requests.push(request); yield { content } } } as any,
    { resolve: () => 'fixture' } as any,
  )
  return { service, requests }
}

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
