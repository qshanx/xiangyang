import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { compile, createSSRApp, h } from 'vue'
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
  hasSourceImage: false,
  options: [{ label: 'A', content: '甲选项' }, { label: 'B', content: '乙选项' }],
  userAnswer: '旧作答标记', correctAnswer: '正确答案标记', analysis: '解析标记',
  errorReason: '错因标记', knowledgePoints: [], createdAt: '',
}
const outcome = { isCorrect: false, resolved: false, correctAnswer: '正确答案标记', analysis: '解析标记' }
async function html(overrides = {}) {
  const state = {
    selected: question, uploadedTraining: null, reviewState: 'idle', reviewQuestion: null, reviewResult: null,
    submitting: false, showAnalysis: true, showSourceImage: false, aiState: 'idle', aiAnalysis: 'AI分析标记',
    chosenAnswers: [], singleAnswer: '', textAnswer: '', answer: '本次作答标记',
    multiAnswer: { unsupported: false },
    submitError: '', nextInFilter: null, mobileDetail: true,
    renderRichMarkdown: value => value, formatWrongQuestionAnswer: value => value,
    formatDate: () => '', wrongQuestionTypeLabel: () => '单选题',
    startReview() {}, returnToList() {}, submitReview() {}, nextQuestion() {}, askAiAnalysis() {},
    ...overrides,
  }
  state.displayedOptions ??= state.selected.options.length ? state.selected.options : state.reviewQuestion?.options || []
  state.displayedQuestionType ??= state.selected.questionType || state.reviewQuestion?.type || ''
  const app = createSSRApp({ data: () => state, render })
  app.component('WrongQuestionSourceImage', { render: () => h('div', '原题图片预览') })
  return renderToString(app)
}
test('识别题面默认作答，原图只在需要核对时展开', async () => {
  const closed = await html({ selected: { ...question, hasSourceImage: true } })
  assert.match(closed, /独立作答题面/)
  assert.match(closed, /查看原题/)
  assert.doesNotMatch(closed, /原题图片预览/)

  const opened = await html({ selected: { ...question, hasSourceImage: true }, showSourceImage: true })
  assert.match(opened, /收起原图/)
  assert.match(opened, /原题图片预览/)
})
test('多选题沿用已确认的识别题型与选项，不被旧题库降为单选', async () => {
  const recognized = {
    ...question,
    questionType: 'multiple_choice',
    options: [{ label: 'A', content: '甲' }, { label: 'B', content: '乙' }, { label: 'C', content: '丙' }],
  }
  const output = await html({
    selected: recognized,
    reviewState: 'ready',
    reviewQuestion: { ...question, type: 'choice', options: [{ label: 'A', content: '旧甲' }, { label: 'B', content: '旧乙' }] },
  })
  assert.match(output, /选择所有符合题意的选项/)
  assert.match(output, /type="checkbox"/)
  assert.match(output, /丙/)
  assert.doesNotMatch(output, /旧甲|旧乙/)
  assert.doesNotMatch(output, /<textarea/)
})
test('单选题仅展示单选控件，不展示文本答案框', async () => {
  const output = await html({ reviewState: 'ready', reviewQuestion: question })
  assert.match(output, /选择一个答案/)
  assert.match(output, /type="radio"/)
  assert.doesNotMatch(output, /type="checkbox"|<textarea/)
})
test('填空题才展示文本答案框', async () => {
  const output = await html({
    selected: { ...question, questionType: 'fill_blank', options: [] },
    reviewQuestion: { ...question, type: 'fill_blank', options: [] },
  })
  assert.match(output, /<textarea/)
  assert.doesNotMatch(output, /type="radio"|type="checkbox"/)
})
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
