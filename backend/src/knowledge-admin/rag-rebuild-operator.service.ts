import { ConflictException, ForbiddenException, Inject, Injectable } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { KnowledgeAdminService } from './knowledge-admin.service'

export type RagRebuildOperation = 'ocr' | 'reembed'

@Injectable()
export class RagRebuildOperatorService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly knowledgeAdmin: KnowledgeAdminService,
  ) {}

  async execute(input: { userId: number; documentId: number; operation: RagRebuildOperation }) {
    if (!Number.isSafeInteger(input.userId) || input.userId < 1 || !Number.isSafeInteger(input.documentId) || input.documentId < 1) {
      throw new ForbiddenException('重建操作身份或文档不合法')
    }

    const grant = await this.claim(input)
    let result: any
    try {
      result = input.operation === 'ocr'
        ? await this.knowledgeAdmin.ocrDocument(input.documentId)
        : await this.knowledgeAdmin.reembedDocument(input.documentId)
    } catch {
      await (this.prisma as any).ragRebuildGrant.updateMany({
        where: { id: grant.id, status: 'running' },
        data: { status: 'failed', failedAt: new Date(), failureCode: 'operation_failed' },
      })
      throw new ConflictException('教材重建失败；该一次性授权已锁定，请由管理员重新授权后再试')
    }
    // Do not turn a completed OCR/embedding call into a retryable failure if
    // persisting its terminal audit state is unavailable. A stuck `running`
    // grant is fail-closed and requires an operator to inspect it first.
    await (this.prisma as any).ragRebuildGrant.update({
      where: { id: grant.id },
      data: { status: 'completed', completedAt: new Date() },
    })
    return this.result(input.operation, input.documentId, result)
  }

  private async claim(input: { userId: number; documentId: number; operation: RagRebuildOperation }) {
    const now = new Date()
    const claimed = await (this.prisma as any).ragRebuildGrant.updateMany({
      where: {
        userId: input.userId,
        documentId: input.documentId,
        operation: input.operation,
        status: 'pending',
        expiresAt: { gt: now },
      },
      data: { status: 'running', startedAt: now },
    })
    if (claimed.count !== 1) {
      throw new ForbiddenException('当前账号没有这份教材的有效一次性重建授权')
    }
    const grant = await (this.prisma as any).ragRebuildGrant.findFirst({
      where: { userId: input.userId, documentId: input.documentId, operation: input.operation, status: 'running' },
      select: { id: true },
    })
    if (!grant) throw new ConflictException('重建授权状态不一致')
    return grant
  }

  private result(operation: RagRebuildOperation, documentId: number, result: any) {
    if (operation === 'ocr') {
      return {
        operation,
        documentId,
        status: 'completed',
        chunksCreated: Number.isSafeInteger(result?.chunksCreated) ? result.chunksCreated : 0,
      }
    }
    return {
      operation,
      documentId,
      status: 'completed',
      totalEmbeddings: Number.isSafeInteger(result?.totalEmbeddings) ? result.totalEmbeddings : 0,
    }
  }
}
