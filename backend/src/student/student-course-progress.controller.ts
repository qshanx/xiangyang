import { randomUUID } from 'node:crypto'
import { Body, Controller, Inject, Param, Post, Req } from '@nestjs/common'
import {
  LEARNER_COURSE_PROGRESS,
  LearningCoreError,
  type LearnerCourseProgress,
  type LearnerCourseProgressOutcome,
} from '../learning-core/public/v1'
import { requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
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

  @Post('learning-lessons/:lessonRef/complete')
  async completeCanonicalLesson(@Param('lessonRef') lessonRef: string, @Body() body: unknown, @Req() req: any) {
    try {
      if (req?.user?.activeRole !== 'student' || !Number.isSafeInteger(req.user.id) || req.user.id < 1) {
        throw new LearningCoreError('forbidden', '仅学生可完成本人课时')
      }
      const canonicalLessonRef = this.parseCanonicalLessonRef(lessonRef)
      if (!this.isCanonicalBody(body)) {
        throw new LearningCoreError('invalid_command', '课时完成请求格式错误')
      }
      const outcome = await this.progress.complete({
        actor: { actorId: `student:${req.user.id}`, role: 'student' },
        context: requiredLearningCoreCommandHttpContext(req),
        lessonRef: canonicalLessonRef,
        expectedLessonSourceVersion: body.expectedLessonSourceVersion,
        expectedProgressVersion: body.expectedProgressVersion,
      })
      return {
        schemaVersion: 1,
        courseRef: outcome.courseRef,
        lessonRef: outcome.lessonRef,
        status: outcome.status,
        completion: outcome.completion,
        completedAt: outcome.completedAt,
        creditedDurationMinutes: outcome.durationMinutes,
        lessonSourceVersion: outcome.lessonSourceVersion,
        progressVersion: outcome.progressVersion,
        progress: outcome.progress,
        ...(outcome.nextLessonRef ? { nextLessonRef: outcome.nextLessonRef } : {}),
      }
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

  private isCanonicalBody(value: unknown): value is {
    schemaVersion: 1
    expectedLessonSourceVersion: string
    expectedProgressVersion: string
  } {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
    const body = value as Record<string, unknown>
    return Object.keys(body).length === 3
      && body.schemaVersion === 1
      && this.isVersion(body.expectedLessonSourceVersion)
      && this.isVersion(body.expectedProgressVersion)
  }

  private parseCanonicalLessonRef(value: string): string {
    const match = typeof value === 'string' ? /^lesson:([1-9]\d*)$/.exec(value) : null
    const id = Number(match?.[1])
    if (!match || !Number.isSafeInteger(id) || `lesson:${id}` !== value) {
      throw new LearningCoreError('invalid_command', '课时引用格式错误')
    }
    return value
  }

  private readRefId(ref: string, prefix: string): number {
    const match = new RegExp(`^${prefix}:([1-9]\\d*)$`).exec(ref)
    if (!match || !Number.isSafeInteger(Number(match[1]))) {
      throw new LearningCoreError('dependency_unavailable', '课时完成返回了无效引用')
    }
    return Number(match[1])
  }

  private isVersion(value: unknown): value is string {
    return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
  }
}
