import { Injectable, Inject, BadRequestException, UnauthorizedException, Logger } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { PrismaClient } from '@prisma/client'
import * as bcrypt from 'bcryptjs'
import { RegisterDto } from './dto/register.dto'
import { LoginDto } from './dto/login.dto'
import { RefreshDto } from './dto/refresh.dto'
import { LoginStatus } from './enums/log-status.enum'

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

    const role = await this.prisma.role.findUnique({ where: { name: dto.role } })
    if (!role) {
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
      } else if (dto.role === 'parent') {
        await tx.parentProfile.create({
          data: { userId: newUser.id, relation: dto.relation || '其他' },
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

      await tx.userRole.create({
        data: { userId: newUser.id, roleId: role.id },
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

    // 学生/家长注册返回 Token
    const user = await this.prisma.user.findUnique({ where: { username: dto.username } })
    const token = await this.generateToken(user!, false)

    return {
      success: true,
      message: '注册成功',
      accessToken: token,
      user: {
        id: user!.id,
        username: user!.username,
        name: user!.name,
        phone: user!.phone,
        role: dto.role,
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

    const roles: string[] = []
    const permissions: string[] = []
    for (const ur of userRoles) {
      roles.push(ur.role.name)
      for (const rp of ur.role.permissions) {
        permissions.push(rp.permission.code)
      }
    }

    // rememberMe=true → 30天，否则7天
    const rememberMe = dto.rememberMe === true
    const token = await this.generateToken(user, rememberMe)

    await this.recordLoginLog(user.id, 'password', ipAddress, userAgent, LoginStatus.LOGIN_SUCCESS, null)

    this.logger.log(`✅ 登录成功: ${dto.username}`)

    return {
      accessToken: token,
      refreshToken: await this.generateRefreshToken(user),
      userInfo: {
        id: user.id,
        username: user.username,
        name: user.name,
        phone: user.phone,
        avatar: user.avatar,
        status: user.status,
      },
      roles,
      permissions,
    }
  }

  // ═══════════════════════════════════════
  // 获取当前用户
  // ═══════════════════════════════════════
  async getMe(userId: number) {
    const user = await this.prisma.user.findUnique({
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

    if (!user) {
      throw new UnauthorizedException('用户不存在')
    }

    const roles: string[] = []
    const permissions: string[] = []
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
      phone: user.phone,
      avatar: user.avatar,
      status: user.status,
      studentProfile: user.studentProfile,
      parentProfile: user.parentProfile,
      teacherProfile: user.teacherProfile,
      roles,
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
    try {
      const payload = this.jwtService.verify(dto.refreshToken, {
        secret: JWT_SECRET,
      })

      const user = await this.prisma.user.findUnique({ where: { id: payload.sub } })
      if (!user || user.status !== 1) {
        throw new UnauthorizedException('refreshToken 无效')
      }

      const newToken = await this.generateToken(user, false)
      return { accessToken: newToken }
    } catch {
      throw new UnauthorizedException('refreshToken 已过期或无效')
    }
  }

  // ═══════════════════════════════════════
  // 辅助方法
  // ═══════════════════════════════════════
  private async generateToken(user: { id: number; username: string }, rememberMe: boolean): Promise<string> {
    const dbUser = await this.prisma.user.findUnique({ where: { id: user.id }, select: { tokenVersion: true } })
    const payload = { sub: user.id, username: user.username, tver: dbUser?.tokenVersion || 1 }
    return this.jwtService.sign(payload, {
      expiresIn: rememberMe ? '30d' : '7d',
    })
  }

  private async generateRefreshToken(user: { id: number; username: string }): Promise<string> {
    const dbUser = await this.prisma.user.findUnique({ where: { id: user.id }, select: { tokenVersion: true } })
    const payload = { sub: user.id, username: user.username, tver: dbUser?.tokenVersion || 1, type: 'refresh' }
    return this.jwtService.sign(payload, {
      secret: JWT_SECRET,
      expiresIn: '30d',
    })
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
