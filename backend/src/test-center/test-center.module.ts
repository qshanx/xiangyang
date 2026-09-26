import { TestCenterGradingWorker } from './test-center.grading-worker'
import { Module } from '@nestjs/common'
import { RagModule } from '../rag/rag.module'
import { ProductAnalyticsModule } from '../product-analytics/product-analytics.module'
import { TestCenterAi } from './test-center.ai'
import { TestCenterService } from './test-center.service'
import { StudentTestCenterController, TeacherTestCenterController } from './test-center.controller'
@Module({ imports: [RagModule, ProductAnalyticsModule], providers: [TestCenterAi, TestCenterService, TestCenterGradingWorker], controllers: [StudentTestCenterController, TeacherTestCenterController] })
export class TestCenterModule {}
