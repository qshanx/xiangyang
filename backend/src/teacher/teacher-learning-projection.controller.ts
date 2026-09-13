import { createHash } from 'node:crypto'
import { Body, Controller, Get, Inject, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common'
import {
  CONTENT_CATALOG,
  LEARNING_ACCESS,
  CLASS_TEACHING_REVIEW,
  LEARNING_PROJECTION,
  LearningCoreError,
  type ContentCatalog,
  type LearningAccess,
  type ClassTeachingReviewReader,
  type LearningProjection,
  INTERVENTION,
  type Intervention,
  QUESTION_SUPPLY,
  type QuestionSupply,
} from '../learning-core/public/v1'
import {
  learningCoreCommandHttpContext,
  learningCoreHttpContext,
  requiredLearningCoreCommandHttpContext,
  throwLearningCoreHttpException,
} from '../common/learning-core-http'
import { PublishTeacherTaskDto, PreviewTeacherTaskQuestionsDto, SendTeacherTaskFeedbackDto } from './dto/teacher-task.dto'
import { PrismaTeacherTaskQuestionPreviewStore } from '../learning-core/teacher-task/adapters/prisma-teacher-task-question-preview-store'
import { LessonFiveStepProgressHandler } from '../learning-core/five-step/implementation/lesson-five-step-progress-handler'
import { PrismaLessonFiveStepStore } from '../learning-core/five-step/adapters/prisma-lesson-five-step-store'
import type { TeacherTaskQuestionSelectionOwner } from '../learning-core/content/implementation/teacher-task-question-selection-owner'
import type { PrismaClient } from '@prisma/client'

@Controller('teacher')
export class TeacherLearningProjectionController {
  private readonly questionPreviews: PrismaTeacherTaskQuestionPreviewStore
  private readonly fiveStep?: LessonFiveStepProgressHandler

  constructor(
    @Inject(LEARNING_PROJECTION) private readonly projection: LearningProjection,
    @Inject(LEARNING_ACCESS) private readonly access: LearningAccess,
    @Inject(INTERVENTION) private readonly intervention: Intervention,
    @Inject(CLASS_TEACHING_REVIEW) private readonly classTeachingReview?: ClassTeachingReviewReader,
    @Inject(CONTENT_CATALOG) private readonly contentCatalog?: ContentCatalog,
    @Inject(QUESTION_SUPPLY) private readonly questionSupply?: QuestionSupply & TeacherTaskQuestionSelectionOwner,
    @Inject('PRISMA') prisma?: PrismaClient,
  ) {
    this.questionPreviews = new PrismaTeacherTaskQuestionPreviewStore(prisma as never)
    if (prisma) this.fiveStep = new LessonFiveStepProgressHandler(new PrismaLessonFiveStepStore(prisma))
  }

  /** Privacy-safe five-step progress summary (issue #530): no dialogs, raw answers, or AI internals. */
  @Get('students/:studentId/learning-lessons/:lessonRef/five-step')
  async getStudentLessonFiveStep(
    @Param('studentId', ParseIntPipe) studentId: number,
    @Param('lessonRef') lessonRef: string,
    @Req() req: any,
  ) {
    try {
      if (!req.user?.roles?.includes('teacher')) {
        throw new LearningCoreError('forbidden', '仅教师可读取学生五步学习进度')
      }
      if (!this.fiveStep) throw new LearningCoreError('dependency_unavailable', '五步学习进度暂不可用')
      const decision = await this.access.authorize({
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        learnerRef: `student:${studentId}`,
        capability: 'learner_insight.read',
        context: learningCoreHttpContext(req),
      })
      if (decision.decision !== 'allow') throw new LearningCoreError('forbidden', '当前教师无权读取该学生五步学习进度')
      return await this.fiveStep.readSafeProjection({ learnerId: studentId, lessonId: numericLessonId(lessonRef) })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('learning-students')
  async listAuthorizedLearners(@Req() req: any) {
    try {
      if (!req.user?.roles?.includes('teacher')) {
        throw new LearningCoreError('forbidden', '仅教师可读取学生学习清单')
      }
      return await this.access.listAuthorizedLearners({
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        capability: 'learner_insight.read',
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('authorized-classes')
  async listAuthorizedClasses(@Req() req: any) {
    try {
      if (!req.user?.roles?.includes('teacher')) {
        throw new LearningCoreError('forbidden', '仅教师可读取授权班级')
      }
      return await this.access.listAuthorizedClasses({
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        capability: 'teacher_class_context.read',
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('students/:studentId/learning-insight')
  async getStudentLearningInsight(
    @Param('studentId', ParseIntPipe) studentId: number,
    @Req() req: any,
  ) {
    try {
      if (!req.user?.roles?.includes('teacher')) {
        throw new LearningCoreError('forbidden', '仅教师可读取学生学习画像')
      }
      return await this.projection.read({
        view: 'learner_insight',
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        learnerRef: `student:${studentId}`,
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('classes/:classId/learning-worklist')
  async getClassLearningWorklist(
    @Param('classId', ParseIntPipe) classId: number,
    @Req() req: any,
  ) {
    try {
      if (!req.user?.roles?.includes('teacher')) {
        throw new LearningCoreError('forbidden', '仅教师可读取班级学习工作清单')
      }
      return await this.projection.read({
        view: 'teacher_worklist',
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        classRef: `class:${classId}`,
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('classes/:classId/teaching-review')
  async triggerClassTeachingReview(
    @Param('classId', ParseIntPipe) classId: number,
    @Body() body: { startDate?: string; endDate?: string },
    @Req() req: any,
  ) {
    try {
      this.requireTeacher(req)
      return await this.requireClassTeachingReview().trigger({
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        classRef: `class:${classId}`,
        startDate: body?.startDate ?? '',
        endDate: body?.endDate ?? '',
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('classes/:classId/teaching-review')
  async getClassTeachingReview(
    @Param('classId', ParseIntPipe) classId: number,
    @Query() query: { startDate?: string; endDate?: string },
    @Req() req: any,
  ) {
    try {
      this.requireTeacher(req)
      return await this.requireClassTeachingReview().read({
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        classRef: `class:${classId}`,
        startDate: query?.startDate ?? '',
        endDate: query?.endDate ?? '',
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('classes/:classId/learning-tasks')
  async publishTeacherTask(
    @Param('classId', ParseIntPipe) classId: number,
    @Body() dto: PublishTeacherTaskDto,
    @Req() req: any,
  ) {
    try {
      if (this.publishTeacherTaskContract(dto) === 'v1') {
        this.requireTeacher(req)
        const contentScope = this.readContentScope(dto)
        return await this.intervention.dispatch({
          type: 'assign',
          actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
          context: learningCoreCommandHttpContext(req),
          classRef: `class:${classId}`,
          ...(dto.learnerIds !== undefined ? { learnerRefs: dto.learnerIds.map(id => `student:${id}`) } : {}),
          title: dto.title,
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          taskType: dto.taskType,
          guidance: { reason: dto.reason, estimatedMinutes: dto.estimatedMinutes, completionCriteria: dto.completionCriteria, nextStep: dto.nextStep },
          scheduledFor: dto.scheduledFor,
          ...(dto.dueAt !== undefined ? { dueAt: dto.dueAt } : {}),
          ...(contentScope ? { contentScope } : {}),
        })
      }
      const actor = this.teacherActor(req)
      const context = requiredLearningCoreCommandHttpContext(req)
      const classRef = `class:${classId}`
      req.res?.setHeader?.('Cache-Control', 'private, no-store')
      const scope = await this.resolveAssignableScope({
        actor,
        classRef,
        bindingRef: dto.bindingRef!,
        knowledgePointRef: dto.knowledgePointRef!,
        context,
      })
      return await this.intervention.dispatch({
        type: 'assign',
        actor,
        context,
        classRef,
        ...(dto.learnerIds !== undefined ? { learnerRefs: dto.learnerIds.map(id => `student:${id}`) } : {}),
        title: dto.title,
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        taskType: dto.taskType,
        guidance: {
          reason: dto.reason,
          estimatedMinutes: dto.estimatedMinutes,
          completionCriteria: dto.completionCriteria,
          nextStep: dto.nextStep,
        },
        scheduledFor: dto.scheduledFor,
        ...(dto.dueAt !== undefined ? { dueAt: dto.dueAt } : {}),
        contractVersion: 2,
        kind: 'knowledge_targets',
        contentSelection: {
          kind: 'versioned',
          documentVersionRef: scope.documentVersionRef,
          ...(scope.outlineVersionRef !== undefined ? { outlineVersionRef: scope.outlineVersionRef } : {}),
          ...(scope.sectionVersionRef !== undefined ? { sectionVersionRef: scope.sectionVersionRef } : {}),
        },
          knowledgePointTargets: [{ bindingRef: scope.bindingRef, knowledgePointRef: dto.knowledgePointRef! }],
        ...(dto.questionPreviewRef !== undefined ? { questionPreviewRef: dto.questionPreviewRef } : {}),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('classes/:classId/learning-task-question-previews')
  async previewTeacherTaskQuestions(
    @Param('classId', ParseIntPipe) classId: number,
    @Body() dto: PreviewTeacherTaskQuestionsDto,
    @Req() req: any,
  ) {
    try {
      const actor = this.teacherActor(req)
      const context = requiredLearningCoreCommandHttpContext(req)
      const classRef = `class:${classId}`
      const scope = await this.resolveAssignableScope({ actor, classRef, bindingRef: dto.bindingRef, knowledgePointRef: dto.knowledgePointRef, context })
      const learnerIds = await this.authorizedTaskLearnerIds(actor, classRef, context, dto.learnerIds)
      const anchorLearnerId = learnerIds[0]
      const selection = await this.requireQuestionSupply().selectForTeacherTask({
        anchorLearnerRef: `student:${anchorLearnerId}`,
        lessonRef: scope.lessonRef,
        knowledgePointRef: dto.knowledgePointRef,
        count: 5,
        selectionBusinessKey: `teacher-task-preview:${createHash('sha256').update(context.idempotencyKey).digest('hex')}`,
      })
      if (selection.status === 'insufficient') {
        throw new LearningCoreError('invalid_state', `已审核题库不足 ${selection.required} 题，当前仅 ${selection.available} 题`)
      }
      const issued = await this.questionPreviews.issue({
        teacherId: req.user.id,
        classId,
        anchorLearnerId,
        lessonRef: scope.lessonRef,
        knowledgePointRef: dto.knowledgePointRef,
        questionSelectionRef: selection.selectionRef,
        idempotencyKey: context.idempotencyKey,
        requestFingerprint: createHash('sha256').update(JSON.stringify({
          classRef, bindingRef: dto.bindingRef, knowledgePointRef: dto.knowledgePointRef, learnerIds,
        })).digest('hex'),
      })
      req.res?.setHeader?.('Cache-Control', 'private, no-store')
      return {
        questionPreviewRef: issued.previewRef,
        replayed: issued.replayed,
        questions: selection.items.map((item, index) => {
          const grade = selection.gradingSnapshot[index]
          if (!grade || grade.questionRef !== item.questionRef) throw new LearningCoreError('dependency_unavailable', '教师任务题组答案暂时不可用')
          return {
            type: item.type,
            stem: item.stem,
            options: item.options.map(option => ({ ...option })),
            correctAnswer: grade.correctAnswer,
          }
        }),
      }
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('learning-tasks/:taskId/feedback')
  async sendTeacherTaskFeedback(
    @Param('taskId', ParseIntPipe) taskId: number,
    @Body() dto: SendTeacherTaskFeedbackDto,
    @Req() req: any,
  ) {
    try {
      this.requireTeacher(req)
      return await this.intervention.dispatch({
        type: 'send_teacher_task_feedback',
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        context: learningCoreCommandHttpContext(req),
        taskRef: `daily-task:${taskId}`,
        message: dto.message,
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('classes/:classId/learning-tasks/worklist')
  async getTeacherTaskWorklist(
    @Param('classId', ParseIntPipe) classId: number,
    @Req() req: any,
    @Query() query: any = {},
  ) {
    try {
      this.requireTeacher(req)
      const parsed = this.readTeacherTaskWorklistQuery(query)
      const { contractVersion, limit } = parsed
      if (contractVersion === 2) req.res?.setHeader?.('Cache-Control', 'private, no-store')
      return await this.intervention.progress({
        view: 'teacher_task_worklist',
        actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' },
        classRef: `class:${classId}`,
        ...(contractVersion === 2 ? {
          contractVersion: 2 as const,
          ...(parsed.bucket !== undefined ? { bucket: parsed.bucket } : {}),
          ...(parsed.cursor !== undefined ? { cursor: parsed.cursor } : {}),
          ...(limit !== undefined ? { limit } : {}),
        } : {}),
        context: learningCoreHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  private requireTeacher(req: any) {
    if (!req.user?.roles?.includes('teacher')) {
      throw new LearningCoreError('forbidden', '仅教师可管理班级学习任务')
    }
  }

  private teacherActor(req: any): { actorId: `teacher:${number}`; role: 'teacher' } {
    if (req?.user?.activeRole !== 'teacher' || !req.user?.roles?.includes('teacher')
      || !Number.isSafeInteger(req.user.id) || req.user.id < 1) {
      throw new LearningCoreError('forbidden', '仅当前教师身份可发布学习任务')
    }
    return { actorId: `teacher:${req.user.id}`, role: 'teacher' }
  }

  private async resolveAssignableScope(input: {
    actor: { actorId: `teacher:${number}`; role: 'teacher' }
    classRef: string
    bindingRef: string
    knowledgePointRef: string
    context: { requestId: string; correlationId: string; occurredAt: string }
  }) {
    const seen = new Set<string>()
    let cursor: string | undefined
    let pages = 0
    let items = 0
    for (;;) {
      if (++pages > 100) throw new LearningCoreError('dependency_unavailable', '教师任务教材范围暂时不可用')
      const page = await this.requireContentCatalog().listTeacherAssignableScopes({
        actor: input.actor,
        classRef: input.classRef,
        limit: 100,
        ...(cursor !== undefined ? { cursor } : {}),
        context: input.context,
      })
      if ((items += page.items.length) > 10_000) {
        throw new LearningCoreError('dependency_unavailable', '教师任务教材范围暂时不可用')
      }
      const scope = page.items.find(item => item.bindingRef === input.bindingRef)
      if (scope) {
        if (!scope.knowledgePoints.some(point => point.knowledgePointRef === input.knowledgePointRef)) {
          throw new LearningCoreError('not_found', '教师任务知识点目标不可用')
        }
        return scope
      }
      if (!page.nextCursor) throw new LearningCoreError('not_found', '教师任务教材范围不可用')
      if (seen.has(page.nextCursor)) throw new LearningCoreError('dependency_unavailable', '教师任务教材范围暂时不可用')
      seen.add(page.nextCursor)
      cursor = page.nextCursor
    }
  }

  private requireContentCatalog(): ContentCatalog {
    if (!this.contentCatalog) throw new LearningCoreError('dependency_unavailable', '教师任务教材范围暂时不可用')
    return this.contentCatalog
  }

  private requireQuestionSupply(): QuestionSupply & TeacherTaskQuestionSelectionOwner {
    if (!this.questionSupply) throw new LearningCoreError('dependency_unavailable', '教师任务题组暂时不可用')
    return this.questionSupply
  }

  private async authorizedTaskLearnerIds(
    actor: { actorId: `teacher:${number}`; role: 'teacher' },
    classRef: string,
    context: { requestId: string; correlationId: string; occurredAt: string },
    requested: number[] | undefined,
  ): Promise<number[]> {
    const authorized = await this.access.listAuthorizedLearners({ actor, capability: 'teacher_task.assign', context })
    const roster = authorized.learners
      .filter(learner => learner.assignments.some(assignment => assignment.classRef === classRef))
      .map(learner => Number(learner.learnerRef.slice('student:'.length)))
      .filter(id => Number.isSafeInteger(id) && id > 0)
      .sort((left, right) => left - right)
    const selected = requested === undefined ? roster : [...new Set(requested)].sort((left, right) => left - right)
    if (selected.length === 0 || selected.some(id => !roster.includes(id))) {
      throw new LearningCoreError('forbidden', '教师无权向所选学生预览任务题组')
    }
    return selected
  }

  private publishTeacherTaskContract(dto: PublishTeacherTaskDto): 'v1' | 'v2' {
    const hasV2 = dto.bindingRef !== undefined || dto.knowledgePointRef !== undefined
    const hasV1 = dto.documentId !== undefined || dto.chapterId !== undefined || dto.sectionId !== undefined
    if (hasV1 && hasV2) throw new LearningCoreError('invalid_command', '教师任务请求不能混用 V1 与 V2 字段')
    if (hasV2) {
      if (!dto.bindingRef || !dto.knowledgePointRef) throw new LearningCoreError('invalid_command', '教师任务 V2 范围不完整')
      return 'v2'
    }
    if (dto.documentId === undefined && (dto.chapterId !== undefined || dto.sectionId !== undefined)) {
      throw new LearningCoreError('invalid_command', '教师任务 V1 教材范围无效')
    }
    return 'v1'
  }

  private readContentScope(dto: PublishTeacherTaskDto) {
    if (dto.documentId === undefined) return undefined
    return {
      documentRef: `document:${dto.documentId}`,
      ...(dto.chapterId !== undefined ? { chapterRef: `document-outline:${dto.chapterId}` } : {}),
      ...(dto.sectionId !== undefined ? { sectionRef: `document-section:${dto.sectionId}` } : {}),
    }
  }

  private requireClassTeachingReview(): ClassTeachingReviewReader {
    if (!this.classTeachingReview) throw new LearningCoreError('dependency_unavailable', '班级教学复盘暂时不可用')
    return this.classTeachingReview
  }

  private readTeacherTaskWorklistQuery(query: unknown): { contractVersion?: 2; bucket?: 'active' | 'needs_action' | 'ended'; cursor?: string; limit?: number } {
    if (!query || typeof query !== 'object' || Array.isArray(query)) throw new LearningCoreError('invalid_command', '教师任务清单查询无效')
    const input = query as Record<string, unknown>
    const allowed = new Set(['contract', 'bucket', 'cursor', 'limit'])
    if (Object.keys(input).some(key => !allowed.has(key) || Array.isArray(input[key]) || typeof input[key] !== 'string' || !(input[key] as string).trim())) {
      throw new LearningCoreError('invalid_command', '教师任务清单查询无效')
    }
    if (input.contract === undefined) {
      if (input.bucket !== undefined || input.cursor !== undefined || input.limit !== undefined) throw new LearningCoreError('invalid_command', '教师任务清单版本参数无效')
      return {}
    }
    if (input.contract !== 'v2') throw new LearningCoreError('invalid_command', '教师任务清单版本无效')
    if (input.bucket !== undefined && input.bucket !== 'active' && input.bucket !== 'needs_action' && input.bucket !== 'ended') throw new LearningCoreError('invalid_command', '教师任务清单筛选无效')
    const limit = input.limit === undefined ? undefined : Number(input.limit)
    if (limit !== undefined && (!/^[1-9]\d*$/.test(input.limit as string) || limit > 50)) throw new LearningCoreError('invalid_command', '教师任务清单分页无效')
    return { contractVersion: 2, ...(input.bucket ? { bucket: input.bucket as 'active' | 'needs_action' | 'ended' } : {}), ...(input.cursor ? { cursor: input.cursor as string } : {}), ...(limit ? { limit } : {}) }
  }

}

function numericLessonId(value: string): number {
  const match = /^lesson:([1-9]\d*)$/.exec(value ?? '')
  if (!match) throw new LearningCoreError('invalid_command', '课时引用不合法')
  return Number(match[1])
}
