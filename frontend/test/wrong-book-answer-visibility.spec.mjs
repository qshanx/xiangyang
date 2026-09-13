import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { compile, createSSRApp } from 'vue'
import { parse } from 'vue/compiler-sfc'
import { renderToString } from 'vue/server-renderer'

const { descriptor } = parse(readFileSync(new URL('../src/views/student/WrongBook.vue', import.meta.url), 'utf8'))
// Use the parsed element boundary: uploaded training also contains nested articles.
function findDetail(node) {
  if (node.type === 1 && node.tag === 'article' && node.props.some(prop => prop.name === 'class' && prop.value?.content === 'question-detail')) return node
  for (const child of node.children || []) {
    const found = findDetail(child)
    if (found) return found
  }
}
const detail = findDetail(descriptor.template.ast).loc.source
const render = compile(detail)
const question = {
  id: 7, questionId: 9, title: '独立作答题面', subject: '数学', questionType: 'single_choice',
  options: [{ label: 'A', content: '甲选项' }, { label: 'B', content: '乙选项' }],
  userAnswer: '旧作答标记', correctAnswer: '正确答案标记', analysis: '解析标记',
  errorReason: '错因标记', knowledgePoints: [], createdAt: '',
}
const outcome = { isCorrect: false, resolved: false, correctAnswer: '正确答案标记', analysis: '解析标记' }
async function html(overrides = {}) {
  const state = {
    selected: question, uploadedTraining: null, reviewState: 'idle', reviewQuestion: null, reviewResult: null,
    submitting: false, showAnalysis: true, aiState: 'idle', aiAnalysis: 'AI分析标记',
    chosenAnswers: [], singleAnswer: '', textAnswer: '', answer: '本次作答标记',
    multiAnswer: { unsupported: false }, submitError: '', nextInFilter: null, mobileDetail: true,
    renderRichMarkdown: value => value, formatWrongQuestionAnswer: value => value,
    formatDate: () => '', wrongQuestionTypeLabel: () => '单选题',
    startReview() {}, returnToList() {}, submitReview() {}, nextQuestion() {}, askAiAnalysis() {},
    ...overrides,
  }
  return renderToString(createSSRApp({ data: () => state, render }))
}
for (const resolved of [false, true]) {
  test(`进入${resolved ? '已订正' : '待订正'}题目时不显示答案或解析入口`, async () => {
    const output = await html({ selected: { ...question, isResolved: resolved } })
    assert.match(output, /独立作答题面/)
    assert.doesNotMatch(output, /旧作答标记|正确答案标记|解析标记|错因标记|AI分析标记|查看解析|AI 深度分析/)
  })
}
test('加载、作答、提交中或提交失败均不解锁答案', async () => {
  for (const override of [
    { reviewState: 'loading' }, { reviewState: 'failed' },
    { reviewState: 'ready', reviewQuestion: { ...question, type: 'single_choice' } },
    { reviewState: 'ready', reviewQuestion: question, submitting: true },
    { reviewState: 'ready', reviewQuestion: question, submitError: '未收到结果' },
  ]) {
    assert.doesNotMatch(await html(override), /旧作答标记|正确答案标记|解析标记|错因标记|AI分析标记/)
  }
})
test('收到正确或错误判定后可查看答案并按需展开解析', async () => {
  for (const isCorrect of [false, true]) {
    const state = { reviewState: 'ready', reviewQuestion: question, reviewResult: { ...outcome, isCorrect }, showAnalysis: false }
    const output = await html(state)
    assert.match(output, /旧作答标记/)
    assert.match(output, /本次作答标记/)
    assert.match(output, /正确答案标记/)
    assert.match(output, /查看解析/)
    assert.doesNotMatch(output, /解析标记|AI分析标记/)
    assert.match(await html({ ...state, showAnalysis: true }), /解析标记/)
  }
})
