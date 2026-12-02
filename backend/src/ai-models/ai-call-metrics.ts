import { Logger } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'

export const CONFIGURED_COACH_CHAT = 'configured_coach_chat'

export type CallIdentity = { operation: string; modelCode: string; provider: string; route: 'configured_endpoint' | 'provider_default' | 'gateway' }
export type CallObservation = CallIdentity & { streaming: boolean; outcome: 'success' | 'failed' | 'cancelled'; elapsedMs: number; firstContentMs: number | null; details?: Record<string, unknown> }
const logger = new Logger('AiCallMetrics')

/** A failed observation must never replace the model result or leak provider errors. */
export async function recordAiCall(prisma: PrismaClient, row: CallObservation): Promise<void> {
  try {
    if (row.details) {
      await prisma.$executeRaw`INSERT INTO ai_call_metrics (operation, model_code, provider, route, streaming, outcome, elapsed_ms, first_content_ms, created_at, details)
        VALUES (${row.operation}, ${row.modelCode.slice(0, 200)}, ${row.provider.slice(0, 80)}, ${row.route}, ${row.streaming}, ${row.outcome}, ${row.elapsedMs}, ${row.firstContentMs}, ${new Date()}, ${JSON.stringify(row.details)}::jsonb) ON CONFLICT DO NOTHING`
      return
    }
    await prisma.$executeRaw`INSERT INTO ai_call_metrics (operation, model_code, provider, route, streaming, outcome, elapsed_ms, first_content_ms, created_at)
      VALUES (${row.operation}, ${row.modelCode.slice(0, 200)}, ${row.provider.slice(0, 80)}, ${row.route}, ${row.streaming}, ${row.outcome}, ${row.elapsedMs}, ${row.firstContentMs}, ${new Date()})`
  } catch { logger.warn('AI_CALL_METRIC_WRITE_FAILED') }
}

export function callIdentity(operation: string, model: { modelCode: string; provider: string; apiEndpoint?: string | null }, gateway = false): CallIdentity {
  return { operation, modelCode: model.modelCode, provider: model.provider, route: gateway ? 'gateway' : model.apiEndpoint ? 'configured_endpoint' : 'provider_default' }
}

export async function measureAiCall<T>(prisma: PrismaClient, identity: CallIdentity, work: () => Promise<T>, signal?: AbortSignal, details?: Record<string, unknown>): Promise<T> {
  const started = performance.now()
  let outcome: CallObservation['outcome'] = 'failed'
  try { const result = await work(); outcome = typeof result === 'string' && (!result.trim() || result === '（模型返回为空）') ? 'failed' : 'success'; return result }
  finally { if (signal?.aborted) outcome = 'cancelled'; await recordAiCall(prisma, { ...identity, streaming: false, outcome, elapsedMs: Math.round(performance.now() - started), firstContentMs: null, details }) }
}

export async function* measureAiStream(prisma: PrismaClient, identity: CallIdentity, work: () => AsyncIterable<string>, signal?: AbortSignal, details?: Record<string, unknown>): AsyncGenerator<string> {
  const started = performance.now()
  let outcome: CallObservation['outcome'] = 'cancelled'
  let firstContentMs: number | null = null
  try {
    for await (const content of work()) {
      const hasContent = identity.operation === CONFIGURED_COACH_CHAT ? content.trim().length > 0 : Boolean(content)
      if (hasContent && firstContentMs === null) firstContentMs = Math.round(performance.now() - started)
      yield content
    }
    outcome = firstContentMs === null ? 'failed' : 'success'
  } catch (error) { outcome = signal?.aborted ? 'cancelled' : 'failed'; throw error }
  finally { await recordAiCall(prisma, { ...identity, streaming: true, outcome, elapsedMs: Math.round(performance.now() - started), firstContentMs, details }) }
}
