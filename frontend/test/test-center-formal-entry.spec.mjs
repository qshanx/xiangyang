import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const source = (path) => readFile(new URL(`../src/${path}`, import.meta.url), 'utf8')

test('测试中心示例数据仅用于公开预览页', async () => {
  const preview = await source('modules/test-center-preview.ts')

  assert.match(preview, /window\.location\.pathname === '\/prototype\/test-center'/)
})

test('正式师生入口在服务未接入时展示明确状态', async () => {
  const [student, teacher] = await Promise.all([
    source('views/student/TestCenter.vue'),
    source('views/teacher/TestManagement.vue'),
  ])

  assert.match(student, /servicePending/)
  assert.match(student, /老师派发测试后，会在这里显示/)
  assert.match(teacher, /servicePending/)
  assert.match(teacher, /试卷上传、AI 识别、派发和复核将在服务接入后开放/)
})
