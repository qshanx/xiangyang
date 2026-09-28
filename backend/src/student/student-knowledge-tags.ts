import { BadRequestException, Body, ConflictException, Controller, Get, Header, Inject, Injectable, NotFoundException, Param, ParseIntPipe, Patch, Post, Req, ServiceUnavailableException } from '@nestjs/common'
import { Prisma, PrismaClient } from '@prisma/client'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { privateKnowledgeTags } from './uploaded-wrong-question-knowledge-matcher'
import { StudentUploadedWrongQuestionService } from './student-uploaded-wrong-question.service'
import { StudentWrongQuestionAiAnalysisService } from './student-wrong-question-ai-analysis.service'

function cardObject(value: unknown): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : {}
}
function labelsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').map(item => item.trim()).filter(Boolean) : []
}

@Injectable()
export class StudentKnowledgeTagsService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient, private readonly uploads: StudentUploadedWrongQuestionService, private readonly ai: StudentWrongQuestionAiAnalysisService) {}

  private async owned(userId: number, id: number) {
    const row = await this.prisma.wrongQuestion.findFirst({ where: { id, userId }, include: { question: { include: { knowledgePoints: { include: { knowledgePoint: true } } } } } })
    if (!row) throw new NotFoundException('错题记录不存在')
    return row
  }

  async read(userId: number, id: number) {
    return this.view(await this.owned(userId, id))
  }

  private view(row: Awaited<ReturnType<StudentKnowledgeTagsService['owned']>>) {
    const card = cardObject(row.uploadCoachCard), tags = cardObject(card.knowledgeTags)
    const standard = row.question.knowledgePoints.map(link => link.knowledgePoint.name)
    const labels = tags.revision ? labelsOf(tags.labels) : standard.length ? standard : labelsOf(card.knowledgePoints)
    return { revision: Number(tags.revision) || 0, labels, status: labels.length ? (tags.revision ? tags.status : standard.length ? 'matched' : 'pending') : 'missing' }
  }

  async edit(userId: number, id: number, body: any) {
    if (!body || !Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 0 || !Array.isArray(body.labels) || body.labels.length > 5 || body.labels.some((label: unknown) => typeof label !== 'string' || !label.trim() || label.length > 80)) throw new BadRequestException('请填写最多 5 个知识点，每个不超过 80 字')
    const row = await this.owned(userId, id)
    if (this.view(row).revision !== body.expectedRevision) throw new ConflictException('标签已更新，请刷新后重试')
    return this.save(row, labelsOf(body.labels), row.question.subjectId ?? cardObject(cardObject(row.uploadCoachCard).knowledgeTags).subjectId ?? null)
  }

  async recognize(userId: number, id: number, body: any) {
    if (!body || !Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 0) throw new BadRequestException('请刷新题目后再识别')
    const row = await this.owned(userId, id)
    if (this.view(row).revision !== body.expectedRevision) throw new ConflictException('标签已更新，请刷新后重试')
    const image = await this.uploads.sourceImage(userId, id)
    let recognized
    try { recognized = await this.ai.recognizePhotoStudyQuestionImage(image) }
    catch { throw new ServiceUnavailableException('知识点识别暂未完成，原标签已保留，请稍后重试或手动编辑') }
    const labels = labelsOf(recognized.knowledgePoints)
    if (!labels.length) throw new ServiceUnavailableException('没有识别到可靠知识点，原标签已保留，可手动编辑')
    const subjects = row.question.subjectId || !recognized.subject ? [] : await this.prisma.subject.findMany({ where: { name: recognized.subject, isActive: 1 }, select: { id: true }, take: 2 })
    return this.save(row, labels, row.question.subjectId ?? (subjects.length === 1 ? subjects[0].id : null))
  }

  private async save(row: Awaited<ReturnType<StudentKnowledgeTagsService['owned']>>, labels: string[], subjectId: number | null) {
    const card = cardObject(row.uploadCoachCard)
    const knowledgeTags = await privateKnowledgeTags(this.prisma, subjectId, labels, this.view(row).revision + 1)
    const saved = await this.prisma.wrongQuestion.updateMany({ where: { id: row.id, userId: row.userId, updatedAt: row.updatedAt, uploadCoachCard: { equals: row.uploadCoachCard === null ? Prisma.DbNull : row.uploadCoachCard } }, data: { uploadCoachCard: { ...card, knowledgePoints: knowledgeTags.labels, knowledgeTags } } })
    if (saved.count !== 1) throw new ConflictException('题目已更新，请刷新后重试')
    return this.read(row.userId, row.id)
  }
}

@ActiveRole('student')
@Controller('student/wrong-questions/:id/knowledge-tags')
export class StudentKnowledgeTagsController {
  constructor(private readonly tags: StudentKnowledgeTagsService) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  read(@Req() req: any, @Param('id', ParseIntPipe) id: number) { return this.tags.read(req.user.id, id) }
  @Patch()
  @Header('Cache-Control', 'private, no-store')
  edit(@Req() req: any, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) { return this.tags.edit(req.user.id, id, body) }
  @Post('recognize')
  @Header('Cache-Control', 'private, no-store')
  recognize(@Req() req: any, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) { return this.tags.recognize(req.user.id, id, body) }
}
