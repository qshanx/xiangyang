import { Controller, Get, Post, Put, Delete, Param, Body, ParseIntPipe, Req, Query } from '@nestjs/common'
import { PromptAdminService } from './prompt-admin.service'
import { Permission } from '../auth/decorators/permission.decorator'
import { CreatePromptDto, UpdatePromptDto } from './dto/prompt.dto'

@Controller('prompt-admin')
export class PromptAdminController {
  constructor(private readonly service: PromptAdminService) {}

  @Get() @Permission('prompt:view')
  findAll(@Query('page') page?: number, @Query('pageSize') pageSize?: number, @Query('keyword') keyword?: string, @Query('status') status?: string) {
    return this.service.findAll({ page: Number(page) || 1, pageSize: Number(pageSize) || 20, keyword, status })
  }

  @Get(':id') @Permission('prompt:view')
  findOne(@Param('id', ParseIntPipe) id: number) { return this.service.findOne(id) }

  @Post() @Permission('prompt:create')
  create(@Body() dto: CreatePromptDto, @Req() req: any) { return this.service.create(dto, req.user.id) }

  @Put(':id') @Permission('prompt:edit')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePromptDto) { return this.service.update(id, dto) }

  @Delete(':id') @Permission('prompt:delete')
  remove(@Param('id', ParseIntPipe) id: number) { return this.service.remove(id) }

  @Post('reorder') @Permission('prompt:edit')
  reorder() { return this.service.reorder() }
}
