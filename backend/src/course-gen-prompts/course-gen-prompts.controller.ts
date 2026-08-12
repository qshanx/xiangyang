import { Controller, Get, Post, Patch, Delete, Param, Body, Query, ParseIntPipe } from '@nestjs/common'
import { CourseGenPromptsService } from './course-gen-prompts.service'
import { CreateCourseGenPromptDto, UpdateCourseGenPromptDto } from './dto/course-gen-prompt.dto'
import { Permission } from '../auth/decorators/permission.decorator'

@Controller('course-gen-prompts')
export class CourseGenPromptsController {
  constructor(private readonly service: CourseGenPromptsService) {}

  @Get() @Permission('course:view')
  findAll(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('category') category?: string,
    @Query('templateType') templateType?: string,
    @Query('isActive') isActive?: string,
  ) {
    return this.service.findAll({ page: Number(page) || 1, pageSize: Number(pageSize) || 50, category, templateType, isActive })
  }

  @Get(':id') @Permission('course:view')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.findOne(id)
  }

  @Post() @Permission('course:create')
  create(@Body() dto: CreateCourseGenPromptDto) {
    return this.service.create(dto)
  }

  @Patch(':id') @Permission('course:edit')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCourseGenPromptDto) {
    return this.service.update(id, dto)
  }

  @Delete(':id') @Permission('course:delete')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id)
  }

  // ═══ 匹配引擎 API ═══

  @Post('match') @Permission('course:view')
  match(@Body() dto: { templateType: string; subjectId: number; gradeId: number }) {
    return this.service.matchPrompts(dto)
  }
}
