import { Controller, Get, Post, Patch, Delete, Param, Body, ParseIntPipe, Req, Query } from '@nestjs/common'
import { ClassesService } from './classes.service'
import { Permission } from '../auth/decorators/permission.decorator'
import { CreateClassDto, UpdateClassDto, AddStudentsDto, BindProjectDto } from './dto/class.dto'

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
