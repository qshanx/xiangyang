export type SelfDirectedCourse = Readonly<{
  id: number
  name: string
  subject: string
  grade: string
  totalLessons: number
  completedLessons: number
  progress: number
}>

export function decodeSelfDirectedCourses(value: unknown): readonly SelfDirectedCourse[] {
  if (!Array.isArray(value)) throw new Error('self_directed_courses_invalid_response')
  return value.map(decodeCourse)
}

function decodeCourse(value: unknown): SelfDirectedCourse {
  if (!record(value) || !exactKeys(value, ['id', 'projectId', 'name', 'subject', 'grade', 'totalLessons', 'completedLessons', 'progress', 'lastStudy', 'receivedAt'])
    || !positiveInteger(value.id) || !positiveInteger(value.projectId) || !safeText(value.name)
    || !safeText(value.subject) || !safeText(value.grade) || !nonNegativeInteger(value.totalLessons)
    || !nonNegativeInteger(value.completedLessons) || value.completedLessons > value.totalLessons
    || !percentage(value.progress) || !nullableText(value.lastStudy) || !nullableText(value.receivedAt)) {
    throw new Error('self_directed_courses_invalid_item')
  }
  return {
    id: value.id,
    name: value.name,
    subject: value.subject,
    grade: value.grade,
    totalLessons: value.totalLessons,
    completedLessons: value.completedLessons,
    progress: value.progress,
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype
}
function exactKeys(value: Record<string, unknown>, keys: string[]) {
  const actual = Object.keys(value).sort()
  return actual.length === keys.length && actual.every((key, index) => key === [...keys].sort()[index])
}
function positiveInteger(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 }
function nonNegativeInteger(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 }
function percentage(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 }
function safeText(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 && value.length <= 200 }
function nullableText(value: unknown): value is string | null { return value === null || (typeof value === 'string' && value.length <= 100) }
