import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const source = readFileSync(new URL('../src/views/student/components/WrongQuestionUploadDialog.vue', import.meta.url), 'utf8')

test('错题上传入口提供选择图片、粘贴图片、拍照和删除已选图片的可见动作', () => {
  assert.match(source, /ref="fileInput"/)
  assert.match(source, /@click="openFilePicker"/)
  assert.match(source, /@paste="handlePaste"/)
  assert.match(source, /@drop\.prevent="handleDrop"/)
  assert.match(source, /ref="cameraInput"/)
  assert.match(source, /capture="environment"/)
  assert.match(source, /@click="openCamera"/)
  assert.match(source, /@click="removeSelectedImage"/)
})

test('粘贴与拍照仍复用既有题图格式和大小校验', () => {
  assert.match(source, /function acceptImage\(selected: File\)/)
  assert.match(source, /clipboardData\?\.items/)
  assert.match(source, /acceptImage\(selected\)/)
  assert.match(source, /10 \* 1024 \* 1024/)
})

test('识题等待状态说明正在处理题图，不误报为连接问题', () => {
  assert.match(source, /正在识别题目与作答信息/)
  assert.match(source, /正在整理题目、作答和知识点，生成核对卡/)
  assert.doesNotMatch(source, /正在连接 AI/)
})

test('核对卡展示全部选项，缺选项时可补齐或重新识别', async () => {
  const { compile, createSSRApp } = await import('vue')
  const { parse } = await import('vue/compiler-sfc')
  const { renderToString } = await import('vue/server-renderer')
  const { descriptor } = parse(source)
  function findOptions(node) {
    if (node.type === 1 && node.props.some(prop => prop.name === 'class' && prop.value?.content === 'recognized-options')) return node
    for (const child of node.children || []) { const found = findOptions(child); if (found) return found }
  }
  const render = compile(findOptions(descriptor.template.ast).loc.source)
  for (const count of [2, 4, 0]) {
    const options = Array.from({ length: count }, (_, i) => ({ label: 'ABCD'[i], content: `选项内容${i}` }))
    const output = await renderToString(createSSRApp({ render, data: () => ({ recognized: { type: 'single_choice', options }, isChoice: true, editingOptions: [], loading: false, addOption() {}, toggleOptionEdit() {}, removeOption() {}, renderRichMarkdown: value => value }) }))
    for (const option of options) { assert.ok(output.includes(`${option.label}.`)); assert.ok(output.includes(option.content)) }
    assert.equal(output.includes('选项未识别完整'), count === 0)
  }
})
