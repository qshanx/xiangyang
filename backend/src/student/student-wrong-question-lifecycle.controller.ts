import { Body, Controller, Get, Header, Inject, Param, Post, Req } from '@nestjs/common'
import { LEARNING_UNIT, LearningCoreError, WRONG_QUESTION_BOOK, type LearningUnit, type WrongQuestionBook } from '../learning-core/public/v1'
import { requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

type CorrectionBody = { schemaVersion: 1; answer: string; expectedSourceVersion: string; expectedStateVersion: number; roundRef: string; expectedRoundStateVersion: number }

@ActiveRole('student')
@Controller('student')
export class StudentWrongQuestionLifecycleController {
  constructor(@Inject(WRONG_QUESTION_BOOK) private readonly book: WrongQuestionBook, @Inject(LEARNING_UNIT) private readonly learningUnit: LearningUnit) {}

  @Get('learning-wrong-questions/:wrongQuestionRef')
  @Header('Cache-Control', 'private, no-store')
  async read(@Param('wrongQuestionRef') wrongQuestionRef: string, @Req() req: any) {
    try { return { schemaVersion: 1, ...(await this.book.readLifecycle({ actorRef: this.actorRef(req), wrongQuestionRef: this.ref(wrongQuestionRef) })) } } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-wrong-questions/:wrongQuestionRef/corrections')
  @Header('Cache-Control', 'private, no-store')
  async correct(@Param('wrongQuestionRef') wrongQuestionRef: string, @Body() body: unknown, @Req() req: any) {
    try {
      const actorRef = this.actorRef(req); const canonicalRef = this.ref(wrongQuestionRef)
      if (!this.isBody(body)) throw new LearningCoreError('invalid_command', '错题订正请求格式错误')
      const lifecycle = await this.book.readLifecycle({ actorRef, wrongQuestionRef: canonicalRef })
      if (lifecycle.sourceVersion !== body.expectedSourceVersion || lifecycle.stateVersion !== body.expectedStateVersion || lifecycle.status !== 'pending' || lifecycle.action !== 'submit_correction') throw new LearningCoreError('invalid_state', '错题来源或状态已更新，请刷新后重试')
      return await this.learningUnit.execute({ type: 'submit_learning_round_correction', actor: { actorId: actorRef, role: 'student' }, context: requiredLearningCoreCommandHttpContext(req), roundRef: body.roundRef, expectedRoundVersion: body.expectedRoundStateVersion, answer: body.answer })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private actorRef(req: any) { if (req?.user?.activeRole !== 'student' || !Number.isSafeInteger(req.user.id) || req.user.id < 1) throw new LearningCoreError('forbidden', '仅学生可访问本人错题生命周期'); return `student:${req.user.id}` }
  private ref(value: string) { const match = /^wrong-question:([1-9]\d*)$/.exec(value); const id = Number(match?.[1]); if (!match || !Number.isSafeInteger(id) || `wrong-question:${id}` !== value) throw new LearningCoreError('invalid_command', '错题引用格式错误'); return value }
  private isBody(value: unknown): value is CorrectionBody { if (!value || typeof value !== 'object' || Array.isArray(value)) return false; const body = value as Record<string, unknown>; return Object.keys(body).length === 6 && body.schemaVersion === 1 && typeof body.answer === 'string' && body.answer.trim().length > 0 && body.answer.length <= 20_000 && typeof body.expectedSourceVersion === 'string' && /^[a-f0-9]{64}$/.test(body.expectedSourceVersion) && Number.isSafeInteger(body.expectedStateVersion) && Number(body.expectedStateVersion) > 0 && typeof body.roundRef === 'string' && /^learning-round:[1-9]\d*$/.test(body.roundRef) && Number.isSafeInteger(body.expectedRoundStateVersion) && Number(body.expectedRoundStateVersion) > 0 }
}
