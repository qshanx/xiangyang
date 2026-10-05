import { AiCallStatisticsService } from './ai-call-statistics.service'
import { CoachLatencyRetentionService } from './coach-latency-retention.service'
import { Module } from '@nestjs/common'
import { AiModelsController } from './ai-models.controller'
import { AiModelsService } from './ai-models.service'

@Module({ controllers: [AiModelsController], providers: [AiModelsService, AiCallStatisticsService, CoachLatencyRetentionService], exports: [AiModelsService] })
export class AiModelsModule {}
