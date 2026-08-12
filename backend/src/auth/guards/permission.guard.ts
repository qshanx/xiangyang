import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { PERMISSION_KEY } from '../decorators/permission.decorator'

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ])

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true
    }

    const { user } = context.switchToHttp().getRequest()

    if (!user) {
      throw new ForbiddenException('未登录')
    }

    // 超级管理员自动放行
    if (user.roles && user.roles.includes('admin_super')) {
      return true
    }

    // 检查用户是否拥有所有必需的权限
    const hasAllPermissions = requiredPermissions.every((perm) =>
      user.permissions && user.permissions.includes(perm),
    )

    if (!hasAllPermissions) {
      throw new ForbiddenException('权限不足')
    }

    return true
  }
}
