import { Body, Controller, Get, Inject, Param, Patch, Post, Req } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { throwLearningCoreHttpException } from '../common/learning-core-http'
import { LearningCoreError } from '../learning-core/public/v1'
import { LearningAssessmentHandler } from '../learning-core/assessment/implementation/learning-assessment-handler'
import { CourseGenerationAiService } from '../courses-admin/course-generation-ai.service'
import { StudentLearningAssessmentQuestionBootstrapService } from './student-learning-assessment-question-bootstrap.service'

/** Student-only HTTP edge. It derives all post-class scope from the completed round. */
@ActiveRole('student')
@Controller('student')
export class StudentLearningAssessmentController {
  constructor(
    @Inject(LearningAssessmentHandler) private readonly assessments: LearningAssessmentHandler,
    @Inject('PRISMA') private readonly prisma: any,
    private readonly questionBootstrap: StudentLearningAssessmentQuestionBootstrapService,
    private readonly generation: CourseGenerationAiService,
  ) {}

  @Post('learning-assessments/pre-class')
  async createPreClass(@Body() body: unknown, @Req() req: any) {
    try {
      const input = this.preClass(body)
      const scope = await this.lessonScope(input.lessonId, input.knowledgePointId)
      await this.questionBootstrap.ensure({ learnerId: this.learnerId(req), lessonId: input.lessonId, knowledgePointId: input.knowledgePointId, kind: 'pre_class' })
      return await this.assessments.create({ learnerRef: this.learner(req), lessonRef: `lesson:${input.lessonId}`, knowledgePointRef: `knowledge-point:${input.knowledgePointId}`, courseRef: `course:${scope.courseId}`, kind: 'pre_class' })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-assessments/post-class')
  async createPostClass(@Body() body: unknown, @Req() req: any) {
    try {
      const roundId = this.positiveField(body, 'learningRoundId')
      const learnerId = this.learnerId(req)
      const round = await this.prisma.learningRound.findFirst({ where: { id: roundId, learnerId, state: 'completed' }, select: { lessonId: true, knowledgePointId: true, courseId: true } })
      if (!round?.lessonId || !round.knowledgePointId || !round.courseId) throw new LearningCoreError('not_found', '已完成的学习轮次不存在')
      await this.questionBootstrap.ensure({ learnerId, lessonId: round.lessonId, knowledgePointId: round.knowledgePointId, kind: 'post_class' })
      return await this.assessments.create({ learnerRef: `student:${learnerId}`, lessonRef: `lesson:${round.lessonId}`, knowledgePointRef: `knowledge-point:${round.knowledgePointId}`, courseRef: `course:${round.courseId}`, kind: 'post_class', learningRoundRef: `learning-round:${roundId}` })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('learning-assessments/:assessmentRef')
  async read(@Param('assessmentRef') assessmentRef: string, @Req() req: any) {
    try { return await this.assessments.read({ learnerRef: this.learner(req), assessmentRef }) } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Patch('learning-assessments/:assessmentRef/answers')
  async saveDraft(@Param('assessmentRef') assessmentRef: string, @Body() body: unknown, @Req() req: any) {
    try {
      if (!plain(body) || Object.keys(body).length !== 1 || !Array.isArray(body.answers)) throw new LearningCoreError('invalid_command', '评测作答格式错误')
      return await this.assessments.saveDraft({ learnerRef: this.learner(req), assessmentRef, answers: body.answers as Array<{ questionRef: string; answer: string }> })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('learning-assessments/:assessmentRef/submit')
  async submit(@Param('assessmentRef') assessmentRef: string, @Body() body: unknown, @Req() req: any) {
    try {
      if (!plain(body) || Object.keys(body).length !== 1 || !Array.isArray(body.answers)) throw new LearningCoreError('invalid_command', '评测作答格式错误')
      const result = await this.assessments.submit({ learnerRef: this.learner(req), assessmentRef, answers: body.answers as Array<{ questionRef: string; answer: string }> })
      // Issue #530: post-class wrong answers must enter the correction loop
      // before reflection unlocks; link them to this assessment row.
      await this.ensurePostClassWrongQuestions(this.learnerId(req), assessmentRef, result.items)
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  /** Issue #530: AI rubric judging closes the pending_rubric_review loop; failures stay pending and retryable. */
  @Post('learning-assessments/:assessmentRef/rubric-review')
  async rubricReview(@Param('assessmentRef') assessmentRef: string, @Req() req: any) {
    try {
      const learnerId = this.learnerId(req)
      const row = await this.prisma.learningAssessment.findFirst({
        where: { learnerId, assessmentRef },
        select: { id: true, kind: true, state: true, questionSnapshot: true, answerSnapshot: true },
      })
      if (!row) throw new LearningCoreError('not_found', '评测会话不存在')
      if (row.state !== 'completed') throw new LearningCoreError('invalid_state', '评测尚未完成，不能判定简答题')
      const snapshot = row.questionSnapshot as { grading?: Array<{ questionRef: string; kind: string; correctAnswer: string; scoringRubric?: Array<{ criterion: string; points: number }> }> }
      const answers = new Map((Array.isArray(row.answerSnapshot) ? row.answerSnapshot as Array<{ questionRef: string; answer: string }> : []).map(answer => [answer.questionRef, answer.answer]))
      const pending = (snapshot.grading ?? []).filter(item => item.kind === 'written_response')
      if (!pending.length) throw new LearningCoreError('invalid_state', '该评测没有待判定的简答题')
      const judged: Array<{ questionRef: string; status: 'correct' | 'incorrect'; feedback?: string }> = []
      for (const item of pending) {
        const studentAnswer = answers.get(item.questionRef) ?? ''
        const verdict = await this.judgeWrittenResponse(item, studentAnswer)
        judged.push({ questionRef: item.questionRef, ...verdict })
      }
      const result = await this.assessments.applyRubricReview({ learnerRef: this.learner(req), assessmentRef, judged })
      await this.ensurePostClassWrongQuestions(learnerId, assessmentRef, result.items)
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private async judgeWrittenResponse(item: { questionRef: string; correctAnswer: string; scoringRubric?: Array<{ criterion: string; points: number }> }, studentAnswer: string): Promise<{ status: 'correct' | 'incorrect'; feedback?: string }> {
    const completion = await this.generation.completeJson({
      systemPrompt: '你是严谨的阅卷老师。依据评分标准判定学生作答是否达到要求。只输出合法 JSON。',
      userPrompt: [
        `参考答案：${item.correctAnswer}`,
        `评分标准：${JSON.stringify(item.scoringRubric ?? [])}`,
        `学生作答：${studentAnswer || '（空白）'}`,
        '判定规则：关键步骤和结论都正确才算 correct；否则 incorrect。',
        '只输出 JSON：{"status":"correct|incorrect","feedback":"不超过200字的判定说明"}',
      ].join('\n'),
      maxTokens: 2048,
      temperature: 0,
      timeoutMs: 60_000,
    })
    let decoded: any
    try { decoded = JSON.parse(completion.content.replace(/```json\s*|\s*```/g, '').trim()) } catch { throw new LearningCoreError('dependency_unavailable', '简答判定暂时不可用，请稍后重试') }
    if (!decoded || !['correct', 'incorrect'].includes(decoded.status)) throw new LearningCoreError('dependency_unavailable', '简答判定结果无效，请稍后重试')
    return { status: decoded.status, ...(typeof decoded.feedback === 'string' && decoded.feedback.trim() ? { feedback: decoded.feedback.trim().slice(0, 4_000) } : {}) }
  }

  private async ensurePostClassWrongQuestions(learnerId: number, assessmentRef: string, items: Array<{ questionRef: string; status: string; correctAnswer?: string }>) {
    const incorrect = items.filter(item => item.status === 'incorrect')
    if (!incorrect.length) return
    const row = await this.prisma.learningAssessment.findFirst({ where: { learnerId, assessmentRef }, select: { id: true, kind: true, answerSnapshot: true } })
    if (!row || row.kind !== 'post_class') return
    const answers = new Map((Array.isArray(row.answerSnapshot) ? row.answerSnapshot as Array<{ questionRef: string; answer: string }> : []).map(answer => [answer.questionRef, answer.answer]))
    for (const item of incorrect) {
      const questionId = Number(/^question:([1-9]\d*)$/.exec(item.questionRef)?.[1] ?? 0)
      if (!questionId) continue
      const existing = await this.prisma.wrongQuestion.findFirst({ where: { userId: learnerId, questionId, sourceType: 'learning_assessment', sourceId: row.id }, select: { id: true } })
      if (existing) continue
      await this.prisma.wrongQuestion.create({ data: {
        userId: learnerId,
        questionId,
        sourceType: 'learning_assessment',
        sourceId: row.id,
        userAnswer: answers.get(item.questionRef) ?? '',
        correctAnswer: item.correctAnswer ?? '',
        wrongCount: 1,
        isMastered: 0,
        correctionStatus: 'pending',
        lastWrongAt: new Date(),
      } })
    }
  }

  private async lessonScope(lessonId: number, knowledgePointId: number) {
    const point = await this.prisma.knowledgePoint.findFirst({ where: { id: knowledgePointId, chapterId: lessonId }, select: { id: true } })
    const lesson = await this.prisma.chapter.findUnique({ where: { id: lessonId }, select: { courseId: true } })
    if (!point || !lesson) throw new LearningCoreError('not_found', '课时或知识点不存在')
    return lesson
  }
  private preClass(value: unknown) {
    if (!plain(value) || Object.keys(value).length !== 2 || !Number.isSafeInteger(value.lessonId) || !Number.isSafeInteger(value.knowledgePointId)
      || (value.lessonId as number) < 1 || (value.knowledgePointId as number) < 1) throw new LearningCoreError('invalid_command', '评测请求格式错误')
    return { lessonId: value.lessonId as number, knowledgePointId: value.knowledgePointId as number }
  }
  private positiveField(value: unknown, key: string) { if (!plain(value) || Object.keys(value).length !== 1 || !Number.isSafeInteger(value[key]) || (value[key] as number) < 1) throw new LearningCoreError('invalid_command', '评测请求格式错误'); return value[key] as number }
  private learner(req: any) { return `student:${this.learnerId(req)}` }
  private learnerId(req: any) { if (!Number.isSafeInteger(req?.user?.id) || req.user.id < 1) throw new LearningCoreError('unauthenticated', '学生身份无效'); return req.user.id as number }
}

function plain(value: unknown): value is Record<string, unknown> { return Boolean(value) && typeof value === 'object' && !Array.isArray(value) }
