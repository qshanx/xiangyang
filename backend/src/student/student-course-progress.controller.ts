import { randomUUID } from 'node:crypto'
import { Body, Controller, Inject, Post, Req } from '@nestjs/common'
import {
  LEARNER_COURSE_PROGRESS,
  LearningCoreError,
  type LearnerCourseProgress,
  type LearnerCourseProgressOutcome,
} from '../learning-core/public/v1'
import { throwLearningCoreHttpException } from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

type LegacyStudyRecordBody = {
  courseId: number
  lessonId: number
  durationMinutes: number
}

@ActiveRole('student')
@Controller('student')
export class StudentCourseProgressController {
  constructor(
    @Inject(LEARNER_COURSE_PROGRESS) private readonly progress: LearnerCourseProgress,
  ) {}

  @Post('study-records')
  async createStudyRecord(@Body() body: LegacyStudyRecordBody, @Req() req: any) {
    try {
      if (!req.user?.roles?.includes('student')) {
        throw new LearningCoreError('forbidden', '仅学生可完成本人课时')
      }
      const requestId = this.readHeader(req, 'x-request-id') || randomUUID()
      const outcome = await this.progress.complete({
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: {
          requestId,
          idempotencyKey: this.readHeader(req, 'idempotency-key') || requestId,
          correlationId: this.readHeader(req, 'x-correlation-id') || requestId,
          occurredAt: new Date().toISOString(),
        },
        lessonRef: `lesson:${body.lessonId}`,
        durationMinutes: body.durationMinutes || 15,
      })
      return this.toLegacyResponse(outcome)
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private toLegacyResponse(outcome: LearnerCourseProgressOutcome) {
    const response = {
      message: outcome.completion === 'created' ? '学习记录已保存' : '学习记录已更新',
      ...(outcome.completion === 'updated' ? { existing: true } : {}),
      progress: outcome.progress,
      nextLessonId: outcome.nextLessonRef
        ? this.readRefId(outcome.nextLessonRef, 'lesson')
        : null,
    }
    return response
  }

  private readHeader(req: any, name: string): string | undefined {
    const value = req?.headers?.[name]
    return Array.isArray(value) ? value[0] : value
  }

  private readRefId(ref: string, prefix: string): number {
    const match = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(ref)
    if (!match || !Number.isSafeInteger(Number(match[1]))) {
      throw new LearningCoreError('dependency_unavailable', '课时完成返回了无效引用')
    }
    return Number(match[1])
  }
}
