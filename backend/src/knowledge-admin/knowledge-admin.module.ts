import { Module } from '@nestjs/common'
import { MulterModule } from '@nestjs/platform-express'
import { KnowledgeAdminController } from './knowledge-admin.controller'
import { KnowledgeAdminService } from './knowledge-admin.service'
import { DocumentParserModule } from '../document-parser/document-parser.module'
import { RagModule } from '../rag/rag.module'

@Module({
  imports: [MulterModule.register({ dest: './uploads' }), DocumentParserModule, RagModule],
  controllers: [KnowledgeAdminController],
  providers: [KnowledgeAdminService],
  exports: [KnowledgeAdminService],
})
export class KnowledgeAdminModule {}
