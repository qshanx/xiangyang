import { Injectable } from '@nestjs/common'
import { PassportStrategy } from '@nestjs/passport'
import { ExtractJwt, Strategy } from 'passport-jwt'
import { Inject } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { authSessionInvalid, authUnavailable } from '../auth-errors'

export interface JwtPayload {
  sub: number
  username: string
  type: 'access'
  activeRole: string
  tver: number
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
    if (
      payload.type !== 'access'
      || !Number.isSafeInteger(payload.sub)
      || payload.sub < 1
      || typeof payload.activeRole !== 'string'
      || payload.activeRole.length === 0
      || !Number.isSafeInteger(payload.tver)
      || payload.tver < 1
    ) {
      throw authSessionInvalid()
    }

    let user
    try {
      user = await this.prisma.user.findUnique({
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
    } catch {
      throw authUnavailable()
    }

    if (!user) {
      throw authSessionInvalid()
    }

    if (user.status !== 1) {
      throw authSessionInvalid()
    }

    if (user.tokenVersion !== payload.tver) {
      throw authSessionInvalid()
    }

    const activeUserRole = user.roles.find((ur) => ur.role.name === payload.activeRole)
    if (!activeUserRole) {
      throw authSessionInvalid()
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
