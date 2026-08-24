import { HttpException, HttpStatus } from '@nestjs/common'
import { LearningCoreError, type LearningCoreErrorCode } from '../../public/v1'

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
