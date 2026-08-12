import { Injectable, Inject, NotFoundException, BadRequestException } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { CreateGradeDto, UpdateGradeDto } from './dto/create-grade.dto'

@Injectable()
export class GradesService {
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
      this.prisma.grade.findMany({ where, orderBy: { sortOrder: 'asc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.grade.count({ where }),
    ])
    const studentCounts = await this.prisma.studentProfile.groupBy({ by: ["gradeId"], _count: true })
    const studentCountMap = new Map(studentCounts.map(s => [s.gradeId, s._count]))
    const mapped = list.map(g => ({ ...g, studentCount: studentCountMap.get(g.id) || 0 }))
    return { list: mapped, total, page, pageSize }
  }

  async findOne(id: number) {
    const grade = await this.prisma.grade.findUnique({ where: { id } })
    if (!grade) throw new NotFoundException('年级不存在')
    return grade
  }

  async create(dto: CreateGradeDto, operatorId: number, ip: string) {
    const byCode = await this.prisma.grade.findUnique({ where: { code: dto.code } })
    if (byCode) throw new BadRequestException('年级编码已存在')
    const byName = await this.prisma.grade.findFirst({ where: { name: dto.name } })
    if (byName) throw new BadRequestException('年级名称已存在')
    // 未指定 sortOrder 时自动追加到末尾
    const data: any = { ...dto }
    if (data.sortOrder === undefined) {
      const maxSort = await this.prisma.grade.aggregate({ _max: { sortOrder: true } })
      data.sortOrder = (maxSort._max.sortOrder || 0) + 1
    }
    const grade = await this.prisma.grade.create({ data })
    await this.audit(operatorId, 'create', grade.id, `创建年级 ${grade.name}`, ip)
    return grade
  }

  async update(id: number, dto: UpdateGradeDto, operatorId: number, ip: string) {
    const grade = await this.prisma.grade.findUnique({ where: { id } })
    if (!grade) throw new NotFoundException('年级不存在')
    if (dto.name) {
      const dup = await this.prisma.grade.findFirst({ where: { name: dto.name, id: { not: id } } })
      if (dup) throw new BadRequestException('年级名称已存在')
    }
    const updated = await this.prisma.grade.update({ where: { id }, data: dto })
    await this.audit(operatorId, 'update', id, `修改年级 ${grade.name}`, ip)
    return updated
  }

  // 软删除：isActive = 0
  async remove(id: number, operatorId: number, ip: string) {
    const grade = await this.prisma.grade.findUnique({ where: { id } })
    if (!grade) throw new NotFoundException('年级不存在')
    if (grade.isActive === 0) throw new BadRequestException('该年级已禁用')
    await this.prisma.grade.update({ where: { id }, data: { isActive: 0 } })
    await this.audit(operatorId, 'disable', id, `禁用年级 ${grade.name}`, ip)
    return { message: '已禁用' }
  }

    async hardRemove(id: number) {
    const grade = await this.prisma.grade.findUnique({ where: { id } })
    if (!grade) throw new NotFoundException("年级不存在")
    const count = await this.prisma.studentProfile.count({ where: { gradeId: id } })
    if (count > 0) throw new BadRequestException("该年级下有 " + count + " 名学生，不能删除，请先移出学生")
    await this.prisma.grade.delete({ where: { id } })
    return { message: "已永久删除" }
  }

  async getStudents(gradeId: number) {
    const students = await this.prisma.studentProfile.findMany({
      where: { gradeId },
      include: { user: { select: { id: true, name: true, username: true, phone: true } } },
      orderBy: { user: { name: "asc" } },
    })
    return students.map(s => ({
      id: s.userId,
      name: s.user.name,
      username: s.user.username,
      phone: s.user.phone,
      gradeId: s.gradeId,
      alreadyInGrade: true,
    }))
  }

  async assignStudents(gradeId: number, studentIds: number[]) {
    await this.prisma.studentProfile.updateMany({
      where: { userId: { in: studentIds } },
      data: { gradeId },
    })
    return { message: "已更新 " + studentIds.length + " 名学生" }
  }

  async getAvailableStudents(gradeId: number) {
    // 获取所有有 StudentProfile 的用户，但不在当前年级
    const all = await this.prisma.studentProfile.findMany({
      where: { OR: [{ gradeId: null }, { gradeId: { not: gradeId } }, { gradeId: undefined }] },
      include: { user: { select: { id: true, name: true, username: true, phone: true } } },
      orderBy: { user: { name: "asc" } },
    })
    return all.map(s => ({
      id: s.userId,
      name: s.user.name,
      username: s.user.username,
      phone: s.user.phone,
      currentGradeId: s.gradeId,
    }))
  }

  async removeStudentsFromGrade(gradeId: number, studentIds: number[]) {
    await this.prisma.studentProfile.updateMany({
      where: { userId: { in: studentIds }, gradeId },
      data: { gradeId: null },
    })
    return { message: "已移出 " + studentIds.length + " 名学生" }
  }

  private async audit(userId: number, action: string, targetId: number, detail: string, ip: string) {
    await this.prisma.auditLog.create({ data: { userId, auditType: 'data_management', targetType: 'grade', targetId, action, ipAddress: ip || '127.0.0.1', isSuspicious: 0 } })
  }
}
