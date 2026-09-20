import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('lesson completion only completes the stable plan task explicitly carried by the course CTA', () => {
  const source = readFileSync(new URL('../src/views/student/LessonReading.vue', import.meta.url), 'utf8')

  assert.match(source, /completeDailyTask/)
  assert.match(source, /planTaskRef/)
  assert.match(source, /daily-task:\[1-9\]\\d\*/)
  assert.doesNotMatch(source, /getDailyTasks/)
  assert.doesNotMatch(source, /\.find\(\(t: any\) => t\.taskType/)
})

test('today-learning plan items enter only their displayed stable identity, never guessing a task id', () => {
  const source = readFileSync(new URL('../src/views/student/Dashboard.vue', import.meta.url), 'utf8')

  // 单一「今日学习」区：CTA 只处理领域动作，不从日任务列表猜测任务或消费后端路由。
  assert.match(source, /@start="startPlanItem"/)
  const section = readFileSync(new URL('../src/components/TodayLearningSection.vue', import.meta.url), 'utf8')
  assert.match(section, /\$emit\('start', item\)/)
  assert.match(section, /\$emit\('start', plan\.mainItem\)/)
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
  assert.match(source, /path: '\/student\/ai-teacher', query: \{ taskRef: target\.taskRef, from: 'today' \}/)
  assert.match(source, /path: `\/student\/answer-workspace\/targeted_practice\/\$\{planTaskRef\}`/)
  assert.match(source, /path: `\/student\/lesson\/\$\{lessonId\}`/)
  assert.match(source, /planTaskRef/)
})

test('spaced retest keeps its task identity while the existing workspace remains round-bound', () => {
  const dashboard = readFileSync(new URL('../src/views/student/Dashboard.vue', import.meta.url), 'utf8')
  const practice = readFileSync(new URL('../src/views/student/LessonPractice.vue', import.meta.url), 'utf8')

  assert.match(dashboard, /target\.kind === 'spaced_retest'/)
  assert.match(dashboard, /query: \{ taskRef: target\.taskRef, from: 'today' \}/)
  assert.match(practice, /workspaceEndpointKind/)
  assert.match(practice, /kind === 'spaced_retest' \? 'spaced-retest'/)
  assert.match(practice, /decodeLearningAnswerWorkspace/)
})

test('reinforcement practice enters the task-bound workspace with only the committed canonical task ref', () => {
  const dashboard = readFileSync(new URL('../src/views/student/Dashboard.vue', import.meta.url), 'utf8')
  const practice = readFileSync(new URL('../src/views/student/LessonPractice.vue', import.meta.url), 'utf8')

  assert.match(dashboard, /path: `\/student\/answer-workspace\/targeted_practice\/\$\{planTaskRef\}`/)
  assert.doesNotMatch(dashboard, /reinforcementTaskRef|reinforcementKnowledgePointRef|questionRefs/)
  assert.match(practice, /decodeTargetedPracticeWorkspace/)
  assert.match(practice, /targetedPracticeAnswers/)
  assert.match(practice, /`\/student\/learning-answer-workspaces\/targeted-practice\/\$\{encodeURIComponent\(ownerRef\)\}`/)
  assert.match(practice, /targetedWorkspace\.stage === 'awaiting_recheck'/)
  assert.match(practice, /强化复测已安排/)
  assert.match(practice, /workspace\.stage !== 'completion_recovery'/)
  assert.match(practice, /workspace\.questions\.every\(isTargetedChoice\)/)
  assert.match(practice, /当前客户端暂不支持此题型作答/)
  assert.match(practice, /let workspaceLoadRun = 0/)
  assert.match(practice, /const run = \+\+workspaceLoadRun/)
  assert.match(practice, /if \(run !== workspaceLoadRun\) return/)
  assert.match(practice, /resetWorkspaceState\(\)/)
  assert.match(practice, /watch\(\(\) => route\.fullPath/)
  assert.match(practice, /targetedPracticeSubmissionKey\(workspace\)/)
  assert.match(practice, /answers: \[\]/)
  assert.match(practice, /await loadPractice\(\)/)
  assert.doesNotMatch(practice, /reinforcement-practice/)
})
