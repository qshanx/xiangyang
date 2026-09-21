import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { TestCenterService } from './test-center.service'
/** Submitted rows are durable queue entries. Failed AI remains explicitly retryable by the teacher. */
@Injectable()
export class TestCenterGradingWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout
  private running = false
  constructor(private readonly service: TestCenterService) {}
  onModuleInit() {
    this.timer = setInterval(() => { void this.tick() }, 5000)
    this.timer.unref()
  }
  private async tick() {
    if (this.running) return
    this.running = true
    try { await this.service.recoverGrade() } catch { /* persisted failure is visible in the review page; do not log answer data */ }
    finally { this.running = false }
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer) }
}
