/** Operations entry point. Only metadata and aggregate counts leave PostgreSQL. */
import { Prisma, PrismaClient } from '@prisma/client'
import { EmbeddingService } from '../src/rag/embedding.service'
import { listCoachTextbookReadiness, textbookLibraryIds } from '../src/rag/coach-textbook-readiness'
import { versionReadSettings } from '../src/rag/document-retrieval-policy'

const days = 30
const dayMs = 86_400_000
type Counts = { version: string; sessions: number; selectedSessions: number; malformedSelections: number;
  replies: number; repliesWithSource: number; repliesWithVersionedPdfPage: number }

export function auditReadConfiguration(prisma: PrismaClient) {
  // Resolve the model/dimension exactly as the running service does. This audit
  // neither needs the provider credential nor makes an embedding request.
  const embedding = new EmbeddingService(prisma, undefined, { apiKey: '', endpoint: '' })
  const configuredProvider = process.env.EMBEDDING_PROVIDER
  const provider = ['lexical', 'gateway', 'ollama'].includes(configuredProvider ?? '') ? configuredProvider : 'dashscope'
  const { allDocuments: allVersions, documentIds: scoped } = versionReadSettings()
  const documentIds = [...scoped].sort((a, b) => a - b)
  return {
    source: 'invoking_process', embedding: { provider, ...embedding.getTarget() },
    defaultRead: allVersions ? 'versioned' : documentIds.length ? 'document_allowlist' : 'legacy',
    versionedReadEnabled: allVersions, versionedDocumentIds: documentIds,
    documentAndArticleOverridesApply: true,
    pilotRegistrationsConfigured: Boolean(process.env.TEXTBOOK_COACH_PILOT_TARGETS?.trim()),
    pilotApprovalPathConfigured: Boolean(process.env.TEXTBOOK_COACH_PILOT_APPROVAL_PATH?.trim()),
    localPilotApprovalPathConfigured: Boolean(process.env.LOCAL_V19_COACH_APPROVAL_PATH?.trim()),
  }
}

function ratio(numerator: number, denominator: number) {
  return { numerator, denominator, ratio: denominator ? numerator / denominator : null }
}

export async function auditCoachUsage(tx: Pick<Prisma.TransactionClient, '$queryRaw'>, start: Date, end: Date) {
  const rows = await tx.$queryRaw<Counts[]>(Prisma.sql`
    WITH bounds AS (
      SELECT ${start.toISOString()}::timestamptz AT TIME ZONE 'UTC' AS since,
             ${end.toISOString()}::timestamptz AT TIME ZONE 'UTC' AS until
    ), textbook_kbs AS (${textbookLibraryIds}), messages AS (
      SELECT 'v1' AS ver, m.session_id, m.role, m.sources
      FROM public.chat_messages m, bounds
      WHERE m.created_at >= since AND m.created_at < until AND m.role IN ('user', 'assistant')
        AND NOT starts_with(COALESCE(m.content_type, ''), 'process_')
      UNION ALL
      SELECT 'v2', m.session_id, m.role, m.sources FROM public.chat_messages_v2 m, bounds
      WHERE m.created_at >= since AND m.created_at < until AND m.role IN ('user', 'assistant')
    ), active_sessions AS (
      SELECT DISTINCT ver, session_id FROM messages
    ), selections AS (
      SELECT a.ver,
        EXISTS (SELECT 1 FROM textbook_kbs k WHERE
          (CASE WHEN checked.valid THEN s.selected_kb_ids::jsonb ELSE '[]'::jsonb END)
            @> jsonb_build_array(k.id)) AS has_book,
        (s.selected_kb_ids IS NOT NULL AND NOT checked.valid) AS malformed
      FROM active_sessions a JOIN public.chat_sessions s ON a.ver = 'v1' AND a.session_id = s.id
      CROSS JOIN LATERAL (SELECT s.selected_kb_ids IS JSON ARRAY
        AND pg_input_is_valid(s.selected_kb_ids, 'jsonb') AS valid) checked
      UNION ALL
      SELECT a.ver, EXISTS(SELECT 1 FROM textbook_kbs k WHERE k.id = s.knowledge_base_id), false
      FROM active_sessions a JOIN public.chat_sessions_v2 s ON a.ver = 'v2' AND a.session_id = s.id
    ), session_counts AS (
      SELECT ver, count(*) AS total, count(*) FILTER (WHERE has_book) AS selected,
             count(*) FILTER (WHERE malformed) AS malformed FROM selections GROUP BY ver
    ), reply_counts AS (
      SELECT m.ver, count(*) AS total, count(*) FILTER (WHERE evidence.book) AS sourced,
             count(*) FILTER (WHERE evidence.pdf_page) AS paged
      FROM messages m
      LEFT JOIN LATERAL (
        SELECT bool_or(true) AS book, bool_or(
          v.status = 'ready' AND lower(v.source_file_type) IN ('pdf','application/pdf')
          AND v.source_file_hash = src->>'fileHash' AND src->>'pageStart' ~ '^[1-9][0-9]*$'
        ) AS pdf_page
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(m.sources) = 'array' THEN m.sources ELSE '[]'::jsonb END) AS src
        JOIN rag.knowledge_documents d ON d.id::text = src->>'documentId'
        JOIN textbook_kbs k ON k.id = d.knowledge_base_id
        LEFT JOIN rag.knowledge_document_versions v ON v.document_id = d.id AND v.id::text = src->>'documentVersionId'
        WHERE src->>'knowledgeBaseId' IS NULL OR src->>'knowledgeBaseId' = k.id::text
      ) evidence ON true
      WHERE m.role = 'assistant' GROUP BY m.ver
    )
    SELECT x.ver AS version, COALESCE(s.total,0)::int AS sessions,
           COALESCE(s.selected,0)::int AS "selectedSessions", COALESCE(s.malformed,0)::int AS "malformedSelections",
           COALESCE(r.total,0)::int AS replies, COALESCE(r.sourced,0)::int AS "repliesWithSource",
           COALESCE(r.paged,0)::int AS "repliesWithVersionedPdfPage"
    FROM (VALUES ('v1'),('v2')) x(ver)
    LEFT JOIN session_counts s USING(ver) LEFT JOIN reply_counts r USING(ver) ORDER BY x.ver
  `)
  const total = rows.reduce((sum, row) => ({
    version: 'all', sessions: sum.sessions + row.sessions, selectedSessions: sum.selectedSessions + row.selectedSessions,
    malformedSelections: sum.malformedSelections + row.malformedSelections,
    replies: sum.replies + row.replies, repliesWithSource: sum.repliesWithSource + row.repliesWithSource,
    repliesWithVersionedPdfPage: sum.repliesWithVersionedPdfPage + row.repliesWithVersionedPdfPage,
  }), { version: 'all', sessions: 0, selectedSessions: 0, malformedSelections: 0, replies: 0, repliesWithSource: 0, repliesWithVersionedPdfPage: 0 })
  return {
    since: start.toISOString(), untilExclusive: end.toISOString(),
    definition: 'Active conversations have user or assistant messages in the window, excluding process placeholders. Selection uses the current session setting. Textbook libraries are linked to a textbook or textbook course, have a classified textbook version, or use the registered 【教材】 prefix. Citations must reference a document in one of those libraries. A versioned PDF page reference records identity and page metadata only.',
    metrics: [total, ...rows].map(row => ({
      version: row.version, activeSessionsWithSelectedTextbook: ratio(row.selectedSessions, row.sessions),
      malformedSelectionCount: row.malformedSelections,
      repliesWithTextbookSource: ratio(row.repliesWithSource, row.replies),
      repliesWithVersionedPdfPageReference: ratio(row.repliesWithVersionedPdfPage, row.replies),
    })),
  }
}

export async function runCoachTextbookAudit(prisma: PrismaClient, environment: string, end = new Date()) {
  const configuration = auditReadConfiguration(prisma)
  const start = new Date(end.getTime() - days * dayMs)
  return prisma.$transaction(async tx => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`
    await tx.$executeRaw`SET LOCAL statement_timeout = '60s'`
    const registered = await tx.$queryRaw<{ id: number }[]>(textbookLibraryIds)
    const books = await listCoachTextbookReadiness(tx, configuration.embedding, registered.map(kb => kb.id))
    const usage = await auditCoachUsage(tx, start, end)
    return { environment, asOf: end.toISOString(), readOnly: true, configuration, books, usage }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 180_000 })
}

async function main(args: string[]) {
  if (args.length === 1 && args[0] === '--help') {
    console.log('Usage: ts-node scripts/audit-coach-textbook-readiness.ts --environment LABEL\nUse PostgreSQL 16, an explicit TEXTBOOK_AUDIT_DATABASE_URL or DATABASE_URL, and the target service’s safe retrieval/embedding settings. Outputs aggregate JSON on stdout.')
    return
  }
  if (args.length !== 2 || args[0] !== '--environment' || !/^[\w.-]{1,60}$/.test(args[1])) {
    throw new Error('AUDIT_ARGUMENTS_INVALID')
  }
  const url = process.env.TEXTBOOK_AUDIT_DATABASE_URL || process.env.DATABASE_URL
  if (!url) throw new Error('AUDIT_DATABASE_URL_REQUIRED')
  const prisma = new PrismaClient({ datasources: { db: { url } } })
  try {
    process.stdout.write(JSON.stringify(await runCoachTextbookAudit(prisma, args[1]), null, 2) + '\n')
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).catch(error => {
    const known = ['AUDIT_ARGUMENTS_INVALID', 'AUDIT_DATABASE_URL_REQUIRED']
    const code = known.includes(error?.message) ? error.message :
      typeof error?.code === 'string' && /^P\d{4}$/.test(error.code) ? error.code : 'AUDIT_FAILED'
    console.error(code)
    process.exitCode = 1
  })
}
