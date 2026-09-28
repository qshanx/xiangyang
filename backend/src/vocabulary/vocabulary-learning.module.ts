import { VocabularyProgressService } from './vocabulary-progress.service'
import { StudentVocabularyProgressController, AdminVocabularyDemoController } from './vocabulary-progress.controller'
import { Module } from '@nestjs/common'
import { LearningAccessNestModule } from '../learning-core/access/learning-access.nest-module'
import { RagModule } from '../rag/rag.module'
import { CHAT_COMPLETION_PORT } from '../learning-core/ports/chat-completion.port'
import { ParentVocabularyController, StudentVocabularyController, VocabularyAdminController } from './vocabulary-learning.controller'
import { VocabularyLearningService } from './vocabulary-learning.service'

@Module({ imports: [LearningAccessNestModule, RagModule], controllers: [StudentVocabularyProgressController, AdminVocabularyDemoController, StudentVocabularyController, ParentVocabularyController, VocabularyAdminController], providers: [{ provide: VocabularyProgressService, useFactory: (prisma: any) => new VocabularyProgressService(prisma), inject: ['PRISMA'] }, { provide: VocabularyLearningService, useFactory: (prisma: any, chat: any) => new VocabularyLearningService(prisma, chat), inject: ['PRISMA', CHAT_COMPLETION_PORT] }] })
export class VocabularyLearningModule {}
