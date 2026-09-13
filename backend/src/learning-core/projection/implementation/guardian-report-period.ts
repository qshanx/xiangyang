import { LearningCoreError } from '../../public/v1/errors'
import type { GuardianReportDates } from '../public/v1/guardian-progress-report'

export function guardianReportPeriod(input: Partial<GuardianReportDates> = {}, now = new Date()) {
  const today = new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10)
  const from = input.from ?? today, to = input.to ?? today
  const fail = () => { throw new LearningCoreError('invalid_range', '请选择有效日期，时间范围最长 90 天且不能晚于今天') }
  const day = (s: string) => {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return fail()
    const n = Date.parse(`${s}T00:00:00Z`)
    if (!Number.isFinite(n) || new Date(n).toISOString().slice(0, 10) !== s) return fail()
    return n - 8 * 3600000
  }
  if ((input.from === undefined) !== (input.to === undefined)) fail()
  const start = day(from), end = day(to) + 86400000 - 1
  if (from > to || to > today || end - start >= 90 * 86400000) fail()
  return { from, to, start, cutoff: Math.min(end, now.getTime()), historical: to < today }
}
