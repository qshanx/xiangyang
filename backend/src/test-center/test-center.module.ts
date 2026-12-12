import { TestCenterGradingWorker } from './test-center.grading-worker'
import { Module } from '@nestjs/common'
import { RagModule } from '../rag/rag.module'
import { ProductAnalyticsModule } from '../product-analytics/product-analytics.module'
import { TestCenterAi } from './test-center.ai'
import { TestCenterService } from './test-center.service'
import { StudentTestCenterCoachController, StudentTestCenterController, TeacherTestCenterController } from './test-center.controller'
import { StudentModule } from '../student/student.module'
@Module({ imports: [RagModule, ProductAnalyticsModule, StudentModule], providers: [TestCenterAi, TestCenterService, TestCenterGradingWorker], controllers: [StudentTestCenterController, StudentTestCenterCoachController, TeacherTestCenterController] })
export class TestCenterModule {}
