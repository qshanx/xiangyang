export const progressLabels = {
  not_started: '待开始', guide: '学习讲解中', explain: '费曼讲解中',
  practice: '变式练习中', review: '待完成反思', complete: '流程已完成', unknown: '历史进度无法还原',
} as const
export const practiceLabels = { passed: '练习已通过', needs_review: '仍需巩固', unverified: '待验证' } as const
const practiceBasisLabels = {
  variant_passed: '本轮变式练习已达到通过条件。', variant_failed: '本轮变式练习未达到通过条件。',
  dialogue_passed: '对话练习连续独立答对两道，达到本轮通过条件。',
  dialogue_needs_review: '对话练习已结束，本轮尚未达到独立作答通过条件。',
} as const
export type ProgressItem = {
  key: string; subject: string; knowledgePoint: string | null; stage: keyof typeof progressLabels
  uploadedInPeriod: boolean; processedInPeriod: boolean; completedInPeriod: boolean; lastActivityAt: string | null
  practiceResult: keyof typeof practiceLabels
  knowledgePointSource: 'curriculum' | 'ai' | 'unavailable'
  practiceBasis: keyof typeof practiceBasisLabels | null
}
export function practiceExplanation(item: Pick<ProgressItem, 'practiceResult' | 'practiceBasis'>) {
  if (item.practiceResult === 'unverified') return '尚无足够的练习判定记录。'
  if (item.practiceBasis) return practiceBasisLabels[item.practiceBasis]
  return item.practiceResult === 'passed' ? '记录显示练习已通过，未保存详细判定依据。' : '记录显示练习未通过，未保存详细判定依据。'
}
export function parentNextStep(item: ProgressItem): string | null {
  if (item.practiceResult === 'needs_review') return '提醒孩子回看讲解，再练习巩固。'
  if (item.stage === 'unknown') return '历史步骤记录不足，先与孩子确认学习进展。'
  if (item.stage === 'review') return '练习已通过，还有学习反思未完成。'
  if (item.stage === 'not_started') return '提醒孩子开始这道错题的学习。'
  if (item.stage === 'guide') return '继续学习讲解，弄清这道题的解题思路。'
  if (item.stage === 'explain') return '让孩子继续用自己的话讲清解题思路。'
  if (item.stage === 'practice') return '继续完成变式练习，验证是否会做。'
  return item.practiceResult === 'unverified' ? '练习依据不足，后续复习时再验证。' : null
}
export function summarizePractice(items: Pick<ProgressItem, 'practiceResult'>[]) {
  const counts = { passed: 0, needs_review: 0, unverified: 0 }
  for (const item of items) counts[item.practiceResult]++
  return counts
}
export type ProgressReport = {
  period: { from: string; to: string; asOf: string; timezone: string }; generatedAt: string; coverage: 'complete' | 'partial'
  summary: { uploaded: number; processed: number | null; completed: number | null; unfinished: number | null }
  items: ProgressItem[]; backlog: ProgressItem[]; unclassified: ProgressItem[]
  confirmedSummary?: { processed: number; completed: number; unfinished: number }
  legacyItems: LegacyProgressItem[]
}
export type LegacyProgressItem = Pick<ProgressItem, 'key' | 'subject' | 'knowledgePoint' | 'knowledgePointSource' | 'stage' | 'practiceResult' | 'practiceBasis'>
export function summarizeLegacy(items: LegacyProgressItem[]) {
  return { ...summarizePractice(items), completed: items.filter(i => i.stage === 'complete').length }
}
export const shanghaiToday = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
export function previousDate(date: string, days: number) { return new Date(Date.parse(`${date}T00:00:00Z`) - days * 86400000).toISOString().slice(0, 10) }
export function dateRangeError(from: string, to: string, today = shanghaiToday()) {
  const valid = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s
  if (!valid(from) || !valid(to)) return '请选择完整的起止日期'
  if (from > to) return '开始日期不能晚于结束日期'
  if (to > today) return '不能选择未来日期'
  if (Date.parse(to) - Date.parse(from) >= 90 * 86400000) return '每次最多查看 90 天'
  return ''
}
export function decodeProgressReport(input: any, from: string, to: string): ProgressReport {
  const value = input?.data?.data ?? input?.data ?? input
  const number = (n: unknown) => Number.isSafeInteger(n) && (n as number) >= 0
  const date = (s: unknown) => typeof s === 'string' && Number.isFinite(Date.parse(s))
  const item = (x: any) => x && typeof x.key === 'string' && typeof x.subject === 'string'
    && (x.knowledgePoint === null || typeof x.knowledgePoint === 'string') && Object.prototype.hasOwnProperty.call(progressLabels, x.stage)
    && (x.practiceResult === undefined || Object.prototype.hasOwnProperty.call(practiceLabels, x.practiceResult))
    && (x.knowledgePointSource === undefined || ['curriculum', 'ai', 'unavailable'].includes(x.knowledgePointSource))
    && (x.practiceBasis == null || Object.prototype.hasOwnProperty.call(practiceBasisLabels, x.practiceBasis))
    && ['uploadedInPeriod', 'processedInPeriod', 'completedInPeriod'].every(k => typeof x[k] === 'boolean')
    && (x.lastActivityAt === null || date(x.lastActivityAt))
  if (!value || value.period?.from !== from || value.period?.to !== to || value.period?.timezone !== 'Asia/Shanghai'
    || !date(value.period?.asOf) || !date(value.generatedAt) || !['complete', 'partial'].includes(value.coverage)
    || !number(value.summary?.uploaded) || !['processed', 'completed', 'unfinished'].every(k => number(value.summary?.[k]) || value.coverage === 'partial' && value.summary?.[k] === null)
    || !['items', 'backlog', 'unclassified'].every(k => Array.isArray(value[k]) && value[k].every(item))) throw new Error('invalid_progress_report')
  const normalize = (x: any): ProgressItem => ({ ...x, practiceResult: x.practiceResult ?? 'unverified',
    knowledgePointSource: x.knowledgePointSource ?? (x.knowledgePoint ? 'curriculum' : 'unavailable'), practiceBasis: x.practiceBasis ?? null })
  if (value.confirmedSummary !== undefined && !['processed', 'completed', 'unfinished'].every(k => number(value.confirmedSummary?.[k]))) throw new Error('invalid_confirmed_summary')
  const legacyItems = value.legacyItems ?? []
  if (!Array.isArray(legacyItems) || !legacyItems.every(x => item({ ...x, uploadedInPeriod: false, processedInPeriod: false, completedInPeriod: false, lastActivityAt: null }))) throw new Error('invalid_legacy_progress')
  return { ...value, items: value.items.map(normalize), backlog: value.backlog.map(normalize), unclassified: value.unclassified.map(normalize), legacyItems: legacyItems.map(normalize) }
}
