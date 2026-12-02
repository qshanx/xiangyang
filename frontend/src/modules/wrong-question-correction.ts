export type WrongQuestionView = Record<string, unknown> & {
  isResolved: boolean
}

export type CorrectionResult = Record<string, unknown> & {
  resolved: boolean
}

export type WrongQuestionOption = { label: string; content: string }
type CatalogKnowledgePoint = { ref: string; name: string; chapterTitle?: string }
export type WrongQuestionReviewSchedule = {
  cycleId: number
  firstDate: string
  finalDate: string
  completedThrough: 0 | 3 | 7
  next: { round: 3 | 7; dueDate: string; isDue: boolean } | null
}

export type WrongQuestionItem = {
  reviewSchedule?: WrongQuestionReviewSchedule
  notebookId?: number | null
  canCorrectOriginal?: true
  coachingStarted?: boolean
  coachingCompletedAt?: string
  id: number
  questionId: number
  title: string
  questionType: string
  subject: string
  sourceCourseName: string
  sourceLessonTitle: string
  knowledgePoints: string[]
  knowledgePointStatus: 'matched' | 'pending' | 'missing'
  catalogKnowledgePoints?: CatalogKnowledgePoint[]
  hasSourceImage: boolean
  options: WrongQuestionOption[]
  userAnswer: string
  correctAnswer: string
  analysis: string
  errorReason: string
  createdAt: string
  wrongCount: number
  errorOccurrenceCount?: number
  isResolved: boolean
}
export type ReviewQuestion = { id: number; type: string; title: string; options: WrongQuestionOption[] }
export type ReviewOutcome = { isCorrect: boolean; resolved: boolean; wrongCount: number; correctAnswer: string; analysis: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function invalidResponse(): never {
  throw new Error('wrong_question_invalid_response')
}

export function toWrongQuestionView(value: unknown): WrongQuestionView {
  if (!isRecord(value) || typeof value.resolved !== 'boolean') invalidResponse()

  const { isMastered: _legacyMastery, resolved, ...question } = value
  return { ...question, isResolved: resolved }
}

export function toCorrectionResult(value: unknown): CorrectionResult {
  if (!isRecord(value)) invalidResponse()

  let resolved: boolean
  if ('resolved' in value) {
    if (typeof value.resolved !== 'boolean') invalidResponse()
    resolved = value.resolved
  } else if (value.isMastered === 0 || value.isMastered === 1) {
    resolved = value.isMastered === 1
  } else {
    invalidResponse()
  }

  const { isMastered: _legacyMastery, ...result } = value
  return { ...result, resolved }
}

function optionalText(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value !== 'string') invalidResponse()
  return value
}

function positiveId(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) invalidResponse()
  return value
}

function count(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) invalidResponse()
  return value
}

function knowledgePointStatus(value: unknown): WrongQuestionItem['knowledgePointStatus'] {
  if (value === undefined || value === null) return 'missing'
  if (value === 'matched' || value === 'pending' || value === 'missing') return value
  invalidResponse()
}

function decodeOptions(value: unknown): WrongQuestionOption[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) invalidResponse()
  const labels = new Set<string>()
  return value.map(option => {
    if (!isRecord(option) || typeof option.label !== 'string' || !option.label.trim()
      || typeof option.content !== 'string' || labels.has(option.label)) invalidResponse()
    labels.add(option.label)
    return { label: option.label, content: option.content }
  })
}

function decodeCatalogKnowledgePoints(value: unknown): CatalogKnowledgePoint[] {
  if (!Array.isArray(value)) return []
  const points = new Map<string, CatalogKnowledgePoint>()
  for (const point of value) {
    if (!isRecord(point) || typeof point.ref !== 'string' || typeof point.name !== 'string' || !point.name.trim()) continue
    const match = /^knowledge-point:([1-9]\d*)$/.exec(point.ref)
    if (!match || !Number.isSafeInteger(Number(match[1])) || points.has(point.ref)) continue
    const chapterTitle = typeof point.chapterTitle === 'string' ? point.chapterTitle.trim() : ''
    points.set(point.ref, { ref: point.ref, name: point.name.trim(), ...(chapterTitle ? { chapterTitle } : {}) })
  }
  return [...points.values()]
}

function wrongQuestionId(value: unknown): number {
  if (typeof value !== 'string') invalidResponse()
  const match = /^wrong-question:([1-9]\d*)$/.exec(value)
  if (!match) invalidResponse()
  return positiveId(Number(match[1]))
}

function reviewDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) invalidResponse()
  return value
}

function decodeReviewSchedule(value: unknown): WrongQuestionReviewSchedule {
  if (!isRecord(value)) invalidResponse()
  const { next, completedThrough } = value
  if (completedThrough !== 0 && completedThrough !== 3 && completedThrough !== 7) invalidResponse()
  let nextRound: WrongQuestionReviewSchedule['next'] = null
  if (next !== null) {
    if (!isRecord(next) || (next.round !== 3 && next.round !== 7) || typeof next.isDue !== 'boolean') invalidResponse()
    nextRound = { round: next.round, dueDate: reviewDate(next.dueDate), isDue: next.isDue }
  }
  return {
    cycleId: positiveId(value.cycleId), firstDate: reviewDate(value.firstDate), finalDate: reviewDate(value.finalDate),
    completedThrough, next: nextRound,
  }
}

export function wrongQuestionReviewRoute(id: number, from: 'home' | 'today', mobile = false) {
  return { path: '/student/wrong-book', query: { review: String(id), from, home: mobile ? 'mobile' : undefined } }
}

export const dueWrongQuestionReviewRoute = {
  path: '/student/wrong-book',
  query: { status: 'resolved', reviewDue: '1' },
}

type NextWrongQuestionReview = {
  title: string
  correctionDate: string
  dueDate: string
  round: 3 | 7
  isDueToday: boolean
}

function decodeNextReview(value: unknown): NextWrongQuestionReview {
  if (!isRecord(value)) invalidResponse()
  const { title, round, isDueToday } = value
  if (typeof title !== 'string' || (round !== 3 && round !== 7) || typeof isDueToday !== 'boolean') invalidResponse()
  return { title, round, isDueToday, correctionDate: reviewDate(value.correctionDate), dueDate: reviewDate(value.dueDate) }
}

export type WrongQuestionSummary = {
  nextReview?: NextWrongQuestionReview
  reviewDueCount?: number
  nextReviewWrongId?: number | null
  pendingCount: number
  resolvedCount: number
  nextWrongId: number | null
  nextWrongCoachingStarted: boolean
}

/** Dashboard surfaces only ever need counts; the full list stays on the book page. */
export function decodeWrongQuestionSummary(value: unknown): WrongQuestionSummary {
  if (!isRecord(value)) invalidResponse()
  for (const key of ['pendingCount', 'resolvedCount']) {
    if (!Number.isSafeInteger(value[key]) || (value[key] as number) < 0) invalidResponse()
  }
  const nextWrongId = value.nextWrongRef === null ? null : wrongQuestionId(value.nextWrongRef)
  const hasReviewSummary = value.reviewDueCount !== undefined && value.nextReviewWrongRef !== undefined
  const reviewDueCount = hasReviewSummary ? count(value.reviewDueCount) : 0
  const nextReviewWrongId = hasReviewSummary && value.nextReviewWrongRef !== null ? wrongQuestionId(value.nextReviewWrongRef) : null
  if ((reviewDueCount > 0) !== (nextReviewWrongId !== null)) invalidResponse()
  const nextReview = nextReviewWrongId !== null && value.nextReview != null ? decodeNextReview(value.nextReview) : undefined
  if (typeof value.nextWrongCoachingStarted !== 'boolean') invalidResponse()
  if (nextWrongId === null && value.nextWrongCoachingStarted) invalidResponse()
  return {
    pendingCount: value.pendingCount as number,
    resolvedCount: value.resolvedCount as number,
    nextWrongId,
    ...(hasReviewSummary ? { reviewDueCount, nextReviewWrongId } : {}),
    ...(nextReview ? { nextReview } : {}),
    nextWrongCoachingStarted: value.nextWrongCoachingStarted as boolean,
  }
}

export function decodeWrongQuestionList(value: unknown): WrongQuestionItem[] {  if (!Array.isArray(value)) invalidResponse()
  const ids = new Set<number>()
  return value.map(item => {
    const view = toWrongQuestionView(item)
    const id = positiveId(view.id)
    if (ids.has(id)) invalidResponse()
    ids.add(id)
    const knowledgePoints = view.knowledgePoints ?? []
    if (!Array.isArray(knowledgePoints) || knowledgePoints.some(point => typeof point !== 'string')) invalidResponse()
    const errorOccurrenceCount = view.errorOccurrenceCount == null ? null : count(view.errorOccurrenceCount)
    const catalogKnowledgePoints = decodeCatalogKnowledgePoints(view.catalogKnowledgePoints)
    return {
      id, questionId: positiveId(view.questionId), isResolved: view.isResolved,
      ...(view.reviewSchedule == null ? {} : { reviewSchedule: decodeReviewSchedule(view.reviewSchedule) }),
      ...(view.canCorrectOriginal === true && view.isResolved === false ? { canCorrectOriginal: true as const } : {}),
      notebookId: view.notebookId == null ? null : positiveId(view.notebookId),
      coachingStarted: view.coachingStarted === true,
      ...(typeof view.coachingCompletedAt === 'string' && Number.isFinite(Date.parse(view.coachingCompletedAt)) ? { coachingCompletedAt: view.coachingCompletedAt } : {}),
      title: optionalText(view.title), questionType: optionalText(view.questionType),
      subject: optionalText(view.subject), sourceCourseName: optionalText(view.sourceCourseName),
      sourceLessonTitle: optionalText(view.sourceLessonTitle), knowledgePoints: [...knowledgePoints],
      knowledgePointStatus: knowledgePointStatus(view.knowledgePointStatus),
      ...(catalogKnowledgePoints.length ? { catalogKnowledgePoints } : {}),
      hasSourceImage: view.hasSourceImage === true,
      options: decodeOptions(view.options), userAnswer: optionalText(view.userAnswer),
      correctAnswer: optionalText(view.correctAnswer), analysis: optionalText(view.analysis),
      errorReason: optionalText(view.errorReason), createdAt: optionalText(view.createdAt),
      wrongCount: count(view.wrongCount),
      ...(errorOccurrenceCount !== null && errorOccurrenceCount > 0 ? { errorOccurrenceCount } : {}),
    }
  })
}

export function prioritizeWrongQuestions(items: WrongQuestionItem[]): WrongQuestionItem[] {
  const rank = (item: WrongQuestionItem) => {
    const statusRank = item.isResolved ? 2 : 0
    const recurrenceRank = (item.errorOccurrenceCount ?? 0) >= 2 ? 0 : 1
    return statusRank + recurrenceRank
  }
  return [...items].sort((left, right) => rank(left) - rank(right))
}

export function groupWrongQuestionsByKnowledgePoint(items: WrongQuestionItem[]) {
  const groups = new Map<string, { ref: string; label: string; pending: number; repeated: number; unknown: boolean }>()
  for (const item of items) {
    for (const point of item.catalogKnowledgePoints ?? []) {
      let group = groups.get(point.ref)
      if (!group) {
        group = { ref: point.ref, label: point.chapterTitle ? `${point.name} · ${point.chapterTitle}` : point.name, pending: 0, repeated: 0, unknown: false }
        groups.set(point.ref, group)
      }
      if (!item.isResolved) group.pending++
      if (item.errorOccurrenceCount === undefined) group.unknown = true
      else if (item.errorOccurrenceCount >= 2) group.repeated++
    }
  }
  const labelCounts = new Map<string, number>()
  for (const group of groups.values()) labelCounts.set(group.label, (labelCounts.get(group.label) ?? 0) + 1)
  return [...groups.values()].map(group => {
    const label = (labelCounts.get(group.label) ?? 0) > 1 ? `${group.label}（目录 ${group.ref.split(':')[1]}）` : group.label
    const repeated = group.repeated > 0 || !group.unknown ? ` · ${group.unknown ? '已知复错' : '复错'} ${group.repeated} 题` : ''
    return { ref: group.ref, label, summary: `待订正 ${group.pending} 题${repeated}` }
  })
}

export function decodeReviewQuestion(value: unknown, expectedId: number): ReviewQuestion {
  if (!isRecord(value) || positiveId(value.id) !== expectedId || typeof value.title !== 'string') invalidResponse()
  return { id: expectedId, title: value.title, type: optionalText(value.type), options: decodeOptions(value.options) }
}

export function decodeReviewOutcome(value: unknown): ReviewOutcome {
  const result = toCorrectionResult(value)
  if (typeof result.isCorrect !== 'boolean') invalidResponse()
  return {
    isCorrect: result.isCorrect, resolved: result.resolved, wrongCount: count(result.wrongCount),
    correctAnswer: optionalText(result.correctAnswer), analysis: optionalText(result.analysis),
  }
}

export function wrongQuestionTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    choice: '单选题', single_choice: '单选题', multiple_choice: '多选题',
    true_false: '判断题', judgment: '判断题', blank: '填空题', fill_blank: '填空题',
    short_answer: '简答题', essay: '解答题', calculation: '计算题',
  }
  return labels[type] || '题目'
}

export function formatWrongQuestionAnswer(answer: string, options: WrongQuestionOption[]): string {
  const option = options.find(item => item.label === answer.trim())
  return option ? `${option.label}. ${option.content}` : answer || '未作答'
}

/** Legacy correction compares strings. Preserve its authored encoding without adding or dropping selected labels. */
export function encodeLegacyMultiChoiceAnswer(selected: string[], options: WrongQuestionOption[], reference: string): string {
  const labels = options.map(option => option.label)
  const authored = reference.trim().toUpperCase()
  const order: string[] = authored.match(/[A-Z]/g) || []
  const gaps = authored.split(/[A-Z]/).slice(1, -1)
  if (!labels.length || labels.some(label => !/^[A-Z]$/.test(label))
    || !/^[A-Z](?:[^A-Z]*[A-Z])*$/.test(authored)
    || order.some(label => !labels.includes(label)) || new Set(order).size !== order.length
    || selected.some(label => !labels.includes(label)) || new Set(selected).size !== selected.length
    || gaps.some(gap => gap !== gaps[0] || !/^(?:[,，、;；]\s*|\s+)?$/.test(gap))) {
    throw new Error('wrong_question_unsupported_answer_format')
  }
  return [...order, ...labels.filter(label => !order.includes(label))]
    .filter(label => selected.includes(label)).join(gaps[0] || '')
}
