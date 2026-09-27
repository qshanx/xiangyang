import { Controller, Get, Post, Body, Param, Query, Req, ForbiddenException } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { VocabularyProgressService, VocabularyBookScope } from './vocabulary-progress.service'
import { VocabularyLearningService } from './vocabulary-learning.service'

@ActiveRole('student')
@Controller('student/vocabulary')
export class StudentVocabularyProgressController {
  constructor(private readonly progress: VocabularyProgressService, private readonly learning: VocabularyLearningService) {}
  @Get('progress') book(@Req() req: any, @Query() scope: VocabularyBookScope) { return this.progress.book(req.user.id, this.scope(scope)) }
  @Get('progress/units/:unitCode') unit(@Req() req: any, @Param('unitCode') unit: string, @Query() query: VocabularyBookScope & { page?: number; search?: string; direction?: string }) { return this.progress.unit(req.user.id, this.scope(query), unit, query) }
  @Get('progress/words/:wordId') history(@Req() req: any, @Param('wordId') wordId: string, @Query('page') page?: number) { return this.progress.history(req.user.id, wordId, page) }
  @Get('weak-words') async weak(@Req() req: any, @Query() query: VocabularyBookScope & { unitCode?: string; direction?: string }) { return { source: 'real', metricVersion: 'latest-independent-v1', window: 'all-recorded', items: await this.progress.weakWords(req.user.id, this.scope(query), query.unitCode, query.direction) } }
  @Post('targeted-rounds') targeted(@Req() req: any, @Body() body: VocabularyBookScope & { unitCode?: string; direction?: string }) { return this.learning.startTargetedRound(req.user.id, this.scope(body), body.unitCode, body.direction) }
  private scope(value: VocabularyBookScope) { return { grade: value.grade, edition: value.edition, volume: value.volume } }
}

@Controller('vocabulary-admin/demo')
export class AdminVocabularyDemoController {
  constructor(private readonly progress: VocabularyProgressService) {}
  private owner(req: any) {
    if (!['admin_super', 'admin_authorized', 'admin_regular'].includes(req.user.activeRole)) throw new ForbiddenException('仅管理员可查看本人演示批次')
    return req.user.id
  }
  @Get('datasets') datasets(@Req() req: any) { return this.progress.datasets(this.owner(req)) }
  @Get(':datasetId/progress') book(@Req() req: any, @Param('datasetId') id: string, @Query() query: VocabularyBookScope) { return this.progress.book(this.owner(req), this.scope(query), id) }
  @Get(':datasetId/units/:unitCode') unit(@Req() req: any, @Param('datasetId') id: string, @Param('unitCode') unit: string, @Query() query: VocabularyBookScope & { page?: number; search?: string; direction?: string }) { return this.progress.unit(this.owner(req), this.scope(query), unit, query, id) }
  @Get(':datasetId/words/:wordId') history(@Req() req: any, @Param('datasetId') id: string, @Param('wordId') wordId: string, @Query('page') page?: number) { return this.progress.history(this.owner(req), wordId, page, id) }
  private scope(value: VocabularyBookScope) { return { grade: value.grade, edition: value.edition, volume: value.volume } }
}
