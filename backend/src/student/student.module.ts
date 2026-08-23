import { Module } from '@nestjs/common'
import { StudentController } from './student.controller'
import { StudentService } from './student.service'
import { RagModule } from '../rag/rag.module'
import { AiModule } from '../ai/ai.module'

@Module({ controllers: [StudentController], providers: [StudentService], exports: [StudentService], imports: [RagModule, AiModule] })
export class StudentModule {}
