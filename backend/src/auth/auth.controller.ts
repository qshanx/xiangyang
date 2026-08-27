import { Controller, Post, Body, Get, Req, Headers } from '@nestjs/common'
import { AuthService } from './auth.service'
import { RegisterDto } from './dto/register.dto'
import { LoginDto } from './dto/login.dto'
import { RefreshDto } from './dto/refresh.dto'
import { ActiveRoleDto } from './dto/active-role.dto'
import { Public } from './decorators/public.decorator'
import { Request } from 'express'

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Headers('user-agent') userAgent?: string,
  ) {
    const ipAddress = req.ip || req.socket.remoteAddress || '127.0.0.1'
    return this.authService.register(dto, ipAddress, userAgent)
  }

  @Public()
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Headers('user-agent') userAgent?: string,
  ) {
    const ipAddress = req.ip || req.socket.remoteAddress || '127.0.0.1'
    return this.authService.login(dto, ipAddress, userAgent)
  }

  @Public()
  @Post('refresh')
  async refresh(@Body() dto: RefreshDto) {
    return this.authService.refresh(dto)
  }

  @Get('me')
  async getMe(@Req() req: any) {
    return this.authService.getMe(req.user.id, req.user.activeRole)
  }

  @Post('active-role')
  async switchActiveRole(@Req() req: any, @Body() dto: ActiveRoleDto) {
    return this.authService.switchActiveRole(req.user.id, dto.role)
  }

  @Post('logout')
  async logout() {
    return this.authService.logout()
  }

  @Public()
  @Get('health')
  checkHealth() {
    return { module: 'auth', status: 'operational' }
  }
}
