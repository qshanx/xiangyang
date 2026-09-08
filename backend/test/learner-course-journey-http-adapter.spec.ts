import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { HttpException } from '@nestjs/common'
import { HEADERS_METADATA } from '@nestjs/common/constants'
import type { LearnerCourseJourney } from '../src/learning-core/journey/public/v1'
import { LearningCoreError } from '../src/learning-core/public/v1'
import { StudentCourseJourneyController } from '../src/student/student-course-journey.controller'

test('the student HTTP Adapter preserves course-list, course-detail and lesson-detail JSON', async () => {
  const requests: unknown[] = []
  const journey = {
    read: async (query: any) => {
      requests.push(query)
      if (query.view === 'courses') {
        return {
          view: 'courses',
          courses: [{
            courseRef: 'course:3',
            projectRef: 'project:5',
            name: '七年级数学',
            subject: '数学',
            grade: '七年级',
            totalLessons: 2,
            completedLessons: 1,
            progress: 50,
            lastStudy: '2026-08-24',
            receivedAt: '2026-08-20T00:00:00.000Z',
          }],
        }
      }
      if (query.view === 'course') {
        return {
          view: 'course',
          course: {
            courseRef: 'course:3',
            name: '七年级数学',
            subject: '数学',
            grade: '七年级',
            totalLessons: 1,
            completedLessons: 1,
            progress: 100,
            units: [{
              unitRef: 'chapter:20',
              title: '第一章',
              type: 'unit',
              durationMinutes: 15,
              isFree: true,
              lessons: [{
                lessonRef: 'lesson:21',
                title: '有理数',
                type: 'lesson',
                durationMinutes: 15,
                isFree: true,
                completed: true,
                hasContent: true,
              }],
            }],
          },
        }
      }
      return {
        view: 'lesson',
        lesson: {
          lessonRef: 'lesson:21',
          courseRef: 'course:3',
          title: '有理数',
          content: '# 有理数',
          durationMinutes: 15,
          courseName: '七年级数学',
          chapterTitle: '第一章',
          completed: true,
          completedAt: '2026-08-24T00:00:00.000Z',
          progress: { totalLessons: 2, completedLessons: 1, percent: 50 },
          nextLesson: { lessonRef: 'lesson:22', title: '数轴', index: 2 },
        },
      }
    },
  } as unknown as LearnerCourseJourney
  const controller = new StudentCourseJourneyController(journey)
  const request = { user: { id: 8, roles: ['student'] } }

  const courses = await controller.getCourses(request)
  const course = await controller.getCourseDetail(3, request)
  const lesson = await controller.getLessonDetail(21, request)

  assert.deepEqual(requests, [
    { view: 'courses', actorRef: 'student:8' },
    { view: 'course', actorRef: 'student:8', courseRef: 'course:3' },
    { view: 'lesson', actorRef: 'student:8', lessonRef: 'lesson:21' },
  ])
  assert.deepEqual(courses, [{
    id: 3,
    projectId: 5,
    name: '七年级数学',
    subject: '数学',
    grade: '七年级',
    totalLessons: 2,
    completedLessons: 1,
    progress: 50,
    lastStudy: '2026-08-24',
    receivedAt: '2026-08-20T00:00:00.000Z',
  }])
  assert.deepEqual(course, {
    id: 3,
    name: '七年级数学',
    subject: '数学',
    grade: '七年级',
    totalLessons: 1,
    completedLessons: 1,
    progress: 100,
    chapters: [{
      id: 20,
      title: '第一章',
      type: 'unit',
      duration: '15min',
      isFree: 1,
      children: [{
        id: 21,
        title: '有理数',
        type: 'lesson',
        duration: '15min',
        isFree: 1,
        completed: true,
        hasContent: true,
      }],
    }],
  })
  assert.deepEqual(lesson, {
    id: 21,
    lessonRef: 'lesson:21',
    title: '有理数',
    content: '# 有理数',
    durationMinutes: 15,
    courseId: 3,
    courseName: '七年级数学',
    chapterTitle: '第一章',
    completed: true,
    completedAt: '2026-08-24T00:00:00.000Z',
    progress: { totalLessons: 2, completedLessons: 1, percent: 50 },
    prevLesson: null,
    nextLesson: { id: 22, title: '数轴', index: 2 },
  })
})

test('the student course-journey HTTP Adapter rejects non-students before reading', async () => {
  let reads = 0
  const controller = new StudentCourseJourneyController({
    read: async () => {
      reads += 1
      return { view: 'courses', courses: [] }
    },
  } as unknown as LearnerCourseJourney)

  await assert.rejects(
    () => controller.getCourses({ user: { id: 8, roles: ['parent'] } }),
    (error: unknown) => {
      if (!(error instanceof HttpException)) return false
      assert.equal(error.getStatus(), 403)
      return true
    },
  )
  assert.equal(reads, 0)
})

test('canonical course routes keep stable refs and require the server active student role', async () => {
  const requests: any[] = []
  let continuation: any = {
    courseRef: 'course:3',
    lessonRef: 'lesson:21',
    progress: { totalLessons: 2, completedLessons: 1, percent: 50 },
    lessonSourceVersion: 'a'.repeat(64),
    continuationVersion: 'b'.repeat(64),
  }
  const controller = new StudentCourseJourneyController({
    read: async (query: any) => {
      requests.push(query)
      if (query.view === 'courses') {
        const courses = [{ courseRef: 'course:3', projectRef: 'project:5', name: '数学', subject: '数学', grade: '初一', subjectRef: 'subject:1', gradeRef: 'grade:2', totalLessons: 2, completedLessons: 0, progress: 0 }]
        return query.limit === undefined
          ? { view: 'courses', courses }
          : {
              view: 'courses',
              courses,
              page: {
                schemaVersion: 1,
                asOf: '2026-08-30T00:00:00.000Z',
                browseVersion: 'c'.repeat(64),
                items: [{ courseRef: 'course:3', safeTitle: '数学', subjectRef: 'subject:1', safeSubjectName: '数学', gradeRef: 'grade:2', safeGradeName: '初一', completedLessons: 0, totalLessons: 2, progressPercent: 0, lastCompletedAt: null, nextLessonRef: null, nextLessonTitle: null }],
                nextCursor: null,
              },
            }
      }
      if (query.view === 'course') return { view: 'course', course: { courseRef: 'course:3', name: '数学', subject: '数学', grade: '初一', totalLessons: 1, completedLessons: 0, progress: 0, units: [], projectRef: 'must-not-leak' } as any }
      if (query.view === 'continuation') return { view: 'continuation', continuation }
      return { view: 'lesson', lesson: { lessonRef: 'lesson:21', courseRef: 'course:3', title: '有理数', content: '内容', durationMinutes: 15, lessonSourceVersion: 's'.repeat(64), progressVersion: 'p'.repeat(64), courseName: '数学', chapterTitle: '第一章', completed: false, progress: { totalLessons: 1, completedLessons: 0, percent: 0 } } }
    },
  } as unknown as LearnerCourseJourney)
  const request = { user: { id: 8, activeRole: 'student' } }
  assert.deepEqual(await controller.getLearningEntry(request), {
    schemaVersion: 1,
    courseBrowser: 'enabled',
    destination: { kind: 'course_browser' },
    continuation,
  })
  continuation = null
  assert.deepEqual(await controller.getLearningEntry(request), {
    schemaVersion: 1,
    courseBrowser: 'enabled',
    destination: { kind: 'course_browser' },
    continuation: null,
  })
  assert.deepEqual(await controller.getLearningCourses(request), {
    schemaVersion: 1,
    asOf: '2026-08-30T00:00:00.000Z',
    browseVersion: 'c'.repeat(64),
    items: [{ courseRef: 'course:3', safeTitle: '数学', subjectRef: 'subject:1', safeSubjectName: '数学', gradeRef: 'grade:2', safeGradeName: '初一', completedLessons: 0, totalLessons: 2, progressPercent: 0, lastCompletedAt: null, nextLessonRef: null, nextLessonTitle: null }],
    nextCursor: null,
  })
  assert.deepEqual(await controller.getCanonicalCourseDetail('course:3', request), { schemaVersion: 1, course: { courseRef: 'course:3', name: '数学', subject: '数学', grade: '初一', totalLessons: 1, completedLessons: 0, progress: 0, units: [] } })
  assert.deepEqual(await controller.getCanonicalLessonDetail('lesson:21', request), { schemaVersion: 1, lesson: { lessonRef: 'lesson:21', courseRef: 'course:3', title: '有理数', content: '内容', durationMinutes: 15, lessonSourceVersion: 's'.repeat(64), progressVersion: 'p'.repeat(64), courseName: '数学', chapterTitle: '第一章', completed: false, progress: { totalLessons: 1, completedLessons: 0, percent: 0 } } })
  await assert.rejects(() => controller.getCanonicalLessonDetail('21', request), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
  await assert.rejects(() => controller.getCanonicalCourseDetail('course:03', request), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
  await assert.rejects(() => controller.getCanonicalLessonDetail('lesson:9007199254740992', request), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
  await assert.rejects(() => controller.getLearningEntry(request, { view: 'courses' }), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
  await assert.rejects(() => controller.getLearningCourses(request, { unexpected: 'untrusted' }), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
  await assert.rejects(() => controller.getCanonicalCourseDetail('course:3', { ...request, headers: { 'content-length': '1' } }), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
  await assert.rejects(() => controller.getCanonicalLessonDetail('lesson:21', { ...request, headers: { 'transfer-encoding': 'chunked' } }), (error: unknown) => error instanceof HttpException && error.getStatus() === 400)
  await assert.rejects(() => controller.getLearningCourses({ user: { id: 8, activeRole: 'parent', roles: ['student'] } }), (error: unknown) => error instanceof HttpException && error.getStatus() === 403)
  assert.deepEqual(requests.slice(0, 4), [
    { view: 'courses', actorRef: 'student:8' },
    { view: 'continuation', actorRef: 'student:8' },
    { view: 'courses', actorRef: 'student:8' },
    { view: 'continuation', actorRef: 'student:8' },
  ])
  assert.deepEqual(requests[4], { view: 'courses', actorRef: 'student:8', limit: 20 })
  assert.equal(requests.length, 7)
  for (const method of ['getLearningEntry', 'getLearningCourses', 'getCanonicalCourseDetail', 'getCanonicalLessonDetail'] as const) {
    assert.deepEqual(Reflect.getMetadata(HEADERS_METADATA, controller[method]), [{ name: 'Cache-Control', value: 'private, no-store' }])
  }
})

test('the student course entry still exposes its course browser when only continuation is unavailable', async () => {
  const controller = new StudentCourseJourneyController({
    read: async (query: any) => {
      if (query.view === 'courses') {
        return {
          view: 'courses',
          courses: [{
            courseRef: 'course:59',
            name: '三年级上册数学·人教版',
            subject: '数学',
            grade: '三年级',
            subjectRef: 'subject:2',
            gradeRef: 'grade:3',
            totalLessons: 9,
            completedLessons: 0,
            progress: 0,
          }],
        }
      }
      throw new LearningCoreError('dependency_unavailable', '继续学习暂时不可用')
    },
  } as unknown as LearnerCourseJourney)

  assert.deepEqual(await controller.getLearningEntry({ user: { id: 8, activeRole: 'student' } }), {
    schemaVersion: 1,
    courseBrowser: 'enabled',
    destination: { kind: 'course_browser' },
    continuation: null,
  })
})

test('the canonical course browser only accepts strict filters and preserves cursor error codes', async () => {
  const requests: unknown[] = []
  const controller = new StudentCourseJourneyController({
    read: async (query: any) => {
      requests.push(query)
      if (query.cursor === 'stale') {
        throw new LearningCoreError('invalid_state', '课程浏览版本已变化，请刷新列表', {
          errorCode: 'learning_course_cursor_stale',
        })
      }
      return {
        view: 'courses',
        courses: [],
        page: {
          schemaVersion: 1,
          asOf: '2026-08-30T00:00:00.000Z',
          browseVersion: 'a'.repeat(64),
          items: [],
          nextCursor: null,
        },
      }
    },
  } as unknown as LearnerCourseJourney)
  const request = { user: { id: 8, activeRole: 'student' } }

  await controller.getLearningCourses(request, {
    limit: '1', status: 'in_progress', subjectRef: 'subject:1', keyword: ' 数学 ',
  })
  assert.deepEqual(requests[0], {
    view: 'courses', actorRef: 'student:8', limit: 1, status: 'in_progress', subjectRef: 'subject:1', keyword: '数学',
  })
  await assert.rejects(
    () => controller.getLearningCourses(request, { cursor: 'stale' }),
    (error: unknown) => error instanceof HttpException
      && error.getStatus() === 409
      && (error.getResponse() as any).errorCode === 'learning_course_cursor_stale',
  )
  await assert.rejects(
    () => controller.getLearningCourses(request, { limit: 1 }),
    (error: unknown) => error instanceof HttpException
      && error.getStatus() === 400
      && (error.getResponse() as any).errorCode === 'learning_course_filter_invalid',
  )
})
