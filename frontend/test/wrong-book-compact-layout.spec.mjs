import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { compile, createSSRApp } from 'vue'
import { parse } from 'vue/compiler-sfc'
import { renderToString } from 'vue/server-renderer'

const source = readFileSync(new URL('../src/views/student/WrongBook.vue', import.meta.url), 'utf8')
const { descriptor } = parse(source)

function findByClass(node, className) {
  if (node.type === 1 && node.props.some(prop => prop.name === 'class' && prop.value?.content?.split(/\s+/).includes(className))) return node
  for (const child of node.children || []) {
    const found = findByClass(child, className)
    if (found) return found
  }
}

test('错题本把概览、搜索和订正动作收拢到工具栏，并保留筛选、刷新和上传', async () => {
  const toolbar = findByClass(descriptor.template.ast, 'book-toolbar')

  assert.ok(toolbar)
  const command = findByClass(toolbar, 'command-bar')
  assert.ok(findByClass(command, 'book-stats'))
  assert.equal(findByClass(toolbar, 'correction-summary'), undefined)
  assert.equal(findByClass(descriptor.template.ast, 'garden-wrong-stats'), undefined)
  assert.doesNotMatch(source, /<StudentPageHeader|title="错题本"/)
  assert.doesNotMatch(source, /class="review-summary"/)
  assert.match(toolbar.loc.source, /class="command-bar"/)
  assert.match(toolbar.loc.source, /class="filter-row"/)
  assert.match(toolbar.loc.source, /搜索题目、知识点或来源/)
  assert.match(toolbar.loc.source, /刷新/)
  assert.match(toolbar.loc.source, /上传错题/)
  assert.match(toolbar.loc.source, /开始订正/)

  const render = compile(toolbar.loc.source)
  const output = await renderToString(createSSRApp({
    render,
    data: () => ({
      filterSubject: '', filterStatus: 'pending', filteredList: [{ id: 1 }],
      wrongList: [{ id: 1, isResolved: false }, { id: 2, isResolved: false }, { id: 3, isResolved: true }],
      loadState: 'ready', submitting: false, search: '', uploadOpen: false,
      subjects: ['', '数学'], statuses: [{ value: 'pending', label: '待订正' }],
      statusCount: () => 89, changeSubject() {}, changeStatus() {}, loadWrongQuestions() {}, beginPractice() {},
    }),
  }))
  assert.match(output, /收录总数<\/span><strong>3<\/strong>/)
  assert.match(output, /待订正<\/span><strong>2<\/strong>/)
  assert.match(output, /已订正<\/span><strong>1<\/strong>/)
  assert.match(output, /placeholder="搜索题目、知识点或来源"/)
  assert.match(output, />刷新</)
  assert.match(output, />上传错题</)
  assert.match(output, />开始订正/)
})
