import { Body, Controller, Delete, Get, Inject, Param, Query, Req } from '@nestjs/common'
import { ActiveRole } from '../auth/decorators/active-role.decorator'
import { learningCoreHttpContext, requiredLearningCoreCommandHttpContext, throwLearningCoreHttpException, learningCoreHttpResponse } from '../common/learning-core-http'
import { LEARNING_ACCESS, LearningCoreError, type LearningAccess } from '../learning-core/public/v1'

@ActiveRole('parent')
@Controller('parent')
export class ParentGuardianRelationManagementController {
  constructor(@Inject(LEARNING_ACCESS) private readonly access: LearningAccess) {}

  @Get('guardian-relations')
  async list(@Query() query: Record<string, unknown>, @Req() req: any) {
    try {
      if (!query || Object.keys(query).length !== 0 || this.hasBody(req)) throw new LearningCoreError('invalid_command', 'Guardian relation management request is invalid')
      const result = await this.access.listGuardianRelationManagement({ actor: this.actor(req), context: learningCoreHttpContext(req) })
      return result.mode === 'shared_self'
        ? { mode: 'shared_self', auditRef: result.auditRef }
        : { mode: 'guardian_binding', relations: result.relations.map(item => ({ relationRef: item.relationRef, displayName: item.displayName, ...(item.relationshipLabel ? { relationshipLabel: item.relationshipLabel } : {}) })), auditRef: result.auditRef }
    } catch (error) { throwLearningCoreHttpException(error) }
  }

  @Delete('guardian-relations/:relationRef')
  async unbind(@Param('relationRef') relationRef: string, @Query() query: Record<string, unknown>, @Body() body: unknown, @Req() req: any) {
    return learningCoreHttpResponse(async () => {
      if (!query || Object.keys(query).length !== 0 || body !== undefined || !/^guardian-relation:[1-9]\d*$/.test(relationRef) || !Number.isSafeInteger(Number(relationRef.slice(18)))) throw new LearningCoreError('invalid_command', 'Guardian relation management request is invalid')
      const result = await this.access.unbindGuardianRelation({ actor: this.actor(req), relationRef, context: requiredLearningCoreCommandHttpContext(req) })
      if (result.outcome === 'access_revoked') throw new LearningCoreError('access_revoked', 'Guardian relation access has been revoked')
      return { relationRef: result.relationRef, status: 'unbound' as const, auditRef: result.auditRef, replayed: result.replayed }
    })
  }

  private actor(req: any): { actorId: string; role: 'parent' } {
    if (req?.user?.activeRole !== 'parent' || !Number.isSafeInteger(req.user.id) || req.user.id <= 0) throw new LearningCoreError('invalid_command', 'Guardian relation management identity is invalid')
    return { actorId: `parent:${req.user.id}`, role: 'parent' }
  }
  private hasBody(req: any): boolean { return this.hasBodyValue(req?.body) }
  private hasBodyValue(value: unknown): boolean { return value !== undefined && value !== null && (typeof value !== 'object' || Object.keys(value as object).length > 0) }
}
