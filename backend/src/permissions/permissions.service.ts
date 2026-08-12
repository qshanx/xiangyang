import { Injectable, Inject } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'

@Injectable()
export class PermissionsService {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  async findAll() {
    return this.prisma.permission.findMany({
      orderBy: [{ module: 'asc' }, { action: 'asc' }],
    })
  }

  /// 数据库驱动生成权限树 — 新增模块时无需修改代码
  /// 依赖 Permission.module（技术名称）和 Permission.moduleName（显示名称）
  async getTree() {
    const permissions = await this.prisma.permission.findMany({
      orderBy: [{ module: 'asc' }, { action: 'asc' }],
    })

    // 按 module 分组
    const groupMap = new Map<string, { module: string; moduleName: string; permissions: any[] }>()
    for (const p of permissions) {
      const key = p.module
      if (!groupMap.has(key)) {
        groupMap.set(key, {
          module: key,
          moduleName: p.moduleName || key,
          permissions: [],
        })
      }
      groupMap.get(key)!.permissions.push(p)
    }

    // 转为树结构
    const tree: any[] = []
    for (const [, group] of groupMap) {
      tree.push({
        module: group.module,
        label: group.moduleName,
        permissions: group.permissions,
      })
    }

    return tree
  }
}
