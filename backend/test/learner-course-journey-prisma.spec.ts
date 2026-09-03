import { test } from 'node:test'
import * as assert from 'node:assert/strict'
import { PrismaLearnerCourseJourneyReader } from '../src/learning-core/journey/adapters/prisma-learner-course-journey-reader'
import { LearnerCourseJourneyHandler } from '../src/learning-core/journey/implementation/learner-course-journey-handler'
import { LearningCoreError } from '../src/learning-core/public/v1'

test('the real Journey goal-source calculation changes lessonEligibilityRevision for one eligibility fact but not a display rename', async () => {
  let assignedAt = new Date('2026-08-20T00:00:00.000Z')
  let lessonTitle = '有理数'
  const prisma: any = {
    projectStudent: { findMany: async () => [{ projectId: 5, assignedAt }] },
    classStudent: { findMany: async () => [] },
    projectClass: { findMany: async () => [] },
    projectCourse: { findMany: async () => [{ projectId: 5, courseId: 3 }] },
    // A legacy project may lack the inherited project-level row. The course's
    // explicit default textbook remains the only valid read-only fallback.
    projectKnowledgeBase: { findMany: async () => [] },
    chapter: {
      findUnique: async () => ({
        id: 21, courseId: 3, title: lessonTitle, type: 'lesson', course: { id: 3, status: 1, defaultKnowledgeBaseId: 4 },
      }),
    },
  }
  const reader = new PrismaLearnerCourseJourneyReader(prisma)
  const original = await reader.readGoalSource({ actorRef: 'student:8', lessonRef: 'lesson:21' })
  assert.deepEqual(original.contentRefs, ['knowledge-base:4'])

  assignedAt = new Date('2026-08-21T00:00:00.000Z')
  const eligibilityChanged = await reader.readGoalSource({ actorRef: 'student:8', lessonRef: 'lesson:21' })
  assert.notEqual(eligibilityChanged.lessonEligibilityRevision, original.lessonEligibilityRevision)

  assignedAt = new Date('2026-08-20T00:00:00.000Z')
  lessonTitle = '有理数（展示改名）'
  const displayRenamed = await reader.readGoalSource({ actorRef: 'student:8', lessonRef: 'lesson:21' })
  assert.equal(displayRenamed.lessonEligibilityRevision, original.lessonEligibilityRevision)
})

test('the Prisma journey Adapter hides assignments, catalog joins and learner progress', async () => {
  const queries: Array<{ model: string; query: unknown }> = []
  const prisma: any = {
    projectStudent: {
      findMany: async (query: unknown) => {
        queries.push({ model: 'projectStudent', query })
        return [{ projectId: 5, assignedAt: new Date('2026-08-20T00:00:00.000Z') }]
      },
    },
    classStudent: { findMany: async () => [] },
    projectClass: { findMany: async () => [] },
    projectCourse: {
      findMany: async (query: unknown) => {
        queries.push({ model: 'projectCourse', query })
        return [{ projectId: 5, courseId: 3 }]
      },
    },
    course: {
      findMany: async (query: unknown) => {
        queries.push({ model: 'course', query })
        return [{
          id: 3,
          name: '七年级数学',
          status: 1,
          grade: { id: 2, name: '七年级' },
          subject: { id: 1, name: '数学' },
        }]
      },
    },
    studyRecord: {
      findMany: async (query: any) => {
        queries.push({ model: 'studyRecord', query })
        if (query.orderBy) {
          return [{ contentId: 21, recordDate: new Date('2026-08-24T08:30:00.000Z') }]
        }
        return [{ contentId: 21 }]
      },
    },
    chapter: {
      findMany: async (query: unknown) => {
        queries.push({ model: 'chapter', query })
        return [
          { id: 21, courseId: 3 },
          { id: 22, courseId: 3 },
        ]
      },
    },
  }
  const journey = new LearnerCourseJourneyHandler(new PrismaLearnerCourseJourneyReader(prisma))

  const result = await journey.read({ view: 'courses', actorRef: 'student:8' })

  assert.equal(result.view, 'courses')
  assert.match(result.courses[0].catalogVersion || '', /^[a-f0-9]{64}$/)
  assert.deepEqual(result.courses.map(({ catalogVersion: _catalogVersion, ...course }) => course), [{
      courseRef: 'course:3',
      projectRef: 'project:5',
      name: '七年级数学',
      subject: '数学',
      grade: '七年级',
      subjectRef: 'subject:1',
      gradeRef: 'grade:2',
      totalLessons: 2,
      completedLessons: 1,
      progress: 50,
      lastStudy: '2026-08-24',
      lastCompletedAt: '2026-08-24T08:30:00.000Z',
      receivedAt: '2026-08-20T00:00:00.000Z',
  }])
  assert.equal(queries.some(entry => entry.model === 'projectStudent'), true)
  assert.equal(queries.some(entry => entry.model === 'projectCourse'), true)
  assert.equal(queries.some(entry => entry.model === 'studyRecord'), true)
})

test('the Prisma journey Adapter includes courses assigned through an active class project', async () => {
  const prisma: any = {
    projectStudent: { findMany: async () => [] },
    classStudent: { findMany: async () => [{ classId: 12 }] },
    projectClass: {
      findMany: async () => [{
        projectId: 6,
        createdAt: new Date('2026-08-21T00:00:00.000Z'),
      }],
    },
    projectCourse: { findMany: async () => [{ projectId: 6, courseId: 4 }] },
    course: {
      findMany: async () => [{
        id: 4,
        name: '八年级物理',
        status: 1,
        grade: { id: 3, name: '八年级' },
        subject: { id: 2, name: '物理' },
      }],
    },
    studyRecord: { findMany: async () => [] },
    chapter: { findMany: async () => [{ id: 31, courseId: 4 }] },
  }
  const journey = new LearnerCourseJourneyHandler(new PrismaLearnerCourseJourneyReader(prisma))

  const result = await journey.read({ view: 'courses', actorRef: 'student:8' })

  assert.equal(result.view, 'courses')
  assert.match(result.courses[0].catalogVersion || '', /^[a-f0-9]{64}$/)
  assert.deepEqual(result.courses.map(({ catalogVersion: _catalogVersion, ...course }) => course), [{
      courseRef: 'course:4',
      projectRef: 'project:6',
      name: '八年级物理',
      subject: '物理',
      grade: '八年级',
      subjectRef: 'subject:2',
      gradeRef: 'grade:3',
      totalLessons: 1,
      completedLessons: 0,
      progress: 0,
      receivedAt: '2026-08-21T00:00:00.000Z',
  }])
})

test('the Prisma journey Adapter lists a published textbook course for every student without a project assignment', async () => {
  const prisma: any = {
    projectStudent: { findMany: async () => [] },
    classStudent: { findMany: async () => [] },
    projectClass: { findMany: async () => [] },
    projectCourse: { findMany: async () => [] },
    course: {
      findMany: async () => [{
        id: 8,
        name: '八年级上册数学（鲁教版）',
        status: 1,
        defaultKnowledgeBaseId: 80,
        grade: { id: 8, name: '八年级' },
        subject: { id: 2, name: '数学' },
      }],
    },
    studyRecord: { findMany: async () => [] },
    chapter: { findMany: async () => [{ id: 81, courseId: 8, type: 'lesson', title: '因式分解', content: '学习目标' }] },
  }
  const journey = new LearnerCourseJourneyHandler(new PrismaLearnerCourseJourneyReader(prisma))

  const result = await journey.read({ view: 'courses', actorRef: 'student:9001' })

  assert.equal(result.view, 'courses')
  assert.equal(result.courses.length, 1)
  assert.equal(result.courses[0].courseRef, 'course:8')
  assert.equal(result.courses[0].name, '八年级上册数学（鲁教版）')
})

test('a published textbook course is readable and supplies its RAG scope without a project assignment', async () => {
  const prisma: any = {
    projectStudent: { findMany: async () => [] },
    classStudent: { findMany: async () => [] },
    projectClass: { findMany: async () => [] },
    projectCourse: {
      findMany: async () => [],
      findFirst: async () => null,
    },
    projectKnowledgeBase: { findMany: async () => [] },
    course: {
      findMany: async () => [{ id: 8 }],
      findUnique: async () => ({
        id: 8,
        name: '八年级上册数学（鲁教版）',
        status: 1,
        grade: { name: '八年级' },
        subject: { name: '数学' },
        chapters: [{ id: 80, title: '第七章', type: 'unit', durationMinutes: 0, isFree: 1 }],
      }),
    },
    chapter: {
      findUnique: async () => ({
        id: 81,
        courseId: 8,
        parentId: 80,
        sortOrder: 1,
        title: '因式分解',
        type: 'lesson',
        content: '因式分解内容',
        lessonContent: null,
        durationMinutes: 15,
        updatedAt: new Date('2026-09-03T00:00:00.000Z'),
        parent: { title: '第七章' },
        course: {
          id: 8,
          name: '八年级上册数学（鲁教版）',
          subjectId: 2,
          gradeId: 8,
          status: 1,
          defaultKnowledgeBaseId: 800,
        },
      }),
      findMany: async () => [{
        id: 81,
        courseId: 8,
        parentId: 80,
        sortOrder: 1,
        title: '因式分解',
        type: 'lesson',
        durationMinutes: 15,
        isFree: 1,
        content: '因式分解内容',
      }],
    },
    studyRecord: {
      findMany: async () => [],
      findFirst: async () => null,
    },
  }
  const reader = new PrismaLearnerCourseJourneyReader(prisma)
  const journey = new LearnerCourseJourneyHandler(reader)

  const course = await journey.read({ view: 'course', actorRef: 'student:9001', courseRef: 'course:8' })
  const lesson = await journey.read({ view: 'lesson', actorRef: 'student:9001', lessonRef: 'lesson:81' })
  const source = await reader.readGoalSource({ actorRef: 'student:9001', lessonRef: 'lesson:81' })
  const bound = await reader.checkBoundSource({
    actorRef: 'student:9001',
    binding: { courseRef: 'course:8', lessonRef: 'lesson:81' },
  })

  assert.equal(course.view, 'course')
  assert.equal(course.course.courseRef, 'course:8')
  assert.equal(lesson.view, 'lesson')
  assert.equal(lesson.lesson.courseRef, 'course:8')
  assert.deepEqual(source.contentRefs, ['knowledge-base:800'])
  assert.equal(bound, 'authorized')
})

test('the Prisma journey Adapter exposes one authorized continuation with progress and opaque versions', async () => {
  let lessonContent = '数轴内容 v1'
  let completedLessonIds = [21]
  const prisma: any = {
    projectStudent: { findMany: async () => [{ projectId: 5, assignedAt: null }] },
    classStudent: { findMany: async () => [] },
    projectClass: { findMany: async () => [] },
    projectCourse: { findMany: async () => [{ projectId: 5, courseId: 3 }, { projectId: 5, courseId: 4 }] },
    course: {
      findMany: async () => [
        { id: 4, status: 1, sortOrder: 1 },
        { id: 3, status: 1, sortOrder: 2 },
      ],
    },
    chapter: {
      findMany: async () => [
        { id: 21, courseId: 3, parentId: 10, sortOrder: 1, type: 'lesson', title: '有理数', content: '有理数内容', lessonContent: null, durationMinutes: 15, updatedAt: new Date('2026-08-20T00:00:00.000Z') },
        { id: 22, courseId: 3, parentId: 10, sortOrder: 2, type: 'lesson', title: '数轴', content: lessonContent, lessonContent: null, durationMinutes: 15, updatedAt: new Date('2026-08-20T00:00:00.000Z') },
        { id: 41, courseId: 4, parentId: 40, sortOrder: 1, type: 'lesson', title: '机械运动', content: '机械运动内容', lessonContent: null, durationMinutes: 15, updatedAt: new Date('2026-08-20T00:00:00.000Z') },
      ],
    },
    studyRecord: {
      findMany: async () => completedLessonIds.map(contentId => ({
        contentId,
        recordDate: new Date('2026-08-24T08:30:00.000Z'),
      })),
    },
  }
  const journey = new LearnerCourseJourneyHandler(new PrismaLearnerCourseJourneyReader(prisma))

  const recent = await journey.read({ view: 'continuation', actorRef: 'student:8' })
  assert.equal(recent.view, 'continuation')
  assert.deepEqual(recent.continuation?.progress, {
    totalLessons: 2,
    completedLessons: 1,
    percent: 50,
  })
  assert.equal(recent.continuation?.courseRef, 'course:3')
  assert.equal(recent.continuation?.lessonRef, 'lesson:22')
  assert.match(recent.continuation?.lessonSourceVersion || '', /^[a-f0-9]{64}$/)
  assert.match(recent.continuation?.continuationVersion || '', /^[a-f0-9]{64}$/)
  assert.equal('courses' in (recent.continuation || {}), false)

  const originalLessonSourceVersion = recent.continuation?.lessonSourceVersion
  lessonContent = '数轴内容 v2'
  const contentChanged = await journey.read({ view: 'continuation', actorRef: 'student:8' })
  assert.notEqual(contentChanged.continuation?.lessonSourceVersion, originalLessonSourceVersion)
  assert.notEqual(contentChanged.continuation?.continuationVersion, recent.continuation?.continuationVersion)

  completedLessonIds = []
  const firstAuthorized = await journey.read({ view: 'continuation', actorRef: 'student:8' })
  assert.equal(firstAuthorized.view, 'continuation')
  assert.equal(firstAuthorized.continuation?.courseRef, 'course:4')
  assert.equal(firstAuthorized.continuation?.lessonRef, 'lesson:41')
})

test('the Prisma journey Adapter assembles authorized course and lesson detail', async () => {
  const prisma: any = {
    projectStudent: {
      findMany: async () => [{ projectId: 5, assignedAt: null }],
    },
    classStudent: { findMany: async () => [] },
    projectClass: { findMany: async () => [] },
    projectCourse: {
      findMany: async () => [{ projectId: 5, courseId: 3 }],
    },
    course: {
      findMany: async () => [],
      findUnique: async () => ({
        id: 3,
        name: '七年级数学',
        status: 1,
        grade: { name: '七年级' },
        subject: { name: '数学' },
        chapters: [{
          id: 20,
          title: '第一章',
          type: 'unit',
          durationMinutes: 0,
          isFree: 1,
        }],
      }),
    },
    chapter: {
      findUnique: async () => ({
        id: 21,
        courseId: 3,
        title: '有理数',
        content: 'legacy content',
        lessonContent: { introduction: '从数轴认识有理数' },
        durationMinutes: 0,
        parent: { title: '第一章' },
        course: { id: 3, name: '七年级数学', subjectId: 1, gradeId: 2 },
      }),
      findMany: async (query: any) => {
        if (query.where.parentId) {
          return [
            {
              id: 21,
              courseId: 3,
              parentId: 20,
              title: '有理数',
              type: 'lesson',
              durationMinutes: 15,
              isFree: 1,
              content: 'legacy content',
            },
            {
              id: 22,
              courseId: 3,
              parentId: 20,
              title: '数轴',
              type: 'lesson',
              durationMinutes: 15,
              isFree: 0,
              content: null,
            },
          ]
        }
        return [
          { id: 21, courseId: 3, title: '有理数' },
          { id: 22, courseId: 3, title: '数轴' },
        ]
      },
    },
    studyRecord: {
      findMany: async () => [{ contentId: 21 }],
      findFirst: async () => ({
        durationMinutes: 15,
        recordDate: new Date('2026-08-24T00:00:00.000Z'),
      }),
    },
  }
  const journey = new LearnerCourseJourneyHandler(new PrismaLearnerCourseJourneyReader(prisma))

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

  assert.deepEqual(course, {
    view: 'course',
    course: {
      courseRef: 'course:3',
      name: '七年级数学',
      subject: '数学',
      grade: '七年级',
      totalLessons: 2,
      completedLessons: 1,
      progress: 50,
      units: [{
        unitRef: 'chapter:20',
        title: '第一章',
        type: 'unit',
        durationMinutes: 30,
        isFree: true,
        lessons: [
          {
            lessonRef: 'lesson:21',
            title: '有理数',
            type: 'lesson',
            durationMinutes: 15,
            isFree: true,
            completed: true,
            hasContent: true,
          },
          {
            lessonRef: 'lesson:22',
            title: '数轴',
            type: 'lesson',
            durationMinutes: 15,
            isFree: false,
            completed: false,
            hasContent: false,
          },
        ],
      }],
    },
  })
  assert.match(lesson.lesson.lessonSourceVersion, /^[a-f0-9]{64}$/)
  assert.match(lesson.lesson.progressVersion, /^[a-f0-9]{64}$/)
  assert.deepEqual({
    ...lesson,
    lesson: {
      ...lesson.lesson,
      lessonSourceVersion: undefined,
      progressVersion: undefined,
    },
  }, {
    view: 'lesson',
    lesson: {
      lessonRef: 'lesson:21',
      courseRef: 'course:3',
      title: '有理数',
      content: '📌 从数轴认识有理数',
      durationMinutes: 15,
      lessonSourceVersion: undefined,
      progressVersion: undefined,
      courseName: '七年级数学',
      chapterTitle: '第一章',
      completed: true,
      completedAt: '2026-08-24T00:00:00.000Z',
      progress: { totalLessons: 2, completedLessons: 1, percent: 50 },
      nextLesson: { lessonRef: 'lesson:22', title: '数轴', index: 2 },
    },
  })
})

test('the Prisma journey Adapter does not reveal unassigned course or lesson detail', async () => {
  let courseReads = 0
  let lessonReads = 0
  const prisma: any = {
    projectStudent: { findMany: async () => [{ projectId: 5, assignedAt: null }] },
    classStudent: { findMany: async () => [] },
    projectClass: { findMany: async () => [] },
    projectCourse: { findMany: async () => [{ projectId: 5, courseId: 3 }] },
    course: {
      findMany: async () => [],
      findUnique: async () => {
        courseReads += 1
        return null
      },
    },
    chapter: {
      findUnique: async () => {
        lessonReads += 1
        return { id: 99, courseId: 99 }
      },
    },
  }
  const journey = new LearnerCourseJourneyHandler(new PrismaLearnerCourseJourneyReader(prisma))

  for (const request of [
    () => journey.read({ view: 'course', actorRef: 'student:8', courseRef: 'course:99' }),
    () => journey.read({ view: 'lesson', actorRef: 'student:8', lessonRef: 'lesson:99' }),
  ]) {
    await assert.rejects(
      request,
      (error: unknown) => error instanceof LearningCoreError && error.code === 'not_found',
    )
  }
  assert.equal(courseReads, 0)
  assert.equal(lessonReads, 1)
})
