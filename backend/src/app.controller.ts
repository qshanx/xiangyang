import { Controller, Get, Inject, Logger } from '@nestjs/common'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { Public } from './auth/decorators/public.decorator'

@Controller()
export class AppController {
  private readonly releaseSha = this.loadReleaseSha()
  private readonly logger = new Logger(AppController.name)

  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  private loadReleaseSha(): string | null {
    try {
      const { sha } = JSON.parse(readFileSync(join(__dirname, 'release-version.json'), 'utf8'))
      return typeof sha === 'string' && /^[0-9a-f]{40}$/.test(sha) ? sha : null
    } catch {
      return null
    }
  }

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
      releaseSha: this.releaseSha,
      timestamp: new Date().toISOString(),
      checks: {
        database: dbStatus,
        redis: 'not_configured',
      },
    }
  }
}
