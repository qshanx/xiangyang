import { Module } from '@nestjs/common'
import { StudentController } from './student.controller'
import { StudentService } from './student.service'
import { RagModule } from '../rag/rag.module'
import { AiModule } from '../ai/ai.module'
import { AuthModule } from '../auth/auth.module'
import { SourceFileTicketService } from './source-file-ticket.service'
import { LearningCoreNestModule } from '../learning-core/learning-core.nest-module'
import { StudentLearningProjectionController } from './student-learning-projection.controller'

@Module({
  controllers: [StudentController, StudentLearningProjectionController],
  providers: [StudentService, SourceFileTicketService],
  exports: [StudentService],
  imports: [RagModule, AiModule, AuthModule, LearningCoreNestModule],
})
export class StudentModule {}
