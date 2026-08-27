import { Body, Controller, Get, Inject, Param, Patch, Post, Query, Req } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { learningCoreHttpContext, requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { LEARNING_UNIT, type LearningUnit } from '../learning-core/public/v1'
import {
  ChangeLearningRoundDto,
  OptionalPositiveIntegerPipe,
  PositiveIntegerPipe,
  StartLearningRoundDto,
} from './dto/learning-round.dto'

/** HTTP compatibility edge only; LearningUnit owns all round state and policy. */
@ActiveRole('student')
@Controller('student')
export class StudentLearningRoundController {
  constructor(@Inject(LEARNING_UNIT) private readonly learningUnit: LearningUnit) {}

  @Get('lessons/:lessonId/learning-round-preview')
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

  private actor(req: any) {
    return { actorId: `student:${req.user.id}`, role: 'student' as const }
  }
}
