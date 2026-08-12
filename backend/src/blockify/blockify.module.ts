import { Module, Global } from '@nestjs/common'
import { BlockifyService } from './blockify.service'

@Global()
@Module({
  providers: [BlockifyService],
  exports: [BlockifyService],
})
export class BlockifyModule {}
