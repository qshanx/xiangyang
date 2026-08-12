import { Global, Module } from '@nestjs/common'
import { OcrService } from './ocr.service'
import { OutlineModule } from '../outline/outline.module'
import { RagModule } from '../rag/rag.module'

@Global()
@Module({
  imports: [OutlineModule, RagModule],
  providers: [OcrService],
  exports: [OcrService],
})
export class OcrModule {}
