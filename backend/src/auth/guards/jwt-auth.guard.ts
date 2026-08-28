import { Injectable, ExecutionContext, ServiceUnavailableException } from '@nestjs/common'
import { AuthGuard } from '@nestjs/passport'
import { Reflector } from '@nestjs/core'
import { authSessionInvalid } from '../auth-errors'

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector) {
    super()
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>('isPublic', [
      context.getHandler(),
      context.getClass(),
    ])
    if (isPublic) {
      return true
    }
    return super.canActivate(context)
  }

  handleRequest(err: any, user: any, _info: any) {
    if (err instanceof ServiceUnavailableException) {
      throw err
    }
    if (err || !user) {
      throw authSessionInvalid()
    }
    return user
  }
}
