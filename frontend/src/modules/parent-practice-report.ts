export type PracticeReport = {
  period: { from: string; until: string }; generatedAt: string; coverage: 'complete' | 'partial'
  summary: { practiced: number; corrected: number; needsPractice: number; variantOnly: number }
  items: Array<{ subject: string; knowledgePoint: string | null; correction: 'correct' | 'incorrect' | 'unrecorded'; variant: { answered: number; correct: number }; lastPracticedAt: string }>
}

export function unwrap(value: any): any { return value?.data?.data ?? value?.data ?? value }
export function decodePracticeReport(value: unknown): PracticeReport {
  const v = unwrap(value)
  const count = (n: unknown) => Number.isSafeInteger(n) && (n as number) >= 0
  const date = (s: unknown) => typeof s === 'string' && Number.isFinite(Date.parse(s))
  if (!v || !date(v.period?.from) || !date(v.period?.until) || !date(v.generatedAt)
    || Date.parse(v.period.from) > Date.parse(v.period.until)
    || !['complete', 'partial'].includes(v.coverage) || !Array.isArray(v.items)
    || !v.summary || !['practiced', 'corrected', 'needsPractice', 'variantOnly'].every(key => count(v.summary[key]))) throw new Error('invalid_report')
  const items = v.items.map((item: any) => {
    if (typeof item?.subject !== 'string' || !item.subject.trim()
      || !(item.knowledgePoint === null || typeof item.knowledgePoint === 'string')
      || !['correct', 'incorrect', 'unrecorded'].includes(item.correction)
      || !count(item.variant?.answered) || !count(item.variant?.correct) || item.variant.correct > item.variant.answered
      || !date(item.lastPracticedAt) || Date.parse(item.lastPracticedAt) < Date.parse(v.period.from)
      || Date.parse(item.lastPracticedAt) > Date.parse(v.period.until)) throw new Error('invalid_report_item')
    return { subject: item.subject, knowledgePoint: item.knowledgePoint, correction: item.correction,
      variant: { answered: item.variant.answered, correct: item.variant.correct }, lastPracticedAt: item.lastPracticedAt }
  })
  const summary = { practiced: items.length, corrected: items.filter((i: any) => i.correction === 'correct').length,
    needsPractice: items.filter((i: any) => i.correction === 'incorrect').length, variantOnly: items.filter((i: any) => i.correction === 'unrecorded').length }
  if (Object.entries(summary).some(([key, n]) => v.summary[key] !== n)) throw new Error('invalid_report_totals')
  return { period: { from: v.period.from, until: v.period.until }, generatedAt: v.generatedAt, coverage: v.coverage, summary, items }
}
