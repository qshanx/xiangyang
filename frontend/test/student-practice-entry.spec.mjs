import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const source = relative => readFileSync(new URL(relative, import.meta.url), 'utf8')

test('学生练习主入口只进入 canonical /student/learn，旧练习路由仍保留兼容', () => {
  const layout = source('../src/layout/StudentLayout.vue')
  const dashboard = source('../src/views/student/Dashboard.vue')
  const router = source('../src/router/index.ts')
  const lessonPractice = source('../src/views/student/LessonPractice.vue')
  const lessonView = source('../src/views/student/LessonView.vue')

  assert.doesNotMatch(layout, /goTo\('\/student\/practice'\)/)
  assert.match(dashboard, /<router-link to="\/student\/learn" class="hero-btn-ghost">去自主学习<\/router-link>/)
  assert.match(dashboard, /<router-link to="\/student\/learn" class="quick-card">[\s\S]*?<span class="quick-label">自主学习<\/span>/)
  assert.match(router, /path: 'learn', name: 'StudentSelfDirectedLearning'/)
  assert.match(router, /path: 'lesson\/:id\/practice', name: 'StudentLessonPractice'/)
  assert.match(router, /path: 'practice', name: 'StudentPractice'/)
  assert.match(lessonPractice, /workspaceUnavailable/)
  assert.match(lessonPractice, /learning-answer-workspaces/)
  assert.doesNotMatch(lessonPractice, /request\.get\('\/student\/lessons\//)
  assert.doesNotMatch(lessonPractice, /request\.post\('\/student\/practice\/submit'/)
  assert.doesNotMatch(lessonPractice, /correctAnswer|q-analysis|GrowthFeedback/)
  assert.doesNotMatch(lessonPractice, /submitted && !safeWorkspace|decode(?:Retest|Reinforcement)/)
  assert.match(lessonView, /function goToPractice\(\) \{[\s\S]*?router\.push\(\{ name: 'StudentAiTeacher', query: \{ lessonRef: lesson\.lessonRef \} \}\)/)
  assert.doesNotMatch(lessonView, /router\.push\('\/student\/lesson\/' \+ lesson\.id \+ '\/practice'\)/)
})
