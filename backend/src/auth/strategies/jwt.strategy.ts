import { Injectable, UnauthorizedException } from '@nestjs/common'
import { PassportStrategy } from '@nestjs/passport'
import { ExtractJwt, Strategy } from 'passport-jwt'
import { Inject } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'

export interface JwtPayload {
  sub: number
  username: string
  type: 'access'
  activeRole: string
  tver?: number
  iat?: number
  exp?: number
}

const JWT_SECRET = process.env.JWT_SECRET
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET 环境变量未设置')
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: JWT_SECRET,
    })
  }

  async validate(payload: JwtPayload) {
    if (payload.type !== 'access') {
      throw new UnauthorizedException('登录凭据类型无效，请重新登录')
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        roles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
      },
    })

    if (!user) {
      throw new UnauthorizedException('用户不存在')
    }

    if (user.status !== 1) {
      throw new UnauthorizedException('账号已被禁用')
    }

    // tokenVersion 校验：修改密码后旧token自动失效
    if (payload.tver !== undefined && user.tokenVersion !== payload.tver) {
      throw new UnauthorizedException('密码已修改，请重新登录')
    }

    if (!payload.activeRole) {
      throw new UnauthorizedException('登录角色无效，请重新登录')
    }

    const activeUserRole = user.roles.find((ur) => ur.role.name === payload.activeRole)
    if (!activeUserRole) {
      throw new UnauthorizedException('登录角色已失效，请重新登录')
    }

    const availableRoles = user.roles.map((ur) => ur.role.name)
    const permissions = activeUserRole.role.permissions.map((rp) => rp.permission.code)

    return {
      id: user.id,
      username: user.username,
      name: user.name,
      activeRole: payload.activeRole,
      availableRoles,
      roles: [payload.activeRole],
      permissions,
    }
  }
}
