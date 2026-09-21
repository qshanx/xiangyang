import { Body, Controller, Get, Post, Req, Res } from '@nestjs/common'
import { Request, Response } from 'express'
import { isIP } from 'net'
import { Public } from '../auth/decorators/public.decorator'
import { HomeCoachService } from './home-coach.service'
import { HomeCoachDto } from './home-coach.dto'

@Controller('home-coach')
export class HomeCoachController {
  constructor(private readonly coach: HomeCoachService) {}
  private visitor(req: Request, res: Response) {
    const identity = this.coach.identity(req.headers.cookie)
    res.cookie('xy_trial', identity.cookie, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', maxAge: 7 * 86400000, path: '/api/home-coach' })
    res.setHeader('Cache-Control', 'no-store')
    return identity.id
  }
  private clientIp(req: Request) {
    const remote = req.socket.remoteAddress || ''
    const real = req.headers['x-real-ip']
    // Only the local reverse proxy may supply the canonical client address.
    if (['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote) && typeof real === 'string' && isIP(real)) return real
    return remote || 'unknown'
  }
  @Public() @Get('trial')
  status(@Req() req: Request, @Res({ passthrough: true }) res: Response) { return this.coach.status(this.visitor(req, res)) }
  @Public() @Post('trial')
  trial(@Body() dto: HomeCoachDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.coach.reply(this.visitor(req, res), this.clientIp(req), dto)
  }
  @Get('continue')
  async memberStatus(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const id = await this.coach.memberId(this.visitor(req, res), (req.user as { id: number }).id)
    return this.coach.status(id)
  }
  @Post('continue')
  async continue(@Body() dto: HomeCoachDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const id = await this.coach.memberId(this.visitor(req, res), (req.user as { id: number }).id)
    return this.coach.reply(id, this.clientIp(req), dto, true)
  }
}
