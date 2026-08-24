import { Controller, Get, Inject, Req } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import {
  LEARNING_PROJECTION,
  LearningCoreError,
  type LearningProjection,
} from '../learning-core/public/v1'
import { throwLearningCoreHttpException } from '../learning-core/adapters/http/learning-core-http-error'

@Controller('student')
export class StudentLearningProjectionController {
  constructor(
    @Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection,
  ) {}

  @Get('learning-insight')
  async getLearningInsight(@Req() req: any) {
    const requestId = this.readHeader(req, 'x-request-id') || randomUUID()
    try {
      if (!req.user?.roles?.includes('student')) {
        throw new LearningCoreError('forbidden', '仅学生可读取本人学习画像')
      }
      return await this.projection.read({
        view: 'learner_insight',
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        learnerRef: `student:${req.user.id}`,
        context: {
          requestId,
          correlationId: this.readHeader(req, 'x-correlation-id') || requestId,
          occurredAt: new Date().toISOString(),
        },
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private readHeader(req: any, name: string): string | undefined {
    const value = req?.headers?.[name]
    return Array.isArray(value) ? value[0] : value
  }
}
