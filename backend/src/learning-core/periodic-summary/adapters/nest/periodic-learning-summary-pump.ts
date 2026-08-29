import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { PeriodicLearningSummaryHandler } from '../../implementation/periodic-learning-summary-handler'

@Injectable()
export class PeriodicLearningSummaryPump implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout
  private running?: Promise<void>
  constructor(private readonly summary: PeriodicLearningSummaryHandler) {}
  onModuleInit() { void this.drain().catch(() => undefined); this.timer = setInterval(() => void this.drain().catch(() => undefined), 5_000); this.timer.unref() }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer) }
  private async drain() { if (!this.running) this.running = this.summary.recover(new Date().toISOString()).finally(() => { this.running = undefined }); return this.running }
}
