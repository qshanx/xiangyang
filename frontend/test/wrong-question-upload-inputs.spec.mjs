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
