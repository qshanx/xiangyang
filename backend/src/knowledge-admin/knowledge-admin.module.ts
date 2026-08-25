import { Module } from '@nestjs/common'
import { MulterModule } from '@nestjs/platform-express'
import { KnowledgeAdminController } from './knowledge-admin.controller'
import { KnowledgeAdminService } from './knowledge-admin.service'
import { DocumentImportService } from './document-import.service'
import { DocumentParserModule } from '../document-parser/document-parser.module'
import { RagModule } from '../rag/rag.module'
import { OcrModule } from '../ocr/ocr.module'

@Module({
  imports: [MulterModule.register({ dest: './uploads' }), DocumentParserModule, RagModule, OcrModule],
  controllers: [KnowledgeAdminController],
  providers: [KnowledgeAdminService, DocumentImportService],
  exports: [KnowledgeAdminService],
})
export class KnowledgeAdminModule {}
