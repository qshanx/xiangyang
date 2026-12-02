import { Body, Controller, Get, Header, Inject, Param, Patch, Post, Query, Req } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { learningCoreHttpContext, requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { LEARNING_ANSWER_WORKSPACE_FILL_BLANK_MAX_LENGTH, LEARNING_UNIT, LearningCoreError, type LearningAnswerWorkspaceAnswer, type LearningRoundAssessmentFeedback, type LearningUnit, type MicroAssessmentOutcome } from '../learning-core/public/v1'
import {
  ChangeLearningRoundDto,
  CompleteTeacherTaskLearningRoundDto,
  OptionalPositiveIntegerPipe,
  PositiveIntegerPipe,
  StartLearningRoundDto,
  StartLearningRoundForLessonRefDto,
  StartLearningRoundForTaskRefDto,
  StartLearningRoundForWrongQuestionRefDto,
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

  /** Canonical Journey handoff: the ref reaches LearningUnit unchanged. */
  @Get('learning-lessons/:lessonRef/learning-round-preview')
  @Header('Cache-Control', 'private, no-store')
  async previewForCanonicalLesson(
    @Param('lessonRef') lessonRef: string,
    @Query() query: Record<string, unknown>,
    @Req() req: any,
  ) {
    try {
      this.assertCanonicalReadShape(query, req, ['knowledgePointRef'])
      return await this.learningUnit.read({
        view: 'learning_round_preview',
        actor: this.actor(req),
        context: learningCoreHttpContext(req),
        lessonRef: this.requireCanonicalRef(lessonRef, 'lesson'),
        ...(query.knowledgePointRef === undefined ? {} : { knowledgePointRef: this.requireCanonicalRef(query.knowledgePointRef, 'knowledge-point') }),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  /** Task kind, scope and canonical goal remain server-owned; HTTP receives only taskRef. */
  @Get('learning-tasks/:taskRef/learning-round-preview')
  @Header('Cache-Control', 'private, no-store')
  async previewForCanonicalTask(@Param('taskRef') taskRef: string, @Query() query: Record<string, unknown>, @Req() req: any) {
    try {
      this.assertCanonicalReadShape(query, req)
      return await this.learningUnit.read({
        view: 'learning_round_preview', actor: this.actor(req), context: learningCoreHttpContext(req),
        taskRef: this.requireCanonicalRef(taskRef, 'daily-task'),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('learning-tasks/:taskRef/learning-round')
  @Header('Cache-Control', 'private, no-store')
  async completedForCanonicalTask(@Param('taskRef') taskRef: string, @Query() query: Record<string, unknown>, @Req() req: any) {
    try {
      this.assertCanonicalReadShape(query, req)
      return await this.learningUnit.read({
        view: 'learning_round',
        actor: this.actor(req),
        context: learningCoreHttpContext(req),
        taskRef: this.requireCanonicalRef(taskRef, 'daily-task'),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  /** The ref is only navigation input; LearningUnit re-resolves ownership and source version. */
  @Get('learning-wrong-questions/:wrongQuestionRef/learning-round-preview')
  @Header('Cache-Control', 'private, no-store')
  async previewForWrongQuestion(@Param('wrongQuestionRef') wrongQuestionRef: string, @Query() query: Record<string, unknown>, @Req() req: any) {
    try {
      this.assertCanonicalReadShape(query, req, ['knowledgePointRef'])
      return await this.learningUnit.read({
        view: 'learning_round_preview', actor: this.actor(req), context: learningCoreHttpContext(req),
        wrongQuestionRef: this.requireCanonicalRef(wrongQuestionRef, 'wrong-question'),
        ...(query.knowledgePointRef === undefined ? {} : { knowledgePointRef: this.requireCanonicalRef(query.knowledgePointRef, 'knowledge-point') }),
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

  @Get('learning-lessons/:lessonRef/learning-round')
  @Header('Cache-Control', 'private, no-store')
  async currentForCanonicalLesson(
    @Param('lessonRef') lessonRef: string,
    @Query() query: Record<string, unknown>,
    @Req() req: any,
  ) {
    try {
      this.assertCanonicalReadShape(query, req)
      return await this.learningUnit.read({
        view: 'learning_round',
        actor: this.actor(req),
        context: learningCoreHttpContext(req),
        lessonRef: this.requireCanonicalRef(lessonRef, 'lesson'),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  /** The workspace is a safe projection of the persisted round selection; it never exposes question ids or grading data. */
  @Get('learning-answer-workspaces/micro-assessment/:roundRef')
  @Header('Cache-Control', 'private, no-store')
  async readMicroAssessmentWorkspace(@Param('roundRef') roundRef: string, @Req() req: any) {
    try {
      return await this.learningUnit.read({
        view: 'learning_answer_workspace', actor: this.actor(req), context: learningCoreHttpContext(req),
        locator: { workspaceKind: 'micro_assessment', ownerRef: this.requireCanonicalRef(roundRef, 'learning-round') },
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('learning-answer-workspaces/correction/:roundRef')
  @Header('Cache-Control', 'private, no-store')
  async readCorrectionWorkspace(@Param('roundRef') roundRef: string, @Req() req: any) {
    return this.readWorkspace('correction', roundRef, req)
  }

  @Get('learning-answer-workspaces/variant-practice/:roundRef')
  @Header('Cache-Control', 'private, no-store')
  async readVariantPracticeWorkspace(@Param('roundRef') roundRef: string, @Req() req: any) {
    return this.readWorkspace('variant_practice', roundRef, req)
  }

  @Get('learning-answer-workspaces/spaced-retest/:roundRef')
  @Header('Cache-Control', 'private, no-store')
  async readSpacedRetestWorkspace(@Param('roundRef') roundRef: string, @Req() req: any) {
    return this.readWorkspace('spaced_retest', roundRef, req)
  }

  /** The persisted task chain owns the target, selection and current recovery stage. */
  @Get('learning-answer-workspaces/targeted-practice/:taskRef')
  @Header('Cache-Control', 'private, no-store')
  async readTaskBoundTargetedPractice(@Param('taskRef') taskRef: string, @Req() req: any) {
    try {
      const projection = await this.learningUnit.read({
        view: 'task_bound_targeted_practice', actor: this.actor(req), context: learningCoreHttpContext(req),
        taskRef: this.requireCanonicalRef(taskRef, 'daily-task'),
      })
      return {
        view: projection.view,
        taskRef: projection.taskRef,
        selectionRef: projection.selectionRef,
        sourceRevision: projection.sourceRevision,
        stage: projection.stage,
        questions: projection.questions.map(question => ({
          questionRef: question.questionRef,
          type: question.type,
          stem: question.stem,
          options: question.options.map(option => ({ label: option.label, content: option.content })),
        })),
      }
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

  @Post('learning-lessons/:lessonRef/learning-round')
  @Header('Cache-Control', 'private, no-store')
  async startForCanonicalLesson(
    @Param('lessonRef') lessonRef: string,
    @Body() body: StartLearningRoundForLessonRefDto,
    @Req() req: any,
  ) {
    try {
      return await this.learningUnit.execute({
        type: 'start_learning_round',
        actor: this.actor(req),
        context: requiredLearningCoreCommandHttpContext(req),
        lessonRef: this.requireCanonicalRef(lessonRef, 'lesson'),
        ...(body.knowledgePointRef === undefined ? {} : { knowledgePointRef: this.requireCanonicalRef(body.knowledgePointRef, 'knowledge-point') }),
        expectedGoalVersion: body.expectedGoalVersion,
        ...(body.confirmSwitch?.confirmed === true ? {
          confirmSwitch: {
            code: 'confirm_switch' as const,
            activeRoundRef: this.requireCanonicalRef(body.confirmSwitch.activeRoundRef, 'learning-round'),
            expectedRoundVersion: body.confirmSwitch.expectedRoundVersion,
          },
        } : {}),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-tasks/:taskRef/learning-round')
  @Header('Cache-Control', 'private, no-store')
  async startForCanonicalTask(
    @Param('taskRef') taskRef: string,
    @Body() body: StartLearningRoundForTaskRefDto,
    @Req() req: any,
  ) {
    try {
      return await this.learningUnit.execute({
        type: 'start_learning_round', actor: this.actor(req), context: requiredLearningCoreCommandHttpContext(req),
        taskRef: this.requireCanonicalRef(taskRef, 'daily-task'), expectedGoalVersion: body.expectedGoalVersion,
        ...(body.confirmSwitch?.confirmed === true ? {
          confirmSwitch: {
            code: 'confirm_switch' as const,
            activeRoundRef: this.requireCanonicalRef(body.confirmSwitch.activeRoundRef, 'learning-round'),
            expectedRoundVersion: body.confirmSwitch.expectedRoundVersion,
          },
        } : {}),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-wrong-questions/:wrongQuestionRef/learning-round')
  @Header('Cache-Control', 'private, no-store')
  async startForWrongQuestion(
    @Param('wrongQuestionRef') wrongQuestionRef: string,
    @Body() body: StartLearningRoundForWrongQuestionRefDto,
    @Req() req: any,
  ) {
    try {
      return await this.learningUnit.execute({
        type: 'start_learning_round', actor: this.actor(req), context: requiredLearningCoreCommandHttpContext(req),
        wrongQuestionRef: this.requireCanonicalRef(wrongQuestionRef, 'wrong-question'),
        ...(body.knowledgePointRef === undefined ? {} : { knowledgePointRef: this.requireCanonicalRef(body.knowledgePointRef, 'knowledge-point') }),
        expectedGoalVersion: body.expectedGoalVersion,
        ...(body.confirmSwitch?.confirmed === true ? {
          confirmSwitch: { code: 'confirm_switch' as const, activeRoundRef: this.requireCanonicalRef(body.confirmSwitch.activeRoundRef, 'learning-round'), expectedRoundVersion: body.confirmSwitch.expectedRoundVersion },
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

  /** A task-only target carries no forged lesson/KP fields; Intervention owns the completion proof. */
  @Post('learning-rounds/:roundId/complete-teacher-task')
  @Header('Cache-Control', 'private, no-store')
  async completeTeacherTask(
    @Param('roundId', PositiveIntegerPipe) roundId: number,
    @Body() body: CompleteTeacherTaskLearningRoundDto,
    @Req() req: any,
  ) {
    try {
      return await this.learningUnit.execute({
        type: 'complete_learning_round_teacher_task', actor: this.actor(req),
        context: requiredLearningCoreCommandHttpContext(req),
        roundRef: `learning-round:${roundId}`, expectedRoundVersion: body.expectedRoundVersion,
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

  @Post('learning-answer-workspaces/micro-assessment/:roundRef')
  @Header('Cache-Control', 'private, no-store')
  async submitMicroAssessmentWorkspace(@Param('roundRef') roundRef: string, @Body() body: unknown, @Req() req: any) {
    try {
      const parsed = this.readWorkspaceSubmission(body)
      const outcome = await this.learningUnit.execute({
        type: 'submit_learning_round_micro_assessment', actor: this.actor(req), context: requiredLearningCoreCommandHttpContext(req),
        roundRef: this.requireCanonicalRef(roundRef, 'learning-round'), expectedRoundVersion: parsed.expectedRoundVersion,
        workspaceAnswers: parsed.answers,
      })
      return { accepted: true, assessmentFeedback: this.microAssessmentFeedback(outcome) }
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-answer-workspaces/spaced-retest/:roundRef')
  @Header('Cache-Control', 'private, no-store')
  async submitSpacedRetestWorkspace(@Param('roundRef') roundRef: string, @Body() body: unknown, @Req() req: any) {
    try {
      const parsed = this.readWorkspaceSubmission(body)
      await this.learningUnit.execute({
        type: 'submit_learning_round_micro_assessment', actor: this.actor(req), context: requiredLearningCoreCommandHttpContext(req),
        roundRef: this.requireCanonicalRef(roundRef, 'learning-round'), expectedRoundVersion: parsed.expectedRoundVersion,
        workspaceAnswers: parsed.answers,
      })
      return { accepted: true }
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-answer-workspaces/targeted-practice/:taskRef')
  @Header('Cache-Control', 'private, no-store')
  async submitTaskBoundTargetedPractice(@Param('taskRef') taskRef: string, @Body() body: unknown, @Req() req: any) {
    try {
      await this.learningUnit.execute({
        type: 'submit_task_bound_targeted_practice', actor: this.actor(req), context: requiredLearningCoreCommandHttpContext(req),
        taskRef: this.requireCanonicalRef(taskRef, 'daily-task'), responses: this.readTaskBoundTargetedPracticeResponses(body),
      })
      return { accepted: true }
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-answer-workspaces/correction/:roundRef')
  @Header('Cache-Control', 'private, no-store')
  async submitCorrectionWorkspace(@Param('roundRef') roundRef: string, @Body() body: unknown, @Req() req: any) {
    try {
      const parsed = this.readSingleWorkspaceSubmission(body)
      await this.learningUnit.execute({ type: 'submit_learning_round_correction', actor: this.actor(req), context: requiredLearningCoreCommandHttpContext(req), roundRef: this.requireCanonicalRef(roundRef, 'learning-round'), expectedRoundVersion: parsed.expectedRoundVersion, workspaceAnswer: parsed.answer })
      return { accepted: true }
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-answer-workspaces/variant-practice/:roundRef')
  @Header('Cache-Control', 'private, no-store')
  async submitVariantPracticeWorkspace(@Param('roundRef') roundRef: string, @Body() body: unknown, @Req() req: any) {
    try {
      const parsed = this.readSingleWorkspaceSubmission(body)
      await this.learningUnit.execute({ type: 'submit_learning_round_variant_practice', actor: this.actor(req), context: requiredLearningCoreCommandHttpContext(req), roundRef: this.requireCanonicalRef(roundRef, 'learning-round'), expectedRoundVersion: parsed.expectedRoundVersion, workspaceAnswer: parsed.answer })
      return { accepted: true }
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
    if (req?.user?.activeRole !== 'student' || !Number.isSafeInteger(req.user.id) || req.user.id < 1) {
      throw new LearningCoreError('forbidden', '仅当前学生身份可访问学习轮次')
    }
    return { actorId: `student:${req.user.id}`, role: 'student' as const }
  }

  private readWorkspaceSubmission(value: unknown): { expectedRoundVersion: number; answers: LearningAnswerWorkspaceAnswer[] } {
    if (!value || typeof value !== 'object' || Array.isArray(value)) this.invalidWorkspaceSubmission()
    const body = value as Record<string, unknown>
    if (Object.keys(body).length !== 2 || !Object.prototype.hasOwnProperty.call(body, 'expectedRoundVersion') || !Object.prototype.hasOwnProperty.call(body, 'answers')
      || !Number.isSafeInteger(body.expectedRoundVersion) || (body.expectedRoundVersion as number) < 1 || !Array.isArray(body.answers) || body.answers.length < 1 || body.answers.length > 60) this.invalidWorkspaceSubmission()
    const answers = body.answers.map(item => this.readWorkspaceAnswer(item))
    if (new Set(answers.map(answer => answer.ordinal)).size !== answers.length) this.invalidWorkspaceSubmission()
    return { expectedRoundVersion: body.expectedRoundVersion as number, answers }
  }

  private readSingleWorkspaceSubmission(value: unknown): { expectedRoundVersion: number; answer: LearningAnswerWorkspaceAnswer } {
    const parsed = this.readWorkspaceSubmission(value)
    if (parsed.answers.length !== 1 || parsed.answers[0].ordinal !== 1) this.invalidWorkspaceSubmission()
    return { expectedRoundVersion: parsed.expectedRoundVersion, answer: parsed.answers[0] }
  }

  private readTaskBoundTargetedPracticeResponses(value: unknown): Array<{ questionRef: string; answer: string }> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) this.invalidTaskBoundTargetedPracticeSubmission()
    const body = value as Record<string, unknown>
    if (Object.keys(body).length !== 1 || !Object.prototype.hasOwnProperty.call(body, 'answers')
      || !Array.isArray(body.answers) || body.answers.length > 5) this.invalidTaskBoundTargetedPracticeSubmission()
    const answers = body.answers.map(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) this.invalidTaskBoundTargetedPracticeSubmission()
      const answer = item as Record<string, unknown>
      if (Object.keys(answer).length !== 2 || typeof answer.questionRef !== 'string' || typeof answer.answer !== 'string'
        || answer.answer.trim().length === 0 || [...answer.answer].length > 20_000) {
        this.invalidTaskBoundTargetedPracticeSubmission()
      }
      return { questionRef: this.requireCanonicalRef(answer.questionRef, 'question'), answer: answer.answer }
    })
    if (new Set(answers.map(answer => answer.questionRef)).size !== answers.length) this.invalidTaskBoundTargetedPracticeSubmission()
    return answers
  }

  private async readWorkspace(kind: 'correction' | 'variant_practice' | 'spaced_retest', roundRef: string, req: any) {
    try {
      return await this.learningUnit.read({ view: 'learning_answer_workspace', actor: this.actor(req), context: learningCoreHttpContext(req), locator: { workspaceKind: kind, ownerRef: this.requireCanonicalRef(roundRef, 'learning-round') } })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private readWorkspaceAnswer(value: unknown): LearningAnswerWorkspaceAnswer {
    if (!value || typeof value !== 'object' || Array.isArray(value)) this.invalidWorkspaceSubmission()
    const answer = value as Record<string, unknown>
    if (!Number.isSafeInteger(answer.ordinal) || (answer.ordinal as number) < 1 || (answer.ordinal as number) > 60 || typeof answer.inputKind !== 'string') this.invalidWorkspaceSubmission()
    if ((answer.inputKind === 'single_choice' || answer.inputKind === 'boolean')
      && Object.keys(answer).length === 3 && typeof answer.optionRef === 'string' && /^answer-option:[a-f0-9]{40}$/.test(answer.optionRef)) {
      return { ordinal: answer.ordinal as number, inputKind: answer.inputKind as 'single_choice' | 'boolean', optionRef: answer.optionRef }
    }
    if (answer.inputKind === 'multiple_choice' && Object.keys(answer).length === 3 && Array.isArray(answer.optionRefs)
      && answer.optionRefs.length > 0 && answer.optionRefs.every(ref => typeof ref === 'string' && /^answer-option:[a-f0-9]{40}$/.test(ref))
      && new Set(answer.optionRefs).size === answer.optionRefs.length) {
      return { ordinal: answer.ordinal as number, inputKind: 'multiple_choice', optionRefs: [...answer.optionRefs] as string[] }
    }
    if (answer.inputKind === 'fill_blank' && Object.keys(answer).length === 3 && Array.isArray(answer.values) && answer.values.length === 1
      && answer.values.every(item => item && typeof item === 'object' && !Array.isArray(item) && Object.keys(item).length === 2
        && typeof (item as Record<string, unknown>).blankRef === 'string' && /^answer-blank:[a-f0-9]{40}$/.test((item as Record<string, unknown>).blankRef as string)
        && typeof (item as Record<string, unknown>).value === 'string' && Array.from((item as Record<string, unknown>).value as string).length <= LEARNING_ANSWER_WORKSPACE_FILL_BLANK_MAX_LENGTH)) {
      const item = answer.values[0] as Record<string, unknown>
      return { ordinal: answer.ordinal as number, inputKind: 'fill_blank', values: [{ blankRef: item.blankRef as string, value: item.value as string }] }
    }
    this.invalidWorkspaceSubmission()
  }

  private invalidWorkspaceSubmission(): never {
    throw new LearningCoreError('invalid_command', '学习答题工作台提交格式错误')
  }

  private microAssessmentFeedback(outcome: unknown): LearningRoundAssessmentFeedback {
    const value = outcome as Partial<MicroAssessmentOutcome>
    const assessment = value?.assessment
    if (!assessment
      || !Number.isSafeInteger(assessment.total) || assessment.total < 1
      || !Number.isSafeInteger(assessment.correct) || assessment.correct < 0 || assessment.correct > assessment.total
      || !Number.isSafeInteger(assessment.score) || assessment.score < 0 || assessment.score > 100
      || !['reteach', 'correction', 'explain_reasoning'].includes(String(value.nextAction))) {
      throw new LearningCoreError('dependency_unavailable', '微测反馈暂时不可用')
    }
    return { total: assessment.total, correct: assessment.correct, score: assessment.score, nextAction: value.nextAction as LearningRoundAssessmentFeedback['nextAction'] }
  }

  private invalidTaskBoundTargetedPracticeSubmission(): never {
    throw new LearningCoreError('invalid_command', '强化任务提交格式错误')
  }

  private assertCanonicalReadShape(query: unknown, req: any, allowedKeys: readonly string[] = []): void {
    if (!query || typeof query !== 'object' || Array.isArray(query)
      || Object.keys(query).some(key => !allowedKeys.includes(key))) {
      throw new LearningCoreError('invalid_command', '学习轮次读取查询格式错误')
    }
    const headers = req?.headers
    if (headers?.['transfer-encoding'] !== undefined || (headers?.['content-length'] !== undefined && headers['content-length'] !== '0')) {
      throw new LearningCoreError('invalid_command', '学习轮次预览请求不能包含正文')
    }
  }

  private requireCanonicalRef(value: unknown, prefix: 'lesson' | 'knowledge-point' | 'learning-round' | 'daily-task' | 'wrong-question' | 'question'): string {
    if (typeof value !== 'string' || !new RegExp(`^${prefix}:[1-9]\\d*$`).test(value)) {
      throw new LearningCoreError('invalid_command', '学习轮次引用格式错误')
    }
    return value
  }
}
