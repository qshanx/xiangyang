import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  defaultShelfView, decodeLegacyShelf, filterShelf, isShelfAuthorizationError,
  loadAuthorizedShelf, readShelfPreference, recallShelfView, reconcileShelfView,
  retainShelfView, shelfCourseStatus, shelfGradeKey, shelfGradeOptions, shelfPage,
  shelfPreferenceKey, shelfSubjectKey, shelfSubjectOptions, UNCLASSIFIED_GRADE,
  writeShelfPreference,
} from '../src/modules/course-shelf.ts'

const course = (id, overrides = {}) => ({
  courseRef: `course:${id}`, safeTitle: `教材 ${id} 鲁教版`, subjectRef: 'subject:1',
  safeSubjectName: '地理', gradeRef: 'grade:7', safeGradeName: '七年级',
  completedLessons: 1, totalLessons: 23, progressPercent: 4,
  lastCompletedAt: null, nextLessonRef: null, nextLessonTitle: null, ...overrides,
})
const page = (items, nextCursor = null, version = 'a'.repeat(64)) => ({
  schemaVersion: 1, asOf: '2026-09-19T00:00:00.000Z', browseVersion: version, items, nextCursor,
})
const httpError = (status, errorCode) => ({ response: { status, data: { errorCode } } })
const source = (read, overrides = {}) => ({
  page: read,
  legacy: async () => { throw new Error('unexpected_legacy') },
  isStale: error => error?.response?.data?.errorCode === 'learning_course_cursor_stale',
  ...overrides,
})
const signal = () => new AbortController().signal
const view = overrides => ({ ...defaultShelfView(), ...overrides })
const legacyCourse = overrides => ({ id: 1, name: '七年级地理鲁教版', subject: '地理', grade: '', totalLessons: 23, completedLessons: 1, progress: 4, ...overrides })
function storage() {
  const data = new Map()
  return { data, getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
}

test('new view defaults to all grades, not a presumed student grade', () => {
  assert.deepEqual(defaultShelfView(), { grade: 'all', subject: 'all', status: 'all', query: '', page: 1, scrollTop: 0 })
  assert.deepEqual(shelfGradeOptions([]), [{ value: 'all', label: '全部年级', count: 0 }])
})
test('grade options come exclusively from metadata and deduplicate normalized names', () => {
  const options = shelfGradeOptions([course(1), course(2, { safeGradeName: ' 七年级 ' }), course(3, { safeGradeName: '四年级' })])
  assert.deepEqual(options.map(item => [item.label, item.count]), [['全部年级', 3], ['四年级', 1], ['七年级', 2]])
})
test('missing and whitespace grades remain visible under unclassified and all', () => {
  const items = [course(1, { safeGradeName: null }), course(2, { safeGradeName: ' ' }), course(3)]
  assert.equal(filterShelf(items, view({ grade: UNCLASSIFIED_GRADE })).length, 2)
  assert.equal(filterShelf(items, view({})).length, 3)
  assert.equal(shelfGradeOptions(items).at(-1).label, '未分类')
})
test('course title is never used to guess the grade', () => {
  const item = course(1, { safeTitle: '七年级下册地理', safeGradeName: null })
  assert.equal(shelfGradeKey(item), UNCLASSIFIED_GRADE)
  assert.deepEqual(shelfGradeOptions([item]).map(item => item.label), ['全部年级', '未分类'])
})
test('subjects are enumerated from the selected grade before search or status filtering', () => {
  const items = [course(1), course(2, { safeSubjectName: '数学' }), course(3, { safeGradeName: '四年级', safeSubjectName: '语文' })]
  assert.deepEqual(shelfSubjectOptions(items, shelfGradeKey(items[0])).map(item => item.label), ['全部学科', '地理', '数学'])
})
test('grade, subject, status and multiple search terms compose', () => {
  const target = course(1)
  const items = [target, course(2, { safeSubjectName: '数学' }), course(3, { safeGradeName: '四年级' }), course(4, { completedLessons: 0 })]
  assert.deepEqual(filterShelf(items, view({ grade: shelfGradeKey(target), subject: shelfSubjectKey(target), status: 'in_progress', query: '鲁教版 地理' })), [target])
})
test('search normalizes full-width Latin characters and case', () => {
  const item = course(1, { safeTitle: 'English Book A' })
  assert.deepEqual(filterShelf([item], view({ query: 'ｅｎｇｌｉｓｈ A' })), [item])
})
test('status follows completed-lesson evidence, including the zero-lesson boundary', () => {
  assert.equal(shelfCourseStatus(course(1)), 'in_progress')
  assert.equal(shelfCourseStatus(course(1, { completedLessons: 23 })), 'completed')
  assert.equal(shelfCourseStatus(course(1, { completedLessons: 0 })), 'not_started')
  assert.equal(shelfCourseStatus(course(1, { completedLessons: 0, totalLessons: 0 })), 'not_started')
})
test('pagination contains six courses, clamps stale pages and describes empty results', () => {
  const items = Array.from({ length: 13 }, (_, i) => course(i + 1))
  assert.equal(shelfPage(items, view({})).items.length, 6)
  assert.deepEqual(shelfPage(items, view({ page: 2 })).items.map(item => item.courseRef), items.slice(6, 12).map(item => item.courseRef))
  const last = shelfPage(items, view({ page: 900 }))
  assert.deepEqual([last.page, last.pages, last.start, last.end, last.total], [3, 3, 13, 13, 13])
  assert.deepEqual(shelfPage([], view({ page: 900 })), { items: [], total: 0, page: 1, pages: 1, start: 0, end: 0 })
})
test('stale grade/subject preferences cannot hide the authorized catalogue', () => {
  const restored = reconcileShelfView([course(1)], view({ grade: 'grade:removed', subject: 'subject:removed', page: 300 }))
  assert.equal(restored.grade, 'all'); assert.equal(restored.subject, 'all'); assert.equal(restored.page, 1)
})
test('valid prior filters and page survive reconciliation', () => {
  const items = Array.from({ length: 13 }, (_, i) => course(i + 1))
  const before = view({ grade: shelfGradeKey(items[0]), subject: shelfSubjectKey(items[0]), page: 2, scrollTop: 280 })
  assert.deepEqual(reconcileShelfView(items, before), before)
})
test('all cursor pages load before the grade domain is exposed; request limit is 50', async () => {
  const queries = []
  const items = await loadAuthorizedShelf(source(async query => {
    queries.push(query)
    return query.cursor ? page([course(2, { safeGradeName: '四年级' })]) : page([course(1)], 'next')
  }), signal())
  assert.deepEqual(queries, [{ limit: 50 }, { limit: 50, cursor: 'next' }])
  assert.deepEqual(shelfGradeOptions(items).map(item => item.label), ['全部年级', '四年级', '七年级'])
})
test('duplicate course references across pages are not counted twice', async () => {
  const items = await loadAuthorizedShelf(source(async query => query.cursor ? page([course(1), course(2)]) : page([course(1)], 'next')), signal())
  assert.equal(items.length, 2)
})
test('repeated cursor fails rather than looping or publishing partial data', async () => {
  let calls = 0
  await assert.rejects(loadAuthorizedShelf(source(async () => { calls++; return page([course(calls)], 'repeat') }), signal()), /course_shelf_cursor_loop/)
  assert.equal(calls, 2)
})
test('browse version change restarts from page one and discards the old snapshot', async () => {
  let calls = 0
  const items = await loadAuthorizedShelf(source(async () => {
    calls++
    return calls === 1 ? page([course(1)], 'next') : calls === 2 ? page([course(2)], null, 'b'.repeat(64)) : page([course(3)], null, 'b'.repeat(64))
  }), signal())
  assert.deepEqual(items.map(item => item.courseRef), ['course:3']); assert.equal(calls, 3)
})
test('stale cursor restarts once, preserving no partial cards', async () => {
  let calls = 0
  const items = await loadAuthorizedShelf(source(async query => {
    calls++
    if (query.cursor) throw httpError(409, 'learning_course_cursor_stale')
    return calls === 1 ? page([course(1)], 'next') : page([course(9)])
  }), signal())
  assert.deepEqual(items.map(item => item.courseRef), ['course:9']); assert.equal(calls, 3)
})
test('repeated stale snapshots stop after one restart', async () => {
  let calls = 0
  await assert.rejects(loadAuthorizedShelf(source(async query => {
    calls++; if (query.cursor) throw httpError(409, 'learning_course_cursor_stale')
    return page([course(1)], 'next')
  }), signal()), /course_shelf_snapshot_changed/)
  assert.equal(calls, 4)
})
for (const status of [401, 403, 500]) {
  test(`initial HTTP ${status} does not fall back or retry`, async () => {
    let reads = 0; let fallbacks = 0
    const error = httpError(status)
    await assert.rejects(loadAuthorizedShelf(source(async () => { reads++; throw error }, { legacy: async () => { fallbacks++; return [] }, isStale: () => true }), signal()), error)
    assert.equal(reads, 1); assert.equal(fallbacks, 0)
  })
}
for (const status of [401, 403, 404, 500]) {
  test(`later-page HTTP ${status} rejects the entire result without legacy fallback`, async () => {
    const error = httpError(status)
    let fallbacks = 0
    await assert.rejects(loadAuthorizedShelf(source(async query => {
      if (query.cursor) throw error
      return page([course(1)], 'next')
    }, { legacy: async () => { fallbacks++; return [] }, ...(status < 404 ? { isStale: () => true } : {}) }), signal()), error)
    assert.equal(fallbacks, 0)
  })
}
for (const status of [404, 501]) {
  test(`missing first-page endpoint ${status} uses only authorized legacy data`, async () => {
    const items = await loadAuthorizedShelf(source(async () => { throw httpError(status) }, { legacy: async () => ({ data: [legacyCourse({})] }) }), signal())
    assert.equal(items.length, 1); assert.equal(items[0].safeGradeName, null)
  })
}
test('cancellation before a request prevents any read', async () => {
  const abort = new AbortController(); abort.abort(); let calls = 0
  await assert.rejects(loadAuthorizedShelf(source(async () => { calls++; return page([]) }), abort.signal), { name: 'AbortError' })
  assert.equal(calls, 0)
})
test('late successful response after cancellation is discarded', async () => {
  const abort = new AbortController()
  await assert.rejects(loadAuthorizedShelf(source(async () => { abort.abort(); return page([course(1)]) }), abort.signal), { name: 'AbortError' })
})
test('late 404 after cancellation cannot trigger legacy fallback', async () => {
  const abort = new AbortController(); let fallbacks = 0
  await assert.rejects(loadAuthorizedShelf(source(async () => { abort.abort(); throw httpError(404) }, { legacy: async () => { fallbacks++; return [] } }), abort.signal), { name: 'AbortError' })
  assert.equal(fallbacks, 0)
})
test('cancellation also discards a late legacy response', async () => {
  const abort = new AbortController()
  await assert.rejects(loadAuthorizedShelf(source(async () => { throw httpError(404) }, { legacy: async () => { abort.abort(); return [legacyCourse({})] } }), abort.signal), { name: 'AbortError' })
})
test('legacy missing, null and empty grades all remain unclassified', () => {
  for (const grade of [undefined, null, '', ' ']) assert.equal(decodeLegacyShelf([legacyCourse({ grade })])[0].safeGradeName, null)
  assert.throws(() => decodeLegacyShelf([legacyCourse({ grade: 7 })]), /student_course_invalid/)
})
test('legacy malformed progress and non-array payloads are rejected', () => {
  assert.throws(() => decodeLegacyShelf({}), /student_courses_invalid/)
  assert.throws(() => decodeLegacyShelf([legacyCourse({ completedLessons: 24 })]), /student_course_invalid/)
})
test('account-scoped preference keys are opaque and distinct', async () => {
  const one = await shelfPreferenceKey('student-one')
  assert.match(one, /^xy-course-shelf:v1:[a-f0-9]{64}$/)
  assert.ok(!one.includes('student-one'))
  assert.notEqual(one, await shelfPreferenceKey('student-two'))
  assert.equal(one, await shelfPreferenceKey('student-one'))
  assert.equal(await shelfPreferenceKey(''), undefined)
})
test('view storage restores choices without storing learning facts', () => {
  const store = storage(); const before = view({ grade: 'grade:七年级', page: 2, scrollTop: 320 })
  writeShelfPreference(store, 'scope-one', { ...before, courses: [course(1)], progress: 99 })
  assert.deepEqual(readShelfPreference(store, 'scope-one'), before)
  assert.equal(readShelfPreference(store, 'scope-two'), null)
  assert.ok(!store.data.get('scope-one').includes('courses'))
  assert.ok(!store.data.get('scope-one').includes('progress'))
})
test('invalid preference shape and versions fail safely', () => {
  const store = storage()
  for (const raw of ['bad-json', 'null', '[]', '{"schemaVersion":2,"view":{}}', '{"schemaVersion":1,"view":[]}']) {
    store.setItem('scope', raw); assert.equal(readShelfPreference(store, 'scope'), null)
  }
})
test('preference normalization rejects invalid pages and scroll values', () => {
  const store = storage()
  store.setItem('scope', JSON.stringify({ schemaVersion: 1, view: { page: -1, scrollTop: -10, query: 'x'.repeat(100), status: 'wrong' } }))
  const saved = readShelfPreference(store, 'scope')
  assert.equal(saved.page, 1); assert.equal(saved.scrollTop, 0); assert.equal(saved.query.length, 50); assert.equal(saved.status, 'all')
})
test('disabled or unavailable storage never blocks the course view', () => {
  const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.equal(readShelfPreference(blocked, 'scope'), null)
  assert.doesNotThrow(() => writeShelfPreference(blocked, 'scope', view({})))
  assert.equal(readShelfPreference(undefined, undefined), null)
})
test('transient view state is copied and isolated by session epoch', () => {
  retainShelfView(10, view({ page: 2 }))
  const remembered = recallShelfView(10); remembered.page = 99
  assert.equal(recallShelfView(10).page, 2)
  assert.equal(recallShelfView(11), null)
})
test('authorization error detection is restricted to HTTP 401/403', () => {
  assert.equal(isShelfAuthorizationError(httpError(401)), true)
  assert.equal(isShelfAuthorizationError(httpError(403)), true)
  assert.equal(isShelfAuthorizationError(httpError(500)), false)
  assert.equal(isShelfAuthorizationError(null), false)
})
test('page wires strict DTO reads, authoritative continuation, identity gates and return state', () => {
  const source = readFileSync(new URL('../src/views/student/SelfDirectedLearning.vue', import.meta.url), 'utf8')
  assert.match(source, /筛选年级/)
  assert.doesNotMatch(source, /当前年级|grade:\s*['"]g7['"]|completedLessons\s*\+\s*1/)
  assert.match(source, /decodeLearningCourseBrowsePage\(await learnerCourseJourneyApi\.courses/)
  assert.match(source, /lessonRef:\s*resume\.value\.lessonRef/)
  assert.match(source, /onBeforeRouteLeave\(savePosition\)/)
  assert.match(source, /subscribeSessionEpoch/)
  assert.match(source, /ownsRead\(current, epoch, request\.signal\)/)
  assert.match(source, /shelfPreferenceKey\(account\.username\)/)
  assert.match(source, /prefers-reduced-motion/)
})
