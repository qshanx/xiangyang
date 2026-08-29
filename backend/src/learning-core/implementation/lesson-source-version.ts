import { createHash } from 'node:crypto'

export type LessonSourceVersionInput = {
  courseId: number
  courseStatus: number | null
  lessonId: number
  lessonCourseId: number
  parentId: number | null
  sortOrder: number | null
  type: string
  title: string | null
  content: string | null
  lessonContent: unknown
  durationMinutes: number | null
  updatedAt: Date | null
}

export function createLessonSourceVersion(input: LessonSourceVersionInput): string {
  return createHash('sha256').update(JSON.stringify({
    schemaVersion: 1,
    courseId: input.courseId,
    courseStatus: input.courseStatus,
    lessonId: input.lessonId,
    lessonCourseId: input.lessonCourseId,
    parentId: input.parentId,
    sortOrder: input.sortOrder,
    type: input.type,
    title: input.title,
    content: input.content,
    lessonContent: normalize(input.lessonContent),
    durationMinutes: input.durationMinutes,
    updatedAt: input.updatedAt?.toISOString() ?? null,
  })).digest('hex')
}

export function createLessonProgressVersion(input: {
  learnerRef: string
  courseRef: string
  lessonRefs: string[]
  completedLessonRefs: string[]
}): string {
  return createHash('sha256').update(JSON.stringify({
    schemaVersion: 1,
    learnerRef: input.learnerRef,
    courseRef: input.courseRef,
    lessonRefs: [...input.lessonRefs],
    completedLessonRefs: [...new Set(input.completedLessonRefs)].sort(),
  })).digest('hex')
}

function normalize(value: unknown): unknown {
  if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.map(normalize)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, item]) => [key, normalize(item)]))
  return null
}
