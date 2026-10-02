import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'

/** Retain raw AI coach journey timings for 30 days. */
@Injectable()
export class CoachLatencyRetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CoachLatencyRetentionService.name)
  private timer?: ReturnType<typeof setInterval>
  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient) {}

  onModuleInit() {
    void this.sweep()
    this.timer = setInterval(() => void this.sweep(), 60 * 60_000)
    this.timer.unref()
  }

  onModuleDestroy() { if (this.timer) clearInterval(this.timer) }

  async sweep(now = new Date()) {
    try {
      await this.prisma.aiCallMetric.deleteMany({ where: {
        operation: { in: ['coach_client_chat', 'coach_server_chat'] },
        createdAt: { lt: new Date(now.getTime() - 30 * 86400_000) },
      } })
    } catch { this.logger.warn('COACH_LATENCY_RETENTION_FAILED') }
  }
}
