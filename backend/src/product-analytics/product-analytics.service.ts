import { BadRequestException, ForbiddenException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common'
import { Prisma, PrismaClient } from '@prisma/client'
import { DAY, analyticsWindow, dayStart, localDay, summarizeTestCenterFunnel, summarizeUsage, summarizeTiming, type TimingDay, type ActivityDay, type AnalyticsUser, type TestCenterBlockAction, type TestCenterFunnelRow } from './product-analytics.metrics'

export function canViewAnalytics(user: { activeRole?: string; permissions?: string[] } | undefined) {
  return !!user && (user.activeRole === 'admin_super' ||
    (['admin_authorized', 'admin_regular'].includes(user.activeRole || '') && !!user.permissions?.includes('product_analytics:view')))
}

type AnalyticsActor = { activeRole?: string; permissions?: string[] }
type AnalyticsEventActor = AnalyticsActor & { id: number }
type AnalyticsRange = { days?: string; startDate?: string; endDate?: string }
type LearnerSearch = { search?: string; page?: string }
type LearnerDetail = AnalyticsRange & { learnerId: number; page?: string }
type AnalyticsTransaction = Prisma.TransactionClient
const timestamp = (date: Date) => date.toISOString().slice(0, 23).replace('T', ' ')
export type { TestCenterBlockAction } from './product-analytics.metrics'

@Injectable()
export class ProductAnalyticsService {
  private readonly excluded = (process.env.PRODUCT_ANALYTICS_EXCLUDED_USER_IDS || '').split(',').map(Number).filter(n => Number.isSafeInteger(n) && n > 0)
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  /**
   * The external Interface of this module is intentionally intent-based:
   * students capture one event; administrators read a dashboard or one learner.
   * Range parsing, authorization, retention math and source reconciliation stay local.
   */
  async captureEvent(user: AnalyticsEventActor, body: unknown) {
    if (user.activeRole !== 'student') throw new ForbiddenException('仅学生可记录本人使用行为')
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('无效事件')
    const input = body as Record<string, unknown>
    if (Object.keys(input).some(k => !['eventId', 'module', 'action', 'questionId', 'usageId', 'activeSeconds'].includes(k)) ||
      typeof input.eventId !== 'string' || !/^[a-zA-Z0-9:_-]{16,100}$/.test(input.eventId) ||
      typeof input.module !== 'string' || typeof input.action !== 'string' ||
      !['ai_coach', 'wrong_book'].includes(input.module) ||
      !['module_viewed', 'question_viewed', 'coaching_opened', 'active_time'].includes(String(input.action))) throw new BadRequestException('无效事件')
    if (input.action === 'active_time') {
      if (typeof input.usageId !== 'string' || !/^[a-zA-Z0-9:_-]{16,100}$/.test(input.usageId) ||
        !Number.isSafeInteger(input.activeSeconds) || Number(input.activeSeconds) < 1 || Number(input.activeSeconds) > 15 || input.questionId !== undefined) throw new BadRequestException('无效计时事件')
    } else if (input.usageId !== undefined || input.activeSeconds !== undefined) throw new BadRequestException('无效计时属性')
    if (['question_viewed', 'coaching_opened'].includes(String(input.action))) {
      if (input.module !== 'wrong_book' || !Number.isSafeInteger(input.questionId) || Number(input.questionId) <= 0) throw new BadRequestException('无效错题事件')
      const owned = await this.prisma.wrongQuestion.count({ where: { id: Number(input.questionId), userId: user.id } })
      if (!owned) throw new ForbiddenException('无权访问该错题')
    } else if (input.questionId !== undefined) throw new BadRequestException('无效事件属性')
    if (this.excluded.includes(user.id)) return { accepted: false }
    // Server receipt time is authoritative for browser interactions; clients cannot backdate events.
    await this.prisma.$executeRaw`INSERT INTO product_analytics_events (user_id, event_id, module, action, usage_id, active_seconds)
      VALUES (${user.id}, ${input.eventId}, ${String(input.module)}, ${String(input.action)}, ${input.usageId === undefined ? null : String(input.usageId)}, ${input.activeSeconds === undefined ? 0 : Number(input.activeSeconds)})
      ON CONFLICT (user_id, event_id) DO NOTHING`
    return { accepted: true }
  }

  /** Internal-only telemetry for server-confirmed test-center blocks; no client can declare these outcomes. */
  async recordTestCenterBlocked(studentId: number, attemptId: string, action: TestCenterBlockAction) {
    if (!Number.isSafeInteger(studentId) || studentId < 1 || !/^[0-9a-f-]{36}$/i.test(attemptId) || !['deadline_blocked', 'save_conflict'].includes(action)) return
    if (this.excluded.includes(studentId)) return
    const eventAction = action === 'deadline_blocked' ? 'test_deadline_blocked' : 'test_save_conflict'
    await this.prisma.$executeRaw`INSERT INTO product_analytics_events (user_id, event_id, module, action)
      VALUES (${studentId}, ${`test-center:${attemptId}:${action}`}, 'test_center', ${eventAction})
      ON CONFLICT (user_id, event_id) DO NOTHING`
  }

  async readDashboard(user: AnalyticsActor, range: AnalyticsRange = {}) {
    this.requireAdministrator(user)
    this.validateRange(range)
    return this.prisma.$transaction(async tx => {
      const summary = await this.readSummary(tx, range)
      const previousRange = this.previousRange(summary)
      if (!previousRange) return { ...summary, comparison: null }
      const previous = await this.readSummary(tx, previousRange)
      return {
        ...summary,
        comparison: {
          startDate: previous.startDate,
          endDate: previous.endDate,
          newUsers: previous.newUsers,
          modules: previous.modules.map(item => ({
            module: item.module, users: item.users, actions: item.actions, timing: item.timing,
          })),
        },
      }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 20000 })
  }

  private previousRange(summary: { start: string; days: number; asOf: string }) {
    const currentStart = new Date(summary.start)
    const previousStart = new Date(currentStart.getTime() - summary.days * DAY)
    const earliest = new Date(dayStart(localDay(new Date(summary.asOf))).getTime() - 89 * DAY)
    if (previousStart < earliest) return null
    return {
      startDate: localDay(previousStart),
      endDate: localDay(new Date(currentStart.getTime() - DAY)),
    }
  }

  private async readSummary(tx: AnalyticsTransaction, range: AnalyticsRange, learnerId?: number) {
      const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT CURRENT_TIMESTAMP AT TIME ZONE 'UTC' AS now`
      const state = await tx.$queryRaw<{ startedAt: Date; timingStartedAt: Date | null }[]>`SELECT started_at AS "startedAt", timing_started_at AS "timingStartedAt" FROM product_analytics_collection WHERE id=1`
      if (!state.length) throw new ServiceUnavailableException('使用分析尚未启用')
      const collectedAt = state[0].startedAt
      let window: ReturnType<typeof analyticsWindow>
      try { window = analyticsWindow(now, range.days || '7', range.startDate, range.endDate) } catch (error) { throw new BadRequestException((error as Error).message) }
      const { start, cutoff, days } = window
      const coveredStart = new Date(Math.max(start.getTime(), collectedAt.getTime()))
      const startAt = timestamp(start), coveredStartAt = timestamp(coveredStart), cutoffAt = timestamp(cutoff)
      // Cleanup is isolated from learning writes and runs only on an authorized dashboard read.
      await tx.$executeRaw`DELETE FROM product_analytics_events WHERE received_at < ${timestamp(new Date(now.getTime() - 90 * DAY))}::timestamp`
      const exclusions = this.excluded.length ? Prisma.sql`AND u.id NOT IN (${Prisma.join(this.excluded)})` : Prisma.empty
      const students = Prisma.sql`EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=u.id AND r.name='student') AND u.status <> -1 ${exclusions} ${learnerId === undefined ? Prisma.empty : Prisma.sql`AND u.id=${learnerId}`}`
      const users = await tx.$queryRaw<AnalyticsUser[]>(Prisma.sql`SELECT u.id, u.created_at AS "createdAt" FROM users u
        WHERE ${students} AND u.created_at >= ${startAt}::timestamp AND u.created_at < ${cutoffAt}::timestamp`)
      const rows = await tx.$queryRaw<ActivityDay[]>(Prisma.sql`
        WITH activity AS (${this.activitySources(coveredStartAt, cutoffAt)})
        SELECT u.id AS "userId", u.created_at AS "createdAt", to_char(a.at + interval '8 hours', 'YYYY-MM-DD') AS day,
          a.module, a.action, count(*)::int AS count,
          bool_or(a.at >= u.created_at AND a.at < u.created_at + interval '24 hours') AS activated
        FROM activity a JOIN users u ON u.id=a.user_id WHERE ${students}
        GROUP BY u.id, u.created_at, day, a.module, a.action
        LIMIT 200001`)
      if (rows.length > 200000) throw new ServiceUnavailableException('统计样本过多，请选择更短的日期区间')
      const timingRows = await tx.$queryRaw<TimingDay[]>(Prisma.sql`
        SELECT e.user_id AS "userId", e.module, e.usage_id AS "usageId",
          to_char(e.received_at + interval '8 hours', 'YYYY-MM-DD') AS day, sum(e.active_seconds)::int AS seconds
        FROM product_analytics_events e JOIN users u ON u.id=e.user_id
        WHERE ${students} AND e.action='active_time' AND e.received_at >= ${coveredStartAt}::timestamp AND e.received_at < ${cutoffAt}::timestamp
        GROUP BY e.user_id, e.module, e.usage_id, day LIMIT 200001`)
      if (timingRows.length > 200000) throw new ServiceUnavailableException('计时样本过多，请缩短日期区间')
      const reliabilityRows = await tx.$queryRaw<Array<{ operation: string; outcome: string; count: number }>>(Prisma.sql`
        SELECT operation, outcome, count(*)::int AS count FROM ai_call_metrics
        WHERE created_at >= ${coveredStartAt}::timestamp AND created_at < ${cutoffAt}::timestamp
          AND (operation='coach_chat' OR operation IN ('recognition', 'learning_map', 'guidance', 'teachback') OR operation LIKE 'wrongbook_%')
        GROUP BY operation, outcome`)
      const reliability = (matches: (operation: string) => boolean) => reliabilityRows.reduce((total, row) => {
        if (!matches(row.operation)) return total
        if (row.outcome === 'success') total.success += row.count
        else if (row.outcome === 'failed') total.failed += row.count
        else if (row.outcome === 'cancelled') total.cancelled += row.count
        return total
      }, { success: 0, failed: 0, cancelled: 0 })
      const reliabilityByModule = {
        ai_coach: reliability(operation => operation === 'coach_chat'),
        wrong_book: reliability(operation => operation !== 'coach_chat'),
      }
      const testCenterRows = await tx.$queryRaw<TestCenterFunnelRow[]>(Prisma.sql`
        SELECT a.id::text AS "attemptId", a.student_id AS "userId", 'started' AS action
          FROM test_center_attempts a JOIN users u ON u.id=a.student_id
          WHERE ${students} AND a.started_at IS NOT NULL AND a.started_at >= ${coveredStartAt}::timestamp AND a.started_at < ${cutoffAt}::timestamp
        UNION ALL
        SELECT a.id::text, a.student_id, 'saved'
          FROM test_center_attempts a JOIN users u ON u.id=a.student_id
          WHERE ${students} AND a.started_at IS NOT NULL AND a.started_at >= ${coveredStartAt}::timestamp AND a.started_at < ${cutoffAt}::timestamp
        UNION ALL
        SELECT a.id::text, a.student_id, 'submitted'
          FROM test_center_attempts a JOIN users u ON u.id=a.student_id
          WHERE ${students} AND a.submitted_at IS NOT NULL AND a.submitted_at >= ${coveredStartAt}::timestamp AND a.submitted_at < ${cutoffAt}::timestamp
        UNION ALL
        SELECT a.id::text, a.student_id, 'published'
          FROM test_center_attempts a JOIN users u ON u.id=a.student_id
          WHERE ${students} AND a.reviewed_at IS NOT NULL AND a.reviewed_at >= ${coveredStartAt}::timestamp AND a.reviewed_at < ${cutoffAt}::timestamp
        UNION ALL
        SELECT e.event_id, e.user_id,
          CASE e.action WHEN 'test_deadline_blocked' THEN 'deadline_blocked' ELSE 'save_conflict' END
          FROM product_analytics_events e JOIN users u ON u.id=e.user_id
          WHERE ${students} AND e.module='test_center' AND e.action IN ('test_deadline_blocked', 'test_save_conflict')
            AND e.received_at >= ${coveredStartAt}::timestamp AND e.received_at < ${cutoffAt}::timestamp
        LIMIT 200001`)
      if (testCenterRows.length > 200000) throw new ServiceUnavailableException('测试中心统计样本过多，请缩短日期区间')
      const summary = summarizeUsage(users, rows, days, cutoff, collectedAt, start)
      const timing = summarizeTiming(timingRows)
      const timingByDay = new Map<string, TimingDay[]>()
      for (const row of timingRows) {
        const items = timingByDay.get(row.day) || []
        items.push(row); timingByDay.set(row.day, items)
      }
      return { ...summary, testCenter: summarizeTestCenterFunnel(testCenterRows), asOf: now.toISOString(), timingStartedAt: state[0].timingStartedAt?.toISOString() ?? null,
        modules: summary.modules.map(item => ({
          ...item,
          timing: timing.find(t => t.module === item.module)!,
          reliability: reliabilityByModule[item.module as 'ai_coach' | 'wrong_book'],
        })),
        trend: summary.trend.map(point => {
          const daily = summarizeTiming(timingByDay.get(point.date) || [])
          const covered = !!state[0].timingStartedAt && new Date(`${point.date}T00:00:00+08:00`).getTime() + DAY > state[0].timingStartedAt.getTime()
          return { ...point, timingCovered: covered, aiSeconds: daily[0].seconds, wrongSeconds: daily[1].seconds,
            aiVisits: daily[0].visits, wrongVisits: daily[1].visits }
        }) }
  }

  private activitySources(start: string, cutoff: string) {
    return Prisma.sql`
      SELECT s.user_id, m.created_at AS at, 'ai_coach' AS module, 'question_sent' AS action, 'v1:' || m.id AS ref
        FROM chat_messages m JOIN chat_sessions s ON s.id=m.session_id WHERE m.role='user' AND m.created_at >= ${start}::timestamp AND m.created_at < ${cutoff}::timestamp
      UNION ALL
      SELECT s.user_id, m.created_at, 'ai_coach', 'question_sent', 'v2:' || m.id
        FROM chat_messages_v2 m JOIN chat_sessions_v2 s ON s.id=m.session_id WHERE m.role='user' AND m.created_at >= ${start}::timestamp AND m.created_at < ${cutoff}::timestamp
      UNION ALL
      SELECT user_id, created_at, 'wrong_book', 'question_uploaded', 'upload:' || id FROM wrong_questions
        WHERE source_type='student_upload' AND created_at >= ${start}::timestamp AND created_at < ${cutoff}::timestamp
      UNION ALL
      SELECT user_id, received_at, module, action, event_id FROM product_analytics_events
        WHERE action <> 'active_time' AND received_at >= ${start}::timestamp AND received_at < ${cutoff}::timestamp`
  }

  private requireAdministrator(user: AnalyticsActor) {
    if (!canViewAnalytics(user)) throw new ForbiddenException('无客户使用分析权限')
  }

  private pageNumber(value = '1') {
    if (!/^[1-9]\d{0,4}$/.test(value)) throw new BadRequestException('无效页码')
    return Number(value)
  }

  private validateRange(range: AnalyticsRange) {
    try { analyticsWindow(new Date(), range.days || '7', range.startDate, range.endDate) }
    catch (error) { throw new BadRequestException((error as Error).message) }
  }

  async findLearners(user: AnalyticsActor, query: LearnerSearch = {}) {
    this.requireAdministrator(user)
    const search = query.search || '', pageInput = query.page || '1'
    if (typeof search !== 'string' || search.length > 60) throw new BadRequestException('搜索内容过长')
    const page = this.pageNumber(pageInput)
    const items = await this.prisma.user.findMany({
      where: { status: { not: -1 }, id: { notIn: this.excluded }, roles: { some: { role: { name: 'student' } } },
        ...(search.trim() ? { OR: [{ name: { contains: search.trim(), mode: 'insensitive' as const } }, { username: { contains: search.trim(), mode: 'insensitive' as const } }] } : {}) },
      select: { id: true, name: true, username: true, createdAt: true }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * 20, take: 21,
    })
    return { items: items.slice(0, 20), page, hasMore: items.length > 20 }
  }

  async readLearner(user: AnalyticsActor, query: LearnerDetail) {
    this.requireAdministrator(user)
    const { learnerId, startDate, endDate, page: pageInput = '1' } = query
    this.validateRange(query)
    const page = this.pageNumber(pageInput)
    if (!Number.isSafeInteger(learnerId) || learnerId < 1) throw new BadRequestException('无效用户')
    return this.prisma.$transaction(async tx => {
      const learner = await tx.user.findFirst({ where: { id: learnerId, status: { not: -1 }, roles: { some: { role: { name: 'student' } } } },
        select: { id: true, name: true, username: true, createdAt: true } })
      if (!learner || this.excluded.includes(learnerId)) throw new ForbiddenException('该用户不在分析范围内')
      const summary = await this.readSummary(tx, { days: '7', startDate, endDate }, learnerId)
      const start = new Date(Math.max(new Date(summary.start).getTime(), new Date(summary.collectedAt).getTime()))
      const cutoff = new Date(Math.min(dayStart(summary.endDate).getTime() + DAY, new Date(summary.observedThrough).getTime()))
      const startAt = timestamp(start), cutoffAt = timestamp(cutoff)
      const records = await tx.$queryRaw<Array<{ module: string; action: string; at: Date; endedAt: Date; seconds: number }>>(Prisma.sql`
      WITH activity AS (${this.activitySources(startAt, cutoffAt)}), records AS (
        SELECT module, action, at, at AS ended_at, 0 AS seconds, ref FROM activity WHERE user_id=${learnerId}
        UNION ALL
        SELECT module, 'active_time', min(received_at), max(received_at), sum(active_seconds)::int, usage_id
          FROM product_analytics_events WHERE user_id=${learnerId} AND action='active_time' AND received_at >= ${startAt}::timestamp AND received_at < ${cutoffAt}::timestamp
          GROUP BY module, usage_id
      ) SELECT module, action, at, ended_at AS "endedAt", seconds FROM records ORDER BY at DESC, action, ref LIMIT 51 OFFSET ${(page - 1) * 50}`)
      return { learner, summary, records: records.slice(0, 50), page, hasMore: records.length > 50 }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 20000 })
  }
}
