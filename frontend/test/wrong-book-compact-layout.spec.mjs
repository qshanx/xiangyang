import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { compile, createSSRApp } from 'vue'
import { parse } from 'vue/compiler-sfc'
import { renderToString } from 'vue/server-renderer'
import { ElSelect, ElOption, ID_INJECTION_KEY, ZINDEX_INJECTION_KEY } from 'element-plus'
import { photoCardDisplayTitle } from '../src/modules/photo-study-display.ts'

const source = readFileSync(new URL('../src/views/student/WrongBook.vue', import.meta.url), 'utf8')
const { descriptor } = parse(source)

function findByClass(node, className) {
  if (node.type === 1 && node.props.some(prop => prop.name === 'class' && prop.value?.content?.split(/\s+/).includes(className))) return node
  for (const child of node.children || []) {
    const found = findByClass(child, className)
    if (found) return found
  }
}

test('只有待订正浏览页能使用宽屏布局，订正与整理工作区保持原宽度', async () => {
  const root = findByClass(descriptor.template.ast, 'wrongbook-page')
  const render = compile(`<div ${root.props.map(prop => prop.loc.source).join(' ')}></div>`)
  const renderFrame = overrides => renderToString(createSSRApp({
    render,
    data: () => ({ mobileDetail: false, mobileListOpen: true, selected: null, archiveMode: false, filterStatus: 'pending', ...overrides }),
  }))
  assert.match(await renderFrame(), /class="wrongbook-page wide-pending-list"/)
  assert.doesNotMatch(await renderFrame({ selected: { id: 1 } }), /wide-pending-list/)
  assert.doesNotMatch(await renderFrame({ archiveMode: true }), /wide-pending-list/)
  assert.doesNotMatch(await renderFrame({ filterStatus: 'all' }), /wide-pending-list/)
})

test('工具栏只保留一个可搜索错题本下拉，新建在下拉底部', async () => {
  const toolbar = findByClass(descriptor.template.ast, 'book-toolbar')

  assert.ok(toolbar)
  const command = findByClass(toolbar, 'command-bar')
  assert.ok(findByClass(command, 'statuses'))
  assert.ok(findByClass(command, 'notebook-picker'))
  assert.equal(findByClass(command, 'advanced-filters'), undefined)
  assert.equal(findByClass(command, 'subject-filter'), undefined)
  assert.match(findByClass(command, 'notebook-picker').loc.source, /filterable/)
  assert.match(findByClass(command, 'notebook-picker').loc.source, /#footer/)
  assert.equal(findByClass(toolbar, 'book-stats'), undefined)
  assert.equal(findByClass(toolbar, 'filter-row'), undefined)
  assert.equal(findByClass(toolbar, 'correction-summary'), undefined)
  assert.equal(findByClass(descriptor.template.ast, 'garden-wrong-stats'), undefined)
  assert.doesNotMatch(source, /<StudentPageHeader|title="错题本"/)
  assert.doesNotMatch(source, /class="review-summary"/)
  assert.doesNotMatch(source, /class="notebook-directory"/)
  assert.match(toolbar.loc.source, /class="command-bar"/)
  assert.doesNotMatch(toolbar.loc.source, /<summary>筛选<\/summary>/)
  assert.match(toolbar.loc.source, /新建错题本/)
  assert.match(toolbar.loc.source, /选择或搜索错题本/)
  assert.doesNotMatch(toolbar.loc.source, /刷新/)
  assert.match(toolbar.loc.source, /@click="openCapture">录入错题<\/button>/)
  assert.match(toolbar.loc.source, /开始订正/)

  const render = compile(toolbar.loc.source)
  const output = await renderToString(createSSRApp({
    render,
    components: { ElSelect, ElOption },
    data: () => ({
      filterSubject: '', filterStatus: 'pending', filteredList: [{ id: 1 }],
      loadState: 'ready', submitting: false, notebookSelection: '', notebookOptions: [], notebookState: 'ready', isPreview: false,
      subjects: ['', '数学'], statuses: [{ value: 'pending', label: '待订正' }, { value: 'resolved', label: '已订正' }, { value: 'all', label: '全部' }],
      statusCount: status => ({ pending: 2, resolved: 1, all: 3 })[status], changeNotebook() {}, createFromPicker() {}, loadNotebooks() {}, changeStatus() {}, openCapture() {}, beginPractice() {},
    }),
  }).provide(ID_INJECTION_KEY, { prefix: 100, current: 0 }).provide(ZINDEX_INJECTION_KEY, { current: 0 }))
  assert.match(output, /待订正 <span>2<\/span>/)
  assert.match(output, /已订正 <span>1<\/span>/)
  assert.match(output, /全部 <span>3<\/span>/)
  assert.match(output, /role="combobox"/)
  assert.doesNotMatch(output, /<summary>筛选<\/summary>|搜索错题…/)
  assert.doesNotMatch(output, /刷新|收录总数/)
  assert.match(output, />录入错题</)
  assert.match(output, />开始订正/)
})

test('订正详情只呈现作答所需信息，空知识点不占据操作区', () => {
  assert.match(source, /<h2>作答这道题<\/h2>/)
  assert.doesNotMatch(source, /<h2>再独立做一遍<\/h2>/)
  assert.match(source, /<section v-if="selected\.knowledgePoints\.length" class="knowledge-context"/)
  assert.doesNotMatch(source, /暂未关联知识点；不影响先完成这道题/)
  assert.match(source, /查看原题/)
})

test('题卡使用真实题干与选项，标签在底部，旧题占位标题让位给缩略图', async () => {
  const card = findByClass(descriptor.template.ast, 'question-row')
  const renderCard = async question => renderToString(createSSRApp({
    render: compile(card.loc.source),
    components: { WrongQuestionThumbnail: { template: '<span class="thumbnail-fixture">私有缩略图</span>' } },
    data: () => ({
      filteredList: [{ id: 1, subject: '数学', createdAt: '2026-09-29', options: [], ...question }],
      selectedId: null, submitting: false, mobileViewport: false, photoCardDisplayTitle,
      renderRichMarkdown: text => text, formatDate: () => '09/29', selectQuestion() {},
      knowledgePointLabel: item => item.knowledgePoints.join(' · '),
    }),
  }))
  const recognized = await renderCard({ title: '分解因式：x²-6x+9', hasSourceImage: true, options: [{ label: 'A', content: '(x-3)²' }], knowledgePoints: ['完全平方公式'], knowledgePointStatus: 'pending' })
  assert.match(recognized, /分解因式：x²-6x\+9/)
  assert.match(recognized, /私有缩略图/, '保留真实图形，不用合成示意图替代')
  assert.match(recognized, /class="card-knowledge-tags"/)
  assert.match(recognized, /完全平方公式/)
  assert.match(recognized, /待确认/)
  const textOnly = await renderCard({ title: '分解因式：x²-6x+9', hasSourceImage: false, options: [{ label: 'A', content: '(x-3)²' }], knowledgePoints: ['完全平方公式'], knowledgePointStatus: 'matched' })
  assert.match(textOnly, /\(x-3\)²/)
  assert.doesNotMatch(textOnly, /私有缩略图/)
  const legacy = await renderCard({ title: '上传的原题（请查看图片）', hasSourceImage: true, knowledgePoints: [], knowledgePointStatus: 'missing' })
  assert.match(legacy, /私有缩略图/)
  assert.doesNotMatch(legacy, /上传的原题|知识点待补充|完全平方公式/)
  assert.doesNotMatch(recognized + legacy, /<input|<textarea|data-mark|识别知识点/, '不新增卡片操作或作答入口')
})

test('桌面错题抽屉在旧题只有原图时显示题面缺失提示', async () => {
  const drawer = findByClass(descriptor.template.ast, 'notebook-detail-drawer')
  const preview = drawer.children.find(node => node.type === 1 && node.tag === 'section' && node.loc.source.includes('desktopDrawerQuestion'))
  const render = compile(preview.loc.source)
  const output = await renderToString(createSSRApp({
    render,
    data: () => ({
      mobileViewport: false,
      desktopDrawerQuestion: { title: '上传的原题（请查看图片）', options: [] },
      renderRichMarkdown: value => value,
    }),
  }))
  assert.match(output, /暂未识别出题面/)
  assert.doesNotMatch(output, /请查看图片|<img/)
})
