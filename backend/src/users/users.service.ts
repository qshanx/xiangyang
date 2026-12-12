import {
  Injectable,
  Inject,
  NotFoundException,
  BadRequestException,
  Logger,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { CreateUserDto, UpdateUserDto } from './dto/create-user.dto'

/// 角色体系隔离规则
const ROLE_CATEGORY_MAP: Record<string, string[]> = {
  student: ['student'],
  parent: ['parent'],
  teacher: ['teacher'],
  admin: ['admin_super', 'admin_authorized', 'admin_regular', 'admin_quality_reviewer'],
}

/// 根据用户 ID 获取其角色类别
async function getUserCategory(prisma: PrismaClient, userId: number): Promise<string | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      studentProfile: true,
      parentProfile: true,
      teacherProfile: true,
    },
  })
  if (!user) return null
  if (user.studentProfile) return 'student'
  if (user.parentProfile) return 'parent'
  if (user.teacherProfile) return 'teacher'
  // 无任何档案的用户视为管理员类型
  return 'admin'
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name)
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  /** 移除敏感字段（password、tokenVersion） */
  private sanitizeUser<T extends { password: string; tokenVersion: number }>(user: T) {
    const { password, tokenVersion, ...safe } = user
    return safe
  }

  async findAll(params: { page: number; pageSize: number; keyword?: string }) {
    const { page, pageSize, keyword } = params
    const where: any = {}
    if (keyword) {
      where.OR = [
        { username: { contains: keyword } },
        { name: { contains: keyword } },
        { phone: { contains: keyword } },
      ]
    }

    const [list, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          roles: {
            include: { role: true },
          },
          studentProfile: true,
          parentProfile: true,
          teacherProfile: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ])

    return { list: list.map(u => this.sanitizeUser(u)), total, page, pageSize }
  }

  async findOne(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        roles: {
          include: { role: true },
        },
        studentProfile: true,
        parentProfile: true,
        teacherProfile: true,
      },
    })
    if (!user) throw new NotFoundException('用户不存在')

    // 获取学生班级
    let classInfo: { id: number; name: string; gradeName: string | null } | null = null
    if (user.studentProfile) {
      const cs = await this.prisma.classStudent.findFirst({
        where: { studentId: id, status: 1, class: { teachingOwnerId: null } },
        include: { class: { include: { grade: { select: { name: true } } } } },
      })
      if (cs) {
        classInfo = { id: cs.class.id, name: cs.class.name, gradeName: cs.class.grade?.name || null }
      }
    }

    return this.sanitizeUser({ ...user, classInfo })
  }

  async create(dto: CreateUserDto) {
    const bcrypt = require('bcryptjs')
    const existing = await this.prisma.user.findUnique({ where: { username: dto.username } })
    if (existing) throw new BadRequestException('用户名已存在')
    const hashed = bcrypt.hashSync(dto.password, 10)
    const user = await this.prisma.user.create({
      data: { username: dto.username, password: hashed, name: dto.name, phone: dto.phone || null, status: dto.status ?? 1 },
    })
    return this.sanitizeUser(user)
  }

  async update(id: number, dto: UpdateUserDto) {
    const user = await this.prisma.user.findUnique({ where: { id } })
    if (!user) throw new NotFoundException('用户不存在')

    const data: any = {}
    if (dto.name !== undefined) data.name = dto.name
    if (dto.phone !== undefined) data.phone = dto.phone
    if (dto.status !== undefined) data.status = dto.status

    // 密码重置
    if (dto.newPassword) {
      const bcrypt = require('bcryptjs')
      data.password = bcrypt.hashSync(dto.newPassword, 10)
      // 重置密码后让 token 失效
      data.tokenVersion = { increment: 1 }
      this.logger.log(`用户密码已重置: userId=${id}`)
    }

    const studentRole = dto.classId === undefined ? null : await this.prisma.userRole.findFirst({
      where: { userId: id, role: { name: 'student' } },
      select: { userId: true },
    })
    if (studentRole && dto.classId) {
      const classroom = await this.prisma.class.findUnique({
        where: { id: dto.classId, teachingOwnerId: null },
        select: { id: true },
      })
      if (!classroom) throw new BadRequestException('可分配班级不存在')
    }

    await this.prisma.user.update({ where: { id }, data })

    if (studentRole && dto.classId !== undefined) {
      if (dto.classId) {
        await this.prisma.classStudent.upsert({
          where: { classId_studentId: { classId: dto.classId, studentId: id } },
          update: { status: 1 },
          create: { classId: dto.classId, studentId: id, status: 1 },
        })
      } else {
        await this.prisma.classStudent.updateMany({
          where: { studentId: id, status: 1, class: { teachingOwnerId: null } },
          data: { status: 0 },
        })
      }
    }

    return this.findOne(id)
  }

  async remove(id: number) {
    const user = await this.prisma.user.findUnique({ where: { id } })
    if (!user) throw new NotFoundException('用户不存在')
    await this.prisma.user.update({ where: { id }, data: { status: -1 } })
    return { message: '删除成功' }
  }

  async assignRoles(userId: number, roleIds: number[], operatorId: number, ipAddress: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    if (!user) throw new NotFoundException('用户不存在')

    // 空数组校验
    if (!roleIds || roleIds.length === 0) {
      throw new BadRequestException('roleIds 不能为空')
    }

    // 去重校验
    const uniqueIds = [...new Set(roleIds)]
    if (uniqueIds.length !== roleIds.length) {
      throw new BadRequestException('roleIds 包含重复的角色ID')
    }

    // 角色存在校验
    const existingRoles = await this.prisma.role.findMany({
      where: { id: { in: uniqueIds } },
    })
    if (existingRoles.length !== uniqueIds.length) {
      throw new BadRequestException('部分角色ID不存在')
    }

    // ═══ 角色体系隔离校验 ═══
    const category = await getUserCategory(this.prisma, userId)
    if (!category) {
      throw new BadRequestException('用户类型异常')
    }

    const allowedRoleNames = ROLE_CATEGORY_MAP[category]
    if (!allowedRoleNames) {
      throw new BadRequestException('用户类型异常，无法分配角色')
    }

    const forbiddenRoles = existingRoles.filter((r) => !allowedRoleNames.includes(r.name))
    if (forbiddenRoles.length > 0) {
      const names = forbiddenRoles.map((r) => r.name).join(', ')
      throw new BadRequestException(`角色类型不匹配：用户类别 "${category}" 不能授予角色 "${names}"`)
    }

    // 与自助账户修改保持同一锁顺序，避免角色撤销与账户写入交叉提交。
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '1500ms'")
        const lockedUsers = await tx.$queryRawUnsafe<Array<{ id: number }>>(
          'SELECT id FROM users WHERE id = $1 FOR UPDATE',
          userId,
        )
        if (lockedUsers.length !== 1) throw new NotFoundException('用户不存在')
        await tx.$queryRawUnsafe<Array<{ id: number }>>(
          'SELECT id FROM user_roles WHERE user_id = $1 ORDER BY id FOR UPDATE',
          userId,
        )
        await tx.userRole.deleteMany({ where: { userId } })
        for (const roleId of uniqueIds) {
          await tx.userRole.create({
            data: { userId, roleId },
          })
        }
      })
    } catch (error) {
      if (error instanceof HttpException) throw error
      throw new ServiceUnavailableException({
        code: 'account_unavailable',
        message: '账户服务暂不可用',
      })
    }

    // 审计日志
    await this.writeAuditLog(operatorId, 'authorize', 'user_role', userId,
      `为用户 ${user.username} 分配 ${uniqueIds.length} 个角色`, ipAddress)

    return { message: '角色分配成功' }
  }

  private async writeAuditLog(userId: number, action: string, targetType: string, targetId: number, detail: string, ipAddress: string) {
    try {
      await this.prisma.auditLog.create({
        data: {
          userId,
          auditType: 'rbac_operation',
          targetType,
          targetId,
          action,
          ipAddress: ipAddress || '127.0.0.1',
          isSuspicious: 0,
        },
      })
    } catch (error) {
      this.logger.warn('审计日志写入失败: ' + error)
    }
  }
}
