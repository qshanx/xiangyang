import { AiCallStatisticsService } from './ai-call-statistics.service'
import { Module } from '@nestjs/common'
import { AiModelsController } from './ai-models.controller'
import { AiModelsService } from './ai-models.service'

@Module({ controllers: [AiModelsController], providers: [AiModelsService, AiCallStatisticsService], exports: [AiModelsService] })
export class AiModelsModule {}
