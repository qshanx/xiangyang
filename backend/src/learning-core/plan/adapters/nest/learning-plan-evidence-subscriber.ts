import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import type { LearningEvents } from '../../../events/public/v1'
import type { LearningPlanHandler } from '../../implementation/learning-plan-handler'

/**
 * 学习事实事件订阅：主项完成或新教师任务到来时触发幂等重排；
 * 事件载荷不直接进入排序，重排始终从候选源重新收集。
 */
export class LearningPlanEvidenceSubscriber implements OnModuleInit, OnModuleDestroy {
  private unsubscribe?: () => void

  constructor(
    private readonly events: LearningEvents,
    private readonly plan: Pick<LearningPlanHandler, 'handleEvidenceRecorded'>,
  ) {}

  onModuleInit() {
    this.unsubscribe = this.events.subscribe('learning-evidence.recorded.v1', async event => {
      await this.plan.handleEvidenceRecorded(event)
    })
  }

  onModuleDestroy() {
    this.unsubscribe?.()
    this.unsubscribe = undefined
  }
}
