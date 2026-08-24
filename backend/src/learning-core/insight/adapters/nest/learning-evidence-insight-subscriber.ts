import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import type { LearningEvents } from '../../../events/public/v1'
import type { LearnerInsightHandler } from '../../implementation/learner-insight-handler'

export class LearningEvidenceInsightSubscriber implements OnModuleInit, OnModuleDestroy {
  private unsubscribe?: () => void

  constructor(
    private readonly events: LearningEvents,
    private readonly insight: Pick<LearnerInsightHandler, 'consume'>,
  ) {}

  onModuleInit() {
    this.unsubscribe = this.events.subscribe('learning-evidence.recorded.v1', async event => {
      await this.insight.consume(event)
    })
  }

  onModuleDestroy() {
    this.unsubscribe?.()
    this.unsubscribe = undefined
  }
}
