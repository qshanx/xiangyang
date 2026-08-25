import { HttpException, HttpStatus } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import {
  LearningCoreError,
  type LearningAccessContext,
  type LearningCoreErrorCode,
} from '../learning-core/public/v1'
import type { CommandContext } from '../learning-core/public/v1/learning-unit.interface'

const statusByCode: Record<LearningCoreErrorCode, number> = {
  unauthenticated: HttpStatus.UNAUTHORIZED,
  invalid_command: HttpStatus.BAD_REQUEST,
  forbidden: HttpStatus.FORBIDDEN,
  not_found: HttpStatus.NOT_FOUND,
  invalid_state: HttpStatus.CONFLICT,
  idempotency_conflict: HttpStatus.CONFLICT,
  dependency_unavailable: HttpStatus.SERVICE_UNAVAILABLE,
}

export function throwLearningCoreHttpException(error: unknown): never {
  if (!(error instanceof LearningCoreError)) throw error
  throw new HttpException({ code: error.code, message: error.message }, statusByCode[error.code])
}

export function learningCoreHttpContext(req: any): LearningAccessContext {
  const requestId = readHeader(req, 'x-request-id') || randomUUID()
  return {
    requestId,
    correlationId: readHeader(req, 'x-correlation-id') || requestId,
    occurredAt: new Date().toISOString(),
  }
}

export function learningCoreCommandHttpContext(req: any): CommandContext {
  const context = learningCoreHttpContext(req)
  return {
    ...context,
    idempotencyKey: readHeader(req, 'idempotency-key') || context.requestId,
  }
}

function readHeader(req: any, name: string): string | undefined {
  const value = req?.headers?.[name]
  return Array.isArray(value) ? value[0] : value
}
