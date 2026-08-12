import { Injectable, UnauthorizedException } from '@nestjs/common'
import { PassportStrategy } from '@nestjs/passport'
import { ExtractJwt, Strategy } from 'passport-jwt'
import { Inject } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'

export interface JwtPayload {
  sub: number
  username: string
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

    const permissions: string[] = []
    const roles: string[] = []
    for (const ur of user.roles) {
      roles.push(ur.role.name)
      for (const rp of ur.role.permissions) {
        permissions.push(rp.permission.code)
      }
    }

    return {
      id: user.id,
      username: user.username,
      name: user.name,
      roles,
      permissions,
    }
  }
}
