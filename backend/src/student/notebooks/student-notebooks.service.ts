import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { WRONG_QUESTION_NOTEBOOK_OWNER, type WrongQuestionNotebookOwner } from '../../learning-core/public/v1'
import { throwLearningCoreHttpException } from '../../common/learning-core-http'

export type NotebookView = { id: number; name: string; count: number }
const defaults = ['数学', '语文', '英语']
const reserved = new Set(['全部', '全部错题', '未分类'])

@Injectable()
export class StudentNotebooksService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    @Inject(WRONG_QUESTION_NOTEBOOK_OWNER) private readonly notebookOwner: WrongQuestionNotebookOwner,
  ) {}

  async list(userId: number): Promise<NotebookView[]> {
    await this.prisma.$transaction(async tx => {
      const first = await tx.studentWrongQuestionNotebookBootstrap.createMany({ data: [{ userId }], skipDuplicates: true })
      if (first.count === 1) {
        await tx.studentWrongQuestionNotebook.createMany({ data: defaults.map(name => ({ userId, name })), skipDuplicates: true })
      }
    })
    const books = await this.prisma.studentWrongQuestionNotebook.findMany({ where: { userId }, orderBy: { id: 'asc' }, select: { id: true, name: true } })
    const counts = await this.prisma.wrongQuestion.groupBy({ by: ['notebookId'], where: { userId, photoSupersededAt: null, notebookId: { not: null } }, _count: { _all: true } })
    const byId = new Map(counts.map(row => [row.notebookId, row._count._all]))
    return books.map(book => ({ ...book, count: byId.get(book.id) ?? 0 }))
  }

  async create(userId: number, input: { name: string }): Promise<NotebookView> {
    const name = typeof input?.name === 'string' ? input.name.trim() : ''
    if (!name || name.length > 24 || reserved.has(name)) throw new BadRequestException('错题本名称无效')
    try {
      const book = await this.prisma.studentWrongQuestionNotebook.create({ data: { userId, name }, select: { id: true, name: true } })
      return { ...book, count: 0 }
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException('错题本名称已存在')
      throw error
    }
  }

  async requireOwned(userId: number, id: number): Promise<{ id: number; name: string }> {
    const book = await this.prisma.studentWrongQuestionNotebook.findFirst({ where: { userId, id }, select: { id: true, name: true } })
    if (!book) throw new NotFoundException('错题本不存在')
    return book
  }

  async assign(userId: number, wrongQuestionIds: number[], notebookId: number): Promise<NotebookView> {
    if (!Array.isArray(wrongQuestionIds) || !wrongQuestionIds.length || wrongQuestionIds.some(id => !Number.isSafeInteger(id) || id < 1)) {
      throw new BadRequestException('错题编号无效')
    }
    const ids = [...new Set(wrongQuestionIds)]
    try { return await this.notebookOwner.assign(userId, ids, notebookId) }
    catch (error) { throwLearningCoreHttpException(error) }
  }
}
