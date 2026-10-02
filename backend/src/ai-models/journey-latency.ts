import { Logger } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'

export type JourneyLatencyObservation = {
  source: 'client' | 'server'
  traceId: string
  sessionId: number
  mode: 'ordinary' | 'learning'
  outcome: 'success' | 'failed' | 'cancelled'
  timedOut?: boolean
  fallback?: boolean
  sessionReadyMs?: number | null
  headersMs?: number | null
  firstContentMs: number | null
  firstFrameMs?: number | null
  elapsedMs: number
}

const logger = new Logger('JourneyLatency')

/** Best effort: a telemetry write must not delay or change a chat response. */
export async function recordJourneyLatency(prisma: PrismaClient, row: JourneyLatencyObservation): Promise<void> {
  try {
    await prisma.$executeRaw`INSERT INTO telemetry.journey_latency
      (journey, source, trace_id, session_id, mode, outcome, timed_out, fallback,
       session_ready_ms, headers_ms, first_content_ms, first_frame_ms, elapsed_ms, created_at)
      VALUES ('ai_coach_chat', ${row.source}, ${row.traceId}::uuid, ${row.sessionId}, ${row.mode},
        ${row.outcome}, ${row.timedOut ?? false}, ${row.fallback ?? null},
        ${row.sessionReadyMs ?? null}, ${row.headersMs ?? null}, ${row.firstContentMs},
        ${row.firstFrameMs ?? null}, ${row.elapsedMs}, ${new Date()}) ON CONFLICT DO NOTHING`
  } catch { logger.warn('JOURNEY_LATENCY_WRITE_FAILED') }
}
