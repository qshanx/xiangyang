import { Body, Controller, Get, Inject, Param, Patch, Post, Query, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { QUESTION_AUTHORING_OWNER, type QuestionAuthoringOwner, type QuestionDraftInput } from '../learning-core/content/implementation/question-authoring-owner'
import { LearningCoreError } from '../learning-core/public/v1'

type NoStoreResponse = { setHeader(name: string, value: string): void }

/** Thin teacher HTTP adapter; authorization, ownership, state, and idempotency stay in QuestionAuthoring. */
@ActiveRole('teacher')
@Controller('teacher')
export class TeacherQuestionAuthoringController {
  constructor(@Inject(QUESTION_AUTHORING_OWNER) private readonly authoring: QuestionAuthoringOwner) {}

  @Get('questions')
  async list(
    @Query() query: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    response.setHeader('Cache-Control', 'private, no-store')
    try {
      const actor = this.teacher(req)
      const input = this.listQuery(query)
      const result = await this.authoring.listQuestions({
        actor,
        classRef: `class:${input.classId}`,
        bindingRef: `course-content-binding:${input.bindingId}`,
        courseRef: `course:${input.courseId}`,
        ...(input.state === undefined ? {} : { state: input.state }),
        ...(input.cursor === undefined ? {} : { cursor: input.cursor }),
        limit: input.limit,
      })
      return result
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Get('questions/:questionId')
  async read(
    @Param('questionId') questionId: unknown,
    @Query() query: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    response.setHeader('Cache-Control', 'private, no-store')
    try {
      const actor = this.teacher(req)
      const input = this.detailQuery(query)
      return await this.authoring.readQuestion({
        actor,
        questionRef: `question:${this.positivePathId(questionId)}`,
        classRef: `class:${input.classId}`,
        bindingRef: `course-content-binding:${input.bindingId}`,
        courseRef: `course:${input.courseId}`,
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('questions')
  async create(
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    response.setHeader('Cache-Control', 'private, no-store')
    try {
      const actor = this.teacher(req)
      const input = this.createCommand(body)
      this.emptyQuery(query)
      return await this.authoring.createDraft({
        actor,
        classRef: `class:${input.classId}`,
        bindingRef: `course-content-binding:${input.bindingId}`,
        courseRef: `course:${input.courseId}`,
        draft: input.draft,
        context: requiredLearningCoreCommandHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  /** Local teacher Skill output is treated as the teacher's explicit review receipt. */
  @Post('classes/:classId/question-markdown-import')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 300_000, files: 1 } }))
  async importMarkdown(
    @Param('classId') classId: unknown,
    @Body() body: unknown,
    @UploadedFile() file: { originalname?: unknown; buffer?: unknown } | undefined,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    response.setHeader('Cache-Control', 'private, no-store')
    try {
      const input = this.markdownImport(body, classId, file)
      return await this.authoring.importMarkdown({
        actor: this.teacher(req), classRef: `class:${input.classId}`, bindingRef: input.bindingRef, courseRef: input.courseRef,
        lessonRef: input.lessonRef, primaryKnowledgePointRef: input.knowledgePointRef, markdown: input.markdown, sourceLabel: input.sourceLabel, test: input.test,
        context: requiredLearningCoreCommandHttpContext(req),
      })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Patch('questions/:questionId')
  async revise(
    @Param('questionId') questionId: unknown,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    response.setHeader('Cache-Control', 'private, no-store')
    try {
      const actor = this.teacher(req)
      const input = this.reviseCommand(body)
      this.emptyQuery(query)
      return await this.authoring.reviseDraft({
        actor,
        questionRef: `question:${this.positivePathId(questionId)}`,
        classRef: `class:${input.classId}`,
        bindingRef: `course-content-binding:${input.bindingId}`,
        courseRef: `course:${input.courseId}`,
        expectedContentVersion: input.expectedContentVersion,
        draft: input.draft,
        context: requiredLearningCoreCommandHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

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

  @Post('questions/:questionId/bind')
  async bind(
    @Param('questionId') questionId: unknown,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    response.setHeader('Cache-Control', 'private, no-store')
    try {
      const actor = this.teacher(req)
      const input = this.bindCommand(body)
      this.emptyQuery(query)
      return await this.authoring.bindPublished({
        actor,
        questionRef: `question:${this.positivePathId(questionId)}`,
        classRef: `class:${input.classId}`,
        bindingRef: `course-content-binding:${input.bindingId}`,
        courseRef: `course:${input.courseId}`,
        lessonRef: `lesson:${input.lessonId}`,
        primaryKnowledgePointRef: `knowledge-point:${input.primaryKnowledgePointId}`,
        expectedPlacementVersion: input.expectedPlacementVersion,
        context: requiredLearningCoreCommandHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('questions/:questionId/copy')
  async copy(
    @Param('questionId') questionId: unknown,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    response.setHeader('Cache-Control', 'private, no-store')
    try {
      const actor = this.teacher(req)
      const input = this.scopeCommand(body)
      this.emptyQuery(query)
      return await this.authoring.copyAsDraft({
        actor,
        questionRef: `question:${this.positivePathId(questionId)}`,
        classRef: `class:${input.classId}`,
        bindingRef: `course-content-binding:${input.bindingId}`,
        courseRef: `course:${input.courseId}`,
        context: requiredLearningCoreCommandHttpContext(req),
      })
    } catch (error) {
      throwLearningCoreHttpException(error)
    }
  }

  @Post('questions/:questionId/retire')
  async retire(
    @Param('questionId') questionId: unknown,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    response.setHeader('Cache-Control', 'private, no-store')
    try {
      const actor = this.teacher(req)
      const input = this.retireCommand(body)
      this.emptyQuery(query)
      return await this.authoring.retirePublished({
        actor,
        questionRef: `question:${this.positivePathId(questionId)}`,
        classRef: `class:${input.classId}`,
        bindingRef: `course-content-binding:${input.bindingId}`,
        courseRef: `course:${input.courseId}`,
        expectedContentVersion: input.expectedContentVersion,
        reason: input.reason,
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

  private markdownImport(body: unknown, classIdPath: unknown, file: { originalname?: unknown; buffer?: unknown } | undefined) {
    if (!body || typeof body !== 'object' || Array.isArray(body) || ![Object.prototype, null].includes(Object.getPrototypeOf(body))) this.invalid()
    const value = body as Record<string, unknown>
    if (Object.keys(value).length !== 6 || !Object.keys(value).every(key => ['bindingRef', 'courseRef', 'lessonRef', 'knowledgePointRef', 'testTitle', 'testKind'].includes(key))) this.invalid()
    const classId = this.positivePathId(classIdPath)
    const refs = ['bindingRef', 'courseRef', 'lessonRef', 'knowledgePointRef'] as const
    if (!refs.every(key => typeof value[key] === 'string') || typeof value.testTitle !== 'string' || !value.testTitle.trim() || value.testTitle.trim().length > 200
      || typeof value.testKind !== 'string' || !['unit_test', 'midterm', 'final', 'custom'].includes(value.testKind)) this.invalid()
    const bindingRef = value.bindingRef as string; const courseRef = value.courseRef as string
    const lessonRef = value.lessonRef as string; const knowledgePointRef = value.knowledgePointRef as string
    if (!/^course-content-binding:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(bindingRef)
      || !/^course:[1-9]\d*$/.test(courseRef) || !/^lesson:[1-9]\d*$/.test(lessonRef) || !/^knowledge-point:[1-9]\d*$/.test(knowledgePointRef)
      || typeof file?.originalname !== 'string' || !/\.md$/i.test(file.originalname) || typeof file.buffer !== 'object' || !Buffer.isBuffer(file.buffer) || !file.buffer.length) this.invalid()
    const markdown = file.buffer.toString('utf8')
    if (markdown.includes('\uFFFD')) this.invalid()
    return { classId, bindingRef, courseRef, lessonRef, knowledgePointRef, markdown, sourceLabel: file.originalname.slice(0, 200), test: { title: value.testTitle.trim(), kind: value.testKind as 'unit_test' | 'midterm' | 'final' | 'custom' } }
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

  private createCommand(value: unknown): { classId: number; courseId: number; bindingId: string; draft: QuestionDraftInput } {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) this.invalid()
    const body = value as Record<string, unknown>
    const keys = Object.keys(body)
    if (keys.length !== 4 || !keys.every(key => ['classId', 'courseId', 'bindingId', 'draft'].includes(key))) this.invalid()
    const classId = this.positiveId(body.classId)
    const courseId = this.positiveId(body.courseId)
    if (typeof body.bindingId !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(body.bindingId)) this.invalid()
    return { classId, courseId, bindingId: body.bindingId, draft: this.createDraft(body.draft) }
  }

  private scopeCommand(value: unknown): { classId: number; courseId: number; bindingId: string } {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) this.invalid()
    const body = value as Record<string, unknown>
    const keys = Object.keys(body)
    if (keys.length !== 3 || !keys.every(key => ['classId', 'courseId', 'bindingId'].includes(key))) this.invalid()
    const classId = this.positiveId(body.classId)
    const courseId = this.positiveId(body.courseId)
    if (typeof body.bindingId !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(body.bindingId)) this.invalid()
    return { classId, courseId, bindingId: body.bindingId }
  }

  private retireCommand(value: unknown): { classId: number; courseId: number; bindingId: string; expectedContentVersion: number; reason: string } {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) this.invalid()
    const body = value as Record<string, unknown>
    const keys = Object.keys(body)
    if (keys.length !== 5 || !keys.every(key => ['classId', 'courseId', 'bindingId', 'expectedContentVersion', 'reason'].includes(key))) this.invalid()
    const scope = this.scopeCommand({ classId: body.classId, courseId: body.courseId, bindingId: body.bindingId })
    const expectedContentVersion = this.positiveId(body.expectedContentVersion)
    if (typeof body.reason !== 'string' || !body.reason.trim() || body.reason.length > 500) this.invalid()
    return { ...scope, expectedContentVersion, reason: body.reason.trim() }
  }

  private bindCommand(value: unknown): { classId: number; courseId: number; bindingId: string; lessonId: number; primaryKnowledgePointId: number; expectedPlacementVersion: number } {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) this.invalid()
    const body = value as Record<string, unknown>
    const keys = Object.keys(body)
    if (keys.length !== 6 || !keys.every(key => ['classId', 'courseId', 'bindingId', 'lessonId', 'primaryKnowledgePointId', 'expectedPlacementVersion'].includes(key))) this.invalid()
    const classId = this.positiveId(body.classId)
    const courseId = this.positiveId(body.courseId)
    const lessonId = this.positiveId(body.lessonId)
    const primaryKnowledgePointId = this.positiveId(body.primaryKnowledgePointId)
    const expectedPlacementVersion = this.nonNegativeId(body.expectedPlacementVersion)
    if (typeof body.bindingId !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(body.bindingId)) this.invalid()
    return { classId, courseId, bindingId: body.bindingId, lessonId, primaryKnowledgePointId, expectedPlacementVersion }
  }

  private reviseCommand(value: unknown): { classId: number; courseId: number; bindingId: string; expectedContentVersion: number; draft: QuestionDraftInput } {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) this.invalid()
    const body = value as Record<string, unknown>
    const keys = Object.keys(body)
    if (keys.length !== 5 || !keys.every(key => ['classId', 'courseId', 'bindingId', 'expectedContentVersion', 'draft'].includes(key))) this.invalid()
    const classId = this.positiveId(body.classId)
    const courseId = this.positiveId(body.courseId)
    const expectedContentVersion = this.positiveId(body.expectedContentVersion)
    if (typeof body.bindingId !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(body.bindingId)) this.invalid()
    return { classId, courseId, bindingId: body.bindingId, expectedContentVersion, draft: this.createDraft(body.draft) }
  }

  private createDraft(value: unknown): QuestionDraftInput {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) this.invalid()
    const keys = Object.keys(value as Record<string, unknown>)
    if (!keys.every(key => ['type', 'title', 'content', 'analysis', 'correctAnswer', 'difficulty', 'sourceLabel'].includes(key))) this.invalid()
    return value as QuestionDraftInput
  }

  private listQuery(value: unknown): { classId: number; courseId: number; bindingId: string; state?: 'draft' | 'published' | 'retired'; cursor?: string; limit: number } {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) this.invalid()
    const query = value as Record<string, unknown>
    const keys = Object.keys(query)
    if (!keys.every(key => ['classId', 'courseId', 'bindingId', 'state', 'cursor', 'limit'].includes(key))) this.invalid()
    const classId = this.positiveQueryId(query.classId)
    const courseId = this.positiveQueryId(query.courseId)
    if (typeof query.bindingId !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(query.bindingId)) this.invalid()
    if (query.state !== undefined && query.state !== 'draft' && query.state !== 'published' && query.state !== 'retired') this.invalid()
    if (query.cursor !== undefined && (typeof query.cursor !== 'string' || !/^q1:[1-9]\d*$/.test(query.cursor))) this.invalid()
    const limit = query.limit === undefined ? 20 : this.positiveQueryId(query.limit)
    if (limit > 100) this.invalid()
    return {
      classId, courseId, bindingId: query.bindingId, limit,
      ...(query.state === undefined ? {} : { state: query.state }),
      ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
    }
  }

  private detailQuery(value: unknown): { classId: number; courseId: number; bindingId: string } {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.getPrototypeOf(value) !== Object.prototype) this.invalid()
    const query = value as Record<string, unknown>
    const keys = Object.keys(query)
    if (keys.length !== 3 || !keys.every(key => ['classId', 'courseId', 'bindingId'].includes(key))) this.invalid()
    const classId = this.positiveQueryId(query.classId)
    const courseId = this.positiveQueryId(query.courseId)
    if (typeof query.bindingId !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(query.bindingId)) this.invalid()
    return { classId, courseId, bindingId: query.bindingId }
  }

  private emptyQuery(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value as Record<string, unknown>).length !== 0) this.invalid()
  }

  private positiveId(value: unknown): number {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) this.invalid()
    return value
  }

  private nonNegativeId(value: unknown): number {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) this.invalid()
    return value
  }

  private positiveQueryId(value: unknown): number {
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) this.invalid()
    const parsed = Number(value)
    if (!Number.isSafeInteger(parsed)) this.invalid()
    return parsed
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
