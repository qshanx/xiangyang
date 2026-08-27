/**
 * 学生学习时区与本地日期的纯计算。
 *
 * 首期没有个人时区设置，统一解析为 Asia/Shanghai；解析结果必须写入计划版本，
 * 不得用 UTC 零点代替业务日界。
 */

export const DEFAULT_LEARNING_TIMEZONE = 'Asia/Shanghai'

export function resolveLearningTimezone(): string {
  return DEFAULT_LEARNING_TIMEZONE
}

/** 返回某一时刻在指定 IANA 时区下的本地日期（YYYY-MM-DD）。 */
export function localDateInTimezone(at: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(at)
  const part = (type: string) => parts.find(entry => entry.type === type)?.value || ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

/** 返回指定时区下某个本地日期的 UTC 起止瞬间 [start, end)。 */
export function localDayBoundsUtc(
  localDate: string,
  timezone: string,
): { start: Date; end: Date } {
  const matched = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate)
  if (!matched) throw new Error(`invalid local date: ${localDate}`)
  const [, year, month, day] = matched
  const naiveUtc = Date.UTC(Number(year), Number(month) - 1, Number(day))
  // 先以零偏移估算该时区在目标日期附近的偏移，再用结果复核一次，
  // 保证 Asia/Shanghai 等无夏令时时区以及有夏令时的时区都落在正确日界。
  const offset = timezoneOffsetMs(new Date(naiveUtc), timezone)
  const start = new Date(naiveUtc - offset)
  const refinedOffset = timezoneOffsetMs(start, timezone)
  const refinedStart = new Date(naiveUtc - refinedOffset)
  return { start: refinedStart, end: new Date(refinedStart.getTime() + 24 * 3600 * 1000) }
}

function timezoneOffsetMs(at: Date, timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at)
  const part = (type: string) => Number(parts.find(entry => entry.type === type)?.value || 0)
  const asUtc = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour') === 24 ? 0 : part('hour'),
    part('minute'),
    part('second'),
  )
  return asUtc - Math.floor(at.getTime() / 1000) * 1000
}
