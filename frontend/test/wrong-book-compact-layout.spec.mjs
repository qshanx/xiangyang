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

test('错题本合并状态统计，使用学科下拉和单行操作，移除重复统计与常驻刷新', async () => {
  const toolbar = findByClass(descriptor.template.ast, 'book-toolbar')

  assert.ok(toolbar)
  const command = findByClass(toolbar, 'command-bar')
  assert.ok(findByClass(command, 'statuses'))
  assert.ok(findByClass(command, 'subject-filter'))
  assert.equal(findByClass(toolbar, 'book-stats'), undefined)
  assert.equal(findByClass(toolbar, 'filter-row'), undefined)
  assert.equal(findByClass(toolbar, 'correction-summary'), undefined)
  assert.equal(findByClass(descriptor.template.ast, 'garden-wrong-stats'), undefined)
  assert.doesNotMatch(source, /<StudentPageHeader|title="错题本"/)
  assert.doesNotMatch(source, /class="review-summary"/)
  assert.match(toolbar.loc.source, /class="command-bar"/)
  assert.match(toolbar.loc.source, /搜索题目、知识点或来源/)
  assert.doesNotMatch(toolbar.loc.source, /刷新/)
  assert.match(toolbar.loc.source, /@click="openCapture">录入错题<\/button>/)
  assert.match(toolbar.loc.source, /开始订正/)

  const render = compile(toolbar.loc.source)
  const output = await renderToString(createSSRApp({
    render,
    data: () => ({
      filterSubject: '', filterStatus: 'pending', filteredList: [{ id: 1 }],
      loadState: 'ready', submitting: false, search: '', uploadOpen: false,
      subjects: ['', '数学'], statuses: [{ value: 'pending', label: '待订正' }, { value: 'resolved', label: '已订正' }, { value: 'all', label: '全部' }],
      statusCount: status => ({ pending: 2, resolved: 1, all: 3 })[status], onSubjectChange() {}, changeStatus() {}, loadWrongQuestions() {}, beginPractice() {},
    }),
  }))
  assert.match(output, /待订正 <span>2<\/span>/)
  assert.match(output, /已订正 <span>1<\/span>/)
  assert.match(output, /全部 <span>3<\/span>/)
  assert.match(output, /<option value(?:="")?>全部学科<\/option>/)
  assert.match(output, /<option value="数学">数学<\/option>/)
  assert.match(output, /placeholder="搜索错题…"/)
  assert.doesNotMatch(output, /刷新|收录总数/)
  assert.match(output, />录入错题</)
  assert.match(output, />开始订正/)
})
