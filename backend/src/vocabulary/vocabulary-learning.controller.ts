import { BadRequestException, Body, Controller, Get, Inject, Param, Post, Query, Req } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { Permission } from '../auth/decorators/permission.decorator'
import { LEARNING_ACCESS, type LearningAccess } from '../learning-core/public/v1'
import { learningCoreHttpContext, throwLearningCoreHttpException } from '../common/learning-core-http'
import { DAILY_NEW_WORD_QUOTAS, VocabularyLearningService } from './vocabulary-learning.service'

type ScopeQuery = { grade: string; edition: string; volume: string; unitCode?: string; learningMode?: 'mixed' | 'ordered' | 'review'; newWordQuota?: number | string; continuous?: boolean | string }
function scope(query: Partial<ScopeQuery>): ScopeQuery {
  if (![query.grade, query.edition, query.volume].every(value => typeof value === 'string' && value.trim())) throw new BadRequestException('请选择年级、教材版本和册别')
  if (query.learningMode !== undefined && !['mixed', 'ordered', 'review'].includes(query.learningMode)) throw new BadRequestException('学习方式无效')
  if (query.unitCode !== undefined && (typeof query.unitCode !== 'string' || !query.unitCode.trim())) throw new BadRequestException('请选择有效课时')
  return { grade: query.grade!.trim(), edition: query.edition!.trim(), volume: query.volume!.trim(), ...(query.unitCode ? { unitCode: query.unitCode.trim() } : {}), ...(query.learningMode ? { learningMode: query.learningMode } : {}) }
}
function newWordQuota(query: Partial<ScopeQuery>) { if (query.newWordQuota === undefined) return undefined; const value = Number(query.newWordQuota); if (!DAILY_NEW_WORD_QUOTAS.has(value)) throw new BadRequestException('今日新词数量请选择 5、8 或 10'); return value }

@ActiveRole('student')
@Controller('student/vocabulary')
export class StudentVocabularyController {
  constructor(private readonly vocabulary: VocabularyLearningService) {}
  @Get('overview') overview(@Req() req: any) { return this.vocabulary.overviewForLearner(req.user.id) }
  @Get('scopes') scopes(@Req() req: any) { return this.vocabulary.listPublishedScopes(req.user.id) }
  @Get('timing') timing(@Req() req: any) { return this.vocabulary.todayTiming(req.user.id) }
  @Get('plan') plan(@Query() query: ScopeQuery, @Req() req: any) { return this.vocabulary.planForLearner(req.user.id, scope(query), newWordQuota(query), query.continuous === 'true') }
  @Post('rounds') start(@Body() body: ScopeQuery & { recoverRoundId?: string }, @Req() req: any) {
    if (body.recoverRoundId !== undefined && (typeof body.recoverRoundId !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.recoverRoundId))) throw new BadRequestException('恢复轮次标识无效，请重新读取学习安排')
    return this.vocabulary.startRound(req.user.id, scope(body), newWordQuota(body), body.continuous === true, body.recoverRoundId)
  }
  @Get('next') next(@Query() query: ScopeQuery & { roundId?: string }, @Req() req: any) { return this.vocabulary.next(req.user.id, scope(query), query.roundId) }
  @Post('round-tasks/:taskId/advance') advance(@Param('taskId') taskId: string, @Req() req: any) { return this.vocabulary.advanceRoundTask(req.user.id, taskId) }
  @Post('round-tasks/:taskId/skip') skip(@Param('taskId') taskId: string, @Req() req: any) { return this.vocabulary.skipRoundTask(req.user.id, taskId) }
  @Post('round-tasks/:taskId/reveal') reveal(@Param('taskId') taskId: string, @Body() body: { hintUsed?: boolean }, @Req() req: any) { return this.vocabulary.revealRoundTask(req.user.id, taskId, body?.hintUsed === true) }
  @Post('round-tasks/:taskId/input') input(@Param('taskId') taskId: string, @Body() body: { draft?: string; hint?: boolean; diagnostic?: string }, @Req() req: any) { return this.vocabulary.saveTaskInput(req.user.id, taskId, body) }
  @Post('answers') answer(@Body() body: { taskId: string; direction: 'english_to_chinese' | 'chinese_to_english' | 'context'; answer: string; isRetry?: boolean; requestId?: string; hintUsed?: boolean }, @Req() req: any) { return this.vocabulary.answer(req.user.id, body.taskId, body.direction, body.answer, Boolean(body.isRetry), body.requestId, body.hintUsed === true) }
  @Post('pause') pause(@Body() body: ScopeQuery & { roundId?: string }, @Req() req: any) { return this.vocabulary.pause(req.user.id, scope(body), body.roundId) }
  @Post('resume') resume(@Body() body: ScopeQuery & { roundId?: string }, @Req() req: any) { return this.vocabulary.resume(req.user.id, scope(body), body.roundId) }
  @Post('audio-feedback') feedback(@Body() body: { entryId: string; rating: 'satisfied' | 'unsatisfied'; reason?: string; detail?: string }, @Req() req: any) { return this.vocabulary.saveAudioFeedback(req.user.id, body.entryId, body.rating, body.reason, body.detail) }
}

@ActiveRole('parent')
@Controller('parent/children')
export class ParentVocabularyController {
  constructor(private readonly vocabulary: VocabularyLearningService, @Inject(LEARNING_ACCESS) private readonly access: LearningAccess) {}
  @Get(':childId/vocabulary-summary')
  async summary(@Param('childId') childIdText: string, @Req() req: any) {
    try {
      const childId = Number(childIdText)
      if (!Number.isInteger(childId)) throw new Error('学生标识无效')
      const learnerRef = `student:${childId}`
      const decision = await this.access.authorize({ actor: { actorId: `parent:${req.user.id}`, role: 'parent' }, capability: 'learner_insight.read', learnerRef, context: learningCoreHttpContext(req) })
      if (decision.decision !== 'allow') throw new Error('无权查看该学生的词汇学习摘要')
      return this.vocabulary.parentSummary(childId)
    } catch (error) { throwLearningCoreHttpException(error) }
  }
}

@Controller('vocabulary-admin')
export class VocabularyAdminController {
  constructor(private readonly vocabulary: VocabularyLearningService) {}
  @Post('entries/:entryId/generate-study-content') @Permission('course:edit') generateStudyContent(@Param('entryId') id: string, @Req() req: any) { return this.vocabulary.generateStudyContent(req.user.id, id) }
  @Post('entries/:entryId/study-content') @Permission('course:edit') studyContent(@Param('entryId') id: string, @Body() body: unknown, @Req() req: any) { return this.vocabulary.saveStudyContent(req.user.id, id, body) }
  @Get('entries') @Permission('course:edit') entries(@Query() query: Partial<ScopeQuery> & { status?: string; word?: string }) { return this.vocabulary.listAdminEntries(query.status, query) }
  @Post('entries/import') @Permission('course:edit') importDrafts(@Body() body: { entries: any[] }, @Req() req: any) { return this.vocabulary.importDrafts(req.user.id, body.entries) }
  @Post('entries/:entryId/generate-british-audio') @Permission('course:edit') generateAudio(@Param('entryId') entryId: string) { return this.vocabulary.generateBritishAudio(entryId) }
  @Post('entries/:entryId/revisions') @Permission('course:edit') revision(@Param('entryId') entryId: string, @Req() req: any) { return this.vocabulary.createRevision(req.user.id, entryId) }
  @Post('entries/:entryId/publish') @Permission('course:edit') publish(@Param('entryId') entryId: string, @Body() body: { reason?: string }, @Req() req: any) { return this.vocabulary.publish(req.user.id, entryId, body?.reason) }
  @Get('entries/:entryId/invalidation-preview') @Permission('course:edit') invalidationPreview(@Param('entryId') entryId: string, @Query('direction') direction?: 'english_to_chinese' | 'chinese_to_english' | 'context') { return this.vocabulary.invalidationPreview(entryId, direction) }
  @Post('entries/:entryId/invalidations') @Permission('course:edit') invalidate(@Param('entryId') entryId: string, @Body() body: { direction?: 'english_to_chinese' | 'chinese_to_english' | 'context'; reason?: string; idempotencyKey?: string }, @Req() req: any) { return this.vocabulary.invalidateContent(req.user.id, { entryId, direction: body?.direction, reason: body?.reason || '', idempotencyKey: body?.idempotencyKey || '' }) }
}
