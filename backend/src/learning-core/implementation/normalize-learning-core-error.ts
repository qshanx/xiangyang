import { LearningCoreError, type LearningCoreErrorCode } from '../public/v1'

const publicCodes = new Set<LearningCoreErrorCode>([
  'unauthenticated',
  'forbidden',
  'invalid_command',
  'not_found',
  'source_version_changed',
  'source_preview_unavailable',
  'invalid_state',
  'idempotency_conflict',
  'dependency_unavailable',
])

export function normalizeLearningCoreError(error: unknown): LearningCoreError {
  if (error instanceof LearningCoreError) return error

  const candidate = error as {
    code?: unknown
    message?: unknown
    getResponse?: () => unknown
    getStatus?: () => number
  }
  const response = typeof candidate?.getResponse === 'function'
    ? candidate.getResponse()
    : undefined
  const details = response && typeof response === 'object'
    ? response as { code?: unknown; errorCode?: unknown; message?: unknown }
    : undefined
  const status = typeof candidate?.getStatus === 'function' ? candidate.getStatus() : undefined
  const declaredCode = [details?.errorCode, details?.code, candidate?.code]
    .find((code): code is string => typeof code === 'string')
  const code = isPublicCode(declaredCode)
    ? declaredCode
    : mapHttpStatus(status)
  const message = typeof details?.message === 'string'
    ? details.message
    : typeof response === 'string'
      ? response
      : typeof candidate?.message === 'string'
        ? candidate.message
        : '学习服务暂时不可用'

  return new LearningCoreError(code, message)
}

function isPublicCode(code: string | undefined): code is LearningCoreErrorCode {
  return Boolean(code && publicCodes.has(code as LearningCoreErrorCode))
}

function mapHttpStatus(status: number | undefined): LearningCoreErrorCode {
  if (status === 401) return 'unauthenticated'
  if (status === 403) return 'forbidden'
  if (status === 404) return 'not_found'
  if (status === 409) return 'idempotency_conflict'
  if (status === 400 || status === 422) return 'invalid_command'
  return 'dependency_unavailable'
}
