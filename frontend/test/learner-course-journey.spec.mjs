import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createLessonCompletionIntent, decodeLearningCourseBrowsePage, decodeLearningEntry, decodeLearningLesson, requireLearningRef, shouldRefreshLearningCourseBrowseContinuation, unwrapLearnerCourseJourneyEnvelope } from '../src/modules/learner-course-journey.ts'

test('canonical self-directed payloads expose only stable course presentation fields', () => {
  const entry = decodeLearningEntry({
    schemaVersion: 1,
    courseBrowser: 'enabled',
    destination: { kind: 'course_browser' },
    continuation: {
      courseRef: 'course:8',
      lessonRef: 'lesson:21',
      progress: { totalLessons: 12, completedLessons: 3, percent: 25 },
      lessonSourceVersion: 'a'.repeat(64),
      continuationVersion: 'b'.repeat(64),
    },
  })
  assert.deepEqual(entry, {
    schemaVersion: 1,
    courseBrowser: 'enabled',
    destination: { kind: 'course_browser' },
    continuation: {
      courseRef: 'course:8',
      lessonRef: 'lesson:21',
      progress: { totalLessons: 12, completedLessons: 3, percent: 25 },
      lessonSourceVersion: 'a'.repeat(64),
      continuationVersion: 'b'.repeat(64),
    },
  })
  assert.equal(Object.isFrozen(entry), true)
  assert.equal(Object.isFrozen(entry.continuation), true)
  assert.equal(Object.isFrozen(entry.continuation?.progress), true)
  assert.deepEqual(decodeLearningEntry({ schemaVersion: 1, courseBrowser: 'unavailable', destination: { kind: 'course_browser' }, continuation: null }).continuation, null)
  assert.throws(() => decodeLearningEntry({ schemaVersion: 1, courseBrowser: 'enabled', destination: { kind: 'course_browser' } }))
  assert.throws(() => decodeLearningEntry({ schemaVersion: 1, courseBrowser: 'enabled', destination: { kind: 'course_browser' }, continuation: { ...entry.continuation, continuationVersion: 'B'.repeat(64) } }))
  assert.throws(() => decodeLearningEntry({ schemaVersion: 1, courseBrowser: 'enabled', destination: { kind: 'course_browser' }, continuation: { ...entry.continuation, progress: { totalLessons: 12, completedLessons: 3, percent: 99 } } }))
  assert.throws(() => decodeLearningEntry({ schemaVersion: 1, courseBrowser: 'enabled', destination: { kind: 'course_browser' }, continuation: { ...entry.continuation, extra: true } }))
  assert.throws(() => decodeLearningEntry({ schemaVersion: 1, courseBrowser: 'enabled', destination: { kind: 'course_browser' }, continuation: null, extra: true }))
  const page = { schemaVersion: 1, asOf: '2026-08-29T00:00:00.000Z', browseVersion: 'c'.repeat(64), items: [{ courseRef: 'course:8', safeTitle: '初中数学基础', subjectRef: 'subject:2', safeSubjectName: '数学', gradeRef: 'grade:1', safeGradeName: '初一', totalLessons: 12, completedLessons: 3, progressPercent: 25, lastCompletedAt: '2026-08-28T00:00:00.000Z', nextLessonRef: 'lesson:21', nextLessonTitle: '有理数' }], nextCursor: 'opaque-cursor' }
  assert.deepEqual(decodeLearningCourseBrowsePage(page), page)
  assert.throws(() => decodeLearningCourseBrowsePage({ ...page, items: [{ ...page.items[0], projectRef: 'project:4' }] }))
  assert.throws(() => decodeLearningCourseBrowsePage({ ...page, items: [{ ...page.items[0], nextLessonTitle: null }] }))
})

test('canonical adapter payload is unwrapped before strict lesson DTO decoding', () => {
  const payload = { schemaVersion: 1, lesson: { lessonRef: 'lesson:21', courseRef: 'course:8', title: '有理数', content: '内容', durationMinutes: 15, lessonSourceVersion: 'a'.repeat(64), progressVersion: 'b'.repeat(64), courseName: '数学', chapterTitle: '第一章', completed: false, progress: { totalLessons: 2, completedLessons: 1, percent: 50 } } }
  assert.deepEqual(decodeLearningLesson(unwrapLearnerCourseJourneyEnvelope({ code: 200, message: '操作成功', data: payload, timestamp: '2026-08-29T00:00:00.000Z' })), payload.lesson)
  assert.throws(() => decodeLearningLesson({ ...payload, lesson: { ...payload.lesson, lessonSourceVersion: 'A'.repeat(64) } }))
  assert.throws(() => decodeLearningLesson({ ...payload, lesson: { ...payload.lesson, progressVersion: undefined } }))
  assert.throws(() => unwrapLearnerCourseJourneyEnvelope(payload))
})

test('only stale course browse continuation envelopes request a fresh first page', () => {
  assert.equal(shouldRefreshLearningCourseBrowseContinuation({ response: { data: { errorCode: 'learning_course_cursor_stale', code: 409 } } }), true)
  assert.equal(shouldRefreshLearningCourseBrowseContinuation({ response: { data: { code: 'invalid_state' } } }), true)
  assert.equal(shouldRefreshLearningCourseBrowseContinuation({ response: { data: { errorCode: 'dependency_unavailable', code: 503 } } }), false)
  assert.equal(shouldRefreshLearningCourseBrowseContinuation({ code: 'invalid_state' }), false)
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
