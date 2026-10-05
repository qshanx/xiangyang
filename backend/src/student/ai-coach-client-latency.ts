import { BadRequestException } from '@nestjs/common'

const tracePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export const coachLatencyTrace = (value: unknown): value is string => typeof value === 'string' && tracePattern.test(value)
const milestones = ['sessionReadyMs', 'headersMs', 'firstContentMs', 'firstFrameMs'] as const
type CoachClientLatency = { traceId: string; mode: 'ordinary' | 'learning'; outcome: 'success' | 'failed' | 'cancelled' | 'timeout'; fallback: boolean;
  sessionReadyMs: number | null; headersMs: number | null; firstContentMs: number | null; firstFrameMs: number | null; elapsedMs: number }

/** Accept only bounded timing fields; never persist arbitrary client content. */
export function clientCoachLatency(body: any): CoachClientLatency {
  if (!body || !coachLatencyTrace(body.traceId) || !['ordinary', 'learning'].includes(body.mode)
      || !['success', 'failed', 'cancelled', 'timeout'].includes(body.outcome)
      || typeof body.fallback !== 'boolean' || !Number.isInteger(body.elapsedMs)
      || body.elapsedMs < 0 || body.elapsedMs > 600_000
      || !Number.isInteger(body.sessionReadyMs)
      || milestones.some(key => body[key] != null && (!Number.isInteger(body[key]) || body[key] < 0
        || body[key] > body.elapsedMs + (key === 'firstFrameMs' ? 1000 : 0)))
      || (body.headersMs != null && body.headersMs < body.sessionReadyMs)
      || (body.firstContentMs != null && body.firstContentMs < (body.headersMs ?? body.sessionReadyMs))
      || (body.firstFrameMs != null && (body.firstContentMs == null || body.firstFrameMs < body.firstContentMs))) {
    throw new BadRequestException('耗时记录格式不正确')
  }
  return { traceId: body.traceId as string, mode: body.mode as 'ordinary' | 'learning',
    outcome: body.outcome as 'success' | 'failed' | 'cancelled' | 'timeout', fallback: body.fallback as boolean,
    ...Object.fromEntries(milestones.map(key => [key, body[key] ?? null])), elapsedMs: body.elapsedMs as number } as CoachClientLatency
}
