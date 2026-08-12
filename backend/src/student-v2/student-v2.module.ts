import { Module } from '@nestjs/common'
import { StudentV2Controller } from './student-v2.controller'
import { StudentV2Service } from './student-v2.service'
import { RagModule } from '../rag/rag.module'

@Module({
  imports: [RagModule],
  controllers: [StudentV2Controller],
  providers: [StudentV2Service],
  exports: [StudentV2Service],
})
export class StudentV2Module {}
