import { Controller, Get, Post, Put, Patch, Delete, Param, Body, ParseIntPipe, Req, Query } from '@nestjs/common'
import { CoursesAdminService } from './courses-admin.service'
import { Permission } from '../auth/decorators/permission.decorator'
import { CreateCourseDto, UpdateCourseDto, UpdateCourseAiConfigDto, CreateChapterDto, UpdateChapterDto, UpdateCourseStatusDto, CreateKnowledgePointDto, UpdateKnowledgePointDto, UpdateAiPlanDto, ApplyAiStructureDto, AiGenerateTemplateDto, AiSaveTemplateDto, SaveLessonContentV2Dto, UpdateLessonSectionDto } from './dto/course.dto'

@Controller('courses-admin')
export class CoursesAdminController {
  constructor(private readonly service: CoursesAdminService) {}

  // ─── Courses ───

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
