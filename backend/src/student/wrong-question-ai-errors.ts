import { ServiceUnavailableException } from '@nestjs/common'
import { ModelCompletionError } from '../rag/llm.service'
import { ChatCompletionError } from '../learning-core/ports/chat-completion.port'

export class WrongQuestionAnalysisUnavailableError extends ServiceUnavailableException {
  constructor(
    message: string,
    readonly failure = 'invalid_response',
    readonly upstreamStatus?: number,
    readonly responseFormat?: ModelCompletionError['responseFormat'],
    readonly modelDiagnostic?: { modelId: number; endpointKind: 'chat_completions' | 'other'; htmlCategory?: ModelCompletionError['htmlCategory'] },
  ) {
    super({
      code: 'wrong_question_ai_unavailable',
      message,
      errors: { failure, ...(upstreamStatus !== undefined ? { upstreamStatus } : {}), ...(responseFormat ? { responseFormat } : {}), ...(modelDiagnostic ? { modelDiagnostic } : {}) },
    })
  }
}

/** One decision shared by structured requests and streams; domain repair stays with teaching. */
export function canTryNextWrongQuestionModel(error: unknown, content = '', signal?: AbortSignal): boolean {
  if (content || signal?.aborted || !(error instanceof WrongQuestionAnalysisUnavailableError)) return false
  if (error.upstreamStatus === 401 || error.upstreamStatus === 403) return false
  if (error.failure === 'upstream_http' || error.failure === 'upstream_rejected') {
    return error.upstreamStatus === 429 || (error.upstreamStatus !== undefined && error.upstreamStatus >= 500)
  }
  return ['model_unconfigured', 'model_not_available', 'timeout', 'first_content_timeout', 'upstream_timeout',
    'upstream_unavailable', 'gateway_request_failed', 'connection_or_response'].includes(error.failure)
}

export function wrongQuestionRequestError(error: unknown): WrongQuestionAnalysisUnavailableError {
  if (error instanceof WrongQuestionAnalysisUnavailableError) return error
  const failure = error instanceof ChatCompletionError ? error.code
    : error instanceof ModelCompletionError ? error.failure
    : error instanceof SyntaxError ? 'invalid_provider_response'
    : error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name) ? 'timeout'
    : error instanceof TypeError ? 'connection_or_response' : 'request_failed'
  return new WrongQuestionAnalysisUnavailableError('AI 分析暂时不可用，请稍后重试。', failure,
    error instanceof ChatCompletionError ? error.status : error instanceof ModelCompletionError ? error.upstreamStatus : undefined,
    error instanceof ModelCompletionError ? error.responseFormat : undefined)
}
