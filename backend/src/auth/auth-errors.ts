import {
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common'

export function authSessionInvalid() {
  return new UnauthorizedException({
    code: 'auth_session_invalid',
    message: '登录状态已失效，请重新登录',
  })
}

export function authUnavailable() {
  return new ServiceUnavailableException({
    code: 'auth_unavailable',
    message: '认证服务暂不可用',
  })
}

export function activeRoleForbidden() {
  return new ForbiddenException({
    code: 'active_role_forbidden',
    message: '当前角色无权访问',
  })
}
