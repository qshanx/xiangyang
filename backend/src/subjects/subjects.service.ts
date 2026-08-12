import { Injectable, Inject, NotFoundException, BadRequestException } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { CreateSubjectDto, UpdateSubjectDto } from './dto/create-subject.dto'

@Injectable()
export class SubjectsService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async findAll(query: { page?: number; pageSize?: number; keyword?: string; status?: string }) {
    const page = query.page || 1
    const pageSize = query.pageSize || 20
    const where: any = {}
    if (query.keyword) {
      where.OR = [
        { name: { contains: query.keyword } },
        { code: { contains: query.keyword } },
      ]
    }
    if (query.status === 'active') where.isActive = 1
    else if (query.status === 'inactive') where.isActive = 0

    const [list, total] = await Promise.all([
      this.prisma.subject.findMany({ where, orderBy: { sortOrder: 'asc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.subject.count({ where }),
    ])
    return { list, total, page, pageSize }
  }

  async findOne(id: number) {
    const subj = await this.prisma.subject.findUnique({ where: { id } })
    if (!subj) throw new NotFoundException('学科不存在')
    return subj
  }

  async create(dto: CreateSubjectDto, operatorId: number, ip: string) {
    const byCode = await this.prisma.subject.findUnique({ where: { code: dto.code } })
    if (byCode) throw new BadRequestException('学科编码已存在')
    const byName = await this.prisma.subject.findFirst({ where: { name: dto.name } })
    if (byName) throw new BadRequestException('学科名称已存在')
    const subj = await this.prisma.subject.create({ data: dto })
    await this.audit(operatorId, 'create', subj.id, `创建学科 ${subj.name}`, ip)
    return subj
  }

  async update(id: number, dto: UpdateSubjectDto, operatorId: number, ip: string) {
    const subj = await this.prisma.subject.findUnique({ where: { id } })
    if (!subj) throw new NotFoundException('学科不存在')
    if (dto.name) {
      const dup = await this.prisma.subject.findFirst({ where: { name: dto.name, id: { not: id } } })
      if (dup) throw new BadRequestException('学科名称已存在')
    }
    const updated = await this.prisma.subject.update({ where: { id }, data: dto })
    await this.audit(operatorId, 'update', id, `修改学科 ${subj.name}`, ip)
    return updated
  }

  // 软删除
  async remove(id: number, operatorId: number, ip: string) {
    const subj = await this.prisma.subject.findUnique({ where: { id } })
    if (!subj) throw new NotFoundException('学科不存在')
    if (subj.isActive === 0) throw new BadRequestException('该学科已禁用')
    await this.prisma.subject.update({ where: { id }, data: { isActive: 0 } })
    await this.audit(operatorId, 'disable', id, `禁用了学科 ${subj.name}`, ip)
    return { message: '已禁用' }
  }

  private async audit(userId: number, action: string, targetId: number, detail: string, ip: string) {
    await this.prisma.auditLog.create({ data: { userId, auditType: 'data_management', targetType: 'subject', targetId, action, ipAddress: ip || '127.0.0.1', isSuspicious: 0 } })
  }
}
