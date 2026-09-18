type IsolatableDocument = {
  id: number
  filePath: string
  totalChunks: number
  fileSizeBytes: number
  qualityStatus: number
}

type KnowledgeBaseSnapshot = {
  id: number
  name: string
  description: string | null
  gradeId: number | null
  subjectId: number | null
  textbookId: number | null
  sortOrder: number
  isActive: number
  status: number
  version: string | null
  promptName: string | null
  parseStatus: number
  embeddingStatus: number
  createdById: number
  documents: IsolatableDocument[]
}

export type StagedTextbookIsolationResult = {
  knowledgeBaseId: number
  sourceDocumentId: number
  historyKnowledgeBaseId: number | null
  movedDocumentIds: number[]
}

/**
 * Keeps the newly staged textbook in the existing student-facing knowledge
 * base and moves only its older sibling files into a separately named history
 * base.  The current KB id therefore remains stable for already published
 * course cards and existing student sessions.
 */
export class StagedTextbookKnowledgeBaseIsolation {
  constructor(private readonly prisma: { $transaction(callback: (tx: any) => Promise<any>): Promise<any> }) {}

  async run(knowledgeBaseId: number, sourcePathPrefix: string) {
    if (!Number.isSafeInteger(knowledgeBaseId) || knowledgeBaseId < 1 || !sourcePathPrefix.startsWith('/')) {
      throw new Error('STAGED_TEXTBOOK_ISOLATION_INPUT_INVALID')
    }

    return this.prisma.$transaction(async tx => {
      await tx.$executeRawUnsafe?.('SELECT pg_advisory_xact_lock(hashtext($1))', `staged-textbook-isolation:${knowledgeBaseId}`)
      const knowledgeBase = await tx.knowledgeBase.findUnique({
        where: { id: knowledgeBaseId },
        select: {
          id: true, name: true, description: true, gradeId: true, subjectId: true, textbookId: true,
          sortOrder: true, isActive: true, status: true, version: true, promptName: true,
          parseStatus: true, embeddingStatus: true, createdById: true,
          documents: { select: { id: true, filePath: true, totalChunks: true, fileSizeBytes: true, qualityStatus: true } },
        },
      }) as KnowledgeBaseSnapshot | null
      if (!knowledgeBase) throw new Error('STAGED_TEXTBOOK_ISOLATION_KNOWLEDGE_BASE_NOT_FOUND')

      const prefix = sourcePathPrefix.endsWith('/') ? sourcePathPrefix : `${sourcePathPrefix}/`
      const sources = knowledgeBase.documents.filter(document => document.filePath.startsWith(prefix)
        && document.totalChunks > 0 && document.qualityStatus !== 3)
      if (sources.length !== 1) throw new Error('STAGED_TEXTBOOK_ISOLATION_SOURCE_SET_INVALID')

      const source = sources[0]
      const historicalDocuments = knowledgeBase.documents.filter(document => document.id !== source.id)
      if (!historicalDocuments.length) {
        await this.refreshStats(tx, knowledgeBase.id, [source])
        return {
          knowledgeBaseId: knowledgeBase.id,
          sourceDocumentId: source.id,
          historyKnowledgeBaseId: null,
          movedDocumentIds: [],
        } satisfies StagedTextbookIsolationResult
      }

      const historyName = historyKnowledgeBaseName(knowledgeBase.name)
      let history = await tx.knowledgeBase.findFirst({
        where: {
          name: historyName,
          gradeId: knowledgeBase.gradeId,
          subjectId: knowledgeBase.subjectId,
          description: { contains: `来源知识库#${knowledgeBase.id}` },
        },
        select: { id: true },
      }) as { id: number } | null
      if (!history) {
        history = await tx.knowledgeBase.create({
          data: {
            name: historyName,
            description: `${knowledgeBase.description || ''}\n历史资料隔离库；来源知识库#${knowledgeBase.id}。仅保留旧版文件，当前教材请使用同名教材知识库。`.trim(),
            gradeId: knowledgeBase.gradeId,
            subjectId: knowledgeBase.subjectId,
            textbookId: knowledgeBase.textbookId,
            sortOrder: knowledgeBase.sortOrder + 10_000,
            isActive: knowledgeBase.isActive,
            status: knowledgeBase.status,
            version: knowledgeBase.version,
            promptName: knowledgeBase.promptName,
            parseStatus: knowledgeBase.parseStatus,
            embeddingStatus: knowledgeBase.embeddingStatus,
            createdById: knowledgeBase.createdById,
          },
          select: { id: true },
        })
      }
      if (!history) throw new Error('STAGED_TEXTBOOK_ISOLATION_HISTORY_CREATE_FAILED')
      const historyKnowledgeBaseId = history.id

      await tx.knowledgeDocument.updateMany({
        where: { knowledgeBaseId: knowledgeBase.id, id: { in: historicalDocuments.map(document => document.id) } },
        data: { knowledgeBaseId: historyKnowledgeBaseId },
      })
      await this.refreshStats(tx, knowledgeBase.id, [source])
      const historyDocuments = await tx.knowledgeDocument.findMany({
        where: { knowledgeBaseId: historyKnowledgeBaseId },
        select: { id: true, filePath: true, totalChunks: true, fileSizeBytes: true, qualityStatus: true },
      }) as IsolatableDocument[]
      await this.refreshStats(tx, historyKnowledgeBaseId, historyDocuments)
      return {
        knowledgeBaseId: knowledgeBase.id,
        sourceDocumentId: source.id,
        historyKnowledgeBaseId,
        movedDocumentIds: historicalDocuments.map(document => document.id),
      } satisfies StagedTextbookIsolationResult
    })
  }

  private async refreshStats(tx: any, knowledgeBaseId: number, documents: IsolatableDocument[]) {
    const usable = documents.filter(document => document.qualityStatus !== 3)
    await tx.knowledgeBase.update({
      where: { id: knowledgeBaseId },
      data: {
        totalChunks: usable.reduce((total, document) => total + document.totalChunks, 0),
        totalSizeBytes: BigInt(usable.reduce((total, document) => total + document.fileSizeBytes, 0)),
      },
    })
  }
}

export function historyKnowledgeBaseName(name: string) {
  const suffix = '（历史资料）'
  const prefix = name.trim().slice(0, 200 - suffix.length)
  return `${prefix}${suffix}`
}
