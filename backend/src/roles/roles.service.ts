import { Injectable, Inject, NotFoundException, BadRequestException, Logger } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { CreateRoleDto, UpdateRoleDto } from './dto/create-role.dto'

@Injectable()
export class RolesService {
  private readonly logger = new Logger(RolesService.name)
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async findAll() {
    return this.prisma.role.findMany({
      include: {
        _count: { select: { users: true, permissions: true } },
      },
      orderBy: { id: 'asc' },
    })
  }

  async findOne(id: number) {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: {
        permissions: {
          include: { permission: true },
        },
        _count: { select: { users: true } },
      },
    })
    if (!role) throw new NotFoundException('角色不存在')
    return role
  }

  async create(dto: CreateRoleDto, operatorId: number, ipAddress: string) {
    const existing = await this.prisma.role.findUnique({ where: { name: dto.name } })
    if (existing) throw new BadRequestException('角色标识已存在')

    const role = await this.prisma.role.create({ data: dto })

    // 审计日志：角色创建
    await this.writeAuditLog(operatorId, 'create', 'role', role.id, `创建角色 ${dto.name}`, ipAddress)

    return role
  }

  async update(id: number, dto: UpdateRoleDto, operatorId: number, ipAddress: string) {
    const role = await this.prisma.role.findUnique({ where: { id } })
    if (!role) throw new NotFoundException('角色不存在')
    if (role.isSystem) throw new BadRequestException('系统角色不可修改')

    const updated = await this.prisma.role.update({ where: { id }, data: dto })

    await this.writeAuditLog(operatorId, 'update', 'role', id, `修改角色 ${role.name}`, ipAddress)

    return updated
  }

  async remove(id: number, operatorId: number, ipAddress: string) {
    const role = await this.prisma.role.findUnique({ where: { id } })
    if (!role) throw new NotFoundException('角色不存在')
    if (role.isSystem) throw new BadRequestException('系统角色不可删除')

    await this.prisma.role.delete({ where: { id } })

    await this.writeAuditLog(operatorId, 'delete', 'role', id, `删除角色 ${role.name}`, ipAddress)

    return { message: '角色删除成功' }
  }

  async assignPermissions(roleId: number, permissionIds: number[], operatorId: number, ipAddress: string) {
    const role = await this.prisma.role.findUnique({ where: { id: roleId } })
    if (!role) throw new NotFoundException('角色不存在')

    // 空数组校验
    if (!permissionIds || permissionIds.length === 0) {
      throw new BadRequestException('permissionIds 不能为空')
    }

    // 去重校验
    const uniqueIds = [...new Set(permissionIds)]
    if (uniqueIds.length !== permissionIds.length) {
      throw new BadRequestException('permissionIds 包含重复的权限ID')
    }

    // 权限存在校验
    const existingPerms = await this.prisma.permission.findMany({
      where: { id: { in: uniqueIds } },
    })
    if (existingPerms.length !== uniqueIds.length) {
      throw new BadRequestException('部分权限ID不存在')
    }
    if (existingPerms.some(permission => permission.code === 'tutor_feedback:review') && role.name !== 'admin_quality_reviewer') {
      throw new BadRequestException('AI 回答质量复核权限只能分配给质量审核员角色')
    }

    // 事务：清除旧权限 + 分配新权限
    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId } })
      for (const pid of uniqueIds) {
        await tx.rolePermission.create({
          data: { roleId, permissionId: pid },
        })
      }
    })

    await this.writeAuditLog(operatorId, 'authorize', 'role_permission', roleId,
      `为角色 ${role.name} 分配 ${uniqueIds.length} 个权限`, ipAddress)

    return { message: '权限分配成功' }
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
      // 审计日志写入失败不应阻塞主流程
      this.logger.warn('审计日志写入失败: ' + error)
    }
  }
}
