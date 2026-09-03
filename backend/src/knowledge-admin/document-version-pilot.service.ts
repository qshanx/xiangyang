import { ConflictException, Inject, Injectable } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { KnowledgeDocumentProcessingService } from './knowledge-document-processing.service'

/**
 * The pilot has no caller-selected document IDs. Production configuration
 * names the two audited roots, keeping this command incapable of becoming a
 * surprise whole-library backfill.
 */
@Injectable()
export class DocumentVersionPilotService {
  constructor(
    @Inject('PRISMA') private readonly prisma: PrismaClient,
    private readonly processing: KnowledgeDocumentProcessingService,
  ) {}

  async dryRun() {
    const ids = this.allowedDocumentIds()
    const rows = await this.prisma.knowledgeDocument.findMany({
      where: { id: { in: ids } },
      select: { id: true, knowledgeBaseId: true, fileName: true, fileHash: true, fileSizeBytes: true, filePath: true, currentReadyVersionId: true },
    })
    if (rows.length !== ids.length) throw new ConflictException('versioned pilot 文档未完整登记')
    return {
      documents: ids.map(id => {
        const row = rows.find(item => item.id === id)!
        return { documentId: row.id, knowledgeBaseId: row.knowledgeBaseId, fileName: row.fileName, sourceHash: row.fileHash, sizeBytes: row.fileSizeBytes, hasReadyVersion: Boolean(row.currentReadyVersionId) }
      }),
      checks: ['configured_allowlist', 'source_hash_recorded', 'no_write_performed'],
    }
  }

  async enqueue(actorId: number) {
    const { documents } = await this.dryRun()
    const receipts: any[] = []
    for (const document of documents) {
      receipts.push(await this.processing.enqueue({ documentId: document.documentId, requestedById: actorId, strategy: 'versioned' }))
    }
    return { receipts }
  }

  private allowedDocumentIds(): number[] {
    const values = String(process.env.DOCUMENT_VERSION_PILOT_DOCUMENT_IDS || '').split(',')
      .map(value => Number(value.trim())).filter(value => Number.isInteger(value) && value > 0)
    const unique = [...new Set(values)]
    if (unique.length !== 2) throw new ConflictException('DOCUMENT_VERSION_PILOT_DOCUMENT_IDS 必须精确配置两份教材文档 ID')
    return unique
  }
}
