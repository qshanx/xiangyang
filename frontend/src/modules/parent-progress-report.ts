export const progressLabels = {
  not_started: '待开始', guide: '学习讲解中', explain: '费曼讲解中',
  practice: '变式练习中', review: '待完成反思', complete: '流程已完成', unknown: '历史进度无法还原',
} as const
export const practiceLabels = { passed: '练习已通过', needs_review: '仍需巩固', unverified: '待验证' } as const
export type ProgressItem = {
  key: string; subject: string; knowledgePoint: string | null; stage: keyof typeof progressLabels
  uploadedInPeriod: boolean; processedInPeriod: boolean; completedInPeriod: boolean; lastActivityAt: string | null
  practiceResult: keyof typeof practiceLabels
}
export function summarizePractice(items: ProgressItem[]) {
  const counts = { passed: 0, needs_review: 0, unverified: 0 }
  for (const item of items) counts[item.practiceResult]++
  return counts
}
export type ProgressReport = {
  period: { from: string; to: string; asOf: string; timezone: string }; generatedAt: string; coverage: 'complete' | 'partial'
  summary: { uploaded: number; processed: number | null; completed: number | null; unfinished: number | null }
  items: ProgressItem[]; backlog: ProgressItem[]; unclassified: ProgressItem[]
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
    && ['uploadedInPeriod', 'processedInPeriod', 'completedInPeriod'].every(k => typeof x[k] === 'boolean')
    && (x.lastActivityAt === null || date(x.lastActivityAt))
  if (!value || value.period?.from !== from || value.period?.to !== to || value.period?.timezone !== 'Asia/Shanghai'
    || !date(value.period?.asOf) || !date(value.generatedAt) || !['complete', 'partial'].includes(value.coverage)
    || !number(value.summary?.uploaded) || !['processed', 'completed', 'unfinished'].every(k => number(value.summary?.[k]) || value.coverage === 'partial' && value.summary?.[k] === null)
    || !['items', 'backlog', 'unclassified'].every(k => Array.isArray(value[k]) && value[k].every(item))) throw new Error('invalid_progress_report')
  const normalize = (x: any): ProgressItem => ({ ...x, practiceResult: x.practiceResult ?? 'unverified' })
  return { ...value, items: value.items.map(normalize), backlog: value.backlog.map(normalize), unclassified: value.unclassified.map(normalize) }
}
