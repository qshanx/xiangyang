import { Module } from '@nestjs/common'
import { StudentV2Controller } from './student-v2.controller'
import { StudentV2Service } from './student-v2.service'
import { RagModule } from '../rag/rag.module'
import { ContentSupplyNestModule } from '../learning-core/content/content-supply.nest-module'

@Module({
  imports: [RagModule, ContentSupplyNestModule],
  controllers: [StudentV2Controller],
  providers: [StudentV2Service],
  exports: [StudentV2Service],
})
export class StudentV2Module {}
