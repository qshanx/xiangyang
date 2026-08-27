import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('lesson completion never guesses and completes an unrelated daily task', () => {
  const source = readFileSync(new URL('../src/views/student/LessonView.vue', import.meta.url), 'utf8')

  assert.doesNotMatch(source, /daily-tasks/)
  assert.doesNotMatch(source, /from '@\/api\/request'/)
})

test('today-learning plan items enter only their displayed stable identity, never guessing a task id', () => {
  const source = readFileSync(new URL('../src/views/student/Dashboard.vue', import.meta.url), 'utf8')

  // 单一「今日学习」区：CTA 以稳定 itemRef 走 resolvePlanItemStart，不再从日任务列表猜测任务
  assert.match(source, /startPlanItem\(item\)/)
  assert.match(source, /resolvePlanItemStart\(item/)
  assert.match(source, /commitPlanItem\(itemRef, newIdempotencyKey\('plan-item-commit'\)\)/)
  assert.doesNotMatch(source, /completeDailyTask|teacherTasks|todayPlan\.items/)
})
