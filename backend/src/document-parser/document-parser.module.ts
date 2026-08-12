import { Module } from '@nestjs/common'
import { DocumentParserService } from './document-parser.service'
import { RagModule } from '../rag/rag.module'

@Module({
  imports: [RagModule],
  providers: [DocumentParserService],
  exports: [DocumentParserService],
})
export class DocumentParserModule {}
