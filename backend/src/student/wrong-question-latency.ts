import { BadRequestException } from '@nestjs/common'

export const latencyTrace = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
export function messageKind(message: unknown) {
  if (typeof message !== 'string') return 'other'
  if (/^(明白了|懂了|知道了|好的|好|我学会了|理解了)[。！!\s]*$/.test(message.trim())) return 'acknowledgement'
  if (/^我的选择[:：]/.test(message)) return 'card_answer'
  return message.trim().length <= 20 ? 'short_message' : 'long_message'
}
/** Durations use a monotonic clock; raw student content is never retained. */
export class WrongQuestionLatency {
  private readonly started: number
  readonly times: Record<string, number> = {}
  readonly context: Record<string, unknown>
  constructor(traceId: string, stage: string, kind: string, private readonly now = () => performance.now()) {
    this.started = now(); this.context = { traceId, stage, messageKind: kind }
  }
  elapsed() { return Math.max(0, Math.round(this.now() - this.started)) }
  mark(name: string) { if (this.times[name] === undefined) this.times[name] = this.elapsed() }
  add(name: string, duration: number) { this.times[name] = (this.times[name] || 0) + Math.max(0, Math.round(duration)) }
  details() { return { ...this.context, ...this.times } }
}
export function clientLatency(body: any) {
  const keys = ['prepareMs', 'headersMs', 'acceptedMs', 'firstContentMs', 'elapsedMs']
  if (!body || !latencyTrace(body.traceId) || !['guide', 'explain', 'practice', 'review'].includes(body.stage) ||
      !['success', 'failed', 'cancelled', 'timeout'].includes(body.outcome) ||
      !['acknowledgement', 'card_answer', 'short_message', 'long_message', 'other'].includes(body.messageKind) ||
      (body.streaming !== undefined && typeof body.streaming !== 'boolean') ||
      !Number.isInteger(body.elapsedMs) || body.elapsedMs < 0 || body.elapsedMs > 600_000 ||
      keys.some(key => body[key] !== null && body[key] !== undefined && (!Number.isInteger(body[key]) || body[key] < 0 || body[key] > body.elapsedMs))) throw new BadRequestException('耗时记录格式不正确')
  return { traceId: body.traceId as string, stage: body.stage as string, messageKind: body.messageKind as string, outcome: body.outcome as string,
    prepareMs: body.prepareMs ?? null, headersMs: body.headersMs ?? null, acceptedMs: body.acceptedMs ?? null, firstContentMs: body.firstContentMs ?? null, elapsedMs: body.elapsedMs as number, streaming: body.streaming ?? true }
}
