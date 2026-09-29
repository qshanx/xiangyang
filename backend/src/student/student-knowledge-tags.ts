import { BadRequestException, Body, ConflictException, Controller, Get, Header, Inject, Injectable, NotFoundException, Param, ParseIntPipe, Patch, Post, Req } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { privateKnowledgeTags } from './uploaded-wrong-question-knowledge-matcher'
import { StudentUploadedWrongQuestionService } from './student-uploaded-wrong-question.service'

function cardObject(value: unknown): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : {}
}
function labelsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').map(item => item.trim()).filter(Boolean) : []
}

@Injectable()
export class StudentKnowledgeTagsService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient, private readonly uploads: StudentUploadedWrongQuestionService) {}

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
    return this.save(row, labelsOf(body.labels), row.question.subjectId ?? cardObject(cardObject(row.uploadCoachCard).knowledgeTags).subjectId ?? null, 'manual')
  }

  async recognize(userId: number, id: number, body: any) {
    if (!body || !Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 0) throw new BadRequestException('请刷新题目后再识别')
    await this.uploads.recognizeKnowledgeTags(userId, id, body.expectedRevision)
    return this.read(userId, id)
  }

  private async save(row: Awaited<ReturnType<StudentKnowledgeTagsService['owned']>>, labels: string[], subjectId: number | null, source: 'ai' | 'manual' = 'ai') {
    const knowledgeTags = await privateKnowledgeTags(this.prisma, subjectId, labels, this.view(row).revision + 1, source)
    const previous = cardObject(cardObject(row.uploadCoachCard).knowledgeTags)
    await this.uploads.saveKnowledgeTags(row.userId, row.id, row.uploadCoachCard, row.updatedAt, { ...previous, ...knowledgeTags })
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
