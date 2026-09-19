import type { LearningCourseBrowseItem, LearningCourseBrowsePage } from './learner-course-journey.ts'

/** Presentation state only. Course access and learning facts remain server-owned. */
export type ShelfCourse = Pick<LearningCourseBrowseItem,
  'courseRef' | 'safeTitle' | 'safeSubjectName' | 'safeGradeName' | 'completedLessons' | 'totalLessons' | 'progressPercent'>
export type ShelfView = {
  grade: string
  subject: string
  status: 'all' | 'not_started' | 'in_progress' | 'completed'
  query: string
  page: number
  scrollTop: number
}
export type ShelfOption = Readonly<{ value: string; label: string; count: number }>
type ShelfSource = {
  page: (query: { limit: number; cursor?: string }, signal: AbortSignal) => Promise<LearningCourseBrowsePage>
  legacy: (signal: AbortSignal) => Promise<unknown>
  isStale: (error: unknown) => boolean
}
type PreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>
export const SHELF_PAGE_SIZE = 6
export const UNCLASSIFIED_GRADE = 'unclassified'
const ALL = 'all'

export function defaultShelfView(): ShelfView {
  return { grade: ALL, subject: ALL, status: ALL, query: '', page: 1, scrollTop: 0 }
}

export function isShelfAuthorizationError(error: unknown): boolean {
  const status = statusOf(error)
  return status === 401 || status === 403
}

/** Never publish a partial catalogue as the complete filter domain. */
export async function loadAuthorizedShelf(source: ShelfSource, signal: AbortSignal): Promise<readonly ShelfCourse[]> {
  let primaryEstablished = false
  for (let attempt = 0; attempt < 2; attempt++) {
    const items = new Map<string, ShelfCourse>()
    const cursors = new Set<string>()
    let cursor: string | undefined
    let version: string | undefined
    try {
      do {
        assertActive(signal)
        let page: LearningCourseBrowsePage
        try {
          page = await source.page({ limit: 50, ...(cursor ? { cursor } : {}) }, signal)
        } catch (error) {
          assertActive(signal)
          // Compatibility only for an absent first-page endpoint, never a denied/partial read.
          if (!primaryEstablished && !cursor && [404, 501].includes(statusOf(error) ?? 0)) {
            const legacy = await source.legacy(signal)
            assertActive(signal)
            return decodeLegacyShelf(legacy)
          }
          if (isShelfAuthorizationError(error)) throw error
          if (cursor && source.isStale(error)) throw new ShelfSnapshotChanged()
          throw error
        }
        assertActive(signal)
        primaryEstablished = true
        if (version !== undefined && version !== page.browseVersion) throw new ShelfSnapshotChanged()
        version = page.browseVersion
        for (const item of page.items) if (!items.has(item.courseRef)) items.set(item.courseRef, item)
        cursor = page.nextCursor ?? undefined
        if (cursor) {
          if (cursors.has(cursor)) throw new Error('course_shelf_cursor_loop')
          cursors.add(cursor)
        }
      } while (cursor)
      return Object.freeze([...items.values()])
    } catch (error) {
      assertActive(signal)
      if (error instanceof ShelfSnapshotChanged && attempt === 0) continue
      throw error
    }
  }
  throw new Error('course_shelf_snapshot_changed')
}

class ShelfSnapshotChanged extends Error {
  constructor() { super('course_shelf_snapshot_changed') }
}
function assertActive(signal: AbortSignal) {
  if (signal.aborted) throw new DOMException('Request aborted', 'AbortError')
}
function statusOf(error: unknown): number | undefined {
  if (!record(error) || !record(error.response)) return undefined
  return typeof error.response.status === 'number' ? error.response.status : undefined
}

export function decodeLegacyShelf(value: unknown): readonly ShelfCourse[] {
  const payload = record(value) && Array.isArray(value.data) ? value.data : value
  if (!Array.isArray(payload)) throw new Error('student_courses_invalid')
  return Object.freeze(payload.map(course => {
    if (!record(course) || !integer(course.id, 1) || !text(course.name) || !text(course.subject)
      || (course.grade != null && typeof course.grade !== 'string') || !integer(course.totalLessons, 0) || !integer(course.completedLessons, 0)
      || course.completedLessons > course.totalLessons || !integer(course.progress, 0) || course.progress > 100) {
      throw new Error('student_course_invalid')
    }
    return Object.freeze({
      courseRef: `course:${course.id}`, safeTitle: course.name, safeSubjectName: course.subject,
      safeGradeName: typeof course.grade === 'string' ? course.grade.trim() || null : null, totalLessons: course.totalLessons,
      completedLessons: course.completedLessons, progressPercent: course.progress,
    })
  }))
}

function normalized(value: string): string { return value.normalize('NFKC').trim().toLocaleLowerCase('zh-CN') }
export function shelfGradeKey(course: ShelfCourse): string {
  const label = course.safeGradeName?.trim()
  return label ? `grade:${normalized(label)}` : UNCLASSIFIED_GRADE
}
export function shelfSubjectKey(course: ShelfCourse): string { return `subject:${normalized(course.safeSubjectName)}` }

export function shelfGradeOptions(courses: readonly ShelfCourse[]): readonly ShelfOption[] {
  // This order only sorts existing metadata; it never creates options or assigns a learner's grade.
  const order = ['一年级', '二年级', '三年级', '四年级', '五年级', '六年级', '七年级', '八年级', '九年级', '高一', '高二', '高三']
  const options = countOptions(courses, shelfGradeKey, course => course.safeGradeName?.trim() || '未分类')
  options.sort((a, b) => {
    if (a.value === UNCLASSIFIED_GRADE) return b.value === a.value ? 0 : 1
    if (b.value === UNCLASSIFIED_GRADE) return -1
    const rank = (label: string) => order.includes(label) ? order.indexOf(label) : order.length
    return rank(a.label) - rank(b.label) || a.label.localeCompare(b.label, 'zh-CN', { numeric: true })
  })
  return [{ value: ALL, label: '全部年级', count: courses.length }, ...options]
}
export function shelfSubjectOptions(courses: readonly ShelfCourse[], grade: string): readonly ShelfOption[] {
  const inGrade = courses.filter(course => grade === ALL || shelfGradeKey(course) === grade)
  const options = countOptions(inGrade, shelfSubjectKey, course => course.safeSubjectName.trim())
  options.sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'))
  return [{ value: ALL, label: '全部学科', count: inGrade.length }, ...options]
}
function countOptions(courses: readonly ShelfCourse[], key: (course: ShelfCourse) => string, label: (course: ShelfCourse) => string) {
  const result = new Map<string, { value: string; label: string; count: number }>()
  for (const course of courses) {
    const value = key(course)
    const found = result.get(value)
    if (found) found.count++
    else result.set(value, { value, label: label(course), count: 1 })
  }
  return [...result.values()]
}

/** Match the browse contract's completion-based status; do not invent activity. */
export function shelfCourseStatus(course: ShelfCourse): ShelfView['status'] {
  if (course.totalLessons > 0 && course.completedLessons === course.totalLessons) return 'completed'
  return course.completedLessons > 0 ? 'in_progress' : 'not_started'
}
export function filterShelf(courses: readonly ShelfCourse[], view: ShelfView): readonly ShelfCourse[] {
  const words = normalized(view.query).split(/\s+/).filter(Boolean)
  return courses.filter(course => {
    const searchable = normalized([course.safeTitle, course.safeSubjectName, course.safeGradeName || ''].join(' '))
    return (view.grade === ALL || shelfGradeKey(course) === view.grade)
      && (view.subject === ALL || shelfSubjectKey(course) === view.subject)
      && (view.status === ALL || shelfCourseStatus(course) === view.status)
      && words.every(word => searchable.includes(word))
  })
}
export function shelfPage(courses: readonly ShelfCourse[], view: ShelfView) {
  const matches = filterShelf(courses, view)
  const pages = Math.max(1, Math.ceil(matches.length / SHELF_PAGE_SIZE))
  const page = Math.max(1, Math.min(pages, integer(view.page, 1) ? view.page : 1))
  const start = (page - 1) * SHELF_PAGE_SIZE
  return { items: matches.slice(start, start + SHELF_PAGE_SIZE), total: matches.length, page, pages, start: matches.length ? start + 1 : 0, end: Math.min(start + SHELF_PAGE_SIZE, matches.length) }
}
export function reconcileShelfView(courses: readonly ShelfCourse[], input: unknown): ShelfView {
  const view = normalizeShelfView(input)
  if (!shelfGradeOptions(courses).some(option => option.value === view.grade)) view.grade = ALL
  if (!shelfSubjectOptions(courses, view.grade).some(option => option.value === view.subject)) view.subject = ALL
  view.page = shelfPage(courses, view).page
  return view
}
function normalizeShelfView(input: unknown): ShelfView {
  const view = defaultShelfView()
  if (!record(input)) return view
  for (const key of ['grade', 'subject'] as const) {
    if (typeof input[key] === 'string' && input[key].length > 0 && input[key].length <= 600) view[key] = input[key]
  }
  if (['all', 'not_started', 'in_progress', 'completed'].includes(String(input.status))) view.status = input.status as ShelfView['status']
  if (typeof input.query === 'string') view.query = input.query.slice(0, 50)
  if (integer(input.page, 1)) view.page = input.page
  if (typeof input.scrollTop === 'number' && Number.isFinite(input.scrollTop) && input.scrollTop >= 0) view.scrollTop = Math.min(input.scrollTop, 5_000_000)
  return view
}

/** Only an opaque account-scoped key and view preferences are persisted, never course/progress data. */
export async function shelfPreferenceKey(username: string): Promise<string | undefined> {
  if (!text(username)) return undefined
  try {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(`student:${username}`))
    return `xy-course-shelf:v1:${Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')}`
  } catch { return undefined }
}
export function readShelfPreference(storage: PreferenceStorage | undefined, key: string | undefined): ShelfView | null {
  if (!storage || !key) return null
  try {
    const raw = storage.getItem(key)
    if (!raw || raw.length > 5000) return null
    const value: unknown = JSON.parse(raw)
    return record(value) && value.schemaVersion === 1 && record(value.view) ? normalizeShelfView(value.view) : null
  } catch { return null }
}
export function writeShelfPreference(storage: PreferenceStorage | undefined, key: string | undefined, view: ShelfView): void {
  if (!storage || !key) return
  try { storage.setItem(key, JSON.stringify({ schemaVersion: 1, view: normalizeShelfView(view) })) } catch { /* Optional preference storage must not block learning. */ }
}
let retained: { epoch: number; view: ShelfView } | undefined
export function retainShelfView(epoch: number, view: ShelfView): void { retained = { epoch, view: normalizeShelfView(view) } }
export function recallShelfView(epoch: number): ShelfView | null { return retained?.epoch === epoch ? { ...retained.view } : null }

function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function integer(value: unknown, minimum: number): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum }
function text(value: unknown): value is string { return typeof value === 'string' && value.trim().length > 0 }
