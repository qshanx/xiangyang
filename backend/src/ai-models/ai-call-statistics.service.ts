import { BadRequestException, ForbiddenException, Inject, Injectable } from '@nestjs/common'
import { Prisma, PrismaClient } from '@prisma/client'
import { CONFIGURED_COACH_CHAT } from './ai-call-metrics'

export function assertStatisticsAccess(user: { roles?: string[] } | undefined) {
  if (!user?.roles?.some(role => role.startsWith('admin_'))) throw new ForbiddenException('仅管理员可查看 AI 调用统计')
}

@Injectable()
export class AiCallStatisticsService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async read(query: { days?: string; operation?: string; model?: string; traceId?: string }) {
    if ([query.days, query.operation, query.model, query.traceId].some(value => value !== undefined && typeof value !== 'string')) throw new BadRequestException('统计筛选参数不合法')
    if (query.traceId && !/^[0-9a-f-]{36}$/i.test(query.traceId)) throw new BadRequestException('请求编号不合法')
    const days = Number(query.days || 7)
    if (![1, 7, 30].includes(days) || (query.model?.length || 0) > 200 || (query.operation?.length || 0) > 40) throw new BadRequestException('统计筛选参数不合法')
    const asOf = new Date()
    const since = new Date(asOf.getTime() - days * 86400000)
    const observations = Prisma.sql`WITH observations AS (
      SELECT id, operation, model_code, provider, route, streaming, outcome,
        CASE WHEN operation = ${CONFIGURED_COACH_CHAT} THEN NULL ELSE details END AS details,
        elapsed_ms, first_content_ms, created_at, false AS timed_out FROM public.ai_call_metrics
      UNION ALL
      SELECT -id AS id, CASE source WHEN 'client' THEN 'coach_client_chat' ELSE 'coach_server_chat' END AS operation,
        mode AS model_code, 'internal' AS provider, 'provider_default' AS route, true AS streaming,
        outcome, jsonb_strip_nulls(jsonb_build_object(
          'traceId', trace_id, 'sessionId', session_id, 'mode', mode,
          'outcome', CASE WHEN timed_out THEN 'timeout' ELSE outcome END,
          'fallback', fallback, 'sessionReadyMs', session_ready_ms, 'headersMs', headers_ms,
          'firstContentMs', first_content_ms, 'firstFrameMs', first_frame_ms, 'elapsedMs', elapsed_ms
        )) AS details, elapsed_ms, first_content_ms, created_at, timed_out
      FROM telemetry.journey_latency WHERE journey = 'ai_coach_chat'
    )`
    const range = Prisma.sql`created_at >= ${since} AND created_at <= ${asOf}`
    const filter = Prisma.sql`${range} ${query.operation ? Prisma.sql`AND operation = ${query.operation}` : Prisma.empty} ${query.model ? Prisma.sql`AND model_code = ${query.model}` : Prisma.empty} ${query.traceId ? Prisma.sql`AND details->>'traceId' = ${query.traceId}` : Prisma.empty}`
    const [groups, recent, options] = await this.prisma.$transaction([
      this.prisma.$queryRaw(Prisma.sql`${observations} SELECT operation, model_code AS "modelCode", provider, route, streaming,
        count(*)::int AS count, count(*) FILTER (WHERE outcome = 'success')::int AS succeeded,
        count(*) FILTER (WHERE outcome = 'failed')::int AS failed, count(*) FILTER (WHERE outcome = 'cancelled')::int AS cancelled,
        count(*) FILTER (WHERE timed_out)::int AS "timedOut",
        round(avg(elapsed_ms))::int AS "averageMs", percentile_disc(0.95) WITHIN GROUP (ORDER BY elapsed_ms)::int AS "p95Ms",
        percentile_disc(0.95) WITHIN GROUP (ORDER BY first_content_ms)::int AS "firstContentP95Ms",
        round(avg(first_content_ms))::int AS "firstContentMs", count(first_content_ms)::int AS "firstContentSamples",
        percentile_disc(0.95) WITHIN GROUP (ORDER BY (details->>'firstFrameMs')::int)
          FILTER (WHERE operation = 'coach_client_chat' AND outcome = 'success')::int AS "firstFrameP95Ms",
        count(*) FILTER (WHERE operation = 'coach_client_chat' AND outcome = 'success' AND details->>'firstFrameMs' IS NOT NULL)::int AS "firstFrameSamples"
        FROM observations WHERE ${filter} GROUP BY operation, model_code, provider, route, streaming ORDER BY count(*) DESC LIMIT 200`),
      this.prisma.$queryRaw(Prisma.sql`${observations} SELECT id, operation, model_code AS "modelCode", provider, route, streaming, outcome,
        details, elapsed_ms AS "elapsedMs", first_content_ms AS "firstContentMs", created_at AS "createdAt", timed_out AS "timedOut"
        FROM observations WHERE ${filter} ORDER BY created_at DESC, id DESC LIMIT 50`),
      this.prisma.$queryRaw(Prisma.sql`${observations} SELECT DISTINCT operation, model_code AS "modelCode" FROM observations WHERE ${range} ORDER BY operation, "modelCode" LIMIT 500`),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
    return { asOf, since, days, groups, recent, options }
  }
}
