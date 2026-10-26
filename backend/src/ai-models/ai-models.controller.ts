import { AiCallStatisticsService, assertStatisticsAccess } from './ai-call-statistics.service'
import { Controller, Get, Post, Put, Delete, Param, Body, ParseIntPipe, Req, Query, Header, BadRequestException } from '@nestjs/common'
import { AiModelsService } from './ai-models.service'
import { Permission } from '../auth/decorators/permission.decorator'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { CreateAiModelDto, UpdateAiModelDto, SortAiModelsDto } from './dto/create-ai-model.dto'

@Controller('ai-models')
export class AiModelsController {
  constructor(private readonly service: AiModelsService, private readonly statistics: AiCallStatisticsService) {}

  @Get() @Permission('ai_model:view')
  findAll(@Query('page') page?: number, @Query('pageSize') pageSize?: number, @Query('keyword') keyword?: string, @Query('status') status?: string) {
    return this.service.findAll({ page: Number(page) || 1, pageSize: Number(pageSize) || 20, keyword, status })
  }

  @Get('active') @Permission('ai_model:view')
  getActive() {
    return this.service.getActiveModels()
  }

  @Get('providers') @Permission('ai_model:view')
  getProviders() {
    return this.service.getProviders()
  }

  @Get('providers/:provider/models') @Permission('ai_model:view')
  getProviderModels(@Param('provider') provider: string, @Query('aiModelId') aiModelId?: string) {
    return this.service.getProviderModels(provider, aiModelId ? Number(aiModelId) : undefined)
  }

  @Post('providers/:provider/refresh-models') @Permission('ai_model:edit') @ActiveRole('admin_super')
  refreshProviderModels(@Param('provider') provider: string, @Req() req: any) {
    return this.service.refreshProviderModels(provider, req.user.id, req.ip || '127.0.0.1')
  }

  @Get('provider-endpoints') @Permission('ai_model:view')
  getProviderEndpoints() {
    return this.service.getProviderEndpoints()
  }

  @Get('call-statistics') @Permission('ai_model:view') @Header('Cache-Control', 'private, no-store')
  callStatistics(@Req() req: any, @Query() query: { days?: string; operation?: string; model?: string; traceId?: string }) {
    assertStatisticsAccess(req.user)
    return this.statistics.read(query)
  }

  @Get(':id') @Permission('ai_model:view')
  findOne(@Param('id', ParseIntPipe) id: number) { return this.service.findOne(id) }

  // ─── 批量拖拽排序（必须在 :id 之前，避免 "sort" 被当作 id 匹配）───
  @Put('sort') @Permission('ai_model:edit') @ActiveRole('admin_super')
  batchSort(@Body() dto: SortAiModelsDto) {
    return this.service.batchSort(dto.items)
  }

  @Post() @Permission('ai_model:create') @ActiveRole('admin_super')
  create(@Body() dto: CreateAiModelDto, @Req() req: any) {
    return this.service.create(dto, req.user.id, req.ip || '127.0.0.1')
  }

  @Put(':id') @Permission('ai_model:edit') @ActiveRole('admin_super')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateAiModelDto, @Req() req: any) {
    return this.service.update(id, dto, req.user.id, req.ip || '127.0.0.1')
  }

  @Delete(':id') @Permission('ai_model:delete') @ActiveRole('admin_super')
  remove(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.service.remove(id, req.user.id, req.ip || '127.0.0.1')
  }

  @Delete(':id/hard') @Permission('ai_model:delete') @ActiveRole('admin_super')
  hardDelete(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.service.hardDelete(id, req.user.id, req.ip || '127.0.0.1')
  }

  @Post(':id/test') @Permission('ai_model:view') @ActiveRole('admin_super')
  testConnection(@Param('id', ParseIntPipe) id: number) {
    return this.service.testConnection(id)
  }

  @Post(':id/test-agent') @Permission('ai_model:edit') @ActiveRole('admin_super')
  testAgentCapability(@Param('id', ParseIntPipe) id: number, @Body() body: { vision?: boolean; scope?: 'coach' | 'photo' }, @Req() req: any) {
    if (!body || Object.keys(body).some(key => !['vision', 'scope'].includes(key)) || (body.vision !== undefined && typeof body.vision !== 'boolean')
      || (body.scope !== undefined && !['coach', 'photo'].includes(body.scope)) || (body.scope === 'photo' && body.vision === false)) throw new BadRequestException('核验参数无效')
    return this.service.testAgentCapability(id, body.scope === 'photo' || body.vision === true, req.user.id, req.ip || '127.0.0.1', body.scope)
  }

  @Delete(':id/agent-capability') @Permission('ai_model:edit') @ActiveRole('admin_super')
  revokeAgentCapability(@Param('id', ParseIntPipe) id: number, @Req() req: any, @Query('scope') scope?: 'coach' | 'photo') {
    if (scope !== undefined && !['coach', 'photo'].includes(scope)) throw new BadRequestException('核验范围无效')
    return this.service.revokeAgentCapability(id, req.user.id, req.ip || '127.0.0.1', scope)
  }
}
