import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildAiCoachAnswerMessage,
  parseAiCoachAnswer,
  splitAiCoachMessage,
  displayAiCoachAnswer,
} from '../src/utils/aiCoachQuestion.ts'

test('复合作答公开展示按给定历史题卡的空位ID排序，保留理由且不改传输编码', () => {
  const question = { id: 'saved-blanks', type: 'fill_blank', stem: '旧题', blanks: [{ id: 'first', label: '第一句' }, { id: 'second', label: '第二句' }], requireReason: true }
  const raw = '{"answers":[{"id":"second","value":"is"},{"id":"first","value":"are"}],"reason":"Parents is plural."}'
  assert.equal(displayAiCoachAnswer(question, raw), '第一句：are；第二句：is\n理由：Parents is plural.')
  assert.equal(parseAiCoachAnswer(buildAiCoachAnswerMessage(question, raw)).answer, raw, '可读展示不重排或改写协议中保存的原答案')
  assert.equal(displayAiCoachAnswer({ id: 'judgment', type: 'true_false', stem: '判断', requireReason: true }, '{"answers":[{"id":"answer","value":"错误"}],"reason":"I takes am."}'), '错误\n理由：I takes am.')
})

test('AI 教练选择题协议只接受 A-D 四个选项', () => {
  const content = `先想一想。\n[AI_COACH_QUESTION]{"id":"q-1","type":"single_choice","stem":"2+2 等于多少？","options":[{"label":"A","text":"1"},{"label":"B","text":"2"},{"label":"C","text":"3"},{"label":"D","text":"4"}]}[/AI_COACH_QUESTION]`
  const parsed = splitAiCoachMessage(content)
  assert.equal(parsed.markdown, '先想一想。')
  assert.equal(parsed.question?.type, 'single_choice')
  assert.deepEqual(parsed.question?.type === 'single_choice' ? parsed.question.options.map(option => option.label) : [], ['A', 'B', 'C', 'D'])
})

test('AI 教练填空题协议可渲染输入框', () => {
  const parsed = splitAiCoachMessage('[AI_COACH_QUESTION]{"id":"fill-1","type":"fill_blank","stem":"填入结果","placeholder":"请输入数值"}[/AI_COACH_QUESTION]')
  assert.deepEqual(parsed.question, { id: 'fill-1', type: 'fill_blank', stem: '填入结果', placeholder: '请输入数值' })
})

test('AI 教练作答以可见文字和可统计标记一起进入现有聊天记录', () => {
  const question = splitAiCoachMessage('[AI_COACH_QUESTION]{"id":"q-2","type":"single_choice","stem":"选择","options":[{"label":"A","text":"一"},{"label":"B","text":"二"},{"label":"C","text":"三"},{"label":"D","text":"四"}]}[/AI_COACH_QUESTION]').question
  assert.ok(question)
  const content = buildAiCoachAnswerMessage(question, 'D')
  assert.match(content, /^我的选择：D/)
  assert.deepEqual(parseAiCoachAnswer(content), { questionId: 'q-2', questionType: 'single_choice', answer: 'D' })
  assert.equal(splitAiCoachMessage(content).markdown, '我的选择：D')
})

test('AI 教练题目协议失真时不生成可交互题卡', () => {
  const malformed = '[AI_COACH_QUESTION]{"id":"q-3","type":"single_choice","stem":"选择","options":[{"label":"A","text":"一"}]}[/AI_COACH_QUESTION]'
  assert.equal(splitAiCoachMessage(malformed).question, undefined)
})

test('AI 教练回复出现多道题或无效协议时，只保留第一道有效题且不泄露协议原文', () => {
  const first = '{"id":"q-4","type":"fill_blank","stem":"填入 $x^2$","placeholder":"请输入答案"}'
  const second = '{"id":"q-5","type":"fill_blank","stem":"不应展示","placeholder":"请输入答案"}'
  const content = `先完成这一题。\n[AI_COACH_QUESTION]${first}[/AI_COACH_QUESTION]\n第 2 题\n[AI_COACH_QUESTION]${second}[/AI_COACH_QUESTION]`
  const parsed = splitAiCoachMessage(content)

  assert.equal(parsed.markdown, '先完成这一题。')
  assert.equal(parsed.question?.id, 'q-4')
  assert.doesNotMatch(parsed.markdown, /AI_COACH_QUESTION|第 2 题/)

  const malformed = splitAiCoachMessage('题目前言\n[AI_COACH_QUESTION]{not-json}[/AI_COACH_QUESTION]\n不应展示')
  assert.equal(malformed.markdown, '题目前言')
  assert.equal(malformed.question, undefined)

  const streaming = splitAiCoachMessage('题目前言\n[AI_COACH_QUESTION]{"id":"q-6"')
  assert.equal(streaming.markdown, '题目前言')
  assert.equal(streaming.question, undefined)
})


test('流式题卡标记尚未收齐时不泄露协议前缀',()=>{
 assert.equal(splitAiCoachMessage('先想一想。\n[AI_COACH_QUE').markdown,'先想一想。')
 assert.equal(splitAiCoachMessage('正常文字 [a+b]').markdown,'正常文字 [a+b]')
})

test('真实题卡缺少公式结束符时仍完整渲染选项，不显示裸美元符号', async () => {
  const { renderRichMarkdown } = await import('../src/utils/richMarkdown.ts')
  const question = {id:'q2',type:'single_choice',stem:'选择',options:['A','B','C','D'].map((label,i)=>({label,text:`$(x-${i+7})^2`}))}
  const parsed = splitAiCoachMessage(`[AI_COACH_QUESTION]${JSON.stringify(question)}[/AI_COACH_QUESTION]`).question
  for (const option of parsed.options) {
    const html = renderRichMarkdown(option.text)
    assert.match(html, /class="katex"/)
    assert.doesNotMatch(html.replace(/<annotation\b[\s\S]*?<\/annotation>/g,'').replace(/<[^>]+>/g,''), /\$/)
  }
})


const duplicateChoice = {
  id: 'quad-eq-choice-2', type: 'single_choice', stem: '下列方程中，是一元二次方程的是（　　）',
  options: ['x^2 + 1/x = 1', '2x^2 - 3x = 0', 'x^2 + y = 1', '(x-1)^2 = x^2 + 2'].map((text, index) => ({ label: 'ABCD'[index], text })),
}
const duplicateBody = String.raw`先说明定位：概念辨析。

**题目：**

下列方程中，是一元二次方程的是（　　）

A. $x^2 + \dfrac{1}{x} = 1$

B. $2x^2 - 3x = 0$

C. $x^2 + y = 1$

D. $(x-1)^2 = x^2 + 2$

想一想：未知数最高次数是多少？`
const choiceBlock = `[AI_COACH_QUESTION]${JSON.stringify(duplicateChoice)}[/AI_COACH_QUESTION]`

test('真实旧会话文字题与卡片重复时仅删除相同题目，保留讲解和提示', () => {
  const result = splitAiCoachMessage(duplicateBody + '\n' + choiceBlock)
  assert.ok(result.question)
  assert.match(result.markdown, /先说明定位/)
  assert.match(result.markdown, /想一想/)
  assert.doesNotMatch(result.markdown, /下列方程|A\.|B\.|C\.|D\.|题目：/)
})

test('题干或选项不同、协议未完成时不误删文字内容', () => {
  for (const content of [
    duplicateBody.replace('D. $(x-1)^2 = x^2 + 2$', 'D. $(x-1)^2 = x^2 + 3$') + '\n' + choiceBlock,
    duplicateBody.replace('下列方程中', '上一题方程中') + '\n' + choiceBlock,
    duplicateBody + '\n[AI_COACH_QUESTION]{',
  ]) assert.match(splitAiCoachMessage(content).markdown, /A\.|B\.|C\.|D\./)
})

for (const [name, body] of [
  ['题干和选项折行', '题目：\n下列方程中，\n是一元二次方程的是（ ）\nA. $x^2 +\n1/x = 1$\nB. $2x^2 -\n3x = 0$\nC. $x^2 + y = 1$\nD. $(x-1)^2 =\nx^2 + 2$'],
  ['常见问法改写', duplicateBody.replace('下列方程中，是一元二次方程的是（　　）', '以下方程中，哪一个属于一元二次方程？')],
  ['同行选项', '题目：\n' + duplicateChoice.stem + '\nA. x^2 + 1/x = 1    B. 2x^2 - 3x = 0    C. x^2 + y = 1    D. (x-1)^2 = x^2 + 2'],
  ['强调列表和Unicode指数', '### 题目\n' + duplicateChoice.stem + '\n- **A.** x² + 1/x = 1\n- **B.** 2x² − 3x = 0\n- **C.** x² + y = 1\n- **D.** (x-1)² = x² + 2'],
]) test(`旧题去重兼容${name}，仍保留讲解与提示`, () => {
  const result = splitAiCoachMessage('讲解：只看最高次数。\n\n' + body + '\n\n提示：先自己判断。\n' + choiceBlock)
  assert.ok(result.question)
  assert.match(result.markdown, /讲解：只看最高次数/)
  assert.match(result.markdown, /提示：先自己判断/)
  assert.doesNotMatch(result.markdown, /A[.．]|B[.．]|C[.．]|D[.．]|下列方程|以下方程/)
})

test('否定、量词、数值和不同题意不因同组选项被删除', () => {
  for (const stem of ['下列方程中，不是一元二次方程的是（ ）', '下列方程中，至少有一个是一元二次方程（ ）', '下列方程中，有两个是一元二次方程（ ）', '上一题方程中，是一元二次方程的是（ ）']) {
    const body = duplicateBody.replace(duplicateChoice.stem, stem)
    assert.match(splitAiCoachMessage(body + '\n' + choiceBlock).markdown, /A\./)
  }
})

test('代码和图示内容不作为题目正文删除', () => {
  const body = '```text\n' + duplicateBody + '\n```\n\n提示保留。'
  assert.equal(splitAiCoachMessage(body + '\n' + choiceBlock).markdown, body)
})

test('同一回复中多份相同旧题均去重，保留中间讲解', () => {
  const result = splitAiCoachMessage(duplicateBody + '\n\n中间讲解不能丢。\n\n' + duplicateBody + '\n' + choiceBlock)
  assert.match(result.markdown, /中间讲解不能丢/)
  assert.doesNotMatch(result.markdown, /A\.|下列方程/)
})

test('题干中的数字、坐标和数学条件变化必须保留正文', () => {
  for (const [stem, other] of [
    ['已知 a=2，下列方程中，是一元二次方程的是（ ）', '已知 a=3，下列方程中，是一元二次方程的是（ ）'],
    ['点(1,2)对应下列哪个方程？', '点(12)对应下列哪个方程？'],
  ]) {
    const block = `[AI_COACH_QUESTION]${JSON.stringify({ ...duplicateChoice, stem })}[/AI_COACH_QUESTION]`
    const body = duplicateBody.replace(duplicateChoice.stem, other)
    assert.equal(splitAiCoachMessage(body + '\n' + block).markdown, body)
  }
})

test('删除题目正文不改变其余代码与图示的原始空行', () => {
  const diagram = '```math-diagram\n{\n\n\n"kind":"number-line"\n}\n```'
  const result = splitAiCoachMessage(diagram + '\n\n' + duplicateBody + '\n' + choiceBlock)
  assert.ok(result.markdown.includes(diagram))
  assert.doesNotMatch(result.markdown, /A\.|下列方程/)
})

test('Markdown缩进代码中的题目示例不参与去重', () => {
  const body = duplicateBody.split('\n').map(line => '    ' + line).join('\n')
  assert.equal(splitAiCoachMessage(body + '\n' + choiceBlock).markdown, body.trim())
})

test('题干与全部选项在同一行时也只展示题卡', () => {
  const body = duplicateChoice.stem + ' A. x^2 + 1/x = 1 B. 2x^2 - 3x = 0 C. x^2 + y = 1 D. (x-1)^2 = x^2 + 2'
  const result = splitAiCoachMessage('讲解保留。\n\n' + body + '\n\n提示保留。\n' + choiceBlock)
  assert.doesNotMatch(result.markdown, /下列方程|A\.|B\.|C\.|D\./)
  assert.match(result.markdown, /讲解保留/)
  assert.match(result.markdown, /提示保留/)
})
