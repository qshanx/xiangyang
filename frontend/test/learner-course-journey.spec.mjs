import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLessonCompletionIntent, decodeLearningCourses, decodeLearningEntry, decodeLearningLesson, requireLearningRef, unwrapLearnerCourseJourneyEnvelope } from '../src/modules/learner-course-journey.ts'

test('canonical self-directed payloads expose only stable course presentation fields', () => {
  assert.deepEqual(decodeLearningEntry({ schemaVersion: 1, courseBrowser: 'enabled', destination: { kind: 'course_browser' } }), { schemaVersion: 1, courseBrowser: 'enabled', destination: { kind: 'course_browser' } })
  assert.deepEqual(decodeLearningCourses({ schemaVersion: 1, courses: [{ courseRef: 'course:8', name: '初中数学基础', subject: '数学', grade: '初一', totalLessons: 12, completedLessons: 3, progress: 25 }] }), [{ courseRef: 'course:8', name: '初中数学基础', subject: '数学', grade: '初一', totalLessons: 12, completedLessons: 3, progress: 25 }])
  assert.throws(() => decodeLearningCourses({ schemaVersion: 1, courses: [{ courseRef: 'course:8', projectRef: 'project:4' }] }))
})

test('canonical adapter payload is unwrapped before strict lesson DTO decoding', () => {
  const payload = { schemaVersion: 1, lesson: { lessonRef: 'lesson:21', courseRef: 'course:8', title: '有理数', content: '内容', durationMinutes: 15, courseName: '数学', chapterTitle: '第一章', completed: false, progress: { totalLessons: 2, completedLessons: 1, percent: 50 } } }
  assert.deepEqual(decodeLearningLesson(unwrapLearnerCourseJourneyEnvelope({ code: 200, message: '操作成功', data: payload, timestamp: '2026-08-29T00:00:00.000Z' })), payload.lesson)
  assert.throws(() => unwrapLearnerCourseJourneyEnvelope(payload))
})

test('canonical refs reject leading zeros, wrong prefixes and unsafe integers before requests', () => {
  for (const [ref, prefix] of [['course:03', 'course'], ['lesson:03', 'lesson'], ['lesson:9007199254740992', 'lesson'], ['course:1x', 'course'], ['chapter:1', 'lesson']]) assert.throws(() => requireLearningRef(ref, prefix))
  assert.equal(requireLearningRef('course:9007199254740991', 'course'), 'course:9007199254740991')
})

test('one lesson completion intent retains its key after retryable failure and rotates only after success or target change', () => {
  const keys = ['first', 'second', 'third']; const intent = createLessonCompletionIntent(() => keys.shift())
  assert.equal(intent.keyFor('lesson:21'), 'first')
  assert.equal(intent.keyFor('lesson:21'), 'first')
  assert.equal(intent.keyFor('lesson:22'), 'second')
  intent.acknowledgeSuccess()
  assert.equal(intent.keyFor('lesson:22'), 'third')
})
