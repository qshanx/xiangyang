import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common'
import { Request, Response } from 'express'

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name)

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp()
    const response = ctx.getResponse<Response>()
    const request = ctx.getRequest<Request>()
    if (/^\/api\/parent\/children\/[^/]+\/learning-calendar(?:\/|$)/.test(request.path)) {
      response.setHeader('Cache-Control', 'private, no-store')
    }

    let status = HttpStatus.INTERNAL_SERVER_ERROR
    let message = '服务器内部错误'
    let errors: any = undefined
    let errorCode: string | undefined
    let retryable: boolean | undefined
    let retryAfterSeconds: number | undefined
    let recoveryAction: { code: 'return_to_lesson'; lessonRef: string } | { code: 'return_to_wrong_book' } | undefined

    if (exception instanceof HttpException) {
      status = exception.getStatus()
      const res = exception.getResponse()

      if (typeof res === 'string') {
        message = res
      } else if (typeof res === 'object') {
        const obj = res as any
        message = obj.message || message
        errors = obj.errors
        if (typeof obj.code === 'string') errorCode = obj.code
        if (typeof obj.retryable === 'boolean') retryable = obj.retryable
        if (Number.isInteger(obj.retryAfterSeconds) && obj.retryAfterSeconds > 0 && obj.retryAfterSeconds <= 3600) {
          retryAfterSeconds = obj.retryAfterSeconds
        }
        const action = obj.details?.recoveryAction
        if (action?.code === 'return_to_lesson'
          && typeof action.lessonRef === 'string'
          && /^lesson:[1-9]\d*$/.test(action.lessonRef)) {
          recoveryAction = { code: 'return_to_lesson', lessonRef: action.lessonRef }
        } else if (action?.code === 'return_to_wrong_book') {
          recoveryAction = { code: 'return_to_wrong_book' }
        }
      }
    }

    // 处理 class-validator 的错误数组
    if (Array.isArray(message) && message.length > 0) {
      errors = message
      const firstErr = message[0]
      message = '请求参数校验失败: ' + (typeof firstErr === 'string' ? firstErr : JSON.stringify(firstErr))
      this.logger.error('Validation failed for ' + request.method + ' ' + request.url)
      for (const err of message) {
        this.logger.error('  [VALIDATION] ' + (typeof err === 'string' ? err : JSON.stringify(err)))
      }
    }

    // 输出完整错误堆栈
    if (exception instanceof Error) {
      this.logger.error(
        request.method + ' ' + request.url + ' → ' + status + ': ' + message,
        exception.stack,
      )
      console.error('=== FULL ERROR STACK ===', exception.stack)
    } else {
      this.logger.error(
        request.method + ' ' + request.url + ' → ' + status + ': ' + message,
      )
    }

    response.status(status).json({
      code: status,
      errorCode,
      message,
      data: null,
      errors,
      ...(retryable === undefined ? {} : { retryable }),
      ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }),
      ...(recoveryAction ? { details: { recoveryAction } } : {}),
      timestamp: new Date().toISOString(),
      path: request.url,
    })
  }
}
