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

test('学生测试列表不展示重复的页面说明区', async () => {
  const student = await source('views/student/TestCenter.vue')

  assert.doesNotMatch(student, /按自己的节奏完成测试，交卷后等待老师复核/)
  assert.doesNotMatch(student, /<h1>测试中心<\/h1>/)
})
test('教师上传会展示进度并自动进入逐题核对', async () => {
  const teacher = await source('views/teacher/TestManagement.vue')
  assert.match(teacher, /正在上传 \$\{Math\.round\(event\.loaded \/ event\.total \* 100\)\}%/)
  assert.match(teacher, /正在识别题目…/)
  assert.match(teacher, /拍照上传试卷/)
  assert.match(teacher, /capture="environment"/)
  assert.match(teacher, /有标准答案页？补充上传（可选）/)
  assert.match(teacher, /paper\.draft\.questions\.length && paper\.assets\.some/)
  assert.doesNotMatch(teacher, /补充答案页（可选）/)
  assert.match(teacher, /答案已从答案页匹配/)
  assert.doesNotMatch(teacher, /AI 识别选中材料/)
})

test('教师可在已派发测试工作页签内查看总览、题目与学生作答', async () => {
  const teacher = await source('views/teacher/TestManagement.vue')

  assert.match(teacher, /打开测试/)
  assert.match(teacher, /workspace-tabs/)
  assert.match(teacher, /关闭 \$\{taskTitle\(taskId\)\}/)
  assert.match(teacher, /已公布平均分/)
  assert.match(teacher, /本页展示派发时的题目版本/)
  assert.match(teacher, /返回本次测试/)
})
