import { Module } from '@nestjs/common'
import { StudentController } from './student.controller'
import { StudentService } from './student.service'
import { RagModule } from '../rag/rag.module'
import { AiModule } from '../ai/ai.module'
import { AuthModule } from '../auth/auth.module'
import { SourceFileTicketService } from './source-file-ticket.service'

@Module({
  controllers: [StudentController],
  providers: [StudentService, SourceFileTicketService],
  exports: [StudentService],
  imports: [RagModule, AiModule, AuthModule],
})
export class StudentModule {}
