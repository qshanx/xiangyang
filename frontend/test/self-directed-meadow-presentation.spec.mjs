import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = readFileSync(new URL('../src/views/student/SelfDirectedLearning.vue', import.meta.url), 'utf8')

test('自主学习课程入口保持克制的 Meadow 课程层级与进度展示', () => {
  assert.doesNotMatch(source.split('<script')[0], /section-kicker|course-index/)
  assert.match(source, /课程书架/)
  assert.match(source, /pageResult\.total/)
  assert.match(source, /筛选年级/)
  assert.match(source, /aria-label="搜索课程、学科或教材版本"/)
  assert.match(source, /progress-track/)
  assert.match(source, /course\.progressPercent/)
  assert.match(source, /background: var\(--gradient-sun\)/)
  assert.match(source, /background: var\(--gradient-green\)/)
  assert.match(source, /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/)
  assert.match(source, /course-card:hover/)
  assert.match(source, /@media \(max-width: 640px\)/)
})

test('自主学习以可浏览课程为主，续学摘要仅作为不阻断的辅助信息', () => {
  assert.match(source, /learnerCourseJourneyApi\.courses\(query, signal\)/)
  assert.match(source, /learnerCourseJourneyApi\.entry\(signal\)/)
  assert.match(source, /Promise\.all\(\[/)
  assert.match(source, /continuationFailed\.value = entryResult\.failed/)
  assert.match(source, /续学位置暂时无法读取，仍可从下方课程目录学习/)
})
