import { BadRequestException, ForbiddenException, Inject, Injectable } from '@nestjs/common'
import { Prisma, PrismaClient } from '@prisma/client'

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
    const range = Prisma.sql`created_at >= ${since} AND created_at <= ${asOf}`
    const filter = Prisma.sql`${range} ${query.operation ? Prisma.sql`AND operation = ${query.operation}` : Prisma.empty} ${query.model ? Prisma.sql`AND model_code = ${query.model}` : Prisma.empty} ${query.traceId ? Prisma.sql`AND details->>'traceId' = ${query.traceId}` : Prisma.empty}`
    const [groups, recent, options] = await this.prisma.$transaction([
      this.prisma.$queryRaw(Prisma.sql`SELECT operation, model_code AS "modelCode", provider, route, streaming,
        count(*)::int AS count, count(*) FILTER (WHERE outcome = 'success')::int AS succeeded,
        count(*) FILTER (WHERE outcome = 'failed')::int AS failed, count(*) FILTER (WHERE outcome = 'cancelled')::int AS cancelled,
        round(avg(elapsed_ms))::int AS "averageMs", percentile_disc(0.95) WITHIN GROUP (ORDER BY elapsed_ms)::int AS "p95Ms",
        percentile_disc(0.95) WITHIN GROUP (ORDER BY first_content_ms)::int AS "firstContentP95Ms",
        round(avg(first_content_ms))::int AS "firstContentMs", count(first_content_ms)::int AS "firstContentSamples",
        percentile_disc(0.95) WITHIN GROUP (ORDER BY (details->>'firstFrameMs')::int)
          FILTER (WHERE operation = 'coach_client_chat' AND outcome = 'success')::int AS "firstFrameP95Ms",
        count(*) FILTER (WHERE operation = 'coach_client_chat' AND outcome = 'success' AND details->>'firstFrameMs' IS NOT NULL)::int AS "firstFrameSamples"
        FROM ai_call_metrics WHERE ${filter} GROUP BY operation, model_code, provider, route, streaming ORDER BY count(*) DESC LIMIT 200`),
      this.prisma.$queryRaw(Prisma.sql`SELECT id, operation, model_code AS "modelCode", provider, route, streaming, outcome,
        details, elapsed_ms AS "elapsedMs", first_content_ms AS "firstContentMs", created_at AS "createdAt"
        FROM ai_call_metrics WHERE ${filter} ORDER BY created_at DESC, id DESC LIMIT 50`),
      this.prisma.$queryRaw(Prisma.sql`SELECT DISTINCT operation, model_code AS "modelCode" FROM ai_call_metrics WHERE ${range} ORDER BY operation, "modelCode" LIMIT 500`),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
    return { asOf, since, days, groups, recent, options }
  }
}
