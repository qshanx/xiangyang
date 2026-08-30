import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { ReviewedWholePaperPublicationRecoveryPump, type ReviewedWholePaperPublicationRecoveryReport } from '../../implementation/reviewed-whole-paper-publication-recovery-pump'

/** Runtime-only scheduler for the private reviewed whole-paper publication recovery. */
@Injectable()
export class ReviewedWholePaperPublicationRecoveryNestPump implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout
  private running?: Promise<ReviewedWholePaperPublicationRecoveryReport>

  constructor(private readonly recovery: ReviewedWholePaperPublicationRecoveryPump) {}

  onModuleInit() {
    void this.drain().catch(() => undefined)
    this.timer = setInterval(() => void this.drain().catch(() => undefined), 5_000)
    this.timer.unref()
  }

  onModuleDestroy() { if (this.timer) clearInterval(this.timer) }

  private async drain() {
    if (!this.running) this.running = this.recovery.recover().finally(() => { this.running = undefined })
    return this.running
  }
}
