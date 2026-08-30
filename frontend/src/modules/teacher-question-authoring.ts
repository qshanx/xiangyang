import type { TeacherQuestionScope } from '@/api/teacher-question-authoring'

export type TeacherQuestionScopeOption = TeacherQuestionScope & { lessonId: number; label: string; knowledgePoints: Array<{ knowledgePointId: number; displayName: string }> }
export type TeacherQuestionListItem = {
  questionId: number
  questionRef: string
  title: string
  type: 'choice' | 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_blank'
  difficulty: 1 | 2 | 3
  origin: string
  sourceLabel?: string
  authoringState: 'draft' | 'published_unbound' | 'published_ready' | 'retired' | 'legacy_locked'
  contentVersion?: number
  placementVersion?: number
  isOwner: boolean
}
export type TeacherQuestionDetail = TeacherQuestionListItem & {
  options: ReadonlyArray<{ label: string; content: string; isCorrect: boolean }>
  correctAnswer: string
  analysis?: string
}

export function decodeTeacherQuestionScopePage(value: unknown, classId: number): TeacherQuestionScopeOption[] {
  if (!record(value) || !keys(value, ['items'], ['nextCursor']) || !Array.isArray(value.items)
    || (value.nextCursor !== undefined && !text(value.nextCursor, 1200))) invalid('teacher_question_scope_page_invalid')
  const scopes = value.items.map(item => decodeScope(item, classId))
  if (new Set(scopes.map(scope => scope.bindingId)).size !== scopes.length) invalid('teacher_question_scope_duplicate')
  return scopes
}

export function decodeTeacherQuestionList(value: unknown): { items: TeacherQuestionListItem[]; nextCursor?: string } {
  if (!record(value) || !keys(value, ['items'], ['nextCursor']) || !Array.isArray(value.items)
    || (value.nextCursor !== undefined && !cursor(value.nextCursor))) invalid('teacher_question_list_invalid')
  const items = value.items.map(decodeListItem)
  if (new Set(items.map(item => item.questionRef)).size !== items.length) invalid('teacher_question_list_duplicate')
  return { items, ...(value.nextCursor === undefined ? {} : { nextCursor: value.nextCursor }) }
}

export function decodeTeacherQuestionDetail(value: unknown): TeacherQuestionDetail {
  const item = decodeListItem(value)
  if (!record(value) || !Array.isArray(value.options) || !text(value.correctAnswer, 20_000)
    || (value.analysis !== undefined && !text(value.analysis, 20_000))) invalid('teacher_question_detail_invalid')
  const options = value.options.map(option => {
    if (!record(option) || !exact(option, ['label', 'content', 'isCorrect']) || !text(option.label, 10) || !text(option.content, 20_000) || typeof option.isCorrect !== 'boolean') invalid('teacher_question_option_invalid')
    return { label: option.label, content: option.content, isCorrect: option.isCorrect }
  })
  return { ...item, options, correctAnswer: value.correctAnswer, ...(value.analysis === undefined ? {} : { analysis: value.analysis }) }
}

function decodeScope(value: unknown, classId: number): TeacherQuestionScopeOption {
  const optional = ['outlineTitle', 'outlineVersionRef', 'sectionTitle', 'sectionVersionRef']
  const required = ['bindingRef', 'bindingVersion', 'contentRef', 'contentTitle', 'courseRef', 'courseTitle', 'documentRef', 'documentTitle', 'documentVersionGeneration', 'documentVersionRef', 'grade', 'knowledgePoints', 'lessonRef', 'lessonTitle', 'subject', 'textbook']
  if (!record(value) || !keys(value, required, optional) || !bindingRef(value.bindingRef) || !safeId(value.bindingVersion)
    || !canonical(value.contentRef, 'knowledge-base') || !text(value.contentTitle, 200) || !courseRef(value.courseRef) || !text(value.courseTitle, 200)
    || !canonical(value.documentRef, 'document') || !text(value.documentTitle, 500) || !versionRef(value.documentVersionRef) || !safeId(value.documentVersionGeneration)
    || !canonical(value.lessonRef, 'lesson') || !text(value.lessonTitle, 200) || !text(value.subject, 120)
    || !(value.grade === null || text(value.grade, 120)) || !(value.textbook === null || text(value.textbook, 200))
    || !Array.isArray(value.knowledgePoints) || !value.knowledgePoints.length || value.knowledgePoints.length > 200
    || value.knowledgePoints.some(point => !record(point) || !exact(point, ['knowledgePointRef', 'displayName'])
      || !canonical(point.knowledgePointRef, 'knowledge-point') || !text(point.displayName, 200))) invalid('teacher_question_scope_invalid')
  const courseId = refId(value.courseRef, 'course')
  const lessonId = refId(value.lessonRef, 'lesson')
  if (courseId === null || lessonId === null) invalid('teacher_question_scope_invalid')
  return {
    classId,
    courseId,
    lessonId,
    bindingId: value.bindingRef.slice('course-content-binding:'.length),
    label: `${value.courseTitle} / ${value.lessonTitle} / ${value.documentTitle}`,
    knowledgePoints: value.knowledgePoints.map(point => ({ knowledgePointId: refId(point.knowledgePointRef, 'knowledge-point')!, displayName: point.displayName })),
  }
}

function decodeListItem(value: unknown): TeacherQuestionListItem {
  const required = ['questionRef', 'title', 'type', 'difficulty', 'origin', 'authoringState', 'isOwner']
  const optional = ['sourceLabel', 'contentVersion', 'placementVersion', 'options', 'correctAnswer', 'analysis']
  if (!record(value) || !keys(value, required, optional) || !questionRef(value.questionRef) || !text(value.title, 20_000)
    || !questionType(value.type) || !difficulty(value.difficulty) || !text(value.origin, 30) || !authoringState(value.authoringState)
    || typeof value.isOwner !== 'boolean' || (value.sourceLabel !== undefined && !text(value.sourceLabel, 200))
    || (value.contentVersion !== undefined && !safeId(value.contentVersion))
    || (value.placementVersion !== undefined && !nonNegativeId(value.placementVersion))) invalid('teacher_question_list_item_invalid')
  const questionId = refId(value.questionRef, 'question')
  if (questionId === null) invalid('teacher_question_list_item_invalid')
  return {
    questionId, questionRef: value.questionRef, title: value.title, type: value.type, difficulty: value.difficulty,
    origin: value.origin, authoringState: value.authoringState, isOwner: value.isOwner,
    ...(value.sourceLabel === undefined ? {} : { sourceLabel: value.sourceLabel }),
    ...(value.contentVersion === undefined ? {} : { contentVersion: value.contentVersion }),
    ...(value.placementVersion === undefined ? {} : { placementVersion: value.placementVersion }),
  }
}

function invalid(code: string): never { throw new Error(code) }
function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function keys(value: Record<string, unknown>, required: string[], optional: string[] = []) { const actual = Object.keys(value).sort(); const allowed = new Set([...required, ...optional]); return required.every(key => Object.prototype.hasOwnProperty.call(value, key)) && actual.every(key => allowed.has(key)) }
function exact(value: Record<string, unknown>, expected: string[]) { const actual = Object.keys(value).sort(); return actual.length === expected.length && actual.every((key, index) => key === [...expected].sort()[index]) }
function text(value: unknown, maximum: number): value is string { return typeof value === 'string' && value.trim().length > 0 && value.length <= maximum }
function safeId(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 }
function nonNegativeId(value: unknown): value is number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 }
function canonical(value: unknown, prefix: string) { return typeof value === 'string' && new RegExp(`^${prefix}:[1-9]\\d*$`).test(value) }
function refId(value: unknown, prefix: string) { const match = typeof value === 'string' ? new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(value) : null; const id = match ? Number(match[1]) : NaN; return Number.isSafeInteger(id) ? id : null }
function courseRef(value: unknown): value is string { return canonical(value, 'course') }
function questionRef(value: unknown): value is string { return canonical(value, 'question') }
function bindingRef(value: unknown): value is string { return typeof value === 'string' && /^course-content-binding:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value) }
function versionRef(value: unknown) { return typeof value === 'string' && /^document-version:[1-9]\d*:[1-9]\d*$/.test(value) }
function cursor(value: unknown): value is string { return typeof value === 'string' && /^q1:[1-9]\d*$/.test(value) }
function questionType(value: unknown): value is TeacherQuestionListItem['type'] { return value === 'choice' || value === 'single_choice' || value === 'multiple_choice' || value === 'true_false' || value === 'fill_blank' }
function difficulty(value: unknown): value is 1 | 2 | 3 { return value === 1 || value === 2 || value === 3 }
function authoringState(value: unknown): value is TeacherQuestionListItem['authoringState'] { return value === 'draft' || value === 'published_unbound' || value === 'published_ready' || value === 'retired' || value === 'legacy_locked' }
