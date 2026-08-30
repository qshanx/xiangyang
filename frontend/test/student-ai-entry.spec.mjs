import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseStudentAiEntryMode } from '../src/config/student-ai-entry-mode.ts'

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('student AI entry mode has one safe build-time parser', () => {
  assert.equal(parseStudentAiEntryMode(undefined), 'dual')
  assert.equal(parseStudentAiEntryMode(''), 'dual')
  assert.equal(parseStudentAiEntryMode('invalid'), 'dual')
  assert.equal(parseStudentAiEntryMode('dual'), 'dual')
  assert.equal(parseStudentAiEntryMode('v1'), 'v1')

  const layout = source('../src/layout/StudentLayout.vue')
  assert.match(layout, /isStudentAiV1EntryMode/)
  assert.match(layout, /AI 学习教练/)
  assert.match(layout, /v-if="!isStudentAiV1EntryMode"/)
})

test('all released learning-coach sources use V1 stable hints and V2 remains a deep-link compatibility page', () => {
  const router = source('../src/router/index.ts')
  const dashboard = source('../src/views/student/Dashboard.vue')
  const lesson = source('../src/views/student/LearningLesson.vue')
  const wrongBook = source('../src/views/student/WrongBook.vue')
  const coach = source('../src/views/student/AiTeacher.vue')
  const v2 = source('../src/views/student/AiTeacherV2.vue')

  assert.match(router, /path: 'ai-teacher', name: 'StudentAiTeacher'/)
  assert.match(router, /path: 'ai-teacher-v2', name: 'StudentAiTeacherV2'/)
  assert.doesNotMatch(router, /ai-teacher-v3/)

  assert.match(dashboard, /query: \{ taskRef: target\.taskRef \}/)
  assert.match(lesson, /query: \{ lessonRef: lesson\.value\.lessonRef \}/)
  assert.match(wrongBook, /query: \{ wrongQuestionRef \}/)
  assert.match(coach, /learningRound\.loadTaskPreview\(taskRef\)/)
  assert.match(coach, /learningRound\.loadWrongQuestionPreview\(wrongQuestionRef/)
  assert.match(coach, /learningRound\.loadPreview\(candidate\.lessonRef, candidate\.knowledgePointRef\)/)

  const v2Return = v2.slice(v2.indexOf('function openCanonicalCoach'), v2.indexOf('interface SessionV2'))
  assert.match(v2Return, /router\.push\(\{ name: 'StudentAiTeacher' \}\)/)
  assert.doesNotMatch(v2Return, /query|activeSessionId/)
  assert.match(v2, /历史会话不会自动合并/)
})
