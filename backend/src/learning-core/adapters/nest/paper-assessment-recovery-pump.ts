import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { PaperAssessmentRecoveryPump } from '../../implementation/paper-assessment-recovery-pump'

/** Runtime-only scheduler for the private PaperAssessment recovery capability. */
@Injectable()
export class PaperAssessmentRecoveryNestPump implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout
  private running?: Promise<void>

  constructor(private readonly recovery: PaperAssessmentRecoveryPump) {}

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
