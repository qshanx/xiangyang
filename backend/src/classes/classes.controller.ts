import { BadRequestException, Controller, Get, Post, Put, Patch, Delete, Param, Body, ParseIntPipe, Query, Header } from '@nestjs/common'
import { ClassesService } from './classes.service'
import { Permission } from '../auth/decorators/permission.decorator'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { CreateClassDto, UpdateClassDto, AddStudentsDto, BindProjectDto, BindClassTeacherDto, updateClassSchoolSchema } from './dto/class.dto'

@Controller('classes')
export class ClassesController {
  constructor(private readonly service: ClassesService) {}

  @Get() @Permission('class:view')
  findAll(
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
    @Query('keyword') keyword?: string,
    @Query('gradeId') gradeId?: number,
    @Query('status') status?: string,
  ) {
    return this.service.findAll({
      page: Number(page) || 1,
      pageSize: Number(pageSize) || 20,
      keyword,
      gradeId: gradeId ? Number(gradeId) : undefined,
      status,
    })
  }

  @Get(':id') @Permission('class:view')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.findOne(id)
  }

  @Post() @Permission('class:create')
  create(@Body() dto: CreateClassDto) {
    return this.service.create(dto)
  }

  @Patch(':id') @Permission('class:edit')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateClassDto) {
    return this.service.update(id, dto)
  }

  @Get(':id/school')
  @Permission('class:view')
  @ActiveRole('admin_super')
  @Header('Cache-Control', 'private, no-store')
  getSchool(@Param('id', ParseIntPipe) id: number) {
    return this.service.getSchool(id)
  }

  @Put(':id/school')
  @Permission('class:edit')
  @ActiveRole('admin_super')
  @Header('Cache-Control', 'private, no-store')
  setSchool(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    const result = updateClassSchoolSchema.safeParse(body)
    if (!result.success) throw new BadRequestException('班级归属学校参数无效')
    return this.service.setSchool(id, result.data.schoolId)
  }

  @Delete(':id') @Permission('class:delete')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.service.remove(id)
  }

  // ─── Students ───

  @Post(':id/students') @Permission('class:edit')
  addStudents(@Param('id', ParseIntPipe) id: number, @Body() dto: AddStudentsDto) {
    return this.service.addStudents(id, dto)
  }

  @Delete(':id/students/:studentId') @Permission('class:edit')
  removeStudent(@Param('id', ParseIntPipe) id: number, @Param('studentId', ParseIntPipe) studentId: number) {
    return this.service.removeStudent(id, studentId)
  }

  // ─── Teacher assignment (the source of truth for teacher workspace access) ───

  @Get(':id/teachers') @Permission('class:view')
  getBoundTeachers(@Param('id', ParseIntPipe) id: number) {
    return this.service.getBoundTeachers(id)
  }

  @Get(':id/teacher-candidates') @Permission('class:view')
  getTeacherCandidates(@Param('id', ParseIntPipe) id: number) {
    return this.service.getTeacherCandidates(id)
  }

  @Post(':id/teachers') @Permission('class:edit')
  bindTeacher(@Param('id', ParseIntPipe) id: number, @Body() dto: BindClassTeacherDto) {
    return this.service.bindTeacher(id, dto)
  }

  @Delete(':id/teachers/:teacherId') @Permission('class:edit')
  unbindTeacher(@Param('id', ParseIntPipe) id: number, @Param('teacherId', ParseIntPipe) teacherId: number) {
    return this.service.unbindTeacher(id, teacherId)
  }

  // ─── Project Binding (教学方案) ───

  @Get(':id/projects') @Permission('class:view')
  getBoundProjects(@Param('id', ParseIntPipe) id: number) {
    return this.service.getBoundProjects(id)
  }

  @Post(':id/projects') @Permission('class:edit')
  bindProject(@Param('id', ParseIntPipe) id: number, @Body() dto: BindProjectDto) {
    return this.service.bindProject(id, dto)
  }

  @Delete(':id/projects/:projectId') @Permission('class:edit')
  unbindProject(
    @Param('id', ParseIntPipe) id: number,
    @Param('projectId', ParseIntPipe) projectId: number,
  ) {
    return this.service.unbindProject(id, projectId)
  }
}
