import { Global, Module } from '@nestjs/common'
import { OutlineService } from './outline.service'

@Global()
@Module({
  providers: [OutlineService],
  exports: [OutlineService],
})
export class OutlineModule {}
