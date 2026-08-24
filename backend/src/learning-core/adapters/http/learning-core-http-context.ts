import { randomUUID } from 'node:crypto'
import type { LearningAccessContext } from '../../public/v1'

export function learningCoreHttpContext(req: any): LearningAccessContext {
  const requestId = readHeader(req, 'x-request-id') || randomUUID()
  return {
    requestId,
    correlationId: readHeader(req, 'x-correlation-id') || requestId,
    occurredAt: new Date().toISOString(),
  }
}

function readHeader(req: any, name: string): string | undefined {
  const value = req?.headers?.[name]
  return Array.isArray(value) ? value[0] : value
}
