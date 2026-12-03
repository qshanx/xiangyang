import { Controller, Get, Post, Put, Delete, Param, Body, ParseIntPipe, Req, Query, Header } from '@nestjs/common'
import { PromptAdminService } from './prompt-admin.service'
import { Permission } from '../auth/decorators/permission.decorator'
import { CreatePromptDto, UpdatePromptDto } from './dto/prompt.dto'
import { ActiveRole } from '../auth/decorators/active-role.decorator'

@Controller('prompt-admin')
export class PromptAdminController {
  constructor(private readonly service: PromptAdminService) {}

  @Get() @Permission('prompt:view')
  findAll(@Query('page') page?: number, @Query('pageSize') pageSize?: number, @Query('keyword') keyword?: string, @Query('status') status?: string) {
    return this.service.findAll({ page: Number(page) || 1, pageSize: Number(pageSize) || 20, keyword, status })
  }

  @Get('coach-default-template') @Permission('prompt:view')
  coachDefaultTemplate() { return this.service.coachDefaultTemplate() }

  @Get('coach-scope-options') @Permission('prompt:view') @ActiveRole('admin_super')
  coachScopeOptions() { return this.service.coachScopeOptions() }

  @Get(':id/usage') @Header('Cache-Control', 'private, no-store') @Permission('prompt:view') @ActiveRole('admin_super')
  instructionUsage(@Param('id', ParseIntPipe) id: number) { return this.service.instructionUsage(id) }

  @Get(':id') @Permission('prompt:view')
  findOne(@Param('id', ParseIntPipe) id: number) { return this.service.findOne(id) }

  @Post() @Permission('prompt:create') @ActiveRole('admin_super')
  create(@Body() dto: CreatePromptDto, @Req() req: any) { return this.service.create(dto, req.user.id, req.user.activeRole) }

  @Put(':id') @Permission('prompt:edit') @ActiveRole('admin_super')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePromptDto, @Req() req: any) { return this.service.update(id, dto, req.user.id, req.user.activeRole) }

  @Delete(':id') @Permission('prompt:delete') @ActiveRole('admin_super')
  remove(@Param('id', ParseIntPipe) id: number, @Req() req: any) { return this.service.remove(id, req.user.activeRole) }

  @Post('reorder') @Permission('prompt:edit') @ActiveRole('admin_super')
  reorder(@Req() req: any) { return this.service.reorder(req.user.activeRole) }
}
