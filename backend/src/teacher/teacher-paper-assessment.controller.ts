import { BadRequestException, Body, Controller, Get, Inject, Param, ParseIntPipe, Patch, Post, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { LEARNING_PROJECTION, LEARNING_UNIT, LearningCoreError, type LearningProjection, type LearningUnit } from '../learning-core/public/v1'
import { learningCoreCommandHttpContext, learningCoreHttpContext, requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { TeacherPaperUploadGuard } from './teacher-paper-upload.guard'
import { PaperAssessmentConfirmDto } from '../learning-core/adapters/http/paper-assessment-confirm.dto'
import { paperAssessmentContentHash, paperAssessmentStudentUploadOptions, paperAssessmentUploadOptions } from '../learning-core/adapters/http/paper-assessment-upload'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { PaperAssessmentReviewedSelectionDto } from '../learning-core/adapters/http/paper-assessment-reviewed-selection.dto'
import { PaperAssessmentCandidateReviewDto } from '../learning-core/adapters/http/paper-assessment-candidate-review.dto'
import { ReviewedWholePaperHandler, type ReviewedWholePaperManualGradeItem } from '../learning-core/implementation/reviewed-whole-paper-handler'
import { ReviewedWholePaperAuthorizedReader } from '../learning-core/implementation/reviewed-whole-paper-authorized-reader'
import { ReviewedWholePaperBatchCoordinator } from '../learning-core/implementation/reviewed-whole-paper-batch-coordinator'
import { ReviewedWholePaperBatchAuthorizedReader } from '../learning-core/implementation/reviewed-whole-paper-batch-authorized-reader'
import { PrivateLearningAssetIngress } from '../learning-core/learning-asset/private-learning-asset-blob-store'
import { TeacherWholePaperBatchUploadGuard } from './teacher-whole-paper-batch-upload.guard'
import { acceptTeacherWholePaperUpload, discardTeacherWholePaperUpload, type WholePaperIngressReceipt } from './teacher-whole-paper-batch-ingress'
import { requireTeacherWholePaperBatchMode } from '../learning-core/implementation/teacher-whole-paper-batch-mode'
import { ReviewedWholePaperWorkflow } from '../learning-core/implementation/reviewed-whole-paper-workflow'

type NoStoreResponse = { setHeader(name: string, value: string): void }

@ActiveRole('teacher')
@Controller('teacher')
export class TeacherPaperAssessmentController {
  constructor(
    @Inject(LEARNING_UNIT) private readonly learningUnit: LearningUnit,
    private readonly reviewedWholePaper: ReviewedWholePaperHandler,
    @Inject(LEARNING_PROJECTION) private readonly learningProjection: LearningProjection,
    private readonly reviewedWholePaperReader: ReviewedWholePaperAuthorizedReader,
    private readonly reviewedWholePaperBatches?: ReviewedWholePaperBatchCoordinator,
    private readonly assetIngress?: PrivateLearningAssetIngress,
    private readonly reviewedWholePaperBatchReader?: ReviewedWholePaperBatchAuthorizedReader,
    private readonly reviewedWholePaperWorkflow?: ReviewedWholePaperWorkflow,
  ) {}

  /**
   * Compatibility intake remains live until LearningAsset can issue a teacher
   * grant and stage bytes for this use case. The new scope seam is internal.
   */
  @Post('students/:studentId/lessons/:lessonId/paper-assessments') @UseGuards(TeacherPaperUploadGuard) @UseInterceptors(FileInterceptor('file', paperAssessmentUploadOptions))
  async upload(@Param('studentId', ParseIntPipe) studentId: number, @Param('lessonId', ParseIntPipe) lessonId: number, @UploadedFile() file: Express.Multer.File, @Body() body: unknown, @Req() req: any) {
    try {
      this.requireTeacher(req)
      if (!file) throw new BadRequestException('仅支持不超过 10MB 的 PDF、JPEG、PNG 或 WebP 试卷')
      const teacherScope = this.teacherScope(body)
      return await this.learningUnit.execute({ type: 'prepare_paper_assessment', actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, learnerRef: `student:${studentId}`, context: learningCoreCommandHttpContext(req), unitRef: `lesson:${lessonId}`, upload: { storageKey: file.filename, fileName: file.originalname, mimeType: file.mimetype, contentHash: await paperAssessmentContentHash(file) }, source: 'teacher_collected_upload', ...(teacherScope ? { teacherScope } : {}) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('students/:studentId/courses/:courseId/whole-paper-assessments') @UseGuards(TeacherPaperUploadGuard) @UseInterceptors(FileInterceptor('file', paperAssessmentUploadOptions))
  async prepareWholePaper(
    @Param('studentId', ParseIntPipe) studentId: number,
    @Param('courseId', ParseIntPipe) courseId: number,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    try {
      if (!file) throw new BadRequestException('仅支持不超过 10MB 的 PDF、JPEG、PNG 或 WebP 试卷')
      const actor = this.teacherActor(req)
      const target = this.reviewedWholePaperTarget(body, studentId, courseId)
      const context = requiredLearningCoreCommandHttpContext(req)
      if (!this.reviewedWholePaperWorkflow) throw new LearningCoreError('dependency_unavailable', '整卷批改工作流不可用')
      const attempt = await this.reviewedWholePaperWorkflow.prepare({
        actor, ...target, filePath: file.path, fileName: file.originalname, mimeType: file.mimetype,
        contentHash: await paperAssessmentContentHash(file), context,
      })
      const result = await this.reviewedWholePaperReader.readDraftProjection({ actor, attemptRef: attempt.attemptRef, context })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('paper-assessments/:attemptId/confirm')
  async confirm(@Param('attemptId', ParseIntPipe) attemptId: number, @Body() body: PaperAssessmentConfirmDto, @Req() req: any) {
    try {
      this.requireTeacher(req)
      return await this.learningUnit.execute({ type: 'confirm_paper_assessment', actor: { actorId: `teacher:${req.user.id}`, role: 'teacher' }, context: learningCoreCommandHttpContext(req), attemptRef: `paper-assessment:${attemptId}`, responses: (body.answers || []).map(answer => ({ questionRef: `question:${answer.questionId}`, answer: answer.answer })) })
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('whole-paper-assessments/:attemptRef/confirm')
  async confirmWholePaper(
    @Param('attemptRef') attemptRef: string,
    @Body() body: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    try {
      const actor = this.teacherActor(req)
      const canonicalAttemptRef = this.reviewedWholePaperAttemptRef(attemptRef)
      const confirmation = this.reviewedWholePaperConfirmation(body)
      const context = requiredLearningCoreCommandHttpContext(req)
      // Confirmation is a publication command, so re-prove the current
      // class/learner/course/binding authorization immediately before it.
      await this.reviewedWholePaperReader.read({ actor, attemptRef: canonicalAttemptRef, context: learningCoreHttpContext(req) })
      const result = await this.reviewedWholePaper.confirmPublication({
        actor,
        attemptRef: canonicalAttemptRef,
        ...confirmation,
        context,
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  /** Discarding a draft is terminal and deliberately does not emit a learning fact. */
  @Post('whole-paper-assessments/:attemptRef/abandon')
  async abandonWholePaper(
    @Param('attemptRef') attemptRef: string,
    @Body() body: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    try {
      const actor = this.teacherActor(req)
      const canonicalAttemptRef = this.reviewedWholePaperAttemptRef(attemptRef)
      // Reuse the same current class/learner/course/binding proof as the GET
      // projection before the private owner applies its owner/version CAS.
      await this.reviewedWholePaperReader.read({ actor, attemptRef: canonicalAttemptRef, context: learningCoreHttpContext(req) })
      const result = await this.reviewedWholePaper.abandon({
        actor,
        attemptRef: canonicalAttemptRef,
        expectedAttemptVersion: this.reviewedWholePaperAbandonment(body),
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return { attemptRef: result.attemptRef, state: 'abandoned' as const, attemptVersion: result.attemptVersion }
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('whole-paper-assessments/:attemptRef')
  async readWholePaper(
    @Param('attemptRef') attemptRef: string,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    try {
      const result = await this.reviewedWholePaperReader.readDraftProjection({
        actor: this.teacherActor(req),
        attemptRef: this.reviewedWholePaperAttemptRef(attemptRef),
        context: learningCoreHttpContext(req),
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Patch('whole-paper-assessments/:attemptRef/items')
  async reviseWholePaperItems(
    @Param('attemptRef') attemptRef: string,
    @Body() body: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    try {
      const actor = this.teacherActor(req)
      const canonicalAttemptRef = this.reviewedWholePaperAttemptRef(attemptRef)
      const revision = this.reviewedWholePaperItems(body)
      const authorized = await this.reviewedWholePaperReader.readQuestionMatchingScope({ actor, attemptRef: canonicalAttemptRef, context: learningCoreHttpContext(req) })
      await this.reviewedWholePaper.reviseManualGrades({ actor, attemptRef: canonicalAttemptRef, ...revision, matchingScope: authorized.scope })
      const result = await this.reviewedWholePaperReader.readDraftProjection({ actor, attemptRef: canonicalAttemptRef, context: learningCoreHttpContext(req) })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  /**
   * The existing PaperAssessment owner re-proves the original operator and
   * current teacher scope before returning this sensitive OCR projection.
   */
  @Get('paper-assessments/:attemptId')
  async read(@Param('attemptId', ParseIntPipe) attemptId: number, @Req() req: any, @Res({ passthrough: true }) response: NoStoreResponse) {
    try {
      const result = await this.learningUnit.read({
        view: 'paper_assessment', actor: this.teacherActor(req), attemptRef: `paper-assessment:${attemptId}`,
        context: learningCoreHttpContext(req),
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Get('paper-assessment-batches/:batchRef/results')
  async readBatchResults(
    @Param('batchRef') batchRef: string,
    @Query() query: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    try {
      this.requireEmptyBatchResultQuery(query)
      const result = await this.learningProjection.read({
        view: 'teacher_paper_batch_result',
        actor: this.teacherActor(req),
        batchRef: this.paperAssessmentBatchRef(batchRef),
        context: learningCoreHttpContext(req),
      })
      if (result.view !== 'teacher_paper_batch_result') {
        throw new LearningCoreError('invalid_state', '教师试卷批次结果投影无效')
      }
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('paper-assessment-batches/reviewed-whole-paper')
  async createWholePaperBatch(@Body() body: unknown, @Req() req: any, @Res({ passthrough: true }) response: NoStoreResponse) {
    try {
      requireTeacherWholePaperBatchMode(this.teacherActor(req).actorId, 'create')
      const result = await this.requireWholePaperBatches().create({
        actor: this.teacherActor(req),
        ...this.wholePaperBatchCreate(body),
        context: requiredLearningCoreCommandHttpContext(req),
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return this.safeBatchProgress(result.batch)
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('paper-assessment-batches/:batchRef/items/:itemRef/whole-paper') @UseGuards(TeacherWholePaperBatchUploadGuard) @UseInterceptors(FileInterceptor('file', paperAssessmentStudentUploadOptions))
  async uploadWholePaperBatchItem(
    @Param('batchRef') batchRef: string,
    @Param('itemRef') itemRef: string,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    let received: WholePaperIngressReceipt | undefined
    try {
      const actor = this.teacherActor(req)
      requireTeacherWholePaperBatchMode(actor.actorId, 'upload')
      const ingress = this.requireAssetIngress()
      received = await acceptTeacherWholePaperUpload(ingress, file)
      const batch = await this.requireWholePaperBatches().upload({
        actor,
        batchRef: this.paperAssessmentBatchRef(batchRef),
        itemRef: this.paperAssessmentBatchItemRef(itemRef),
        displayName: received.displayName,
        declaredMimeType: received.declaredMimeType,
        contentHash: received.contentHash,
        ingressRef: received.ingressRef,
        context: requiredLearningCoreCommandHttpContext(req),
      })
      // A replayed linked item does not enter asset staging; dispose its fresh
      // ingress receipt rather than leaving an unreachable private blob.
      await discardTeacherWholePaperUpload(ingress, received).catch(() => undefined)
      response.setHeader('Cache-Control', 'private, no-store')
      return this.safeBatchProgress(batch)
    } catch (error) {
      const ingress = this.assetIngress
      if (ingress) await discardTeacherWholePaperUpload(ingress, received).catch(() => undefined)
      throwLearningCoreHttpException(error)
    }
  }

  @Get('paper-assessment-batches/:batchRef')
  async readWholePaperBatch(
    @Param('batchRef') batchRef: string,
    @Query() query: unknown,
    @Req() req: any,
    @Res({ passthrough: true }) response: NoStoreResponse,
  ) {
    try {
      this.requireEmptyBatchResultQuery(query)
      requireTeacherWholePaperBatchMode(this.teacherActor(req).actorId, 'read')
      const result = await this.requireWholePaperBatchReader().read({
        actor: this.teacherActor(req), batchRef: this.paperAssessmentBatchRef(batchRef), context: learningCoreHttpContext(req),
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return this.safeBatchProgress(result)
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('paper-assessments/:attemptId/reviewed-selection')
  async selectReviewed(@Param('attemptId', ParseIntPipe) attemptId: number, @Body() body: PaperAssessmentReviewedSelectionDto, @Req() req: any, @Res({ passthrough: true }) response: NoStoreResponse) {
    try {
      const result = await this.learningUnit.execute({
        type: 'select_reviewed_paper_assessment', actor: this.teacherActor(req), context: requiredLearningCoreCommandHttpContext(req),
        attemptRef: `paper-assessment:${attemptId}`,
        choices: (body.choices || []).map(choice => ({ candidateRef: choice.candidateRef, suggestionRef: choice.suggestionRef, answer: choice.answer })),
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Post('paper-assessments/:attemptId/reviewed-confirm')
  async confirmReviewed(@Param('attemptId', ParseIntPipe) attemptId: number, @Req() req: any, @Res({ passthrough: true }) response: NoStoreResponse) {
    try {
      const result = await this.learningUnit.execute({
        type: 'confirm_reviewed_paper_assessment', actor: this.teacherActor(req), context: requiredLearningCoreCommandHttpContext(req),
        attemptRef: `paper-assessment:${attemptId}`,
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return { attemptRef: result.attemptRef, state: 'confirmed' as const, nextAction: 'view_learning_insight' as const }
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Patch('paper-assessments/:attemptId/candidates/:candidateRef/review')
  async reviewCandidate(@Param('attemptId', ParseIntPipe) attemptId: number, @Param('candidateRef') candidateRef: string, @Body() body: PaperAssessmentCandidateReviewDto, @Req() req: any, @Res({ passthrough: true }) response: NoStoreResponse) {
    try {
      const result = await this.learningUnit.execute({
        type: 'review_paper_assessment_candidate', actor: this.teacherActor(req), context: requiredLearningCoreCommandHttpContext(req),
        attemptRef: `paper-assessment:${attemptId}`, candidateRef, expectedCandidateVersion: body.expectedCandidateVersion,
        text: body.text, ...(body.options ? { options: body.options.map(option => ({ label: option.label, content: option.content })) } : {}), answer: body.answer,
      })
      response.setHeader('Cache-Control', 'private, no-store')
      return result
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  private requireTeacher(req: any) {
    this.teacherActor(req)
  }

  private teacherActor(req: any): { actorId: `teacher:${number}`; role: 'teacher' } {
    if (req?.user?.activeRole !== 'teacher' || !Number.isSafeInteger(req.user.id) || req.user.id < 1) {
      throw new LearningCoreError('forbidden', '仅当前教师身份可代收或确认试卷')
    }
    return { actorId: `teacher:${req.user.id}`, role: 'teacher' }
  }

  /** New UI supplies the class scope; a missing body remains legacy compatibility only. */
  private teacherScope(body: unknown): { classRef: `class:${number}` } | undefined {
    if (body === undefined || body === null || (typeof body === 'object' && !Array.isArray(body) && Object.keys(body).length === 0)) return undefined
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new LearningCoreError('invalid_command', '教师试卷班级范围无效')
    const value = body as Record<string, unknown>
    if (Object.keys(value).length !== 1 || !Object.prototype.hasOwnProperty.call(value, 'classId')
      || !(typeof value.classId === 'string' || typeof value.classId === 'number') || !/^[1-9]\d*$/.test(String(value.classId))) {
      throw new LearningCoreError('invalid_command', '教师试卷班级范围无效')
    }
    const id = Number(value.classId)
    if (!Number.isSafeInteger(id)) throw new LearningCoreError('invalid_command', '教师试卷班级范围无效')
    return { classRef: `class:${id}` }
  }

  private reviewedWholePaperAttemptRef(value: unknown): `reviewed-whole-paper:${string}` {
    if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)) {
      throw new LearningCoreError('invalid_command', '整卷批改引用无效')
    }
    return `reviewed-whole-paper:${value}`
  }

  private paperAssessmentBatchRef(value: unknown): `paper-assessment-batch:${string}` {
    if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
      throw new LearningCoreError('invalid_command', '试卷批次引用无效')
    }
    return `paper-assessment-batch:${value.toLowerCase()}`
  }

  private paperAssessmentBatchItemRef(value: unknown): `paper-assessment-batch-item:${string}` {
    if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
      throw new LearningCoreError('invalid_command', '试卷批次成员引用无效')
    }
    return `paper-assessment-batch-item:${value.toLowerCase()}`
  }

  private requireEmptyBatchResultQuery(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 0) {
      throw new LearningCoreError('invalid_command', '试卷批次结果查询参数无效')
    }
  }

  private wholePaperBatchCreate(value: unknown): {
    classRef: `class:${number}`
    bindingRef: `course-content-binding:${string}`
    courseRef: `course:${number}`
    learnerRefs: Array<`student:${number}`>
  } {
    if (!value || typeof value !== 'object' || Array.isArray(value)) this.invalidWholePaperBatchCreate()
    const input = value as Record<string, unknown>
    if (Object.keys(input).length !== 4 || !['classRef', 'bindingRef', 'courseRef', 'learnerRefs'].every(key => Object.prototype.hasOwnProperty.call(input, key))
      || typeof input.classRef !== 'string' || !/^class:[1-9]\d*$/.test(input.classRef)
      || typeof input.bindingRef !== 'string' || !/^course-content-binding:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(input.bindingRef)
      || typeof input.courseRef !== 'string' || !/^course:[1-9]\d*$/.test(input.courseRef)
      || !Array.isArray(input.learnerRefs) || input.learnerRefs.length < 2 || input.learnerRefs.length > 60
      || new Set(input.learnerRefs).size !== input.learnerRefs.length || input.learnerRefs.some(ref => typeof ref !== 'string' || !/^student:[1-9]\d*$/.test(ref))) {
      this.invalidWholePaperBatchCreate()
    }
    return {
      classRef: input.classRef as `class:${number}`,
      bindingRef: input.bindingRef as `course-content-binding:${string}`,
      courseRef: input.courseRef as `course:${number}`,
      learnerRefs: input.learnerRefs as Array<`student:${number}`>,
    }
  }

  private safeBatchProgress(batch: {
    batchRef: string
    stateVersion: number
    total?: number
    phaseCounts?: unknown
    items: Array<{ itemRef: string, learnerRef: string, phase: string, attemptBound?: boolean, child?: { state: string, nextAction: string, attemptRef: string } }>
    expired?: boolean
  }) {
    const phaseCounts = batch.phaseCounts ?? batch.items.reduce<Record<string, number>>((counts, item) => {
      counts[item.phase] = (counts[item.phase] || 0) + 1
      return counts
    }, {})
    return {
      batchRef: batch.batchRef,
      stateVersion: batch.stateVersion,
      total: batch.total ?? batch.items.length,
      phaseCounts,
      items: batch.items.map(item => ({ itemRef: item.itemRef, learnerRef: item.learnerRef, phase: item.phase, uploaded: item.attemptBound ?? false,
        ...(item.child ? { child: { state: item.child.state, nextAction: item.child.nextAction, attemptRef: item.child.attemptRef } } : {}),
      })),
      expired: batch.expired ?? false,
    }
  }

  private requireWholePaperBatches() {
    if (!this.reviewedWholePaperBatches) throw new LearningCoreError('dependency_unavailable', '整卷试卷批次模块暂时不可用')
    return this.reviewedWholePaperBatches
  }

  private requireWholePaperBatchReader() {
    if (!this.reviewedWholePaperBatchReader) throw new LearningCoreError('dependency_unavailable', '整卷试卷批次读取模块暂时不可用')
    return this.reviewedWholePaperBatchReader
  }

  private requireAssetIngress() {
    if (!this.assetIngress) throw new LearningCoreError('dependency_unavailable', '试卷私有上传模块暂时不可用')
    return this.assetIngress
  }

  private invalidWholePaperBatchCreate(): never {
    throw new LearningCoreError('invalid_command', '整卷试卷批次创建参数无效')
  }

  private reviewedWholePaperConfirmation(body: unknown): { expectedAttemptVersion: number; expectedRevision: number } {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new LearningCoreError('invalid_command', '整卷确认参数无效')
    }
    const value = body as Record<string, unknown>
    const keys = Object.keys(value)
    if (keys.length !== 2 || !keys.every(key => key === 'expectedAttemptVersion' || key === 'expectedRevision')
      || typeof value.expectedAttemptVersion !== 'number' || !Number.isSafeInteger(value.expectedAttemptVersion) || value.expectedAttemptVersion < 1
      || typeof value.expectedRevision !== 'number' || !Number.isSafeInteger(value.expectedRevision) || value.expectedRevision < 1) {
      throw new LearningCoreError('invalid_command', '整卷确认参数无效')
    }
    return { expectedAttemptVersion: value.expectedAttemptVersion, expectedRevision: value.expectedRevision }
  }

  private reviewedWholePaperAbandonment(body: unknown): number {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new LearningCoreError('invalid_command', '整卷放弃参数无效')
    const value = body as Record<string, unknown>
    if (Object.keys(value).length !== 1 || value.expectedAttemptVersion === undefined
      || typeof value.expectedAttemptVersion !== 'number' || !Number.isSafeInteger(value.expectedAttemptVersion) || value.expectedAttemptVersion < 1) {
      throw new LearningCoreError('invalid_command', '整卷放弃参数无效')
    }
    return value.expectedAttemptVersion
  }

  private reviewedWholePaperTarget(body: unknown, studentId: number, courseId: number): { learnerRef: `student:${number}`, classRef: `class:${number}`, courseRef: `course:${number}`, bindingRef: `course-content-binding:${string}` } {
    if (!body || typeof body !== 'object' || Array.isArray(body) || !Number.isSafeInteger(studentId) || studentId < 1 || !Number.isSafeInteger(courseId) || courseId < 1) {
      throw new LearningCoreError('invalid_command', '整卷批改上传参数无效')
    }
    const value = body as Record<string, unknown>
    if (Object.keys(value).length !== 2 || !(typeof value.classId === 'string' || typeof value.classId === 'number')
      || !/^[1-9]\d*$/.test(String(value.classId)) || typeof value.bindingId !== 'string'
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value.bindingId)) {
      throw new LearningCoreError('invalid_command', '整卷批改上传参数无效')
    }
    const classId = Number(value.classId)
    if (!Number.isSafeInteger(classId)) throw new LearningCoreError('invalid_command', '整卷批改上传参数无效')
    return { learnerRef: `student:${studentId}`, classRef: `class:${classId}`, courseRef: `course:${courseId}`, bindingRef: `course-content-binding:${value.bindingId}` }
  }

  private reviewedWholePaperItems(body: unknown): { expectedAttemptVersion: number, items: ReviewedWholePaperManualGradeItem[] } {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new LearningCoreError('invalid_command', '整卷批改题目参数无效')
    const value = body as Record<string, unknown>
    if (Object.keys(value).length !== 2 || !Number.isSafeInteger(value.expectedAttemptVersion) || (value.expectedAttemptVersion as number) < 1 || !Array.isArray(value.items)) {
      throw new LearningCoreError('invalid_command', '整卷批改题目参数无效')
    }
    const items = value.items.map(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new LearningCoreError('invalid_command', '整卷批改题目参数无效')
      const source = item as Record<string, unknown>
      const allowed = ['itemRef', 'ordinal', 'state', 'maxPointsCenti', 'earnedPointsCenti', 'questionText', 'studentAnswer']
      if (Object.keys(source).some(key => !allowed.includes(key)) || !Number.isSafeInteger(source.ordinal)
        || (source.itemRef !== undefined && typeof source.itemRef !== 'string')
        || (source.state !== undefined && source.state !== 'active' && source.state !== 'removed')
        || (source.questionText !== undefined && typeof source.questionText !== 'string')
        || (source.studentAnswer !== undefined && typeof source.studentAnswer !== 'string')) throw new LearningCoreError('invalid_command', '整卷批改题目参数无效')
      return source as ReviewedWholePaperManualGradeItem
    })
    return { expectedAttemptVersion: value.expectedAttemptVersion as number, items }
  }
}
