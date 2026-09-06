import { Body, Controller, Get, Inject, Param, Post, Req } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { throwLearningCoreHttpException } from '../common/learning-core-http'
import { LearningCoreError } from '../learning-core/public/v1'
import { LessonFiveStepProgressHandler } from '../learning-core/five-step/implementation/lesson-five-step-progress-handler'
import { PrismaLessonFiveStepStore } from '../learning-core/five-step/adapters/prisma-lesson-five-step-store'

/**
 * Student-only HTTP edge for the lesson five-step progress spine
 * (issue #530). Every step transition is validated server-side.
 */
export const LESSON_FIVE_STEP_PROGRESS = 'LESSON_FIVE_STEP_PROGRESS'

export function createLessonFiveStepProgress(prisma: any) {
  return new LessonFiveStepProgressHandler(new PrismaLessonFiveStepStore(prisma))
}

@ActiveRole('student')
@Controller('student')
export class StudentLessonFiveStepController {
  constructor(
    @Inject(LESSON_FIVE_STEP_PROGRESS) private readonly progress: LessonFiveStepProgressHandler,
  ) {}

  @Get('learning-lessons/:lessonRef/five-step')
  async read(@Param('lessonRef') lessonRef: string, @Req() req: any) {
    try {
      const lessonId = numericLessonRef(lessonRef)
      return await this.progress.read({ learnerId: this.learnerId(req), lessonId })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-lessons/:lessonRef/five-step/steps/:step/enter')
  async enter(@Param('lessonRef') lessonRef: string, @Param('step') step: string, @Body() body: unknown, @Req() req: any) {
    try {
      return await this.progress.enter({
        learnerId: this.learnerId(req),
        lessonId: numericLessonRef(lessonRef),
        step: positiveInt(step, 'step'),
        expectedRevision: revisionField(body),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-lessons/:lessonRef/five-step/steps/:step/complete')
  async complete(@Param('lessonRef') lessonRef: string, @Param('step') step: string, @Body() body: unknown, @Req() req: any) {
    try {
      return await this.progress.completeStep({
        learnerId: this.learnerId(req),
        lessonId: numericLessonRef(lessonRef),
        step: positiveInt(step, 'step'),
        expectedRevision: revisionField(body),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-lessons/:lessonRef/five-step/pre-class/not-applicable')
  async markPreClassNotApplicable(@Param('lessonRef') lessonRef: string, @Body() body: unknown, @Req() req: any) {
    try {
      return await this.progress.markPreClassNotApplicable({
        learnerId: this.learnerId(req),
        lessonId: numericLessonRef(lessonRef),
        expectedRevision: revisionField(body),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private learnerId(req: any) {
    const id = req?.user?.id
    if (!Number.isSafeInteger(id) || id < 1) throw new LearningCoreError('unauthenticated', '登录状态无效')
    return id
  }
}

function numericLessonRef(value: string) {
  const match = /^lesson:([1-9]\d*)$/.exec(value ?? '')
  if (!match) throw new LearningCoreError('invalid_command', '课时引用不合法')
  return Number(match[1])
}

function positiveInt(value: string, field: string) {
  if (!/^[1-9]\d*$/.test(value ?? '')) throw new LearningCoreError('invalid_command', `${field} 不合法`)
  return Number(value)
}

function revisionField(body: unknown) {
  const value = (body && typeof body === 'object' && !Array.isArray(body) ? (body as any).expectedRevision : undefined)
  if (!Number.isSafeInteger(value) || value < 1) throw new LearningCoreError('invalid_command', 'expectedRevision 不合法')
  return value
}
