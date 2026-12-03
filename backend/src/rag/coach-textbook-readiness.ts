import { Prisma } from '@prisma/client'
import { readBlockSourcePages } from '../blockify/blockify.types'
import { isPdfCitation } from './source-citation.service'
import { textbookEmbeddingTarget } from './textbook-embedding-policy'
import { documentReadPolicies, type documentReadPolicy, expectedTextbookPdf, versionReadSettings } from './document-retrieval-policy'

/** Registration is separate from the presence of a ready index. */
export const textbookLibraryIds = Prisma.sql`
  SELECT k.id FROM rag.knowledge_bases k WHERE
    k.textbook_id IS NOT NULL OR starts_with(k.name, '【教材】')
    OR EXISTS (SELECT 1 FROM public.courses c WHERE c.default_knowledge_base_id = k.id AND c.textbook_id IS NOT NULL)
    OR EXISTS (SELECT 1 FROM rag.knowledge_documents d
      JOIN rag.knowledge_document_versions v ON v.document_id = d.id
      WHERE d.knowledge_base_id = k.id AND v.document_kind = 'textbook')
`

type InventoryReader = Pick<Prisma.TransactionClient, '$queryRaw'>
type EmbeddingTarget = { model: string; dimension: number }

interface BookIdentity {
  kbId: number
  name: string
  gradeId: number | null
  grade: string | null
  subjectId: number | null
  subject: string | null
  textbookId: number | null
  edition: string | null
  publicationStatus: number
  active: boolean
}

interface DocumentIndex {
  documentId: number
  fileType: string
  qualityStatus: number
  currentReadyVersionId: number | null
  versionGeneration: number | null
  versionStatus: string | null
  retrievalMode: string | null
  versionModel: string | null
  versionDimension: number | null
  parserVersion: string | null
  sourceFileHash: string | null
  rootFileHash: string | null
  rootFileType: string | null
  sourceRegistered: boolean
  rootSourceMatches: boolean
  generationId: number | null
  generationStatus: string | null
  generationModel: string | null
  generationDimension: number | null
  versionChunkCount: number
  activeVectorCount: number
  validVectorCount: number
  vectorDimensions: number[]
  storedVectorDimensions: number[]
  legacyChunkCount: number
  legacyVectorCount: number
  legacyMatchingVectorCount: number
}

export interface CoachTextbookDocumentReadiness extends DocumentIndex {
  effectiveTarget: EmbeddingTarget
  configuredTargetMatches: boolean
  effectiveTargetMatches: boolean
  matchingVectorCount: number
  chunksWithOriginalPage: number
  originalPageCoverage: 'not_pdf' | 'source_unregistered' | 'unmapped' | 'partial' | 'complete'
  linkedPhysicalPageCount: number
  indexReady: boolean
  isPdf: boolean
  reason: string
  ordinaryRead: ReturnType<typeof documentReadPolicy>
  articleRead: ReturnType<typeof documentReadPolicy>
}

export interface CoachTextbookReadiness extends BookIdentity {
  documentCount: number
  eligiblePdfCount: number
  readyPdfCount: number
  ready: boolean
  reason: string
  pinnedSourceAvailable: boolean | null
  documents: CoachTextbookDocumentReadiness[]
}

type InventoryRow = BookIdentity & Omit<DocumentIndex, 'documentId' | 'fileType' | 'qualityStatus'> & {
  documentId: number | null; fileType: string | null; qualityStatus: number | null
}

type PageLink = { versionId: number; chunkId: number; pageStart: unknown; pageEnd: unknown; pageSource: unknown }

function documentReason(doc: DocumentIndex, pdf: boolean, targetMatches: boolean): string {
  if (doc.qualityStatus === 3) return 'excluded_quality'
  if (!pdf) return 'not_pdf'
  if (doc.currentReadyVersionId === null || doc.versionStatus !== 'ready') return 'no_ready_version'
  if (!doc.versionChunkCount) return 'no_version_chunks'
  if (doc.retrievalMode !== 'vector') return 'version_not_vector'
  if (doc.generationId === null || doc.generationStatus !== 'ready') return 'no_ready_vector_generation'
  if (!targetMatches) return 'embedding_target_mismatch'
  if (doc.validVectorCount !== doc.versionChunkCount) return 'vector_coverage_incomplete'
  return 'ready'
}

/**
 * Metadata inventory. The CLI supplies a read-only repeatable-read transaction.
 * A learner-facing caller must pass only its authorized KBs (including an empty list).
 * Registered source objects and linked pages are database evidence, not a PDF open test.
 */
export async function listCoachTextbookReadiness(
  tx: InventoryReader, target: EmbeddingTarget, kbIds?: readonly number[],
): Promise<CoachTextbookReadiness[]> {
  const ids = kbIds === undefined ? undefined : [...new Set(kbIds.filter(id => Number.isSafeInteger(id) && id > 0))]
  if (ids?.length === 0) return []
  const selection = ids ? Prisma.sql`WHERE kb.id IN (${Prisma.join(ids)})` : Prisma.empty
  const rows = await tx.$queryRaw<InventoryRow[]>(Prisma.sql`
    SELECT kb.id AS "kbId", kb.name, kb.grade_id AS "gradeId", grade.name AS grade,
           kb.subject_id AS "subjectId", subject.name AS subject, kb.textbook_id AS "textbookId",
           edition.name AS edition, kb.status AS "publicationStatus", kb.is_active = 1 AS active,
           d.id AS "documentId", COALESCE(v.source_file_type, d.file_type) AS "fileType",
           d.quality_status AS "qualityStatus", d.current_ready_version_id AS "currentReadyVersionId",
           v.generation AS "versionGeneration", v.status AS "versionStatus", v.retrieval_mode AS "retrievalMode",
           v.retrieval_model_alias AS "versionModel", v.retrieval_dimension AS "versionDimension",
           v.parser_version AS "parserVersion", v.source_file_hash AS "sourceFileHash",
           d.file_hash AS "rootFileHash", d.file_type AS "rootFileType",
           COALESCE(src.sha256 = v.source_file_hash AND src.sha256 ~ '^[A-Fa-f0-9]{64}$'
                    AND src.size_bytes = v.source_file_size_bytes AND src.size_bytes > 0
                    AND BTRIM(src.storage_object_ref) <> '', false) AS "sourceRegistered",
           COALESCE(d.file_hash = v.source_file_hash, false) AS "rootSourceMatches",
           generation.id AS "generationId", generation.status AS "generationStatus",
           generation.model_alias AS "generationModel", generation.dimension AS "generationDimension",
           idx.*, legacy.*
    FROM rag.knowledge_bases kb
    LEFT JOIN public.grades grade ON grade.id = kb.grade_id
    LEFT JOIN public.subjects subject ON subject.id = kb.subject_id
    LEFT JOIN rag.textbooks edition ON edition.id = kb.textbook_id
    LEFT JOIN rag.knowledge_documents d ON d.knowledge_base_id = kb.id
    LEFT JOIN rag.knowledge_document_versions v ON v.id = d.current_ready_version_id
         AND v.document_id = d.id AND d.current_ready_version_document_id = d.id
    LEFT JOIN rag.document_version_sources src ON src.document_version_id = v.id
    LEFT JOIN rag.document_version_retrieval_pointers pointer ON pointer.document_version_id = v.id
    LEFT JOIN rag.document_embedding_generations generation ON generation.id = pointer.embedding_generation_id
         AND generation.document_version_id = v.id
    LEFT JOIN LATERAL (
      SELECT count(*)::int AS "versionChunkCount", count(vec.id)::int AS "activeVectorCount",
             count(vec.id) FILTER (WHERE vec.dimension = generation.dimension AND vec.input_content_hash = c.content_hash
               AND CASE WHEN jsonb_typeof(vec.vector) = 'array' THEN
                 jsonb_array_length(vec.vector) = vec.dimension
                 AND NOT jsonb_path_exists(vec.vector, '$[*] ? (@.type() != "number")')
                 AND jsonb_path_exists(vec.vector, '$[*] ? (@ != 0)')
               ELSE false END)::int AS "validVectorCount",
             COALESCE(array_agg(DISTINCT vec.dimension ORDER BY vec.dimension) FILTER (WHERE vec.id IS NOT NULL), '{}') AS "vectorDimensions",
             COALESCE(array_agg(DISTINCT jsonb_array_length(vec.vector) ORDER BY jsonb_array_length(vec.vector))
               FILTER (WHERE jsonb_typeof(vec.vector) = 'array'), '{}') AS "storedVectorDimensions"
      FROM rag.document_version_chunks c
      LEFT JOIN rag.document_embedding_vectors vec ON vec.document_version_id = c.document_version_id
           AND vec.chunk_id = c.id AND vec.embedding_generation_id = generation.id
      WHERE c.document_version_id = v.id
    ) idx ON true
    LEFT JOIN LATERAL (
      SELECT count(*)::int AS "legacyChunkCount", count(e.id)::int AS "legacyVectorCount",
             count(e.id) FILTER (WHERE e.embedding_model = ${target.model} AND e.dimension = ${target.dimension}
               AND CASE WHEN jsonb_typeof(e.metadata->'vector') = 'array' THEN
                 jsonb_array_length(e.metadata->'vector') = e.dimension
                 AND NOT jsonb_path_exists(e.metadata->'vector', '$[*] ? (@.type() != "number")')
                 AND jsonb_path_exists(e.metadata->'vector', '$[*] ? (@ != 0)')
               ELSE false END)::int AS "legacyMatchingVectorCount"
      FROM rag.knowledge_chunks c
      LEFT JOIN rag.knowledge_embeddings e ON e.chunk_id = c.id
      WHERE c.document_id = d.id
    ) legacy ON true
    ${selection}
    ORDER BY kb.id, d.id
  `)

  const versionIds = rows.flatMap(row => row.versionStatus === 'ready' && row.currentReadyVersionId !== null
    && row.fileType && isPdfCitation({ fileType: row.fileType }) ? [row.currentReadyVersionId] : [])
  const pageLinks = versionIds.length ? await tx.$queryRaw<PageLink[]>(Prisma.sql`
    SELECT c.document_version_id AS "versionId", c.id AS "chunkId",
           c.metadata->'pageStart' AS "pageStart", c.metadata->'pageEnd' AS "pageEnd",
           jsonb_build_object('sourcePages', b.source->'sourcePages', 'pageNumber', b.source->'pageNumber') AS "pageSource"
    FROM rag.document_version_chunks c
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.block_id_range->'blockIndices') = 'array'
      THEN c.block_id_range->'blockIndices' ELSE '[]'::jsonb END) AS ref(idx)
    JOIN rag.document_version_blocks b ON b.document_version_id = c.document_version_id
      AND b.block_index = CASE WHEN jsonb_typeof(ref.idx) = 'number' AND (ref.idx #>> '{}') ~ '^[0-9]{1,10}$'
                               THEN (ref.idx #>> '{}')::bigint END
    WHERE c.document_version_id IN (${Prisma.join(versionIds)}) AND b.is_rag_eligible
      AND (b.source->'sourceOnly') IS DISTINCT FROM 'true'::jsonb
      AND (b.source->'ragEligible') IS DISTINCT FROM 'false'::jsonb
      AND BTRIM(b.source->>'contentRole') IS DISTINCT FROM 'knowledge_point_ai_summary'
  `) : []
  const coverage = new Map<number, { chunks: Set<number>; pages: Set<number> }>()
  for (const link of pageLinks) {
    const pages = readBlockSourcePages(link.pageSource)
    if (pages.length !== 1) continue
    const page = pages[0]
    if ((typeof link.pageStart === 'number' && link.pageStart > page) || (typeof link.pageEnd === 'number' && link.pageEnd < page)) continue
    let covered = coverage.get(link.versionId)
    if (!covered) {
      covered = { chunks: new Set(), pages: new Set() }
      coverage.set(link.versionId, covered)
    }
    covered.chunks.add(link.chunkId)
    covered.pages.add(page)
  }

  const settings = versionReadSettings()
  const candidates = rows.flatMap(row => row.documentId === null || row.qualityStatus === 3 ? [] : [{
    knowledgeBaseId: row.kbId, documentId: row.documentId, fileHash: row.rootFileHash, fileType: row.rootFileType ?? '',
    textbook: row.textbookId != null || row.name.startsWith('【教材】'),
    currentReadyVersionId: row.currentReadyVersionId, versionId: row.versionStatus ? row.currentReadyVersionId : null,
    versionStatus: row.versionStatus, versionHash: row.sourceFileHash, parserVersion: row.parserVersion, retrievalMode: row.retrievalMode,
  }])
  const ordinary = documentReadPolicies(candidates, settings)
  const article = documentReadPolicies(candidates, settings, true)
  const excluded = { path: 'excluded', reason: 'excluded_quality' } as const
  const books = new Map<number, CoachTextbookReadiness>()
  for (const row of rows) {
    const { kbId, name, gradeId, grade, subjectId, subject, textbookId, edition, publicationStatus, active, ...doc } = row
    let book = books.get(kbId)
    if (!book) {
      book = { kbId, name, gradeId, grade, subjectId, subject, textbookId, edition, publicationStatus, active,
        documents: [], documentCount: 0, eligiblePdfCount: 0, readyPdfCount: 0, ready: false, reason: '', pinnedSourceAvailable: null }
      books.set(kbId, book)
    }
    if (doc.documentId === null || doc.fileType === null || doc.qualityStatus === null) continue
    const index: DocumentIndex = { ...doc, documentId: doc.documentId, fileType: doc.fileType, qualityStatus: doc.qualityStatus }
    const scoped = index.retrievalMode === 'vector' && index.sourceFileHash
      ? textbookEmbeddingTarget({ documentId: index.documentId, knowledgeBaseId: kbId, sourceHash: index.sourceFileHash, parserVersion: index.parserVersion ?? undefined })
      : undefined
    const effectiveTarget = scoped ? { model: scoped.modelAlias, dimension: scoped.dimension } : target
    const matches = (expected: EmbeddingTarget) => index.versionModel === expected.model && index.versionDimension === expected.dimension
      && index.generationModel === expected.model && index.generationDimension === expected.dimension
    const mapped = coverage.get(index.currentReadyVersionId ?? -1)
    const chunksWithOriginalPage = mapped?.chunks.size ?? 0
    const pdf = isPdfCitation(index)
    const effectiveTargetMatches = matches(effectiveTarget)
    const reason = documentReason(index, pdf, effectiveTargetMatches)
    let originalPageCoverage: CoachTextbookDocumentReadiness['originalPageCoverage']
    if (!pdf) originalPageCoverage = 'not_pdf'
    else if (!index.sourceRegistered) originalPageCoverage = 'source_unregistered'
    else if (!chunksWithOriginalPage) originalPageCoverage = 'unmapped'
    else if (chunksWithOriginalPage < index.versionChunkCount) originalPageCoverage = 'partial'
    else originalPageCoverage = 'complete'
    const indexReady = index.versionStatus === 'ready' && index.retrievalMode === 'vector' && index.generationStatus === 'ready'
      && effectiveTargetMatches && index.versionChunkCount > 0 && index.validVectorCount === index.versionChunkCount
    const ordinaryRead = ordinary.get(index.documentId) ?? excluded
    const articleRead = article.get(index.documentId) ?? excluded
    book.documents.push({ ...index, ordinaryRead, articleRead, effectiveTarget, configuredTargetMatches: matches(target), effectiveTargetMatches,
      matchingVectorCount: effectiveTargetMatches ? index.validVectorCount : 0, chunksWithOriginalPage, originalPageCoverage,
      linkedPhysicalPageCount: mapped?.pages.size ?? 0, indexReady, isPdf: pdf, reason })
    book.documentCount++
    if (pdf && index.qualityStatus !== 3) book.eligiblePdfCount++
    if (reason === 'ready') book.readyPdfCount++
  }
  for (const book of books.values()) {
    const pinned = expectedTextbookPdf(book.kbId)
    if (pinned) book.pinnedSourceAvailable = book.documents.some(doc => doc.documentId === pinned.documentId
      && doc.qualityStatus !== 3 && doc.ordinaryRead.path === 'versioned')
    if (!book.active || book.publicationStatus !== 1) book.reason = 'not_published'
    else if (!book.documentCount) book.reason = 'no_documents'
    else if (!book.eligiblePdfCount) book.reason = 'no_eligible_pdf'
    else if (book.eligiblePdfCount !== book.readyPdfCount) book.reason = 'pdf_not_ready'
    else {
      book.ready = true
      book.reason = 'ready'
    }
  }
  return [...books.values()]
}
