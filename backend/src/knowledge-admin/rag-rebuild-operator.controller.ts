import { Controller, Param, ParseIntPipe, Post, Req } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { Permission } from '../auth/decorators/permission.decorator'
import { RagRebuildOperatorService } from './rag-rebuild-operator.service'

/**
 * A deliberately narrow operational surface: the caller needs a dedicated
 * active role, an explicit permission, and a still-pending grant for this
 * exact document/action. It intentionally exposes no listing or CRUD API.
 */
@Controller('rag-rebuild-operator')
@ActiveRole('rag_rebuild_operator')
export class RagRebuildOperatorController {
  constructor(private readonly service: RagRebuildOperatorService) {}

  @Post('documents/:documentId/ocr')
  @Permission('rag_rebuild:execute')
  ocr(@Param('documentId', ParseIntPipe) documentId: number, @Req() req: any) {
    return this.service.execute({ userId: req.user.id, documentId, operation: 'ocr' })
  }

  @Post('documents/:documentId/reembed')
  @Permission('rag_rebuild:execute')
  reembed(@Param('documentId', ParseIntPipe) documentId: number, @Req() req: any) {
    return this.service.execute({ userId: req.user.id, documentId, operation: 'reembed' })
  }
}
