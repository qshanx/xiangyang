import { Injectable, Inject, NotFoundException, BadRequestException } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { CreateTextbookDto, UpdateTextbookDto } from './dto/create-textbook.dto'

@Injectable()
export class TextbooksService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async findAll(query: { page?: number; pageSize?: number; keyword?: string; status?: string }) {
    const page = query.page || 1
    const pageSize = query.pageSize || 20
    const where: any = {}
    if (query.keyword) {
      where.OR = [
        { name: { contains: query.keyword } },
        { publisher: { contains: query.keyword } },
      ]
    }
    if (query.status === 'active') where.isActive = 1
    else if (query.status === 'inactive') where.isActive = 0

    const [list, total] = await Promise.all([
      this.prisma.textbook.findMany({ where, orderBy: { id: 'asc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.textbook.count({ where }),
    ])
    return { list, total, page, pageSize }
  }

  async findOne(id: number) {
    const t = await this.prisma.textbook.findUnique({ where: { id } })
    if (!t) throw new NotFoundException('教材不存在')
    return t
  }

  async create(dto: CreateTextbookDto, operatorId: number, ip: string) {
    const dup = await this.prisma.textbook.findUnique({ where: { name: dto.name } })
    if (dup) throw new BadRequestException('教材名称已存在')
    const t = await this.prisma.textbook.create({ data: dto })
    await this.audit(operatorId, 'create', t.id, `创建教材 ${t.name}`, ip)
    return t
  }

  async update(id: number, dto: UpdateTextbookDto, operatorId: number, ip: string) {
    const t = await this.prisma.textbook.findUnique({ where: { id } })
    if (!t) throw new NotFoundException('教材不存在')

    // 如果试图禁用，检查引用
    if (dto.isActive === 0) {
      await this.checkReferences(id)
    }

    if (dto.name) {
      const dup = await this.prisma.textbook.findFirst({ where: { name: dto.name, id: { not: id } } })
      if (dup) throw new BadRequestException('教材名称已存在')
    }
    const updated = await this.prisma.textbook.update({ where: { id }, data: dto })
    await this.audit(operatorId, 'update', id, `修改教材 ${t.name}`, ip)
    return updated
  }

  // 软删除 + 引用检查
  async remove(id: number, operatorId: number, ip: string) {
    const t = await this.prisma.textbook.findUnique({ where: { id } })
    if (!t) throw new NotFoundException('教材不存在')
    if (t.isActive === 0) throw new BadRequestException('该教材已禁用')

    await this.checkReferences(id)

    await this.prisma.textbook.update({ where: { id }, data: { isActive: 0 } })
    await this.audit(operatorId, 'disable', id, `禁用教材 ${t.name}`, ip)
    return { message: '已禁用' }
  }

  private async checkReferences(id: number) {
    const [courseCount, projectCount, kbCount] = await Promise.all([
      this.prisma.course.count({ where: { textbookId: id } }),
      this.prisma.project.count({ where: { textbookId: id } }),
      this.prisma.knowledgeBase.count({ where: { textbookId: id } }),
    ])
    const refs: string[] = []
    if (courseCount > 0) refs.push(`${courseCount} 个课程`)
    if (projectCount > 0) refs.push(`${projectCount} 个项目`)
    if (kbCount > 0) refs.push(`${kbCount} 个知识库`)
    if (refs.length > 0) {
      throw new BadRequestException(`教材正在被 ${refs.join('、')} 引用，无法禁用`)
    }
  }

  private async audit(userId: number, action: string, targetId: number, detail: string, ip: string) {
    await this.prisma.auditLog.create({ data: { userId, auditType: 'data_management', targetType: 'textbook', targetId, action, ipAddress: ip || '127.0.0.1', isSuspicious: 0 } })
  }
}
