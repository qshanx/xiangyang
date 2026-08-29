import { Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { LearningEventOutboxDispatcher } from '../../implementation/learning-event-outbox-dispatcher'

export class LearningEventOutboxPump implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LearningEventOutboxPump.name)
  private timer?: NodeJS.Timeout
  private running = false

  constructor(
    private readonly dispatcher: LearningEventOutboxDispatcher,
    private readonly intervalMs = 5_000,
    private readonly batchSize = 100,
    private readonly restoreParked?: () => Promise<void>,
  ) {}

  onModuleInit() {
    void this.tick()
    this.timer = setInterval(() => void this.tick(), this.intervalMs)
    this.timer.unref()
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer)
  }

  private async tick() {
    if (this.running) return
    this.running = true
    try {
      await this.restoreParked?.()
      const result = await this.dispatcher.dispatchPending({
        now: new Date(),
        limit: this.batchSize,
      })
      if (result.failed > 0) {
        this.logger.warn(`学习事件分发失败 ${result.failed} 项，已保留等待重试`)
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      this.logger.error(`学习事件 Outbox 扫描失败：${message}`)
    } finally {
      this.running = false
    }
  }
}
