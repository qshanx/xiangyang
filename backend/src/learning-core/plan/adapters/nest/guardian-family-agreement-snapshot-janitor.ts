import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import type { PrismaClient } from '@prisma/client'
import { createPrismaLearningPlanStore } from '../prisma/prisma-learning-plan-store'

/** 私有快照的幂等 TTL 清理；读取路径仍以缺失/过期失败关闭，不依赖本任务及时执行。 */
@Injectable()
export class GuardianFamilyAgreementSnapshotJanitor implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout

  constructor(private readonly prisma: PrismaClient) {}

  onModuleInit(): void {
    void this.sweep()
    this.timer = setInterval(() => { void this.sweep() }, 5 * 60 * 1000)
    this.timer.unref()
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer)
  }

  private async sweep(): Promise<void> {
    try {
      await createPrismaLearningPlanStore(this.prisma)
        .deleteExpiredGuardianFamilyAgreementSnapshots()
    } catch {
      // 迁移未就绪或短暂数据库故障时不影响启动；读取会按依赖失败关闭。
    }
  }
}
