import { Body, Controller, Get, Header, Inject, Param, Patch, Post, Query, Req } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { learningCoreHttpContext, requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { LEARNING_UNIT, type LearningUnit } from '../learning-core/public/v1'
import {
  ChangeLearningRoundDto,
  OptionalPositiveIntegerPipe,
  PositiveIntegerPipe,
  StartLearningRoundDto,
  SubmitLearningRoundMicroAssessmentDto,
  SubmitLearningRoundCorrectionDto,
  SubmitLearningRoundVariantPracticeDto,
  SubmitLearningRoundTeachbackDto,
} from './dto/learning-round.dto'

/** HTTP compatibility edge only; LearningUnit owns all round state and policy. */
@ActiveRole('student')
@Controller('student')
export class StudentLearningRoundController {
  constructor(@Inject(LEARNING_UNIT) private readonly learningUnit: LearningUnit) {}

  @Get('lessons/:lessonId/learning-round-preview')
  @Header('Cache-Control', 'private, no-store')
  async preview(
    @Param('lessonId', PositiveIntegerPipe) lessonId: number,
    @Query('knowledgePointId', OptionalPositiveIntegerPipe) knowledgePointId: number | undefined,
    @Req() req: any,
  ) {
    try {
      return await this.learningUnit.read({
        view: 'learning_round_preview',
        actor: this.actor(req),
        context: learningCoreHttpContext(req),
        lessonRef: `lesson:${lessonId}`,
        ...(knowledgePointId === undefined ? {} : { knowledgePointRef: `knowledge-point:${knowledgePointId}` }),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('learning-rounds/current')
  @Header('Cache-Control', 'private, no-store')
  async current(@Req() req: any) {
    try {
      return await this.learningUnit.read({
        view: 'learning_round',
        actor: this.actor(req),
        context: learningCoreHttpContext(req),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('learning-rounds/:roundId')
  @Header('Cache-Control', 'private, no-store')
  async read(@Param('roundId', PositiveIntegerPipe) roundId: number, @Req() req: any) {
    try {
      return await this.learningUnit.read({
        view: 'learning_round',
        actor: this.actor(req),
        context: learningCoreHttpContext(req),
        roundRef: `learning-round:${roundId}`,
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-rounds')
  async start(@Body() body: StartLearningRoundDto, @Req() req: any) {
    try {
      return await this.learningUnit.execute({
        type: 'start_learning_round',
        actor: this.actor(req),
        context: requiredLearningCoreCommandHttpContext(req),
        lessonRef: `lesson:${body.lessonId}`,
        ...(body.knowledgePointId === undefined ? {} : { knowledgePointRef: `knowledge-point:${body.knowledgePointId}` }),
        expectedGoalVersion: body.expectedGoalVersion,
        ...(body.confirmSwitch?.confirmed === true ? {
          confirmSwitch: {
            code: 'confirm_switch' as const,
            activeRoundRef: `learning-round:${body.confirmSwitch.activeRoundId}`,
            expectedRoundVersion: body.confirmSwitch.expectedRoundVersion,
          },
        } : {}),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Patch('learning-rounds/:roundId/pause')
  async pause(
    @Param('roundId', PositiveIntegerPipe) roundId: number,
    @Body() body: ChangeLearningRoundDto,
    @Req() req: any,
  ) {
    try {
      return await this.learningUnit.execute({
        type: 'pause_learning_round',
        actor: this.actor(req),
        context: requiredLearningCoreCommandHttpContext(req),
        roundRef: `learning-round:${roundId}`,
        expectedRoundVersion: body.expectedRoundVersion,
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Patch('learning-rounds/:roundId/resume')
  async resume(
    @Param('roundId', PositiveIntegerPipe) roundId: number,
    @Body() body: ChangeLearningRoundDto,
    @Req() req: any,
  ) {
    try {
      return await this.learningUnit.execute({
        type: 'resume_learning_round',
        actor: this.actor(req),
        context: requiredLearningCoreCommandHttpContext(req),
        roundRef: `learning-round:${roundId}`,
        expectedRoundVersion: body.expectedRoundVersion,
        ...(body.confirmSwitch?.confirmed === true ? {
          confirmSwitch: {
            code: 'confirm_switch' as const,
            activeRoundRef: `learning-round:${body.confirmSwitch.activeRoundId}`,
            expectedRoundVersion: body.confirmSwitch.expectedRoundVersion,
          },
        } : {}),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-rounds/:roundId/micro-assessment')
  @Header('Cache-Control', 'private, no-store')
  async submitMicroAssessment(
    @Param('roundId', PositiveIntegerPipe) roundId: number,
    @Body() body: SubmitLearningRoundMicroAssessmentDto,
    @Req() req: any,
  ) {
    try {
      return await this.learningUnit.execute({
        type: 'submit_learning_round_micro_assessment',
        actor: this.actor(req),
        context: requiredLearningCoreCommandHttpContext(req),
        roundRef: `learning-round:${roundId}`,
        expectedRoundVersion: body.expectedRoundVersion,
        selectionRef: body.selectionRef,
        answers: body.answers,
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-rounds/:roundId/correction')
  @Header('Cache-Control', 'private, no-store')
  async submitCorrection(
    @Param('roundId', PositiveIntegerPipe) roundId: number,
    @Body() body: SubmitLearningRoundCorrectionDto,
    @Req() req: any,
  ) {
    try {
      return await this.learningUnit.execute({
        type: 'submit_learning_round_correction', actor: this.actor(req),
        context: requiredLearningCoreCommandHttpContext(req), roundRef: `learning-round:${roundId}`,
        expectedRoundVersion: body.expectedRoundVersion, answer: body.answer,
        ...(body.durationSeconds === undefined ? {} : { durationSeconds: body.durationSeconds }),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-rounds/:roundId/variant-practice')
  @Header('Cache-Control', 'private, no-store')
  async submitVariantPractice(
    @Param('roundId', PositiveIntegerPipe) roundId: number,
    @Body() body: SubmitLearningRoundVariantPracticeDto,
    @Req() req: any,
  ) {
    try {
      return await this.learningUnit.execute({
        type: 'submit_learning_round_variant_practice', actor: this.actor(req),
        context: requiredLearningCoreCommandHttpContext(req), roundRef: `learning-round:${roundId}`,
        expectedRoundVersion: body.expectedRoundVersion, answer: body.answer,
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-rounds/:roundId/teachback')
  @Header('Cache-Control', 'private, no-store')
  async submitTeachback(
    @Param('roundId', PositiveIntegerPipe) roundId: number,
    @Body() body: SubmitLearningRoundTeachbackDto,
    @Req() req: any,
  ) {
    try {
      return await this.learningUnit.execute({
        type: 'submit_learning_round_teachback',
        actor: this.actor(req),
        context: requiredLearningCoreCommandHttpContext(req),
        roundRef: `learning-round:${roundId}`,
        expectedRoundVersion: body.expectedRoundVersion,
        explanation: body.explanation,
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private actor(req: any) {
    return { actorId: `student:${req.user.id}`, role: 'student' as const }
  }
}
