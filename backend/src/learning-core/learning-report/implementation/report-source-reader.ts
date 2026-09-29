import type { PrismaClient } from '@prisma/client'
import type { LearningAssetOwner } from '../../learning-asset/learning-asset-owner'
import type { Scope } from '../public/v1/learning-report.interface'

type AssetReader = Pick<LearningAssetOwner, 'withOwnerTransaction' | 'readStaged'>
type SourceMessage = { id: number; sequence: number; role: string; content: string }
export type ReportSource = { messages: SourceMessage[]; assetIds: string[]; limitations: string[] }

/** Reads the full fixed conversation slice; private attachments are checked by their existing owner. */
export class ReportSourceReader {
  constructor(
    private readonly prisma: Pick<PrismaClient, 'chatSession' | 'chatMessage'>,
    private readonly assets?: AssetReader,
    private readonly pageSize = 100,
  ) {}

  async readSource(scope: Scope, learnerId: number): Promise<ReportSource> {
    if (!Number.isSafeInteger(learnerId) || learnerId <= 0 ||
      !Number.isSafeInteger(scope.sessionId) || scope.sessionId <= 0 ||
      !Number.isSafeInteger(scope.cutoffSequence) || scope.cutoffSequence <= 0 ||
      !Number.isSafeInteger(this.pageSize) || this.pageSize <= 0) throw new Error('report_source_invalid')
    const session = await this.prisma.chatSession.findFirst({
      where: { id: scope.sessionId, userId: learnerId, status: 1 }, select: { id: true },
    })
    if (!session) throw new Error('report_source_forbidden')

    const messages: SourceMessage[] = []
    const assetIds = new Set<string>()
    const limitations: string[] = []
    let after = 0
    let cutoffUsable = false
    for (;;) {
      const page = await this.prisma.chatMessage.findMany({
        where: {
          sessionId: scope.sessionId,
          sequence: { gt: after, lte: scope.cutoffSequence },
        },
        orderBy: { sequence: 'asc' }, take: this.pageSize,
        select: { id: true, sequence: true, role: true, content: true, contentType: true, createdAt: true, attachments: true },
      })
      if (!page.length) break
      for (const row of page) {
        if (row.sequence <= after) throw new Error('report_source_order_invalid')
        if (after + 1 < row.sequence) limitations.push(`message_sequence_gap:${after + 1}-${row.sequence - 1}`)
        after = row.sequence
        const usable = (row.role === 'user' || row.role === 'assistant') && !row.contentType?.startsWith('process_')
        if (row.sequence === scope.cutoffSequence) cutoffUsable = usable
        if (!usable || (scope.from && row.createdAt < new Date(scope.from)) || (scope.to && row.createdAt > new Date(scope.to))) continue
        messages.push({ id: row.id, sequence: row.sequence, role: row.role, content: row.content })
        if (row.attachments === null) continue
        if (!Array.isArray(row.attachments)) {
          limitations.push(`attachment_unavailable:message:${row.id}`)
          continue
        }
        for (const attachment of row.attachments) {
          const ref = attachment && typeof attachment === 'object' && !Array.isArray(attachment) && 'assetRef' in attachment ? attachment.assetRef : null
          if (typeof ref !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ref) || !this.assets) {
            limitations.push(`attachment_unavailable:message:${row.id}`)
            continue
          }
          try {
            const descriptor = await this.assets.withOwnerTransaction(transaction => this.assets!.readStaged(transaction, {
              actor: { role: 'student', actorId: `student:${learnerId}` }, assetRef: ref,
            }))
            assetIds.add(descriptor.assetRef)
          } catch {
            limitations.push(`attachment_unavailable:message:${row.id}`)
          }
        }
      }
      if (page.length < this.pageSize) break
    }
    if (after < scope.cutoffSequence) limitations.push(`source_cutoff_missing:${after + 1}-${scope.cutoffSequence}`)
    else if (!cutoffUsable) limitations.push(`source_cutoff_excluded:${scope.cutoffSequence}`)
    return { messages, assetIds: [...assetIds], limitations }
  }
}
