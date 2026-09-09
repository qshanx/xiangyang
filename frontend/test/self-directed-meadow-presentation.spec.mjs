import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = readFileSync(new URL('../src/views/student/SelfDirectedLearning.vue', import.meta.url), 'utf8')

test('自主学习课程入口保持克制的 Meadow 课程层级与进度展示', () => {
  assert.doesNotMatch(source.split('<script')[0], /section-kicker|course-index/)
  assert.match(source, /已显示 \{\{ courses\.length \}\} 门课程/)
  assert.match(source, /v-if="nextCursor"/)
  assert.match(source, /aria-label="搜索课程名称或学科"/)
  assert.match(source, /course-progress-fill/)
  assert.match(source, /course\.progressPercent/)
  assert.match(source, /--learning-growth: var\(--color-secondary-dark\)/)
  assert.match(source, /--learning-info: var\(--color-brand-blue-dark\)/)
  assert.match(source, /background: var\(--gradient-sun\)/)
  assert.match(source, /background: var\(--gradient-green\)/)
  assert.match(source, /course-card:nth-child\(2\)/)
  assert.match(source, /grid-template-columns: repeat\(auto-fit, minmax\(min\(100%, 300px\), 360px\)\)/)
  assert.match(source, /justify-content: start/)
  assert.match(source, /border-color: rgba\(44, 68, 32, \.12\) !important/)
  assert.match(source, /@media \(max-width: 760px\)/)
})

test('自主学习只依赖可浏览课程，不因继续学习摘要不可用而阻断课程列表', () => {
  assert.doesNotMatch(source, /learnerCourseJourneyApi\.entry/)
  assert.match(source, /learnerCourseJourneyApi\.courses\(\{ limit: 3/)
  assert.match(source, /decodeLegacyCourses\(await getStudentCourses\(controller\.signal\), keyword\.value\)/)
  assert.match(source, /courseBrowser\.value = 'enabled'/)
})
