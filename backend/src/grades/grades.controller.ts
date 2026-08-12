import { Controller, Get, Post, Put, Delete, Param, Body, ParseIntPipe, Req, Query } from '@nestjs/common'
import { GradesService } from './grades.service'
import { Permission } from '../auth/decorators/permission.decorator'
import { CreateGradeDto, UpdateGradeDto } from './dto/create-grade.dto'

@Controller('grades')
export class GradesController {
  constructor(private readonly service: GradesService) {}

  @Get() @Permission('grade:view')
  findAll(@Query('page') page?: number, @Query('pageSize') pageSize?: number, @Query('keyword') keyword?: string, @Query('status') status?: string) {
    return this.service.findAll({ page: Number(page) || 1, pageSize: Number(pageSize) || 20, keyword, status })
  }

  @Get(':id') @Permission('grade:view')
  findOne(@Param('id', ParseIntPipe) id: number) { return this.service.findOne(id) }

  @Post() @Permission('grade:create')
  create(@Body() dto: CreateGradeDto, @Req() req: any) {
    return this.service.create(dto, req.user.id, req.ip || '127.0.0.1')
  }

  @Put(':id') @Permission('grade:edit')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateGradeDto, @Req() req: any) {
    return this.service.update(id, dto, req.user.id, req.ip || '127.0.0.1')
  }

  @Delete(':id') @Permission('grade:delete')
  remove(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.service.remove(id, req.user.id, req.ip || '127.0.0.1')
  }

  @Delete(':id/hard') @Permission('grade:delete')
  hardRemove(@Param('id', ParseIntPipe) id: number) {
    return this.service.hardRemove(id)
  }

  @Get(":id/students") @Permission("grade:view")
  getStudents(@Param("id", ParseIntPipe) id: number) {
    return this.service.getStudents(id)
  }

  @Post(":id/students") @Permission("grade:edit")
  assignStudents(@Param("id", ParseIntPipe) id: number, @Body() body: { studentIds: number[] }) {
    return this.service.assignStudents(id, body.studentIds)
  }

  @Get(":id/available-students") @Permission("grade:view")
  getAvailableStudents(@Param("id", ParseIntPipe) id: number) {
    return this.service.getAvailableStudents(id)
  }

  @Post(":id/students/remove") @Permission("grade:edit")
  removeStudentsFromGrade(@Param("id", ParseIntPipe) id: number, @Body() body: { studentIds: number[] }) {
    return this.service.removeStudentsFromGrade(id, body.studentIds)
  }
}
