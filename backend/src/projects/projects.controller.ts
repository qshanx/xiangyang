import { Controller, Get, Post, Patch, Delete, Param, Body, ParseIntPipe, Req, Query } from '@nestjs/common'
import { ProjectsService } from './projects.service'
import { Permission } from '../auth/decorators/permission.decorator'
import { CreateProjectDto, UpdateProjectDto, UpdateProjectStatusDto, BindCoursesDto, BindProjectClassesDto, BindTeachersDto } from './dto/project.dto'

@Controller('projects')
export class ProjectsController {
  constructor(private readonly service: ProjectsService) {}

  // ─── CRUD ───

  @Get() @Permission('project:view')
  findAll(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('keyword') keyword?: string,
    @Query('gradeId') gradeId?: number,
    @Query('subjectId') subjectId?: number,
    @Query('status') status?: string,
  ) {
    return this.service.findAll({
      page: Number(page) || 1,
      pageSize: Number(pageSize) || 20,
      keyword,
      gradeId: gradeId ? Number(gradeId) : undefined,
      subjectId: subjectId ? Number(subjectId) : undefined,
      status,
    })
  }

  @Get(':id') @Permission('project:view')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.findOne(id)
  }

  @Post() @Permission('project:create')
  create(@Body() dto: CreateProjectDto, @Req() req: any) {
    return this.service.create(dto, req.user.id)
  }

  @Patch(':id') @Permission('project:edit')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateProjectDto) {
    return this.service.update(id, dto)
  }

  @Patch(':id/status') @Permission('project:edit')
  updateStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateProjectStatusDto) {
    return this.service.updateStatus(id, dto)
  }

  @Delete(':id') @Permission('project:delete')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id)
  }

  @Delete(':id/force') @Permission('project:delete')
  forceRemove(@Param('id', ParseIntPipe) id: number) {
    return this.service.forceRemove(id)
  }

  @Post('batch-delete') @Permission('project:delete')
  batchRemove(@Body() dto: { ids: number[] }) {
    return this.service.batchRemove(dto.ids)
  }

  // ─── Course Binding ───

  @Get(':id/courses') @Permission('project:view')
  getBoundCourses(@Param('id', ParseIntPipe) id: number) {
    return this.service.getBoundCourses(id)
  }

  @Post(':id/courses') @Permission('project:edit')
  bindCourses(@Param('id', ParseIntPipe) id: number, @Body() dto: BindCoursesDto) {
    return this.service.bindCourses(id, dto)
  }

  @Delete(':id/courses/:courseId') @Permission('project:edit')
  unbindCourse(
    @Param('id', ParseIntPipe) id: number,
    @Param('courseId', ParseIntPipe) courseId: number,
  ) {
    return this.service.unbindCourse(id, courseId)
  }

  // ─── Class Binding ───

  @Get(':id/classes') @Permission('project:view')
  getBoundClasses(@Param('id', ParseIntPipe) id: number) {
    return this.service.getBoundClasses(id)
  }

  @Post(':id/classes') @Permission('project:edit')
  bindClasses(@Param('id', ParseIntPipe) id: number, @Body() dto: BindProjectClassesDto) {
    return this.service.bindClasses(id, dto)
  }

  @Delete(':id/classes/:classId') @Permission('project:edit')
  unbindClass(
    @Param('id', ParseIntPipe) id: number,
    @Param('classId', ParseIntPipe) classId: number,
  ) {
    return this.service.unbindClass(id, classId)
  }

  // ─── Teacher Binding ───

  @Get(':id/teachers') @Permission('project:view')
  getBoundTeachers(@Param('id', ParseIntPipe) id: number) {
    return this.service.getBoundTeachers(id)
  }

  @Post(':id/teachers') @Permission('project:edit')
  bindTeachers(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: BindTeachersDto,
  ) {
    return this.service.bindTeachers(id, dto)
  }

  @Delete(':id/teachers/:teacherId') @Permission('project:edit')
  unbindTeacher(
    @Param('id', ParseIntPipe) id: number,
    @Param('teacherId', ParseIntPipe) teacherId: number,
  ) {
    return this.service.unbindTeacher(id, teacherId)
  }

  // ─── Grade-level revoke/restore ───

  @Get(':id/grade-info') @Permission('project:view')
  getGradeInfo(@Param('id', ParseIntPipe) id: number) {
    return this.service.getGradeInfo(id)
  }

  @Patch(':id/grade-status') @Permission('project:edit')
  toggleGradeStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: { status: number; gradeId?: number },
    @Req() req: any,
  ) {
    return this.service.toggleProjectStudentsStatus(id, dto.status, req.user.id, dto.gradeId)
  }

  @Patch(':id/grades') @Permission('project:edit')
  updateGrades(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: { gradeIds: number[] },
    @Req() req: any,
  ) {
    return this.service.updateProjectGrades(id, dto.gradeIds, req.user.id)
  }

  @Get('dashboard/stats') @Permission('project:view')
  getDashboardStats() {
    return this.service.getDashboardStats()
  }

  }

