import { BadRequestException, Controller, ForbiddenException, Get, Header, Inject, Injectable, Query, Req } from '@nestjs/common'
import { Prisma, PrismaClient } from '@prisma/client'
import { Permission } from '../auth/decorators/permission.decorator'
import { listCoachTextbookReadiness, textbookLibraryIds } from '../rag/coach-textbook-readiness'
import { EmbeddingService } from '../rag/embedding.service'
import { PrismaLearnerMaterialReadiness } from '../rag/learner-material-readiness'

const week = 7 * 24 * 60 * 60 * 1000
const adminRoles = new Set(['admin_super', 'admin_authorized', 'admin_regular'])
const turnFailures = ['not_ready', 'retrieval_failed', 'scope_invalid', 'access_denied', 'original_page_unverified',
  'sources_filtered', 'sources_unresolved', 'no_relevant_content', 'answer_failed', 'answer_stopped']
const processingFailures = new Set(['SOURCE_CHANGED', 'VERSIONED_PUBLICATION_GATE_REJECTED', 'QUALITY_GATE_REJECTED',
  'PROCESSING_FAILED', 'PDF_PARSE_FAILED', 'OCR_REQUIRED', 'VECTOR_COVERAGE_INCOMPLETE', 'EXISTING_READY_VERSION_PROTECTED', 'NO_USABLE_CHUNKS'])
function publicFailure(code: string | null) {
  if (code && (processingFailures.has(code) || /^(?:PDF_(?:PAGE|TOC|VECTOR|IMPORT|SOURCE|PUBLICATION)|VERSIONED_VECTOR_GATE|QUALITY|RETRIEVAL)_[A-Z_]{2,50}(?::[1-9][0-9]{0,6})?$/.test(code))) return code
  return 'PROCESSING_FAILED'
}

type UsageRow = { kbId: number; traced: number; retrieved: number; cited: number; latestReason: string | null; latestAt: Date | null }
type JobRow = { kbId: number; status: string; stage: string; lastFailedAt: Date | null; lastFailedCode: string | null }
type Reader = Prisma.TransactionClient

async function authorizedBooks(tx: Reader, userId: number, role: string, page: number, pageSize: number) {
  const roles = await tx.userRole.findMany({ where: { userId, role: { name: role } }, select: { roleId: true } })
  if (!roles.length) throw new ForbiddenException('当前角色不可用')
  const grant = role === 'admin_super' ? Prisma.empty : Prisma.sql`WHERE EXISTS (
    SELECT 1 FROM rag.knowledge_base_permissions p WHERE p.knowledge_base_id = book.id
      AND p.permission_level IN ('view','edit','manage','audit') AND (
        (p.grant_type = 'user' AND p.grant_id = ${userId}) OR
        (p.grant_type = 'role' AND p.grant_id IN (${Prisma.join(roles.map(r => r.roleId))}))))`
  const [scope] = await tx.$queryRaw<{ ids: number[]; total: number }[]>(Prisma.sql`
    WITH allowed AS (SELECT book.id FROM (${textbookLibraryIds}) book ${grant})
    SELECT count(*)::int AS total, ARRAY(SELECT id FROM allowed ORDER BY id LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}) AS ids FROM allowed`)
  return scope
}

async function weeklyUsage(tx: Reader, ids: readonly number[], since: Date, until: Date) {
  // Prisma stores created_at as a UTC timestamp without a time zone.
  const startUtc = Prisma.sql`${since.toISOString()}::timestamptz AT TIME ZONE 'UTC'`
  const endUtc = Prisma.sql`${until.toISOString()}::timestamptz AT TIME ZONE 'UTC'`
  return tx.$queryRaw<UsageRow[]>(Prisma.sql`
    WITH books AS (SELECT unnest(ARRAY[${Prisma.join([...ids])}]::int[]) AS id), recent AS MATERIALIZED (
      SELECT 'v1' AS origin, id, created_at, textbook_retrieval_trace AS trace, sources FROM public.chat_messages
      WHERE role='assistant' AND (textbook_retrieval_trace IS NOT NULL OR sources IS NOT NULL)
        AND NOT starts_with(COALESCE(content_type,''),'process_') AND created_at >= ${startUtc} AND created_at < ${endUtc}
      UNION ALL
      SELECT 'v2', id, created_at, textbook_retrieval_trace, sources FROM public.chat_messages_v2
      WHERE role='assistant' AND (textbook_retrieval_trace IS NOT NULL OR sources IS NOT NULL)
        AND created_at >= ${startUtc} AND created_at < ${endUtc}
    ), attributed AS (
      SELECT b.id AS kb_id, r.created_at, r.id, r.trace
      FROM recent r JOIN books b ON r.trace->'kbIds' = jsonb_build_array(b.id)
      WHERE r.trace->'version' = '1'::jsonb AND jsonb_typeof(r.trace->'attempts') = 'number'
        AND r.trace->>'attempts' ~ '^(0|[1-9][0-9]{0,8})$'
    ), citations AS (
      SELECT DISTINCT b.id AS kb_id, m.origin, m.id FROM recent m
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(m.sources)='array' THEN m.sources ELSE '[]'::jsonb END) src
      JOIN rag.knowledge_documents doc ON doc.id = CASE WHEN src->>'documentId' ~ '^[1-9][0-9]{0,9}$' THEN (src->>'documentId')::bigint END
      JOIN books b ON b.id = doc.knowledge_base_id
      LEFT JOIN rag.knowledge_document_versions v ON v.document_id=doc.id AND v.id = CASE WHEN src->>'documentVersionId' ~ '^[1-9][0-9]{0,9}$' THEN (src->>'documentVersionId')::bigint END
      WHERE (src->>'knowledgeBaseId' IS NULL OR src->>'knowledgeBaseId'=b.id::text)
        AND (m.trace IS NULL OR m.trace='null'::jsonb OR (m.trace->'version'='1'::jsonb AND m.trace->'kbIds' @> jsonb_build_array(b.id)))
        AND src->>'pageStart' ~ '^[1-9][0-9]{0,8}$'
        AND (src->>'pageEnd' IS NULL OR CASE WHEN src->>'pageEnd' ~ '^[1-9][0-9]{0,8}$'
          AND src->>'pageStart' ~ '^[1-9][0-9]{0,8}$' THEN (src->>'pageEnd')::int >= (src->>'pageStart')::int ELSE false END)
        AND ((v.status='ready' AND lower(v.source_file_type) IN ('pdf','application/pdf')
          AND (src->>'documentVersionRef' IS NULL OR src->>'documentVersionRef'=v.version_ref)
          AND v.source_file_hash=src->>'fileHash' AND EXISTS (
            SELECT 1 FROM rag.document_version_sources s WHERE s.document_version_id=v.id
              AND s.sha256=v.source_file_hash AND btrim(s.storage_object_ref)<>''))
          OR (src->>'documentVersionId' IS NULL AND src->>'documentVersionRef' IS NULL AND lower(doc.file_type) IN ('pdf','application/pdf')
            AND doc.file_hash=src->>'fileHash' AND btrim(doc.file_path) <> ''))
    ), turns AS (
      SELECT kb_id, count(*)::int AS traced, count(*) FILTER (WHERE trace->'attempts' > '0'::jsonb)::int AS retrieved
      FROM attributed GROUP BY kb_id
    ), cited AS (SELECT kb_id, count(*)::int AS replies FROM citations GROUP BY kb_id)
    SELECT b.id AS "kbId", COALESCE(t.traced,0) AS traced, COALESCE(t.retrieved,0) AS retrieved,
      COALESCE(c.replies,0) AS cited, f.reason AS "latestReason", f.created_at AS "latestAt"
    FROM books b LEFT JOIN turns t ON t.kb_id=b.id LEFT JOIN cited c ON c.kb_id=b.id
    LEFT JOIN LATERAL (
      SELECT m.created_at, m.trace->>'reason' AS reason FROM (
        SELECT created_at, id, textbook_retrieval_trace AS trace, 1 AS origin FROM public.chat_messages
        WHERE role='assistant' AND NOT starts_with(COALESCE(content_type,''),'process_')
        UNION ALL
        SELECT created_at, id, textbook_retrieval_trace, 2 FROM public.chat_messages_v2 WHERE role='assistant'
      ) m WHERE m.trace->>'reason' IS NOT NULL AND m.trace->'kbIds'=jsonb_build_array(b.id)
        AND m.trace->'version'='1'::jsonb AND m.created_at < ${endUtc}
        AND m.trace->>'reason' IN (${Prisma.join(turnFailures)})
      ORDER BY m.created_at DESC, m.origin DESC, m.id DESC LIMIT 1
    ) f ON true
  `)
}

async function latestJobs(tx: Reader, ids: readonly number[]) {
  return tx.$queryRaw<JobRow[]>(Prisma.sql`
    WITH jobs AS (SELECT d.knowledge_base_id AS kb_id, j.id, j.status, j.stage, j.failure_code, j.updated_at
      FROM rag.knowledge_document_processing_jobs j JOIN rag.knowledge_documents d ON d.id=j.document_id
      WHERE d.knowledge_base_id IN (${Prisma.join([...ids])})),
    failed AS (SELECT DISTINCT ON (kb_id) * FROM jobs WHERE status='failed' ORDER BY kb_id, updated_at DESC, id DESC)
    SELECT DISTINCT ON (j.kb_id) j.kb_id AS "kbId", j.status, j.stage,
      f.updated_at AS "lastFailedAt", f.failure_code AS "lastFailedCode"
    FROM jobs j LEFT JOIN failed f USING(kb_id) ORDER BY j.kb_id, j.updated_at DESC, j.id DESC
  `)
}

function positiveInteger(value: string | undefined, fallback: number, max: number) {
  if (value === undefined) return fallback
  const n = Number(value)
  if (!Number.isSafeInteger(n) || n < 1 || n > max) throw new BadRequestException('分页参数无效')
  return n
}

@Injectable()
export class CoachTextbookUsageService {
  private readonly learnerStatus: PrismaLearnerMaterialReadiness

  constructor(@Inject('PRISMA') private readonly prisma: PrismaClient,
    @Inject(EmbeddingService) private readonly embedding: Pick<EmbeddingService,'getTarget' | 'isLexicalMode'>) {
    this.learnerStatus = new PrismaLearnerMaterialReadiness(prisma, embedding)
  }

  async list(userId: number, role: string, page: number, pageSize: number, until = new Date()) {
    if (!Number.isSafeInteger(userId) || userId < 1 || !adminRoles.has(role)) throw new ForbiddenException('请切换至已授权的管理员身份')
    const since = new Date(until.getTime() - week)
    return this.prisma.$transaction(async tx => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`
      await tx.$executeRaw`SET LOCAL statement_timeout = '60s'`
      const { ids, total } = await authorizedBooks(tx, userId, role, page, pageSize)
      const window = { since: since.toISOString(), untilExclusive: until.toISOString() }
      if (!ids.length) return { items: [], total, window }
      const inventory = await listCoachTextbookReadiness(tx, this.embedding.getTarget(), ids)
      const availability = await this.learnerStatus.fromSnapshot(tx, ids, inventory)
      const usage = new Map((await weeklyUsage(tx, ids, since, until)).map(row => [row.kbId, row]))
      const jobs = new Map((await latestJobs(tx, ids)).map(row => [row.kbId, row]))
      const items = inventory.map(book => {
        const learner = availability.get(book.kbId)
        const u = usage.get(book.kbId)!
        const job = jobs.get(book.kbId)
        const pdfs = book.documents.filter(d => d.isPdf && d.qualityStatus !== 3)
        const readyVersions = pdfs.filter(d => d.versionStatus === 'ready').map(d => ({
          documentId: d.documentId, versionId: d.currentReadyVersionId!, generation: d.versionGeneration!,
        }))
        const chunks = pdfs.reduce((n, d) => n + d.versionChunkCount, 0)
        const vectors = pdfs.reduce((n, d) => n + d.activeVectorCount, 0)
        const legacyChunks = pdfs.reduce((n, d) => n + d.legacyChunkCount, 0)
        let lastFailure = u.latestAt && u.latestReason
          ? { source: u.latestReason.startsWith('answer_') ? 'answer' : 'retrieval', reason: u.latestReason, at: u.latestAt } : null
        if (job?.lastFailedAt && (!lastFailure || job.lastFailedAt >= lastFailure.at)) {
          lastFailure = { source: 'processing', reason: publicFailure(job.lastFailedCode), at: job.lastFailedAt }
        }
        return { kbId: book.kbId, name: book.name, grade: book.grade, subject: book.subject, edition: book.edition,
          published: book.active && book.publicationStatus === 1, indexMode: learner?.indexMode ?? 'preparing',
          studentUsable: book.subjectId !== null && learner?.studentUsable === true, readyVersions, chunks, vectors, legacyChunks,
          lastJob: job ? { stage: job.stage, status: job.status } : null, retrievedRounds: u.traced > 0 ? u.retrieved : null,
          citedRounds: u.traced > 0 || u.cited > 0 ? u.cited : null, lastFailure }
      })
      return { items, total, window }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 75_000 })
  }
}

@Controller('knowledge-admin/coach-textbooks')
export class CoachTextbookUsageController {
  constructor(@Inject(CoachTextbookUsageService) private readonly usage: CoachTextbookUsageService) {}

  @Get('usage') @Permission('knowledge_base:view') @Header('Cache-Control', 'private, no-store')
  list(@Req() req: any, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    return this.usage.list(req.user?.id, req.user?.activeRole, positiveInteger(page, 1, 100_000), positiveInteger(pageSize, 20, 100))
  }
}
