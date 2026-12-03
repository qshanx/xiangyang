import { Prisma, type PrismaClient } from '@prisma/client'
import { listCoachTextbookReadiness, textbookLibraryIds, type CoachTextbookDocumentReadiness, type CoachTextbookReadiness } from './coach-textbook-readiness'
import { documentReadPolicies, expectedTextbookPdf, versionReadSettings, type DocumentReadIdentity } from './document-retrieval-policy'
import type { EmbeddingService } from './embedding.service'
import { textbookEmbeddingTarget } from './textbook-embedding-policy'
import type { LearnerMaterialReadiness } from '../learning-core/public/v1'

type MaterialStatus = LearnerMaterialReadiness & { availableDocumentCount: number }
type DocumentRow = DocumentReadIdentity & {
  published: boolean; oldCatalogEligible: boolean; textbook: boolean; qualityStatus: number
  generationId: number | null; rootFileRegistered: boolean; chunkStatus: number
}
type LibraryRow = Omit<DocumentRow, 'documentId'> & { documentId: number | null }
type LegacyIndex = { documentId: number; chunks: number; embeddings: number; hasPage: boolean }
type VersionCache = { key: string; documents: Map<number, CoachTextbookDocumentReadiness> }

/** Both catalogues pass their authorized KBs. Only indices and same-edition page evidence determine readability. */
export class PrismaLearnerMaterialReadiness {
  private readonly cache = new Map<number, VersionCache>()

  constructor(
    private readonly prisma: Pick<PrismaClient, '$transaction'>,
    private readonly embedder: Pick<EmbeddingService, 'getTarget' | 'isLexicalMode'>,
  ) {}

  async read(ids: number[]): Promise<Map<number, MaterialStatus>> {
    if (!ids.length) return new Map()
    return this.prisma.$transaction(tx => this.fromSnapshot(tx, ids), {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 60000,
    })
  }

  async fromSnapshot(tx: Prisma.TransactionClient, ids: number[], inventory?: CoachTextbookReadiness[]): Promise<Map<number, MaterialStatus>> {
    if (!ids.length) return new Map()
    const settings = versionReadSettings()
    const target = this.embedder.getTarget()
    const lexical = this.embedder.isLexicalMode()
    const rows = await tx.$queryRaw<LibraryRow[]>(Prisma.sql`
      SELECT k.id AS "knowledgeBaseId", k.status = 1 AS published,
        k.parse_status = 2 AND k.embedding_status = 2 AND k.total_chunks > 0 AS "oldCatalogEligible",
        k.id IN (SELECT registered.id FROM (${textbookLibraryIds}) registered WHERE registered.id IN (${Prisma.join(ids)})) AS textbook,
        d.id AS "documentId", d.quality_status AS "qualityStatus",
        d.file_type AS "fileType", d.file_hash AS "fileHash", d.chunk_status AS "chunkStatus",
        COALESCE(d.file_hash ~ '^[a-fA-F0-9]{64}$' AND d.file_size_bytes > 0 AND btrim(d.file_path) <> '', false) AS "rootFileRegistered",
        d.current_ready_version_id AS "currentReadyVersionId", v.id AS "versionId", v.status AS "versionStatus",
        v.source_file_hash AS "versionHash", v.parser_version AS "parserVersion", v.retrieval_mode AS "retrievalMode",
        rp.embedding_generation_id AS "generationId"
      FROM rag.knowledge_bases k LEFT JOIN rag.knowledge_documents d ON d.knowledge_base_id = k.id
      LEFT JOIN rag.knowledge_document_versions v ON v.id = d.current_ready_version_id AND v.document_id = d.id
      LEFT JOIN rag.document_version_retrieval_pointers rp ON rp.document_version_id = v.id
      WHERE k.id IN (${Prisma.join(ids)}) AND k.is_active = 1 AND k.status <> 2 ORDER BY k.id, d.id`)
    const materials = new Map<number, MaterialStatus>()
    const byBook = new Map<number, DocumentRow[]>()
    for (const row of rows) {
      if (!(row.published && row.textbook) && !row.oldCatalogEligible) continue
      const id = row.knowledgeBaseId
      if (!materials.has(id)) {
        materials.set(id, { isTextbook: row.textbook, isPublished: row.published, studentUsable: false, indexMode: 'preparing', availableDocumentCount: 0,
          documentStats: { total: 0, pass: 0, warn: 0, fail: 0, unassessed: 0 }, chunkStats: { total: 0 } })
        byBook.set(id, [])
      }
      if (row.documentId == null) continue
      const stats = materials.get(id)!.documentStats
      stats.total++
      if (row.qualityStatus === 1) stats.pass++
      else if (row.qualityStatus === 2) stats.warn++
      else if (row.qualityStatus === 3) stats.fail++
      else stats.unassessed++
      if (row.qualityStatus !== 3) byBook.get(id)!.push({ ...row, documentId: row.documentId })
    }

    const decisions = documentReadPolicies([...byBook.values()].flat(), settings)
    const versions = new Map<number, DocumentRow[]>()
    const legacyIds: number[] = []
    for (const [kbId, docs] of byBook) {
      for (const doc of docs) {
        const { path } = decisions.get(doc.documentId)!
        if (path === 'versioned') {
          if (!versions.has(kbId)) versions.set(kbId, [])
          versions.get(kbId)!.push(doc)
        } else if (path === 'legacy') legacyIds.push(doc.documentId)
      }
    }
    const versionFacts = inventory
      ? new Map(inventory.flatMap(book => book.documents.map(doc => [doc.documentId, doc] as const)))
      : await this.versionFacts(tx, versions, target)
    const legacyFacts = await this.legacyFacts(tx, legacyIds, target, lexical)
    for (const [id, docs] of byBook) {
      const result = materials.get(id)!
      const modes = new Set<MaterialStatus['indexMode']>()
      const expected = expectedTextbookPdf(id)
      let requiredDocuments = 0
      for (const doc of docs) {
        const path = decisions.get(doc.documentId)!.path
        if (path === 'excluded') continue
        requiredDocuments++
        const pdf = /^(?:application\/)?pdf$/iu.test(doc.fileType)
        if (path === 'versioned') {
          const info = versionFacts.get(doc.documentId)
          if (!info) continue
          result.chunkStats.total += info.versionChunkCount
          if (info.ordinaryRead.reason === 'published_pdf_pages' && (lexical || !info.indexReady)) continue
          const scopedEmbedding = info.retrievalMode === 'vector' && info.sourceFileHash && textbookEmbeddingTarget({
            documentId: doc.documentId, knowledgeBaseId: id, sourceHash: info.sourceFileHash, parserVersion: info.parserVersion ?? undefined,
          })
          const lexicalRead = lexical && !scopedEmbedding
          const readable = lexicalRead ? info.versionChunkCount > 0 : info.indexReady
          if (!readable || !info.rootSourceMatches || (doc.textbook && !pdf)
              || (pdf && (!info.sourceRegistered || info.chunksWithOriginalPage === 0))) continue
          modes.add(lexicalRead ? 'versioned_lexical' : 'versioned_vector')
        } else if (path === 'legacy') {
          const info = legacyFacts.get(doc.documentId)
          result.chunkStats.total += info?.chunks ?? 0
          if (!info?.chunks || !doc.oldCatalogEligible || doc.chunkStatus !== 2
              || (!lexical && info.embeddings !== info.chunks) || (doc.textbook && !pdf)
              || (pdf && (!doc.rootFileRegistered || !info.hasPage))) continue
          modes.add('legacy')
        } else continue
        result.availableDocumentCount++
      }
      if (expected && !docs.some(doc => doc.documentId === expected.documentId)) continue
      if (requiredDocuments > 0 && result.availableDocumentCount === requiredDocuments) {
        result.studentUsable = true
        result.indexMode = modes.size === 1 ? [...modes][0] : 'mixed'
      }
    }
    return materials
  }

  private async versionFacts(tx: Prisma.TransactionClient, versions: Map<number, DocumentRow[]>, target: { model: string; dimension: number }) {
    const found = new Map<number, CoachTextbookDocumentReadiness>()
    const missing = new Map<number, string>()
    for (const [id, docs] of versions) {
      const key = JSON.stringify([target.model, target.dimension,
        ...docs.map(doc => [doc.documentId, doc.currentReadyVersionId, doc.generationId, doc.fileHash, doc.qualityStatus])])
      const cached = this.cache.get(id)
      if (cached?.key === key) cached.documents.forEach((value, docId) => found.set(docId, value))
      else missing.set(id, key)
    }
    if (!missing.size) return found
    const books = await listCoachTextbookReadiness(tx, target, [...missing.keys()])
    for (const book of books) {
      const documents = new Map(book.documents.filter(doc => doc.versionStatus === 'ready').map(doc => [doc.documentId, doc]))
      documents.forEach((value, id) => found.set(id, value))
      this.cache.set(book.kbId, { key: missing.get(book.kbId)!, documents })
    }
    // Bound retained immutable facts even when administrators replace or retire many libraries.
    while (this.cache.size > 512) this.cache.delete(this.cache.keys().next().value!)
    return found
  }

  private async legacyFacts(tx: Prisma.TransactionClient, ids: number[], target: { model: string; dimension: number }, lexical: boolean) {
    if (!ids.length) return new Map<number, LegacyIndex>()
    const rows = await tx.$queryRaw<LegacyIndex[]>(Prisma.sql`
      SELECT d.id AS "documentId", counts.*, EXISTS (
        SELECT 1 FROM rag.knowledge_chunks c LEFT JOIN rag.knowledge_embeddings sample ON sample.chunk_id = c.id
        WHERE c.document_id = d.id
          AND (${lexical} OR (sample.embedding_model = ${target.model} AND sample.dimension = ${target.dimension}
            AND CASE WHEN jsonb_typeof(sample.metadata->'vector') = 'array' THEN
              jsonb_array_length(sample.metadata->'vector') = sample.dimension
              AND NOT jsonb_path_exists(sample.metadata->'vector', '$[*] ? (@.type() != "number")')
              AND jsonb_path_exists(sample.metadata->'vector', '$[*] ? (@ != 0)') ELSE false END))
          AND (c.metadata->>'fileHash' IS NULL OR c.metadata->>'fileHash' = d.file_hash)
          AND (c.metadata->'sourceOnly') IS DISTINCT FROM 'true'::jsonb
          AND (c.metadata->'ragEligible') IS DISTINCT FROM 'false'::jsonb
          AND btrim(c.metadata->>'contentRole') IS DISTINCT FROM 'knowledge_point_ai_summary'
          AND ((COALESCE(c.metadata->>'pageStart', c.metadata->>'pageNumber', c.metadata->>'page', c.metadata->>'pageNum') ~ '^[1-9][0-9]{0,8}$'
            AND (c.metadata->>'pageEnd' IS NULL OR c.metadata->>'pageEnd' = c.metadata->>'pageStart')
            AND (c.block_id_range->'blockIndices' IS NULL OR c.block_id_range->'blockIndices' = '[]'::jsonb))
            OR EXISTS (
              SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(c.block_id_range->'blockIndices') = 'array'
                THEN c.block_id_range->'blockIndices' ELSE '[]'::jsonb END) i(idx)
              JOIN rag.document_blocks b ON b.document_id = d.id AND b.knowledge_base_id = d.knowledge_base_id
                AND b.block_index = CASE WHEN jsonb_typeof(i.idx) = 'number' AND (i.idx #>> '{}') ~ '^[0-9]{1,9}$'
                                         THEN (i.idx #>> '{}')::int END
              WHERE b.is_rag_eligible AND (b.source->'sourceOnly') IS DISTINCT FROM 'true'::jsonb
                AND (b.source->'ragEligible') IS DISTINCT FROM 'false'::jsonb
                AND btrim(b.source->>'contentRole') IS DISTINCT FROM 'knowledge_point_ai_summary'
                AND CASE WHEN jsonb_typeof(b.source->'sourcePages') = 'array'
                  THEN jsonb_array_length(b.source->'sourcePages') = 1 AND b.source->'sourcePages'->>0 ~ '^[1-9][0-9]{0,8}$'
                  ELSE b.source->>'pageNumber' ~ '^[1-9][0-9]{0,8}$' END
            ))
      ) AS "hasPage"
      FROM rag.knowledge_documents d CROSS JOIN LATERAL (
        SELECT count(c.id)::int AS chunks,
               count(e.id) FILTER (WHERE e.embedding_model = ${target.model} AND e.dimension = ${target.dimension})::int AS embeddings
        FROM rag.knowledge_chunks c LEFT JOIN rag.knowledge_embeddings e ON e.chunk_id = c.id WHERE c.document_id = d.id
      ) counts WHERE d.id IN (${Prisma.join(ids)})`)
    return new Map(rows.map(row => [row.documentId, row]))
  }
}
