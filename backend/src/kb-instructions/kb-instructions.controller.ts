import { Controller, Get, Post, Delete, Put, Param, Body, ParseIntPipe } from '@nestjs/common'
import { KbInstructionsService } from './kb-instructions.service'
import { Permission } from '../auth/decorators/permission.decorator'
import { BindInstructionsDto, UpdateSortDto } from './dto/kb-instruction.dto'

@Controller('knowledge-admin')
export class KbInstructionsController {
  constructor(private readonly service: KbInstructionsService) {}

  @Get(':id/instructions') @Permission('knowledge_base:view')
  getInstructions(@Param('id', ParseIntPipe) id: number) {
    return this.service.getInstructions(id)
  }

  @Post(':id/instructions') @Permission('knowledge_base:edit')
  bindInstructions(@Param('id', ParseIntPipe) id: number, @Body() dto: BindInstructionsDto) {
    return this.service.bindInstructions(id, dto)
  }

  @Delete(':id/instructions/:instructionId') @Permission('knowledge_base:edit')
  unbindInstruction(
    @Param('id', ParseIntPipe) id: number,
    @Param('instructionId', ParseIntPipe) instructionId: number,
  ) {
    return this.service.unbindInstruction(id, instructionId)
  }

  @Put(':id/instructions/:instructionId/default') @Permission('knowledge_base:edit')
  setDefault(
    @Param('id', ParseIntPipe) id: number,
    @Param('instructionId', ParseIntPipe) instructionId: number,
  ) {
    return this.service.setDefault(id, instructionId)
  }

  @Put(':id/instructions/sort') @Permission('knowledge_base:edit')
  updateSort(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSortDto) {
    return this.service.updateSort(id, dto)
  }
}
