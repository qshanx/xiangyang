import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { compile, createSSRApp } from 'vue'
import { parse } from 'vue/compiler-sfc'
import { renderToString } from 'vue/server-renderer'

const { descriptor } = parse(readFileSync(new URL('../src/views/student/WrongBook.vue', import.meta.url), 'utf8'))
function findDetail(node) {
  if (node.type === 1 && node.tag === 'article' && node.props.some(prop => prop.name === 'class' && prop.value?.content === 'question-detail')) return node
  for (const child of node.children || []) { const found = findDetail(child); if (found) return found }
}
const render = compile(findDetail(descriptor.template.ast).loc.source)
for (const [isResolved, coachingStarted, label] of [[false, false, '开始辅导'], [false, true, '继续辅导'], [true, true, '回顾这道题']]) {
  test('错题本只展示记录和' + label + '入口，不承载答案或作答表单', async () => {
    const output = await renderToString(createSSRApp({ render, data: () => ({
      selected: { id: 7, title: '题面标记', subject: '数学', questionType: 'single_choice', options: [{ label: 'A', content: '选项甲' }], userAnswer: '原作答标记', correctAnswer: '正确答案标记', analysis: '解析标记', knowledgePoints: ['知识点标记'], isResolved, coachingStarted },
      mobileDetail: true, renderRichMarkdown: value => value, formatWrongQuestionAnswer: value => value,
      entryError: '', formatDate: () => '', statusLabel: () => '', wrongQuestionTypeLabel: () => '单选题', goCoach() {},
    }) }))
    assert.match(output, /题面标记/)
    assert.match(output, /原作答标记/)
    assert.match(output, /知识点标记/)
    assert.match(output, new RegExp(label))
    assert.doesNotMatch(output, /正确答案标记|解析标记|<input|<textarea|提交答案/)
  })
}
