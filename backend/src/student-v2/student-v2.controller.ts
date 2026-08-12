import { Controller, Get, Post, Patch, Delete, Param, Body, ParseIntPipe, Req, Query } from '@nestjs/common'
import { StudentV2Service } from './student-v2.service'
import { CreateSessionV2Dto, UpdateSessionV2Dto, SendMessageV2Dto, SelectKnowledgeBaseV2Dto, QueryKnowledgeBaseV2Dto, SubmitMessageFeedbackV2Dto } from './dto/student-v2.dto'

/**
 * 新版AI对话 V2 API — 完全独立于旧版 student controller
 */
@Controller('student-v2')
export class StudentV2Controller {
  constructor(private readonly service: StudentV2Service) {}

  @Get('models')
  getAvailableModels() { return this.service.getAvailableModels() }

  // ─── 会话 ───

  @Get('sessions')
  getSessions(@Req() req: any) { return this.service.getSessions(req.user.id) }

  @Post('sessions')
  createSession(@Body() dto: CreateSessionV2Dto, @Req() req: any) {
    return this.service.createSession(req.user.id, dto)
  }

  @Patch('sessions/:id')
  updateSession(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSessionV2Dto, @Req() req: any) {
    return this.service.updateSession(id, req.user.id, dto)
  }

  @Delete('sessions/:id')
  deleteSession(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.service.deleteSession(id, req.user.id)
  }

  @Delete('sessions')
  clearAllSessions(@Req() req: any) {
    return this.service.clearAllSessions(req.user.id)
  }

  // ─── 消息 ───

  @Get('sessions/:id/messages')
  getMessages(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.service.getMessages(id, req.user.id)
  }

  @Post('sessions/:id/messages')
  sendMessage(@Param('id', ParseIntPipe) id: number, @Body() dto: SendMessageV2Dto, @Req() req: any) {
    return this.service.sendMessage(id, req.user.id, dto)
  }

  @Post('messages/:messageId/feedback')
  submitMessageFeedback(
    @Param('messageId', ParseIntPipe) messageId: number,
    @Body() dto: SubmitMessageFeedbackV2Dto,
    @Req() req: any,
  ) {
    return this.service.submitMessageFeedback(messageId, req.user.id, dto)
  }

  // ─── 知识库（完全独立，不复用旧版逻辑） ───

  /** 获取当前学科下可用的知识库列表 */
  @Get('knowledge-bases')
  getAvailableKnowledgeBases(@Req() req: any, @Query('subject') subject: string) {
    return this.service.getAvailableKnowledgeBases(req.user.id, subject)
  }

  /** 为会话选择知识库 */
  @Patch('sessions/:id/knowledge-base')
  selectKnowledgeBase(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SelectKnowledgeBaseV2Dto,
    @Req() req: any,
  ) {
    return this.service.selectKnowledgeBase(id, req.user.id, dto)
  }

  /** 查询当前会话知识库（返回原始资料，不调用AI） */
  @Post('sessions/:id/query')
  queryKnowledgeBase(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: QueryKnowledgeBaseV2Dto,
    @Req() req: any,
  ) {
    return this.service.queryKnowledgeBase(id, req.user.id, dto)
  }
}
