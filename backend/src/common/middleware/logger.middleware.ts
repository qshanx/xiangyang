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

      if (statusCode >= 500) {
        this.logger.error(`${method} ${originalUrl} → ${statusCode} (${duration}ms)`)
      } else if (statusCode >= 400) {
        this.logger.warn(`${method} ${originalUrl} → ${statusCode} (${duration}ms)`)
      } else {
        this.logger.log(`${method} ${originalUrl} → ${statusCode} (${duration}ms)`)
      }
    })

    next()
  }
}
