import { Body, Controller, Inject, Param, Post, Query, Req, Res } from '@nestjs/common'
import { requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { QUESTION_AUTHORING_OWNER, type QuestionAuthoringOwner } from '../learning-core/content/implementation/question-authoring-owner'
import { LearningCoreError } from '../learning-core/public/v1'

type NoStoreResponse = { setHeader(name: string, value: string): void }

/** Thin teacher HTTP adapter; authorization, ownership, state, and idempotency stay in QuestionAuthoring. */
@ActiveRole('teacher')
@Controller('teacher')
export class TeacherQuestionAuthoringController {
  constructor(@Inject(QUESTION_AUTHORING_OWNER) private readonly authoring: QuestionAuthoringOwner) {}

  @Post('questions/:questionId/publish')
  async publish(
    @Param('questionId') questionId: unknown,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    response.setHeader('Cache-Control', 'private, no-store')
    try {
      const actor = this.teacher(req)
      const input = this.command(body)
      this.emptyQuery(query)
      return await this.authoring.publishDraft({
        actor,
        questionRef: `question:${this.positivePathId(questionId)}`,
        classRef: `class:${input.classId}`,
        bindingRef: `course-content-binding:${input.bindingId}`,
        courseRef: `course:${input.courseId}`,
        expectedContentVersion: input.expectedContentVersion,
        context: requiredLearningCoreCommandHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private teacher(req: any): { actorId: `teacher:${number}`; role: 'teacher' } {
    if (req?.user?.activeRole !== 'teacher' || !Number.isSafeInteger(req.user.id) || req.user.id < 1) {
      throw new LearningCoreError('forbidden', '仅当前教师身份可发布题目')
    }
    return { actorId: `teacher:${req.user.id}`, role: 'teacher' }
  }

  private command(value: unknown): { classId: number; courseId: number; bindingId: string; expectedContentVersion: number } {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) this.invalid()
    const body = value as Record<string, unknown>
    const keys = Object.keys(body)
    if (keys.length !== 4 || !keys.every(key => ['classId', 'courseId', 'bindingId', 'expectedContentVersion'].includes(key))) this.invalid()
    const classId = this.positiveId(body.classId)
    const courseId = this.positiveId(body.courseId)
    const expectedContentVersion = this.positiveId(body.expectedContentVersion)
    if (typeof body.bindingId !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(body.bindingId)) this.invalid()
    return { classId, courseId, bindingId: body.bindingId, expectedContentVersion }
  }

  private emptyQuery(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value as Record<string, unknown>).length !== 0) this.invalid()
  }

  private positiveId(value: unknown): number {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) this.invalid()
    return value
  }

  private positivePathId(value: unknown): number {
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) this.invalid()
    const parsed = Number(value)
    if (!Number.isSafeInteger(parsed)) this.invalid()
    return parsed
  }

  private invalid(): never {
    throw new LearningCoreError('invalid_command', '教师题目发布请求无效')
  }
}
