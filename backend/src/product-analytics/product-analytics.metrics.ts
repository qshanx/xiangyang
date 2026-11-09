export const DAY = 86_400_000
export const localDay = (date: Date) => new Date(date.getTime() + 8 * 3600_000).toISOString().slice(0, 10)
export const dayStart = (day: string) => new Date(`${day}T00:00:00+08:00`)
export type AnalyticsUser = { id: number; createdAt: Date }
export type ActivityDay = {
  userId: number; createdAt: Date; day: string; module: string; action: string
  count: number; activated: boolean
}

export function analyticsWindow(now: Date, requestedDays = '7', from?: string, through?: string) {
  const today = dayStart(localDay(now))
  const parse = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('请选择有效的起止日期')
    const date = dayStart(value)
    if (!Number.isFinite(date.getTime()) || localDay(date) !== value) throw new Error('请选择有效的起止日期')
    return date
  }
  let start: Date, end: Date
  if (from !== undefined || through !== undefined) {
    if (typeof from !== 'string' || typeof through !== 'string') throw new Error('请同时选择开始和结束日期')
    start = parse(from); end = parse(through)
  } else {
    if (!['7', '30'].includes(requestedDays)) throw new Error('请选择最近 7 天或 30 天，或指定起止日期')
    start = new Date(today.getTime() - (Number(requestedDays) - 1) * DAY); end = today
  }
  if (start > end) throw new Error('开始日期不能晚于结束日期')
  if (end > today) throw new Error('结束日期不能晚于今天')
  if (start.getTime() < today.getTime() - 89 * DAY) throw new Error('仅支持最近 90 天内的日期')
  return { start, endDate: localDay(end), days: Math.round((end.getTime() - start.getTime()) / DAY) + 1,
    cutoff: new Date(Math.min(end.getTime() + DAY, now.getTime())) }
}

export function summarizeUsage(users: AnalyticsUser[], rows: ActivityDay[], days: number, now: Date, collectedAt: Date,
  start = new Date(dayStart(localDay(now)).getTime() - (days - 1) * DAY)) {
  const timeline = Array.from({ length: days }, (_, index) => {
    const date = localDay(new Date(start.getTime() + index * DAY))
    return { date, newUsers: users.filter(u => localDay(u.createdAt) === date).length,
      covered: dayStart(date).getTime() + DAY > collectedAt.getTime(),
      aiUsers: new Set<number>(), wrongUsers: new Set<number>(), newActive: new Set<number>(), existingActive: new Set<number>() }
  })
  const usable = rows.filter(r => r.action !== 'module_viewed')
  const usedDays = new Set(usable.map(r => `${r.userId}:${r.day}`))
  const activatedIds = new Set(usable.filter(r => r.activated).map(r => r.userId))
  const coveredUsers = users.filter(u => u.createdAt >= collectedAt)
  const eligible = coveredUsers.filter(u => u.createdAt.getTime() + DAY <= now.getTime())
  const activated = eligible.filter(u => activatedIds.has(u.id))
  const activationCohort = coveredUsers.filter(u => activatedIds.has(u.id))
  const retention = (offset: number) => {
    const mature = activationCohort.filter(u => dayStart(localDay(u.createdAt)).getTime() + (offset + 1) * DAY <= now.getTime())
    const returned = mature.filter(u => usedDays.has(`${u.id}:${localDay(new Date(dayStart(localDay(u.createdAt)).getTime() + offset * DAY))}`))
    return { users: returned.length, eligible: mature.length, pending: activationCohort.length - mature.length,
      rate: mature.length ? returned.length / mature.length : null }
  }
  for (const r of usable) {
    const point = timeline.find(p => p.date === r.day)
    if (!point) continue
    ;(r.module === 'ai_coach' ? point.aiUsers : point.wrongUsers).add(r.userId)
    ;(r.createdAt >= start ? point.newActive : point.existingActive).add(r.userId)
  }
  return {
    days, startDate: localDay(start), endDate: localDay(new Date(start.getTime() + (days - 1) * DAY)),
    observedThrough: now.toISOString(), start: start.toISOString(), asOf: now.toISOString(), collectedAt: collectedAt.toISOString(),
    newUsers: users.length,
    activation: { users: activated.length, eligible: eligible.length, pending: coveredUsers.length - eligible.length,
      uncovered: users.length - coveredUsers.length, rate: eligible.length ? activated.length / eligible.length : null },
    retention: { day1: retention(1), day7: retention(7) },
    modules: ['ai_coach', 'wrong_book'].map(module => {
      const moduleRows = rows.filter(r => r.module === module)
      const activity = moduleRows.filter(r => r.action !== 'module_viewed')
      const activeUsers = new Set(activity.map(r => r.userId))
      const views = moduleRows.filter(r => r.action === 'module_viewed')
      const actionCount = (action: string) => moduleRows.filter(r => r.action === action).reduce((sum, r) => sum + r.count, 0)
      const perUserDays = new Map<number, Set<string>>()
      for (const r of activity) {
        if (!perUserDays.has(r.userId)) perUserDays.set(r.userId, new Set())
        perUserDays.get(r.userId)!.add(r.day)
      }
      const activeDays = [...perUserDays.values()].reduce((sum, dates) => sum + dates.size, 0)
      return { module, users: activeUsers.size, visits: views.reduce((sum, r) => sum + r.count, 0),
        visitors: new Set(views.map(r => r.userId)).size,
        actions: activity.reduce((sum, r) => sum + r.count, 0),
        averageDays: activeUsers.size ? activeDays / activeUsers.size : null,
        repeatUsers: [...perUserDays.values()].filter(dates => dates.size >= 2).length,
        newUsers: new Set(activity.filter(r => r.createdAt >= start).map(r => r.userId)).size,
        questions: actionCount('question_sent'), uploads: actionCount('question_uploaded'),
        details: actionCount('question_viewed'), coaching: actionCount('coaching_opened') }
    }),
    trend: timeline.map(({ aiUsers, wrongUsers, newActive, existingActive, ...p }) => ({ ...p,
      aiUsers: aiUsers.size, wrongUsers: wrongUsers.size, newActive: newActive.size, existingActive: existingActive.size })),
  }
}


export type TimingDay = { userId: number; module: string; usageId: string; day: string; seconds: number }
export function summarizeTiming(rows: TimingDay[]) {
  return ['ai_coach', 'wrong_book'].map(module => {
    const records = rows.filter(row => row.module === module)
    const users = new Set(records.map(row => row.userId)).size
    const visits = new Set(records.map(row => `${row.userId}:${row.usageId}`)).size
    const seconds = records.reduce((sum, row) => sum + row.seconds, 0)
    return { module, users, visits, seconds, averageSeconds: visits ? seconds / visits : null,
      secondsPerUser: users ? seconds / users : null, visitsPerUser: users ? visits / users : null }
  })
}

export type ExperienceAnswerRow = {
  module: string; entry: string; count: number
  success: number; failed: number; cancelled: number
  firstContentP50: number | null; firstContentP90: number | null
  elapsedP50: number | null; elapsedP90: number | null
}
export type ExperienceRenderRow = { module: string; entry: string; metric: string; count: number; p50: number | null; p90: number | null }

/** Client-perceived answer and render timings are experience observations, not user actions. */
export function summarizeExperience(answers: ExperienceAnswerRow[], renders: ExperienceRenderRow[]) {
  return {
    answers: answers.map(row => ({ ...row, successRate: row.count ? row.success / row.count : null })),
    renders,
  }
}

export type TestCenterFunnelAction = 'started' | 'submitted' | 'published' | 'deadline_blocked' | 'save_conflict'
export type TestCenterBlockAction = Extract<TestCenterFunnelAction, 'deadline_blocked' | 'save_conflict'>
export type TestCenterFunnelRow = { attemptId: string; userId: number; action: TestCenterFunnelAction }

const testCenterStages = [
  { action: 'started', label: '开始作答（首次保存）' },
  { action: 'submitted', label: '提交试卷' },
  { action: 'published', label: '教师公布结果' },
] as const
const testCenterBlocks = [
  { action: 'deadline_blocked', label: '截止后保存被拒' },
  { action: 'save_conflict', label: '并发保存冲突' },
] as const

/** One test attempt is the cohort unit; all rows are deduplicated before aggregation. */
export function summarizeTestCenterFunnel(rows: TestCenterFunnelRow[]) {
  const attemptIds = (action: TestCenterFunnelAction) => new Set(rows.filter(row => row.action === action).map(row => row.attemptId))
  const started = attemptIds('started')
  const submitted = attemptIds('submitted')
  const studentsFor = (action: TestCenterFunnelAction) => new Set(rows.filter(row => row.action === action).map(row => row.userId))
  return {
    sample: { attempts: started.size, students: studentsFor('started').size },
    inProgress: [...started].filter(id => !submitted.has(id)).length,
    stages: testCenterStages.map(stage => {
      const attempts = attemptIds(stage.action)
      return { ...stage, attempts: attempts.size, rate: started.size ? attempts.size / started.size : null }
    }),
    blocked: testCenterBlocks.map(block => {
      const attempts = attemptIds(block.action)
      return { ...block, attempts: attempts.size, students: studentsFor(block.action).size }
    }),
  }
}
