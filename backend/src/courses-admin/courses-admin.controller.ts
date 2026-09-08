import { Controller, Get, Post, Put, Patch, Delete, Param, Body, ParseIntPipe, Req, Query, Headers, BadRequestException, UseInterceptors, UploadedFile } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { diskStorage } from 'multer'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { readFile, unlink } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { CoursesAdminService } from './courses-admin.service'
import { CourseContentBindingService } from './course-content-binding.service'
import { Grade8MathCourseBootstrapService, StudentTextbookCourseBootstrapService } from './grade8-math-course-bootstrap.service'
import { VerifiedTextbookCourseBootstrapService } from './verified-textbook-course-bootstrap.service'
import { Grade3MathCourseBootstrapService } from './grade3-math-course-bootstrap.service'
import { CurriculumQuestionBankImportService } from './curriculum-question-bank-import.service'
import { LessonFixedQuestionBankService } from './lesson-fixed-question-bank.service'
import { Permission } from '../auth/decorators/permission.decorator'
import { Public } from '../auth/decorators/public.decorator'
import { assertGrade3MathUpperProductionPublish, GRADE3_MATH_UPPER_PRODUCTION_IMPORT } from '../knowledge-admin/grade3-math-upper-production-import'
import { BootstrapGrade3MathCourseDto, BootstrapGrade8MathCourseDto, BootstrapVerifiedTextbookCourseDto, CreateCourseDto, ImportCurriculumQuestionBankDto, UpdateCourseDto, UpdateCourseAiConfigDto, CreateChapterDto, UpdateChapterDto, UpdateCourseStatusDto, CreateKnowledgePointDto, UpdateKnowledgePointDto, UpdateAiPlanDto, ApplyAiStructureDto, AiGenerateTemplateDto, AiSaveTemplateDto, SaveLessonContentV2Dto, UpdateLessonSectionDto, CreateCourseContentBindingDto, ReplaceCourseContentBindingDto, RetireCourseContentBindingDto, ReassignKnowledgePointLessonDto } from './dto/course.dto'

const productionPublishUploadDir = join(__dirname, '../../uploads/grade3_production_publish')
if (!existsSync(productionPublishUploadDir)) mkdirSync(productionPublishUploadDir, { recursive: true })

const grade3ProductionQuestionManifestUpload = {
  storage: diskStorage({
    destination: productionPublishUploadDir,
    filename: (_req, file, callback) => callback(null, `${Date.now()}-${Math.round(Math.random() * 1E9)}${extname(file.originalname)}`),
  }),
  fileFilter: (_req: any, file: Express.Multer.File, callback: (error: Error | null, accept: boolean) => void) => {
    if (file.fieldname === 'manifest' && extname(file.originalname).toLowerCase() === '.json') callback(null, true)
    else callback(new BadRequestException('生产发布仅接受章节题库 manifest JSON'), false)
  },
  limits: { fileSize: 4 * 1024 * 1024 },
}

@Controller('courses-admin')
export class CoursesAdminController {
  constructor(private readonly service: CoursesAdminService, private readonly bindings: CourseContentBindingService, private readonly grade8Bootstrap: Grade8MathCourseBootstrapService, private readonly studentTextbookBootstrap: StudentTextbookCourseBootstrapService, private readonly verifiedTextbookBootstrap: VerifiedTextbookCourseBootstrapService, private readonly grade3Bootstrap: Grade3MathCourseBootstrapService, private readonly questionBankImport: CurriculumQuestionBankImportService, private readonly lessonFixedQuestionBank: LessonFixedQuestionBankService) {}

  private idempotencyKey(value?: string) {
    if (!value?.trim()) throw new BadRequestException('必须提供 Idempotency-Key')
    return value.trim()
  }

  private trace(requestId?: string, correlationId?: string) {
    return { requestId: this.traceValue(requestId, 'X-Request-Id'), correlationId: this.traceValue(correlationId, 'X-Correlation-Id') }
  }

  private traceValue(value: unknown, name: string) {
    if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/.test(value.trim())) throw new BadRequestException(`${name} 非法`)
    return value.trim()
  }

  private publicBinding(value: any) {
    const fields = ['bindingRef', 'lessonRef', 'documentVersionRef', 'outlineVersionRef', 'sectionVersionRef', 'generation', 'status', 'stateVersion', 'createdAt', 'retiredAt', 'retireReason', 'supersedesBindingRef']
    return Object.fromEntries(fields.filter(field => value?.[field] !== undefined).map(field => [field, value[field]]))
  }

  // ─── Courses ───

  // This static route must precede `:id`, otherwise an Express-style router
  // could treat "content-bindings" as a course id.
  @Get('content-bindings') @Permission('course:view')
  async listContentBindings(@Query('lessonId') lessonId?: string) {
    if (lessonId !== undefined && (!/^\d+$/.test(lessonId) || !Number.isSafeInteger(Number(lessonId)) || Number(lessonId) <= 0)) throw new BadRequestException('lessonId 必须是正整数')
    return (await this.bindings.list(lessonId === undefined ? undefined : Number(lessonId))).map((value: any) => this.publicBinding(value))
  }

  @Get() @Permission('course:view')
  findAll(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('keyword') keyword?: string,
    @Query('templateType') templateType?: string,
    @Query('gradeId') gradeId?: number,
    @Query('subjectId') subjectId?: number,
    @Query('textbookId') textbookId?: number,
    @Query('status') status?: string,
  ) {
    return this.service.findAll({
      page: Number(page) || 1,
      pageSize: Number(pageSize) || 20,
      keyword,
      templateType,
      gradeId: gradeId ? Number(gradeId) : undefined,
      subjectId: subjectId ? Number(subjectId) : undefined,
      textbookId: textbookId ? Number(textbookId) : undefined,
      status,
    })
  }

  @Get(':id') @Permission('course:view')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.findOne(id)
  }

  @Post() @Permission('course:create')
  create(@Body() dto: CreateCourseDto, @Req() req: any) {
    return this.service.create(dto, req.user.id)
  }

  @Post('grade8-math-bootstrap') @Permission('course:edit', 'knowledge_base:view')
  bootstrapGrade8MathCourse(@Body() dto: BootstrapGrade8MathCourseDto, @Req() req: any) {
    return this.grade8Bootstrap.run(dto.knowledgeBaseId, dto.courseName, req.user.id)
  }

  @Post('textbook-bootstrap') @Permission('course:edit', 'knowledge_base:view')
  bootstrapStudentTextbookCourse(@Body() dto: BootstrapGrade8MathCourseDto, @Req() req: any) {
    return this.studentTextbookBootstrap.run(dto.knowledgeBaseId, dto.courseName, req.user.id)
  }

  @Post('grade3-math-upper-bootstrap') @Permission('course:edit', 'knowledge_base:view')
  bootstrapGrade3MathCourse(@Body() dto: BootstrapGrade3MathCourseDto, @Req() req: any) {
    return this.grade3Bootstrap.run(dto.knowledgeBaseId, dto.courseName, req.user.id)
  }

  /** One token-bound completion step for the already imported Grade 3 textbook.
   * It only publishes KB 58 and the immutable reviewed question manifest. */
  @Post('production-imports/grade3-math-upper/publish')
  @Public()
  @UseInterceptors(FileInterceptor('manifest', grade3ProductionQuestionManifestUpload))
  async publishGrade3MathUpperProduction(@UploadedFile() manifest: Express.Multer.File, @Req() req: any) {
    if (!manifest) throw new BadRequestException('请提供章节题库 manifest JSON')
    try {
      const manifestBytes = await readFile(manifest.path)
      assertGrade3MathUpperProductionPublish({
        token: req.header('x-grade3-import-token'),
        questionBankManifestSha256: createHash('sha256').update(manifestBytes).digest('hex'),
      })
      const questionManifest = JSON.parse(manifestBytes.toString('utf8'))
      if (questionManifest?.sourceBundleRef !== GRADE3_MATH_UPPER_PRODUCTION_IMPORT.sourceBundleRef) {
        throw new BadRequestException('章节题库不属于本次生产资料包')
      }
      const course = await this.grade3Bootstrap.runProduction(GRADE3_MATH_UPPER_PRODUCTION_IMPORT.knowledgeBaseId, '三年级上册数学·人教版')
      if (course.status === 'building') {
        return { status: 'building', knowledgeBaseId: GRADE3_MATH_UPPER_PRODUCTION_IMPORT.knowledgeBaseId, readyVersionCount: course.readyVersionCount }
      }
      const questionBank = await this.questionBankImport.import(course.courseId, (await this.grade3Bootstrap.productionReadiness(GRADE3_MATH_UPPER_PRODUCTION_IMPORT.knowledgeBaseId)).createdById, questionManifest)
      const lessonContent = await this.grade3Bootstrap.ensureStudentLessonContent(course.courseId)
      await this.grade3Bootstrap.activateProductionKnowledgeBase(GRADE3_MATH_UPPER_PRODUCTION_IMPORT.knowledgeBaseId, course.courseId)
      return { status: 'published', knowledgeBaseId: GRADE3_MATH_UPPER_PRODUCTION_IMPORT.knowledgeBaseId, course, questionBank, lessonContent }
    } finally {
      await unlink(manifest.path).catch(() => undefined)
    }
  }

  @Post(':courseId/curriculum-question-bank-import') @Permission('course:edit')
  importCurriculumQuestionBank(@Param('courseId', ParseIntPipe) courseId: number, @Body() dto: ImportCurriculumQuestionBankDto, @Req() req: any) {
    return this.questionBankImport.import(courseId, req.user.id, dto)
  }

  @Post('verified-textbook-bootstrap') @Permission('course:create', 'course:edit', 'knowledge_base:view')
  bootstrapVerifiedTextbookCourse(@Body() dto: BootstrapVerifiedTextbookCourseDto, @Req() req: any) {
    return this.verifiedTextbookBootstrap.run(dto.knowledgeBaseId, dto.courseName, req.user.id)
  }

  @Patch(':id') @Permission('course:edit')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCourseDto) {
    return this.service.update(id, dto)
  }

  @Patch(':id/status') @Permission('course:edit')
  updateStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCourseStatusDto) {
    return this.service.updateStatus(id, dto)
  }

  @Delete(':id') @Permission('course:delete')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id)
  }

  // ─── Chapters ───

  @Post('chapters/:id/generate-lesson') @Permission('course:edit')
  generateLesson(@Param('id', ParseIntPipe) id: number) {
    return this.service.generateLesson(id)
  }

  @Post('chapters/:id/save-lesson') @Permission('course:edit')
  saveLessonContent(@Param('id', ParseIntPipe) id: number, @Body() body: { content: any }) {
    return this.service.saveLessonContent(id, body.content)
  }

  // ─── Phase 2: V2 Lesson Content Generation ───

  @Post('chapters/:id/generate-lesson-v2') @Permission('course:edit')
  generateLessonV2(@Param('id', ParseIntPipe) id: number) {
    return this.service.generateLessonV2(id)
  }

  @Post('chapters/:id/save-lesson-v2') @Permission('course:edit')
  saveLessonContentV2(@Param('id', ParseIntPipe) id: number, @Body() body: SaveLessonContentV2Dto, @Req() req: any) {
    return this.service.saveLessonContentV2(id, body.content, req.user.id)
  }

  @Post('chapters/:id/regenerate-exercises') @Permission('course:edit')
  regenerateExercises(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.service.regenerateLessonExercises(id, req.user.id)
  }

  @Patch('chapters/:id/lesson-section') @Permission('course:edit')
  updateLessonSection(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateLessonSectionDto) {
    return this.service.updateLessonContentSection(id, dto.section, dto.data)
  }

  @Post(':courseId/batch-generate-lessons') @Permission('course:edit')
  batchGenerateLessons(@Param('courseId', ParseIntPipe) courseId: number, @Req() req: any) {
    return this.service.batchGenerateAllLessons(courseId, req.user.id)
  }

  @Post('chapters') @Permission('course:edit')
  createChapter(@Body() dto: CreateChapterDto) {
    return this.service.createChapter(dto)
  }

  @Patch('chapters/:id') @Permission('course:edit')
  updateChapter(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateChapterDto) {
    return this.service.updateChapter(id, dto)
  }

  @Delete('chapters/:id') @Permission('course:edit')
  deleteChapter(@Param('id', ParseIntPipe) id: number) {
    return this.service.deleteChapter(id)
  }

  // ─── Knowledge Points ───

  @Get('chapters/:id/knowledge-points') @Permission('course:view')
  getKnowledgePoints(@Param('id', ParseIntPipe) id: number) {
    return this.service.getKnowledgePointsByChapter(id)
  }

  // ─── Lesson Fixed Question Bank (issue #530) ───

  // Static segment routes must precede `chapters/:id`-style siblings only when
  // they share the same prefix depth; these use a distinct `lessons/` prefix.
  @Get('lessons/:lessonId/question-bank/status') @Permission('course:view')
  lessonQuestionBankStatus(@Param('lessonId', ParseIntPipe) lessonId: number) {
    return this.lessonFixedQuestionBank.status(lessonId)
  }

  @Post('lessons/:lessonId/question-bank/generate') @Permission('course:edit')
  generateLessonQuestionBank(
    @Param('lessonId', ParseIntPipe) lessonId: number,
    @Headers('idempotency-key') idempotencyKey: string,
    @Req() req: any,
  ) {
    return this.lessonFixedQuestionBank.generate({ lessonId, actorId: req.user.id, idempotencyKey: this.idempotencyKey(idempotencyKey) })
  }

  @Post('knowledge-points') @Permission('course:edit')
  createKnowledgePoint(@Body() dto: CreateKnowledgePointDto) {
    return this.service.createKnowledgePoint(dto)
  }

  @Patch('knowledge-points/:id') @Permission('course:edit')
  updateKnowledgePoint(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateKnowledgePointDto) {
    return this.service.updateKnowledgePoint(id, dto)
  }

  @Delete('knowledge-points/:id') @Permission('course:edit')
  deleteKnowledgePoint(@Param('id', ParseIntPipe) id: number) {
    return this.service.deleteKnowledgePoint(id)
  }

  @Post('knowledge-points/:id/reassign-lesson') @Permission('course:edit')
  async reassignKnowledgePointLesson(@Param('id', ParseIntPipe) id: number, @Body() dto: ReassignKnowledgePointLessonDto, @Headers('idempotency-key') idempotencyKey: string, @Headers('x-request-id') requestId: string, @Headers('x-correlation-id') correlationId: string, @Req() req: any) {
    const value = await this.bindings.reassignKnowledgePoint(id, { ...dto, idempotencyKey: this.idempotencyKey(idempotencyKey), context: this.trace(requestId, correlationId) }, req.user.id)
    return Object.fromEntries(['knowledgePointRef', 'previousChapterRef', 'lessonRef', 'expectedUpdatedAt', 'createdAt'].filter(field => value?.[field] !== undefined).map(field => [field, value[field]]))
  }

  @Post('content-bindings') @Permission('course:edit')
  async createContentBinding(@Body() dto: CreateCourseContentBindingDto, @Headers('idempotency-key') idempotencyKey: string, @Headers('x-request-id') requestId: string, @Headers('x-correlation-id') correlationId: string, @Req() req: any) {
    return this.publicBinding(await this.bindings.create({ ...dto, idempotencyKey: this.idempotencyKey(idempotencyKey), context: this.trace(requestId, correlationId) }, req.user.id))
  }

  @Post('content-bindings/:bindingRef/replace') @Permission('course:edit')
  async replaceContentBinding(@Param('bindingRef') bindingRef: string, @Body() dto: ReplaceCourseContentBindingDto, @Headers('idempotency-key') idempotencyKey: string, @Headers('x-request-id') requestId: string, @Headers('x-correlation-id') correlationId: string, @Req() req: any) {
    return this.publicBinding(await this.bindings.replace(bindingRef, { ...dto, idempotencyKey: this.idempotencyKey(idempotencyKey), context: this.trace(requestId, correlationId) }, req.user.id))
  }

  @Post('content-bindings/:bindingRef/retire') @Permission('course:edit')
  async retireContentBinding(@Param('bindingRef') bindingRef: string, @Body() dto: RetireCourseContentBindingDto, @Headers('idempotency-key') idempotencyKey: string, @Headers('x-request-id') requestId: string, @Headers('x-correlation-id') correlationId: string, @Req() req: any) {
    return this.publicBinding(await this.bindings.retire(bindingRef, { ...dto, idempotencyKey: this.idempotencyKey(idempotencyKey), context: this.trace(requestId, correlationId) }, req.user.id))
  }

  // ─── Lookups ───

  @Get('lookups/grades') @Permission('course:view')
  getGrades() { return this.service.getGrades() }

  @Get('lookups/subjects') @Permission('course:view')
  getSubjects() { return this.service.getSubjects() }

  @Get('lookups/textbooks') @Permission('course:view')
  getTextbooks() { return this.service.getTextbooks() }

  // ─── Phase 4: AI 配置 ───

  @Patch(':id/ai-config') @Permission('course:edit')
  updateAiConfig(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCourseAiConfigDto) {
    return this.service.updateAiConfig(id, dto)
  }

  @Get('lookups/knowledge-bases') @Permission('course:view')
  getAvailableKnowledgeBases() { return this.service.getAvailableKnowledgeBases() }

  @Get('lookups/prompts') @Permission('course:view')
  getAvailablePrompts() { return this.service.getAvailablePrompts() }

  @Get('lookups/ai-models') @Permission('course:view')
  getAvailableAiModels() { return this.service.getAvailableAiModels() }

  // ─── Sprint 2.1: AI 教学方案 ───

  @Post(':id/generate-ai-plan') @Permission('course:edit')
  generateAiPlan(@Param("id", ParseIntPipe) id: number, @Query("forceFail") forceFail?: string) {
    return this.service.generateAiPlan(id, forceFail === "true")
  }

  @Patch(':id/ai-plan') @Permission('course:edit')
  updateAiPlan(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateAiPlanDto) {
    return this.service.updateAiPlan(id, dto)
  }

  @Post(':id/apply-ai-structure') @Permission('course:edit')
  applyAiStructure(@Param('id', ParseIntPipe) id: number, @Body() dto: ApplyAiStructureDto) {
    return this.service.applyAiStructure(id, dto)
  }

  // ─── Sprint 2.2: AI 一键生成 ───

  @Post('ai-generate-template') @Permission('course:create')
  aiGenerateTemplate(@Body() dto: AiGenerateTemplateDto, @Query("forceFail") forceFail?: string) {
    return this.service.aiGenerateTemplate(dto, forceFail === "true")
  }

  @Post('ai-save-template') @Permission('course:create')
  aiSaveTemplate(@Body() dto: AiSaveTemplateDto, @Req() req: any) {
    return this.service.aiSaveTemplate(dto, req.user.id)
  }
}
