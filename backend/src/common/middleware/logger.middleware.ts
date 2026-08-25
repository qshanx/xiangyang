import { Injectable, NestMiddleware, Logger } from '@nestjs/common'
import { Request, Response, NextFunction } from 'express'

@Injectable()
export class RequestLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP')

  use(request: Request, response: Response, next: NextFunction) {
    const { method, originalUrl } = request
    const startTime = Date.now()

    response.on('finish', () => {
      const { statusCode } = response
      const duration = Date.now() - startTime
      const compatibilityRoute = readCompatibilityAiRoute(originalUrl)
      const compatibilityLabel = compatibilityRoute
        ? ` compat_ai_route=${compatibilityRoute}`
        : ''
      const message = `${method} ${originalUrl} → ${statusCode} (${duration}ms)${compatibilityLabel}`

      if (statusCode >= 500) {
        this.logger.error(message)
      } else if (statusCode >= 400) {
        this.logger.warn(message)
      } else {
        this.logger.log(message)
      }
    })

    next()
  }
}

/**
 * 兼容入口仅写入聚合标签，不记录用户、请求体或查询参数；运营可据此验证某条
 * 兼容链路是否仍有真实调用，再决定是否删除。
 */
export function readCompatibilityAiRoute(originalUrl: string): 'student_ai_v1' | 'student_ai_v2' | undefined {
  const pathname = originalUrl.split('?', 1)[0]
  if (pathname.startsWith('/api/student-v2/')) return 'student_ai_v2'
  if (pathname.startsWith('/api/student/chat-sessions')) return 'student_ai_v1'
  return undefined
}
