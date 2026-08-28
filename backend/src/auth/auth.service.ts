import { Injectable, Inject, BadRequestException, UnauthorizedException, Logger } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { PrismaClient } from '@prisma/client'
import * as bcrypt from 'bcryptjs'
import { RegisterDto } from './dto/register.dto'
import { LoginDto } from './dto/login.dto'
import { RefreshDto } from './dto/refresh.dto'
import { LoginStatus } from './enums/log-status.enum'
import { authSessionInvalid, authUnavailable } from './auth-errors'

const JWT_SECRET = process.env.JWT_SECRET

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name)

  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly jwtService: JwtService,
  ) {}

  // ═══════════════════════════════════════
  // 注册
  // ═══════════════════════════════════════
  async register(dto: RegisterDto, ipAddress?: string, userAgent?: string) {
    const existing = await this.prisma.user.findUnique({ where: { username: dto.username } })
    if (existing) {
      throw new BadRequestException('用户名已被注册')
    }

    if (dto.role === 'parent') {
      throw new BadRequestException('已有独立家长账号请直接登录；新学生注册后可切换家长角色')
    }

    const registrationRoleNames = dto.role === 'student' ? ['student', 'parent'] : [dto.role]
    const registrationRoles = await this.prisma.role.findMany({
      where: { name: { in: registrationRoleNames } },
      select: { id: true, name: true },
    })
    if (registrationRoles.length !== registrationRoleNames.length) {
      throw new BadRequestException('角色不存在')
    }

    const hashedPassword = bcrypt.hashSync(dto.password, 10)

    await this.prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          username: dto.username,
          password: hashedPassword,
          name: dto.name,
          phone: dto.phone,
          status: dto.role === 'teacher' ? 0 : 1,
        },
      })

      if (dto.role === 'student') {
        await tx.studentProfile.create({
          data: { userId: newUser.id, gradeId: dto.gradeId || null },
        })
      } else if (dto.role === 'teacher') {
        await tx.teacherProfile.create({
          data: {
            userId: newUser.id,
            subjects: dto.teacherInfo?.subjects || '',
            department: dto.teacherInfo?.school || '',
          },
        })
      }

      await tx.userRole.createMany({
        data: registrationRoleNames.map((roleName) => ({
          userId: newUser.id,
          roleId: registrationRoles.find((role) => role.name === roleName)!.id,
        })),
      })
    })

    this.logger.log(`✅ 注册成功: ${dto.username} (${dto.role})`)

    // 教师注册不签发 Token
    if (dto.role === 'teacher') {
      return {
        success: true,
        message: '教师账号已提交审核，请等待管理员审核',
      }
    }

    // 学生注册返回绑定 student 角色的凭据
    const user = await this.prisma.user.findUnique({ where: { username: dto.username } })
    const activeRole = 'student'
    const token = await this.generateToken(user!, activeRole, false)

    return {
      success: true,
      message: '注册成功',
      accessToken: token,
      refreshToken: await this.generateRefreshToken(user!, activeRole),
      activeRole,
      availableRoles: registrationRoleNames,
      roles: [activeRole],
      user: {
        id: user!.id,
        username: user!.username,
        name: user!.name,
        phone: user!.phone,
        role: activeRole,
        status: user!.status,
      },
    }
  }

  // ═══════════════════════════════════════
  // 登录
  // ═══════════════════════════════════════
  async login(dto: LoginDto, ipAddress?: string, userAgent?: string) {
    const user = await this.prisma.user.findUnique({ where: { username: dto.username } })
    if (!user) {
      await this.recordLoginLog(null, 'password', ipAddress, userAgent, LoginStatus.LOGIN_FAIL, '账号不存在')
      throw new UnauthorizedException('账号信息需要再确认一下')
    }

    const valid = bcrypt.compareSync(dto.password, user.password)
    if (!valid) {
      await this.recordLoginLog(user.id, 'password', ipAddress, userAgent, LoginStatus.LOGIN_FAIL, '密码错误')
      throw new UnauthorizedException('账号信息需要再确认一下')
    }

    if (user.status !== 1) {
      await this.recordLoginLog(user.id, 'password', ipAddress, userAgent, LoginStatus.LOGIN_FAIL, '账号被禁用')
      throw new UnauthorizedException('该账号已无法使用，请联系管理员')
    }

    const userRoles = await this.prisma.userRole.findMany({
      where: { userId: user.id },
      include: {
        role: {
          include: {
            permissions: {
              include: { permission: true },
            },
          },
        },
      },
    })

    const availableRoles = userRoles.map((ur) => ur.role.name)
    const activeRole = this.resolveActiveRole(dto.role, availableRoles)
    const permissions = this.permissionsForRole(userRoles, activeRole)

    // rememberMe=true → 30天，否则7天
    const rememberMe = dto.rememberMe === true
    const token = await this.generateToken(user, activeRole, rememberMe)

    await this.recordLoginLog(user.id, 'password', ipAddress, userAgent, LoginStatus.LOGIN_SUCCESS, null)

    this.logger.log(`✅ 登录成功: ${dto.username}`)

    return {
      accessToken: token,
      refreshToken: await this.generateRefreshToken(user, activeRole),
      userInfo: {
        id: user.id,
        username: user.username,
        name: user.name,
        phone: user.phone,
        avatar: user.avatar,
        status: user.status,
      },
      activeRole,
      availableRoles,
      roles: [activeRole],
      permissions,
    }
  }

  // ═══════════════════════════════════════
  // 获取当前用户
  // ═══════════════════════════════════════
  async getMe(userId: number, activeRole: string) {
    let user
    try {
      user = await this.prisma.user.findUnique({
        where: { id: userId },
        include: {
          studentProfile: true,
          parentProfile: true,
          teacherProfile: true,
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

    if (!user || user.status !== 1) {
      throw authSessionInvalid()
    }

    const availableRoles = user.roles.map((ur) => ur.role.name)
    if (!availableRoles.includes(activeRole)) {
      throw authSessionInvalid()
    }
    const permissions = this.permissionsForRole(user.roles, activeRole)

    return {
      id: user.id,
      username: user.username,
      name: user.name,
      phone: user.phone,
      avatar: user.avatar,
      status: user.status,
      studentProfile: user.studentProfile,
      parentProfile: user.parentProfile,
      teacherProfile: user.teacherProfile,
      activeRole,
      availableRoles,
      roles: [activeRole],
      permissions,
    }
  }

  // ═══════════════════════════════════════
  // 退出登录
  // ═══════════════════════════════════════
  async logout() {
    return { message: '退出登录成功' }
  }

  // ═══════════════════════════════════════
  // 刷新 Token
  // ═══════════════════════════════════════
  async refresh(dto: RefreshDto) {
    let payload: any
    try {
      payload = this.jwtService.verify(dto.refreshToken, {
        secret: JWT_SECRET,
      })
    } catch {
      throw authSessionInvalid()
    }

    if (
      payload?.type !== 'refresh'
      || typeof payload.sub !== 'number'
      || !Number.isSafeInteger(payload.sub)
      || payload.sub < 1
      || typeof payload.activeRole !== 'string'
      || payload.activeRole.length === 0
      || !Number.isSafeInteger(payload.tver)
      || payload.tver < 1
    ) {
      throw authSessionInvalid()
    }

    try {
      const user = await this.prisma.user.findUnique({ where: { id: payload.sub } })
      if (!user || user.status !== 1 || user.tokenVersion !== payload.tver) {
        throw authSessionInvalid()
      }

      const userRoles = await this.findUserRoles(user.id)
      const availableRoles = userRoles.map((ur) => ur.role.name)
      if (!availableRoles.includes(payload.activeRole)) {
        throw authSessionInvalid()
      }

      return {
        accessToken: await this.generateToken(user, payload.activeRole, false),
        refreshToken: await this.generateRefreshToken(user, payload.activeRole),
        activeRole: payload.activeRole,
        availableRoles,
        roles: [payload.activeRole],
        permissions: this.permissionsForRole(userRoles, payload.activeRole),
      }
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error
      throw authUnavailable()
    }
  }

  async switchActiveRole(userId: number, requestedRole: string) {
    try {
      const user = await this.prisma.user.findUnique({ where: { id: userId } })
      if (!user || user.status !== 1) {
        throw authSessionInvalid()
      }

      const userRoles = await this.findUserRoles(user.id)
      const availableRoles = userRoles.map((ur) => ur.role.name)
      let activeRole: string
      try {
        activeRole = this.resolveActiveRole(requestedRole, availableRoles)
      } catch {
        throw authSessionInvalid()
      }

      return {
        accessToken: await this.generateToken(user, activeRole, false),
        refreshToken: await this.generateRefreshToken(user, activeRole),
        activeRole,
        availableRoles,
        roles: [activeRole],
        permissions: this.permissionsForRole(userRoles, activeRole),
      }
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error
      throw authUnavailable()
    }
  }

  // ═══════════════════════════════════════
  // 辅助方法
  // ═══════════════════════════════════════
  private async generateToken(
    user: { id: number; username: string },
    activeRole: string,
    rememberMe: boolean,
  ): Promise<string> {
    const tokenVersion = await this.readTokenVersion(user.id)
    const payload = {
      sub: user.id,
      username: user.username,
      tver: tokenVersion,
      type: 'access' as const,
      activeRole,
    }
    return this.jwtService.sign(payload, {
      expiresIn: rememberMe ? '30d' : '7d',
    })
  }

  private async generateRefreshToken(user: { id: number; username: string }, activeRole: string): Promise<string> {
    const tokenVersion = await this.readTokenVersion(user.id)
    const payload = { sub: user.id, username: user.username, tver: tokenVersion, type: 'refresh', activeRole }
    return this.jwtService.sign(payload, {
      secret: JWT_SECRET,
      expiresIn: '30d',
    })
  }

  private async readTokenVersion(userId: number): Promise<number> {
    let user: { tokenVersion: number } | null
    try {
      user = await this.prisma.user.findUnique({ where: { id: userId }, select: { tokenVersion: true } })
    } catch {
      throw authUnavailable()
    }
    if (!user || !Number.isSafeInteger(user.tokenVersion) || user.tokenVersion < 1) {
      throw authUnavailable()
    }
    return user.tokenVersion
  }

  private async findUserRoles(userId: number) {
    return this.prisma.userRole.findMany({
      where: { userId },
      include: {
        role: {
          include: {
            permissions: {
              include: { permission: true },
            },
          },
        },
      },
    })
  }

  private resolveActiveRole(requestedRole: string | undefined, availableRoles: string[]) {
    if (!requestedRole && availableRoles.length === 1) {
      return availableRoles[0]
    }

    const resolvedRole = requestedRole === 'admin'
      ? availableRoles.find((role) => role.startsWith('admin_'))
      : requestedRole

    if (!resolvedRole || !availableRoles.includes(resolvedRole)) {
      throw new UnauthorizedException('所选角色不可用，请重新选择')
    }

    return resolvedRole
  }

  private permissionsForRole(
    userRoles: Array<{ role: { name: string; permissions: Array<{ permission: { code: string } }> } }>,
    activeRole: string,
  ) {
    const role = userRoles.find((item) => item.role.name === activeRole)
    return role?.role.permissions.map((item) => item.permission.code) || []
  }

  private async recordLoginLog(
    userId: number | null,
    loginType: string,
    ipAddress?: string,
    userAgent?: string,
    status: number = LoginStatus.LOGIN_SUCCESS,
    failReason?: string | null,
  ) {
    try {
      await this.prisma.loginLog.create({
        data: {
          userId,
          loginType,
          ipAddress: ipAddress || '127.0.0.1',
          userAgent: userAgent || '',
          status,
          failReason: failReason || null,
        },
      })
    } catch (error) {
      this.logger.warn('记录登录日志失败:', error)
    }
  }
}
