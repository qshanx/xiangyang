import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { InMemoryLearnerCourseJourneyReader } from '../src/learning-core/journey/adapters/in-memory-learner-course-journey-reader'
import { LearnerCourseJourneyHandler } from '../src/learning-core/journey/implementation/learner-course-journey-handler'
import { LearnerCourseBrowseCursor } from '../src/learning-core/journey/implementation/learner-course-browse-cursor'
import { LearningCoreError } from '../src/learning-core/public/v1'

test('a future Module reads one learner course journey through stable references', async () => {
  const journey = new LearnerCourseJourneyHandler(new InMemoryLearnerCourseJourneyReader({
    'student:8': {
      courses: [{
        courseRef: 'course:3',
        projectRef: 'project:5',
        name: '七年级数学',
        subject: '数学',
        grade: '七年级',
        totalLessons: 4,
        completedLessons: 1,
        progress: 25,
        lastStudy: '2026-08-24',
        receivedAt: '2026-08-20T00:00:00.000Z',
      }],
    },
  }))

  const result = await journey.read({ view: 'courses', actorRef: 'student:8' })

  assert.deepEqual(result, {
    view: 'courses',
    courses: [{
      courseRef: 'course:3',
      projectRef: 'project:5',
      name: '七年级数学',
      subject: '数学',
      grade: '七年级',
      totalLessons: 4,
      completedLessons: 1,
      progress: 25,
      lastStudy: '2026-08-24',
      receivedAt: '2026-08-20T00:00:00.000Z',
    }],
  })
  assert.equal('courseId' in result.courses[0], false)
  assert.equal('projectId' in result.courses[0], false)
  assert.equal('userId' in result.courses[0], false)
})

test('the learner course journey rejects non-student and malformed actors before reading', async () => {
  let reads = 0
  const journey = new LearnerCourseJourneyHandler({
    read: async () => {
      reads += 1
      return { view: 'courses', courses: [] }
    },
  })

  for (const actorRef of [
    'parent:8',
    'student:0',
    'student:not-a-number',
    'student:9007199254740992',
  ]) {
    await assert.rejects(
      () => journey.read({ view: 'courses', actorRef }),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'forbidden',
    )
  }
  assert.equal(reads, 0)
})

test('the course browse cursor fails closed without a configured 32-byte secret and round-trips with one', () => {
  const payload = {
    schemaVersion: 1 as const,
    actorRef: 'student:8',
    limit: 20,
    status: null,
    subjectRef: null,
    keyword: null,
    asOf: '2026-08-30T00:00:00.000Z',
    browseVersion: 'a'.repeat(64),
    position: 20,
  }
  const binding = {
    actorRef: payload.actorRef,
    limit: payload.limit,
    status: payload.status,
    subjectRef: payload.subjectRef,
    keyword: payload.keyword,
  }
  for (const cursor of [
    new LearnerCourseBrowseCursor(undefined),
    new LearnerCourseBrowseCursor('too-short'),
  ]) {
    assert.throws(
      () => cursor.seal(payload),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
    )
    assert.throws(
      () => cursor.open('not-a-cursor', binding),
      (error: unknown) => error instanceof LearningCoreError && error.code === 'dependency_unavailable',
    )
  }
  const stable = new LearnerCourseBrowseCursor('x'.repeat(32))
  assert.deepEqual(stable.open(stable.seal(payload), binding), payload)
})

test('the course browser binds a stable bounded cursor to one learner and detected source version', async () => {
  let courses = [
    {
      courseRef: 'course:2', projectRef: 'project:5', name: '数学基础', subject: '数学', grade: '七年级', subjectRef: 'subject:1', gradeRef: 'grade:2',
      totalLessons: 2, completedLessons: 0, progress: 0, nextLessonRef: 'lesson:21', nextLessonTitle: '整数',
    },
    {
      courseRef: 'course:3', projectRef: 'project:5', name: '数学进阶', subject: '数学', grade: '七年级', subjectRef: 'subject:1', gradeRef: 'grade:2',
      totalLessons: 2, completedLessons: 1, progress: 50, lastCompletedAt: '2026-08-29T08:00:00.000Z', nextLessonRef: 'lesson:31', nextLessonTitle: '方程',
    },
    {
      courseRef: 'course:3', projectRef: 'project:6', name: '数学进阶', subject: '数学', grade: '七年级', subjectRef: 'subject:1', gradeRef: 'grade:2',
      totalLessons: 2, completedLessons: 1, progress: 50, lastCompletedAt: '2026-08-29T08:00:00.000Z', nextLessonRef: 'lesson:31', nextLessonTitle: '方程',
    },
  ]
  const journey = new LearnerCourseJourneyHandler({
    read: async () => ({ view: 'courses', courses }),
  }, new LearnerCourseBrowseCursor('x'.repeat(32)), () => new Date('2026-08-30T00:00:00.000Z'))

  const first = await journey.read({
    view: 'courses', actorRef: 'student:8', limit: 1, subjectRef: 'subject:1', keyword: ' 数学 ',
  })
  assert.equal(first.page?.items.length, 1)
  assert.equal(first.page?.items[0].courseRef, 'course:3')
  assert.equal(first.page?.nextCursor === null, false)
  assert.equal(first.page?.asOf, '2026-08-30T00:00:00.000Z')
  const cursor = first.page?.nextCursor
  if (typeof cursor !== 'string') throw new Error('expected next cursor')

  const second = await journey.read({
    view: 'courses', actorRef: 'student:8', limit: 1, subjectRef: 'subject:1', keyword: '数学', cursor,
  })
  assert.equal(second.page?.items[0].courseRef, 'course:2')
  assert.equal(second.page?.nextCursor, null)

  await assert.rejects(
    () => journey.read({
      view: 'courses', actorRef: 'student:8', limit: 1, subjectRef: 'subject:1', cursor: `${cursor}x`,
    }),
    (error: unknown) => error instanceof LearningCoreError
      && error.code === 'invalid_command'
      && error.details?.errorCode === 'learning_course_cursor_invalid',
  )

  courses = courses.map(course => course.courseRef === 'course:2'
    ? { ...course, completedLessons: 1, progress: 50, lastCompletedAt: '2026-08-30T09:00:00.000Z' }
    : course)
  await assert.rejects(
    () => journey.read({
      view: 'courses', actorRef: 'student:8', limit: 1, subjectRef: 'subject:1', keyword: '数学', cursor,
    }),
    (error: unknown) => error instanceof LearningCoreError
      && error.code === 'invalid_state'
      && error.details?.errorCode === 'learning_course_cursor_stale',
  )
})

test('the learner course journey closes dependency failures behind one stable error', async () => {
  const journey = new LearnerCourseJourneyHandler({
    read: async () => {
      throw new Error('database password leaked')
    },
  })

  await assert.rejects(
    () => journey.read({ view: 'courses', actorRef: 'student:8' }),
    (error: unknown) => {
      assert.equal(error instanceof LearningCoreError, true)
      assert.equal((error as LearningCoreError).code, 'dependency_unavailable')
      assert.equal((error as Error).message.includes('password'), false)
      return true
    },
  )
})

test('a future Module reads course and lesson detail through the same journey Interface', async () => {
  const journey = new LearnerCourseJourneyHandler(new InMemoryLearnerCourseJourneyReader({
    'student:8': {
      courses: [],
      coursesByRef: {
        'course:3': {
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
      },
      lessonsByRef: {
        'lesson:21': {
          lessonRef: 'lesson:21',
          courseRef: 'course:3',
          title: '有理数',
          content: '# 有理数',
          durationMinutes: 15,
          lessonSourceVersion: 'a'.repeat(64),
          progressVersion: 'b'.repeat(64),
          courseName: '七年级数学',
          chapterTitle: '第一章',
          completed: true,
          completedAt: '2026-08-24T00:00:00.000Z',
          progress: { totalLessons: 1, completedLessons: 1, percent: 100 },
          previousLesson: undefined,
          nextLesson: undefined,
        },
      },
    },
  }))

  const course = await journey.read({
    view: 'course',
    actorRef: 'student:8',
    courseRef: 'course:3',
  })
  const lesson = await journey.read({
    view: 'lesson',
    actorRef: 'student:8',
    lessonRef: 'lesson:21',
  })

  assert.equal(course.view, 'course')
  assert.equal(course.course.courseRef, 'course:3')
  assert.equal(course.course.units[0].lessons[0].lessonRef, 'lesson:21')
  assert.equal(lesson.view, 'lesson')
  assert.equal(lesson.lesson.lessonRef, 'lesson:21')
  assert.equal(lesson.lesson.courseRef, 'course:3')
})

test('the learner course journey rejects malformed target references before reading', async () => {
  let reads = 0
  const journey = new LearnerCourseJourneyHandler({
    read: async () => {
      reads += 1
      return { view: 'courses', courses: [] }
    },
  })

  await assert.rejects(
    () => journey.read({
      view: 'course',
      actorRef: 'student:8',
      courseRef: 'course:not-a-number',
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
  await assert.rejects(
    () => journey.read({
      view: 'lesson',
      actorRef: 'student:8',
      lessonRef: 'lesson:9007199254740992',
    }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'invalid_command',
  )
  assert.equal(reads, 0)
})

test('the learner course journey hides missing or inaccessible detail behind not found', async () => {
  const journey = new LearnerCourseJourneyHandler(new InMemoryLearnerCourseJourneyReader({
    'student:8': { courses: [] },
  }))

  await assert.rejects(
    () => journey.read({ view: 'course', actorRef: 'student:8', courseRef: 'course:3' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found',
  )
  await assert.rejects(
    () => journey.read({ view: 'lesson', actorRef: 'student:8', lessonRef: 'lesson:21' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found',
  )
})

test('the private learning-goal source fails closed for an unavailable, revoked, or broken bound lesson', async () => {
  const journey = new LearnerCourseJourneyHandler(new InMemoryLearnerCourseJourneyReader({
    'student:8': {
      courses: [],
      goalSourcesByRef: {
        'lesson:21': {
          lessonRef: 'lesson:21',
          courseRef: 'course:3',
          lessonTitle: '有理数',
          contentRefs: ['knowledge-base:4'],
          lessonEligibilityRevision: 'revision-21',
        },
      },
      boundSourceStatesByRef: { 'lesson:21': 'revoked' },
    },
  }))

  await assert.rejects(
    () => journey.readGoalSource({ actorRef: 'student:8', lessonRef: 'lesson:404' }),
    (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found',
  )
  assert.equal(await journey.checkBoundSource({
    actorRef: 'student:8', binding: { lessonRef: 'lesson:21', courseRef: 'course:3' },
  }), 'revoked')

  const broken = new LearnerCourseJourneyHandler({
    read: async () => ({ view: 'courses', courses: [] }),
    checkBoundSource: async () => { throw new Error('database secret') },
  })
  await assert.rejects(
    () => broken.checkBoundSource({
      actorRef: 'student:8', binding: { lessonRef: 'lesson:21', courseRef: 'course:3' },
    }),
    (error: unknown) => error instanceof LearningCoreError
      && error.code === 'dependency_unavailable'
      && !error.message.includes('secret'),
  )
})

test('the private learning-goal range enumerates only Journey-authorized lessons in directory order', async () => {
  const journey = new LearnerCourseJourneyHandler({
    read: async (query: any) => query.view === 'courses'
      ? { view: 'courses', courses: [{ courseRef: 'course:3' }, { courseRef: 'course:4' }] }
      : { view: 'course', course: { units: [{ lessons: [{ lessonRef: query.courseRef === 'course:3' ? 'lesson:21' : 'lesson:22' }] }] } },
    readGoalSource: async ({ lessonRef }: any) => ({ lessonRef, courseRef: lessonRef === 'lesson:21' ? 'course:3' : 'course:4', lessonTitle: lessonRef, contentRefs: ['knowledge-base:4'], lessonEligibilityRevision: `revision-${lessonRef}` }),
  } as any)

  const sources = await journey.listGoalSources({ actorRef: 'student:8' })

  assert.deepEqual(sources.map(item => [item.lessonRef, item.courseRef, item.courseIndex, item.lessonIndex]), [
    ['lesson:21', 'course:3', 0, 0], ['lesson:22', 'course:4', 1, 0],
  ])
})

test('the learner course journey rejects malformed dependency output', async () => {
  const baseCourse = {
    courseRef: 'course:3',
    projectRef: 'project:5',
    name: '七年级数学',
    subject: '数学',
    grade: '七年级',
    totalLessons: 4,
    completedLessons: 1,
    progress: 25,
  }
  const malformedResults = [
    { view: 'courses', courses: [{ ...baseCourse, courseRef: 'course:not-a-number' }] },
    { view: 'courses', courses: [{ ...baseCourse, progress: 99 }] },
    { view: 'courses', courses: [{ ...baseCourse, receivedAt: '25/08/2026' }] },
    { view: 'courses', courses: [{ ...baseCourse, lastStudy: '2026-02-30' }] },
  ]

  for (const malformed of malformedResults) {
    const journey = new LearnerCourseJourneyHandler({
      read: async () => malformed as any,
    })
    await assert.rejects(
      () => journey.read({ view: 'courses', actorRef: 'student:8' }),
      (error: unknown) => (
        error instanceof LearningCoreError && error.code === 'dependency_unavailable'
      ),
    )
  }
})
