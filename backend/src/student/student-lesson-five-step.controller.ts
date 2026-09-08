import { Body, Controller, Get, Inject, Param, Post, Req } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { throwLearningCoreHttpException } from '../common/learning-core-http'
import { LearningCoreError } from '../learning-core/public/v1'
import { LessonFiveStepProgressHandler } from '../learning-core/five-step/implementation/lesson-five-step-progress-handler'
import { LESSON_FIVE_STEP_PROGRESS } from './student-lesson-five-step.tokens'
import { StudentLessonFiveStepGuidedService } from './student-lesson-five-step-guided.service'

/**
 * Student-only HTTP edge for the lesson five-step progress spine
 * (issue #530). Every step transition is validated server-side.
 */
@ActiveRole('student')
@Controller('student')
export class StudentLessonFiveStepController {
  constructor(
    @Inject(LESSON_FIVE_STEP_PROGRESS) private readonly progress: LessonFiveStepProgressHandler,
    private readonly guided: StudentLessonFiveStepGuidedService,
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

  // ─── Step 2: in-page guided learning (issue #530 review item 2) ───

  @Get('learning-lessons/:lessonRef/five-step/guided/relations')
  async guidedRelations(@Param('lessonRef') lessonRef: string, @Req() req: any) {
    try {
      return await this.guided.relations({ learnerId: this.learnerId(req), lessonId: numericLessonRef(lessonRef) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-lessons/:lessonRef/five-step/guided/turn')
  async guidedTurn(@Param('lessonRef') lessonRef: string, @Body() body: unknown, @Req() req: any) {
    try {
      if (!plain(body)) throw new LearningCoreError('invalid_command', '引导学习回合请求格式错误')
      return await this.guided.turn({
        learnerId: this.learnerId(req),
        lessonId: numericLessonRef(lessonRef),
        knowledgePointId: positiveIntField(body, 'knowledgePointId'),
        relationIndex: relationIndexField(body),
        message: messageField(body),
        expectedRevision: revisionField(body),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  // ─── Step 3: real question-type summary from the fixed bank ───

  @Get('learning-lessons/:lessonRef/five-step/question-type-summary')
  async questionTypeSummary(@Param('lessonRef') lessonRef: string, @Req() req: any) {
    try {
      return await this.guided.questionTypeSummary({ learnerId: this.learnerId(req), lessonId: numericLessonRef(lessonRef) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  // ─── Step 4: lesson-wide post-class quiz ───

  @Post('learning-lessons/:lessonRef/five-step/post-class')
  async startPostClass(@Param('lessonRef') lessonRef: string, @Req() req: any) {
    try {
      return await this.guided.startPostClass({ learnerId: this.learnerId(req), lessonId: numericLessonRef(lessonRef) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  // ─── Step 5: reflection contract (卡点 / 易错点 / 下一次行动) ───

  @Post('learning-lessons/:lessonRef/five-step/reflection')
  async saveReflection(@Param('lessonRef') lessonRef: string, @Body() body: unknown, @Req() req: any) {
    try {
      if (!plain(body)) throw new LearningCoreError('invalid_command', '反思卡请求格式错误')
      return await this.guided.saveReflection({
        learnerId: this.learnerId(req),
        lessonId: numericLessonRef(lessonRef),
        stuckPoints: textField(body, 'stuckPoints'),
        errorPatterns: textField(body, 'errorPatterns'),
        nextAction: textField(body, 'nextAction'),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private learnerId(req: any) {
    const id = req?.user?.id
    if (!Number.isSafeInteger(id) || id < 1) throw new LearningCoreError('unauthenticated', '登录状态无效')
    return id
  }
}

function plain(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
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

function positiveIntField(body: Record<string, unknown>, field: string) {
  const value = body[field]
  if (!Number.isSafeInteger(value) || (value as number) < 1) throw new LearningCoreError('invalid_command', `${field} 不合法`)
  return value as number
}

function relationIndexField(body: Record<string, unknown>) {
  const value = body.relationIndex
  if (!Number.isSafeInteger(value) || ![0, 1].includes(value as number)) throw new LearningCoreError('invalid_command', 'relationIndex 不合法')
  return value as number
}

function messageField(body: Record<string, unknown>) {
  const value = body.message
  if (typeof value !== 'string' || !value.trim() || value.length > 20_000) throw new LearningCoreError('invalid_command', 'message 不合法')
  return value
}

function textField(body: Record<string, unknown>, field: string) {
  const value = body[field]
  if (typeof value !== 'string' || !value.trim() || value.length > 2_000) throw new LearningCoreError('invalid_command', `${field} 不合法`)
  return value
}

function revisionField(body: unknown) {
  const value = (body && typeof body === 'object' && !Array.isArray(body) ? (body as any).expectedRevision : undefined)
  if (!Number.isSafeInteger(value) || value < 1) throw new LearningCoreError('invalid_command', 'expectedRevision 不合法')
  return value
}
