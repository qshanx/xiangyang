import { Controller, Get, Post, Put, Delete, Param, Body, ParseIntPipe, Req, Query } from '@nestjs/common'
import { SubjectsService } from './subjects.service'
import { Permission } from '../auth/decorators/permission.decorator'
import { CreateSubjectDto, UpdateSubjectDto } from './dto/create-subject.dto'

@Controller('subjects')
export class SubjectsController {
  constructor(private readonly service: SubjectsService) {}

  @Get() @Permission('subject:view')
  findAll(@Query('page') page?: number, @Query('pageSize') pageSize?: number, @Query('keyword') keyword?: string, @Query('status') status?: string) {
    return this.service.findAll({ page: Number(page) || 1, pageSize: Number(pageSize) || 20, keyword, status })
  }

  @Get(':id') @Permission('subject:view')
  findOne(@Param('id', ParseIntPipe) id: number) { return this.service.findOne(id) }

  @Post() @Permission('subject:create')
  create(@Body() dto: CreateSubjectDto, @Req() req: any) {
    return this.service.create(dto, req.user.id, req.ip || '127.0.0.1')
  }

  @Put(':id') @Permission('subject:edit')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSubjectDto, @Req() req: any) {
    return this.service.update(id, dto, req.user.id, req.ip || '127.0.0.1')
  }

  @Delete(':id') @Permission('subject:delete')
  remove(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.service.remove(id, req.user.id, req.ip || '127.0.0.1')
  }
}
