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
  feature_disabled: HttpStatus.NOT_FOUND,
  invalid_command: HttpStatus.BAD_REQUEST,
  textbook_selection_required: HttpStatus.CONFLICT,
  forbidden: HttpStatus.FORBIDDEN,
  access_revoked: HttpStatus.FORBIDDEN,
  not_found: HttpStatus.NOT_FOUND,
  source_version_changed: HttpStatus.CONFLICT,
  source_preview_unavailable: HttpStatus.UNPROCESSABLE_ENTITY,
  invalid_range: HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE,
  unsupported_assessment_kind: HttpStatus.CONFLICT,
  invalid_state: HttpStatus.CONFLICT,
  idempotency_conflict: HttpStatus.CONFLICT,
  dependency_unavailable: HttpStatus.SERVICE_UNAVAILABLE,
}

export function throwLearningCoreHttpException(error: unknown): never {
  if (!(error instanceof LearningCoreError)) throw error
  throw new HttpException({
    code: error.code,
    message: error.message,
    ...(error.details ? { details: error.details } : {}),
  }, statusByCode[error.code])
}

export async function learningCoreHttpResponse<T>(call: () => T | Promise<T>): Promise<T> {
  try {
    return await call()
  } catch (error) {
    throwLearningCoreHttpException(error)
  }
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

/** New commands that persist independent state must never silently mint a retry key. */
export function requiredLearningCoreCommandHttpContext(req: any): CommandContext {
  const context = learningCoreHttpContext(req)
  const idempotencyKey = readHeader(req, 'idempotency-key')
  if (typeof idempotencyKey !== 'string' || idempotencyKey.trim().length === 0 || idempotencyKey.length > 100) {
    throw new HttpException({ code: 'invalid_command', message: '必须提供有效的 Idempotency-Key' }, HttpStatus.BAD_REQUEST)
  }
  return { ...context, idempotencyKey }
}

function readHeader(req: any, name: string): string | undefined {
  const value = req?.headers?.[name]
  return Array.isArray(value) ? value[0] : value
}
