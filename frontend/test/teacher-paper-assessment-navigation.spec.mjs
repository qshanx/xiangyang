import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const source = relative => readFileSync(new URL(relative, import.meta.url), 'utf8')

test('教师试卷代收页只使用 opaque candidate/suggestion refs，并进入教学工作区导航', () => {
  const api = source('../src/api/teacher-paper-assessment.ts')
  const resource = source('../src/modules/teacher-paper-assessment.ts')
  const page = source('../src/views/teacher/PaperAssessments.vue')
  const router = source('../src/router/index.ts')
  const layout = source('../src/layout/TeacherLayout.vue')
  assert.match(router, /TeacherPaperAssessments/)
  assert.match(layout, /试卷代收/)
  assert.match(api, /reviewed-selection/)
  assert.match(api, /reviewed-confirm/)
  assert.match(api, /whole-paper-assessments/)
  assert.match(api, /whole-paper-assessments.*\/items/)
  assert.doesNotMatch(api, /questionId|correctAnswer|storageKey|path/)
  assert.match(page, /一份试卷中的 3 道题/)
  assert.match(page, /固定 3 题/)
  assert.match(page, /确认整卷结果/)
  assert.match(page, /放弃整卷草稿/)
  assert.match(page, /OCR 页面/)
  assert.match(page, /人工批改题目/)
  assert.match(page, /保存整卷批改/)
  assert.match(page, /saveWholePaperItems/)
  assert.match(resource, /reviseTeacherWholePaperItems/)
  assert.match(resource, /const revise = async/)
  assert.match(page, /window\.confirm/)
})
