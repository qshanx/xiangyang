import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { ACTIVE_ROLE_KEY } from '../decorators/active-role.decorator'
import { activeRoleForbidden } from '../auth-errors'

@Injectable()
export class ActiveRoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>('isPublic', [
      context.getHandler(),
      context.getClass(),
    ])
    if (isPublic) return true

    const requiredRole = this.reflector.getAllAndOverride<string>(ACTIVE_ROLE_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    if (!requiredRole) return true

    const user = context.switchToHttp().getRequest().user
    if (!user?.activeRole || user.activeRole !== requiredRole) {
      throw activeRoleForbidden()
    }
    return true
  }
}
