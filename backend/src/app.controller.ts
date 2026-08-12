import { Controller, Get, Inject, Logger } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { Public } from './auth/decorators/public.decorator'

@Controller()
export class AppController {
  private readonly logger = new Logger(AppController.name)

  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  @Public()
  @Get('health')
  async health() {
    let dbStatus = 'disconnected'

    try {
      await this.prisma.$queryRaw`SELECT 1`
      dbStatus = 'connected'
    } catch {
      dbStatus = 'disconnected'
    }

    return {
      status: 'operational',
      app: '向阳学力系统',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      checks: {
        database: dbStatus,
        redis: 'not_configured',
      },
    }
  }
}
