import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('lesson completion only completes the stable plan task explicitly carried by the course CTA', () => {
  const source = readFileSync(new URL('../src/views/student/LessonView.vue', import.meta.url), 'utf8')

  assert.match(source, /completeDailyTask/)
  assert.match(source, /planTaskRef/)
  assert.match(source, /daily-task:\[1-9\]\\d\*/)
  assert.doesNotMatch(source, /getDailyTasks/)
  assert.doesNotMatch(source, /\.find\(\(t: any\) => t\.taskType/)
})

test('today-learning plan items enter only their displayed stable identity, never guessing a task id', () => {
  const source = readFileSync(new URL('../src/views/student/Dashboard.vue', import.meta.url), 'utf8')

  // 单一「今日学习」区：CTA 只处理领域动作，不从日任务列表猜测任务或消费后端路由。
  assert.match(source, /startPlanItem\(item\)/)
  assert.match(source, /item\.action\.kind === 'enter_task'/)
  assert.doesNotMatch(source, /resolvePlanItemStart/)
  assert.doesNotMatch(source, /completeDailyTask|teacherTasks|todayPlan\.items/)
})

test('today-learning maps each domain target to its existing student flow, not one AI route', () => {
  const source = readFileSync(new URL('../src/views/student/Dashboard.vue', import.meta.url), 'utf8')

  assert.match(source, /target\.kind === 'teacher_task'/)
  assert.match(source, /target\.kind === 'spaced_retest'/)
  assert.match(source, /target\.kind === 'course_lesson'/)
  assert.match(source, /target\.kind === 'reinforcement_practice'/)
  assert.match(source, /retestTaskRef/)
  assert.match(source, /path: `\/student\/lesson\/\$\{lessonId\}\/practice`/)
  assert.match(source, /planTaskRef/)
})

test('spaced retest keeps its target identity and uses the existing spaced-retest API', () => {
  const dashboard = readFileSync(new URL('../src/views/student/Dashboard.vue', import.meta.url), 'utf8')
  const practice = readFileSync(new URL('../src/views/student/LessonPractice.vue', import.meta.url), 'utf8')

  assert.match(dashboard, /target\.kind === 'spaced_retest'/)
  assert.match(dashboard, /retestTaskRef: target\.taskRef/)
  assert.match(dashboard, /retestCycleRef: target\.cycleRef/)
  assert.match(practice, /retestTaskRef/)
  assert.match(practice, /retestCycleRef/)
  assert.match(practice, /`\/student\/lessons\/\$\{lessonId\}\/spaced-retest`/)
  assert.match(practice, /taskId: Number\(retestTaskRef\.replace/)
  assert.match(practice, /decodeRetestQuestions/)
  assert.match(practice, /decodeRetestResult/)
  assert.match(practice, /value\.questions\.length !== 3/)
  assert.match(practice, /retest\.total !== 3/)
  assert.doesNotMatch(practice, /spaced-retest[\s\S]{0,120}lessons\/\$\{lessonId\}\/practice/)
})

test('reinforcement practice carries the committed plan task and strict scope into its own safe API flow', () => {
  const dashboard = readFileSync(new URL('../src/views/student/Dashboard.vue', import.meta.url), 'utf8')
  const practice = readFileSync(new URL('../src/views/student/LessonPractice.vue', import.meta.url), 'utf8')

  assert.match(dashboard, /reinforcementTaskRef: planTaskRef/)
  assert.match(dashboard, /reinforcementKnowledgePointRef: target\.knowledgePointRef/)
  assert.match(practice, /reinforcementTaskRef/)
  assert.match(practice, /reinforcementKnowledgePointRef/)
  assert.match(practice, /`\/student\/lessons\/\$\{lessonId\}\/reinforcement-practice`/)
  assert.match(practice, /decodeReinforcementQuestions/)
  assert.match(practice, /decodeReinforcementResult/)
  assert.doesNotMatch(practice, /reinforcement-practice[\s\S]{0,120}lessons\/\$\{lessonId\}\/practice/)
})
