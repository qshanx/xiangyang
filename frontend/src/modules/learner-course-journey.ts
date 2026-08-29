export type LearningEntry = Readonly<{
  schemaVersion: 1
  courseBrowser: 'enabled' | 'unavailable'
  destination: Readonly<{ kind: 'course_browser' }>
  continuation: LearningContinuation | null
}>

export type LearningContinuation = Readonly<{
  courseRef: string
  lessonRef: string
  progress: Readonly<{
    totalLessons: number
    completedLessons: number
    percent: number
  }>
  lessonSourceVersion: string
  continuationVersion: string
}>

export type LearningCourse = Readonly<{
  courseRef: string
  name: string
  subject: string
  grade: string
  totalLessons: number
  completedLessons: number
  progress: number
  lastStudy?: string
}>

export type LearningCourseBrowseStatus = 'not_started' | 'in_progress' | 'completed'

export type LearningCourseBrowseItem = Readonly<{
  courseRef: string
  safeTitle: string
  subjectRef: string
  safeSubjectName: string
  gradeRef: string | null
  safeGradeName: string | null
  completedLessons: number
  totalLessons: number
  progressPercent: number
  lastCompletedAt: string | null
  nextLessonRef: string | null
  nextLessonTitle: string | null
}>

export type LearningCourseBrowsePage = Readonly<{
  schemaVersion: 1
  asOf: string
  browseVersion: string
  items: readonly LearningCourseBrowseItem[]
  nextCursor: string | null
}>

export type LearningCourseDetail = Readonly<{
  courseRef: string
  name: string
  subject: string
  grade: string
  totalLessons: number
  completedLessons: number
  progress: number
  units: ReadonlyArray<Readonly<{
    unitRef: string
    title: string
    lessons: ReadonlyArray<Readonly<{ lessonRef: string, title: string, durationMinutes: number, completed: boolean, hasContent: boolean }>>
  }>>
}>

export type LearningLesson = Readonly<{
  lessonRef: string
  courseRef: string
  title: string
  content: string
  durationMinutes: number
  lessonSourceVersion: string
  progressVersion: string
  courseName: string
  chapterTitle: string
  completed: boolean
  progress: Readonly<{ totalLessons: number, completedLessons: number, percent: number }>
  nextLesson?: Readonly<{ lessonRef: string, title: string }>
}>

/** The API adapter removes this envelope before strict page DTO decoding. */
export function unwrapLearnerCourseJourneyEnvelope(value: unknown): unknown {
  if (!record(value) || !exact(value, ['code', 'message', 'data', 'timestamp'])
    || !Number.isInteger(value.code) || value.code < 200 || value.code > 299
    || typeof value.message !== 'string' || typeof value.timestamp !== 'string') {
    throw new Error('learning_course_journey_envelope_invalid')
  }
  return value.data
}

export function createLessonCompletionIntent(newKey: () => string = () => `lesson-complete:${crypto.randomUUID()}`) {
  let lessonRef: string | undefined
  let idempotencyKey: string | undefined
  return {
    keyFor(currentLessonRef: string) {
      const canonicalLessonRef = requireLearningRef(currentLessonRef, 'lesson')
      if (lessonRef !== canonicalLessonRef || !idempotencyKey) {
        lessonRef = canonicalLessonRef
        idempotencyKey = newKey()
      }
      return idempotencyKey
    },
    acknowledgeSuccess() { lessonRef = undefined; idempotencyKey = undefined },
    reset() { lessonRef = undefined; idempotencyKey = undefined },
  }
}

export function requireLearningRef(value: unknown, prefix: 'course' | 'lesson' | 'subject'): string {
  if (!canonicalRef(value, prefix)) throw new Error('learning_course_journey_invalid_ref')
  return value
}

export function decodeLearningEntry(value: unknown): LearningEntry {
  if (!record(value) || !exact(value, ['schemaVersion', 'courseBrowser', 'destination', 'continuation']) || value.schemaVersion !== 1
    || (value.courseBrowser !== 'enabled' && value.courseBrowser !== 'unavailable') || !record(value.destination)
    || !exact(value.destination, ['kind']) || value.destination.kind !== 'course_browser') throw new Error('learning_entry_invalid')
  const continuation = value.continuation === null ? null : decodeLearningContinuation(value.continuation)
  return Object.freeze({
    schemaVersion: 1 as const,
    courseBrowser: value.courseBrowser,
    destination: Object.freeze({ kind: 'course_browser' as const }),
    continuation,
  })
}

export function decodeLearningCourseBrowsePage(value: unknown): LearningCourseBrowsePage {
  if (!record(value) || !exact(value, ['schemaVersion', 'asOf', 'browseVersion', 'items', 'nextCursor']) || value.schemaVersion !== 1
    || !iso(value.asOf) || !version(value.browseVersion) || !Array.isArray(value.items)
    || (value.nextCursor !== null && !opaqueCursor(value.nextCursor))) {
    throw new Error('learning_course_browse_page_invalid')
  }
  return Object.freeze({
    schemaVersion: 1 as const,
    asOf: value.asOf,
    browseVersion: value.browseVersion,
    items: Object.freeze(value.items.map(decodeCourseBrowseItem)),
    nextCursor: value.nextCursor,
  })
}

/** Only a failed continuation may use this to replace its stale page with a new first page. */
export function shouldRefreshLearningCourseBrowseContinuation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const data = (error as { response?: { data?: unknown } }).response?.data
  if (!record(data)) return false
  return data.errorCode === 'learning_course_cursor_stale' || data.code === 'invalid_state'
}

export function decodeLearningCourse(value: unknown): LearningCourseDetail {
  if (!record(value) || !exact(value, ['schemaVersion', 'course']) || value.schemaVersion !== 1 || !record(value.course)) throw new Error('learning_course_invalid')
  const course = value.course
  if (!exact(course, ['courseRef', 'name', 'subject', 'grade', 'totalLessons', 'completedLessons', 'progress', 'units']) || !courseRef(course.courseRef) || !text(course.name) || !text(course.subject) || !text(course.grade) || !courseProgress(course) || !Array.isArray(course.units)) throw new Error('learning_course_invalid')
  return { courseRef: course.courseRef, name: course.name, subject: course.subject, grade: course.grade, totalLessons: course.totalLessons, completedLessons: course.completedLessons, progress: course.progress, units: course.units.map(decodeUnit) }
}

export function decodeLearningLesson(value: unknown): LearningLesson {
  if (!record(value) || !exact(value, ['schemaVersion', 'lesson']) || value.schemaVersion !== 1 || !record(value.lesson)) throw new Error('learning_lesson_invalid')
  const lesson = value.lesson
  const allowed = ['lessonRef', 'courseRef', 'title', 'content', 'durationMinutes', 'lessonSourceVersion', 'progressVersion', 'courseName', 'chapterTitle', 'completed', 'completedAt', 'progress', 'previousLesson', 'nextLesson']
  if (Object.keys(lesson).some(key => !allowed.includes(key)) || !lessonRef(lesson.lessonRef) || !courseRef(lesson.courseRef) || !text(lesson.title) || typeof lesson.content !== 'string' || !positive(lesson.durationMinutes) || !version(lesson.lessonSourceVersion) || !version(lesson.progressVersion) || !text(lesson.courseName) || typeof lesson.chapterTitle !== 'string' || typeof lesson.completed !== 'boolean' || !record(lesson.progress) || !lessonProgress(lesson.progress)) throw new Error('learning_lesson_invalid')
  const next = lesson.nextLesson === undefined ? undefined : decodeNavigation(lesson.nextLesson)
  return { lessonRef: lesson.lessonRef, courseRef: lesson.courseRef, title: lesson.title, content: lesson.content, durationMinutes: lesson.durationMinutes, lessonSourceVersion: lesson.lessonSourceVersion, progressVersion: lesson.progressVersion, courseName: lesson.courseName, chapterTitle: lesson.chapterTitle, completed: lesson.completed, progress: { totalLessons: lesson.progress.totalLessons, completedLessons: lesson.progress.completedLessons, percent: lesson.progress.percent }, ...(next ? { nextLesson: next } : {}) }
}

function decodeCourseBrowseItem(value: unknown): LearningCourseBrowseItem {
  if (!record(value) || !exact(value, ['courseRef', 'safeTitle', 'subjectRef', 'safeSubjectName', 'gradeRef', 'safeGradeName', 'completedLessons', 'totalLessons', 'progressPercent', 'lastCompletedAt', 'nextLessonRef', 'nextLessonTitle'])
    || !courseRef(value.courseRef) || !text(value.safeTitle) || !canonicalRef(value.subjectRef, 'subject') || !text(value.safeSubjectName)
    || (value.gradeRef !== null && !canonicalRef(value.gradeRef, 'grade')) || (value.safeGradeName !== null && !text(value.safeGradeName))
    || !nonnegative(value.completedLessons) || !nonnegative(value.totalLessons) || value.completedLessons > value.totalLessons
    || !Number.isSafeInteger(value.progressPercent) || value.progressPercent < 0 || value.progressPercent > 100
    || value.progressPercent !== (value.totalLessons === 0 ? 0 : Math.round(value.completedLessons / value.totalLessons * 100))
    || (value.lastCompletedAt !== null && !iso(value.lastCompletedAt))
    || (value.nextLessonRef !== null && !lessonRef(value.nextLessonRef)) || (value.nextLessonTitle !== null && !text(value.nextLessonTitle))
    || (value.nextLessonRef === null) !== (value.nextLessonTitle === null)) {
    throw new Error('learning_course_browse_item_invalid')
  }
  return Object.freeze({
    courseRef: value.courseRef,
    safeTitle: value.safeTitle,
    subjectRef: value.subjectRef,
    safeSubjectName: value.safeSubjectName,
    gradeRef: value.gradeRef,
    safeGradeName: value.safeGradeName,
    completedLessons: value.completedLessons,
    totalLessons: value.totalLessons,
    progressPercent: value.progressPercent,
    lastCompletedAt: value.lastCompletedAt,
    nextLessonRef: value.nextLessonRef,
    nextLessonTitle: value.nextLessonTitle,
  })
}

function decodeUnit(value: unknown) {
  if (!record(value) || !exact(value, ['unitRef', 'title', 'type', 'durationMinutes', 'isFree', 'lessons']) || !canonicalRef(value.unitRef, 'chapter') || !text(value.title) || !Array.isArray(value.lessons)) throw new Error('learning_course_unit_invalid')
  return { unitRef: value.unitRef as string, title: value.title as string, lessons: value.lessons.map(decodeCourseLesson) }
}
function decodeCourseLesson(value: unknown) {
  if (!record(value) || !exact(value, ['lessonRef', 'title', 'type', 'durationMinutes', 'isFree', 'completed', 'hasContent']) || !lessonRef(value.lessonRef) || !text(value.title) || !positive(value.durationMinutes) || typeof value.completed !== 'boolean' || typeof value.hasContent !== 'boolean') throw new Error('learning_course_lesson_invalid')
  return { lessonRef: value.lessonRef, title: value.title, durationMinutes: value.durationMinutes, completed: value.completed, hasContent: value.hasContent }
}
function decodeNavigation(value: unknown) {
  if (!record(value) || !exact(value, ['lessonRef', 'title', 'index']) || !lessonRef(value.lessonRef) || !text(value.title) || !positive(value.index)) throw new Error('learning_lesson_navigation_invalid')
  return { lessonRef: value.lessonRef, title: value.title }
}
function decodeLearningContinuation(value: unknown): LearningContinuation {
  if (!record(value) || !exact(value, ['courseRef', 'lessonRef', 'progress', 'lessonSourceVersion', 'continuationVersion'])
    || !courseRef(value.courseRef) || !lessonRef(value.lessonRef) || !record(value.progress)
    || !continuationProgress(value.progress) || !version(value.lessonSourceVersion) || !version(value.continuationVersion)) {
    throw new Error('learning_entry_invalid')
  }
  return Object.freeze({
    courseRef: value.courseRef,
    lessonRef: value.lessonRef,
    progress: Object.freeze({
      totalLessons: value.progress.totalLessons,
      completedLessons: value.progress.completedLessons,
      percent: value.progress.percent,
    }),
    lessonSourceVersion: value.lessonSourceVersion,
    continuationVersion: value.continuationVersion,
  })
}
function record(value: unknown): value is Record<string, any> { return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype }
function exact(value: Record<string, unknown>, keys: string[]) { const actual = Object.keys(value).sort(); return actual.length === keys.length && actual.every((key, index) => key === [...keys].sort()[index]) }
function text(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 && value.length <= 500 }
function positive(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 }
function nonnegative(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 }
function opaqueCursor(value: unknown): value is string { return typeof value === 'string' && value.length > 0 && value.length <= 4096 }
function courseRef(value: unknown): value is string { return canonicalRef(value, 'course') }
function lessonRef(value: unknown): value is string { return canonicalRef(value, 'lesson') }
function canonicalRef(value: unknown, prefix: 'course' | 'lesson' | 'chapter' | 'subject' | 'grade'): value is string { const match = typeof value === 'string' ? new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value) : null; const id = Number(match?.[1]); return !!match && Number.isSafeInteger(id) && `${prefix}:${id}` === value }
function courseProgress(value: Record<string, unknown>): boolean { return Number.isSafeInteger(value.totalLessons) && (value.totalLessons as number) >= 0 && Number.isSafeInteger(value.completedLessons) && (value.completedLessons as number) >= 0 && (value.completedLessons as number) <= (value.totalLessons as number) && Number.isSafeInteger(value.progress) && (value.progress as number) >= 0 && (value.progress as number) <= 100 }
function lessonProgress(value: Record<string, unknown>): boolean { return Number.isSafeInteger(value.totalLessons) && (value.totalLessons as number) >= 0 && Number.isSafeInteger(value.completedLessons) && (value.completedLessons as number) >= 0 && (value.completedLessons as number) <= (value.totalLessons as number) && Number.isSafeInteger(value.percent) && (value.percent as number) >= 0 && (value.percent as number) <= 100 }
function continuationProgress(value: Record<string, unknown>): boolean { return exact(value, ['totalLessons', 'completedLessons', 'percent']) && Number.isSafeInteger(value.totalLessons) && (value.totalLessons as number) > 0 && Number.isSafeInteger(value.completedLessons) && (value.completedLessons as number) >= 0 && (value.completedLessons as number) < (value.totalLessons as number) && Number.isSafeInteger(value.percent) && value.percent === Math.round((value.completedLessons as number) / (value.totalLessons as number) * 100) }
function version(value: unknown): value is string { return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) }
function iso(value: unknown): value is string { return typeof value === 'string' && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString() === value }
