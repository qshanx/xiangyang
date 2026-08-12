import { Module } from '@nestjs/common'
import { KbInstructionsController } from './kb-instructions.controller'
import { KbInstructionsService } from './kb-instructions.service'

@Module({
  controllers: [KbInstructionsController],
  providers: [KbInstructionsService],
  exports: [KbInstructionsService],
})
export class KbInstructionsModule {}
