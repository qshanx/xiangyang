import { PrismaClient } from '@prisma/client'

type Checkpoint = {
  lessonId: number
  documentId: number
  readyVersionId: number
  knowledgePointId: number
  bindingId: number
}

const initialCheckpoint: Checkpoint = { lessonId: 0, documentId: 0, readyVersionId: 0, knowledgePointId: 0, bindingId: 0 }

function option(name: string) {
  const prefix = `${name}=`
  return process.argv.find(arg => arg.startsWith(prefix))?.slice(prefix.length)
}

function parseCheckpoint(value: string | undefined): Checkpoint {
  if (!value) return initialCheckpoint
  try {
    const decoded = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'))
    for (const key of Object.keys(initialCheckpoint) as Array<keyof Checkpoint>) {
      if (!Number.isSafeInteger(decoded[key]) || decoded[key] < 0) throw new Error('invalid cursor')
    }
    return decoded
  } catch {
    throw new Error('无效 cursor；请使用上次 dry-run 输出的 checkpoint')
  }
}

function serializeCheckpoint(checkpoint: Checkpoint) {
  return Buffer.from(JSON.stringify(checkpoint)).toString('base64url')
}

function positiveInteger(value: string | undefined, fallback: number) {
  if (!value) return fallback
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > 500) throw new Error('limit 必须是 1 到 500 的整数')
  return parsed
}

async function main() {
  if (!process.argv.includes('--dry-run')) throw new Error('只支持 --dry-run；本脚本绝不创建、修复或退役 binding')
  const cursor = parseCheckpoint(option('--cursor'))
  const limit = positiveInteger(option('--limit'), 200)
  const prisma = new PrismaClient()
  try {
    const report = await prisma.$transaction(async tx => {
      await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY')

      const lessons = await tx.$queryRawUnsafe<Array<{ id: number; binding_count: number; invalid_version_count: number }>>(
        `SELECT l.id,
                COUNT(b.id)::int AS binding_count,
                COUNT(b.id) FILTER (WHERE v.id IS NULL OR v.status <> 'ready')::int AS invalid_version_count
           FROM chapters l
      LEFT JOIN course_content_scope_bindings b ON b.lesson_id = l.id AND b.status = 'active'
      LEFT JOIN rag.knowledge_document_versions v ON v.id = b.document_version_id
          WHERE l.type = 'lesson' AND l.id > $1
       GROUP BY l.id
       ORDER BY l.id
          LIMIT $2`, cursor.lessonId, limit,
      )
      const readyVersions = await tx.$queryRawUnsafe<Array<{ id: number; binding_count: number }>>(
        `SELECT v.id, COUNT(b.id)::int AS binding_count
           FROM rag.knowledge_document_versions v
      LEFT JOIN course_content_scope_bindings b ON b.document_version_id = v.id AND b.status = 'active'
          WHERE v.status = 'ready' AND v.id > $1
       GROUP BY v.id
       ORDER BY v.id
          LIMIT $2`, cursor.readyVersionId, limit,
      )
      const missingVersionRoots = await tx.$queryRawUnsafe<Array<{ id: number }>>(
        `SELECT d.id
           FROM rag.knowledge_documents d
          WHERE d.current_ready_version_id IS NULL AND d.id > $1
       ORDER BY d.id
          LIMIT $2`, cursor.documentId, limit,
      )
      const misplacedKnowledgePoints = await tx.$queryRawUnsafe<Array<{ id: number }>>(
        `SELECT kp.id
           FROM knowledge_points kp
           JOIN chapters parent ON parent.id = kp.chapter_id
          WHERE parent.type IN ('unit', 'section') AND kp.id > $1
       ORDER BY kp.id
          LIMIT $2`, cursor.knowledgePointId, limit,
      )
      const brokenBindings = await tx.$queryRawUnsafe<Array<{ id: number }>>(
        `SELECT b.id
           FROM course_content_scope_bindings b
      LEFT JOIN rag.knowledge_document_versions v ON v.id = b.document_version_id
      LEFT JOIN rag.document_outline_versions o ON o.document_version_id = b.document_version_id
                                                AND o.id = b.outline_version_id
      LEFT JOIN rag.document_section_versions s ON s.document_version_id = b.document_version_id
                                                AND s.outline_version_id = b.outline_version_id
                                                AND s.id = b.section_version_id
          WHERE b.id > $1
            AND (v.id IS NULL
              OR (b.outline_version_id IS NOT NULL AND o.id IS NULL)
              OR (b.section_version_id IS NOT NULL AND s.id IS NULL)
              OR (b.section_version_id IS NOT NULL AND b.outline_version_id IS NULL))
       ORDER BY b.id
          LIMIT $2`, cursor.bindingId, limit,
      )

      const next: Checkpoint = {
        lessonId: lessons.at(-1)?.id ?? cursor.lessonId,
        documentId: missingVersionRoots.at(-1)?.id ?? cursor.documentId,
        readyVersionId: readyVersions.at(-1)?.id ?? cursor.readyVersionId,
        knowledgePointId: misplacedKnowledgePoints.at(-1)?.id ?? cursor.knowledgePointId,
        bindingId: brokenBindings.at(-1)?.id ?? cursor.bindingId,
      }
      const complete = lessons.length < limit && missingVersionRoots.length < limit && readyVersions.length < limit && misplacedKnowledgePoints.length < limit && brokenBindings.length < limit
      return {
        mode: 'dry-run',
        readOnly: true,
        checkpoint: serializeCheckpoint(next),
        complete,
        scanned: {
          lessons: lessons.length,
          documents: missingVersionRoots.length,
          readyVersions: readyVersions.length,
          knowledgePoints: misplacedKnowledgePoints.length,
          bindings: brokenBindings.length,
        },
        findings: {
          version_missing: missingVersionRoots.length + lessons.reduce((sum, row) => sum + row.invalid_version_count, 0),
          unbound: {
            lessons: lessons.filter(row => row.binding_count === 0).length,
            readyVersions: readyVersions.filter(row => row.binding_count === 0).length,
          },
          multiple_candidates: lessons.filter(row => row.binding_count > 1).length,
          unit_or_section_parent: misplacedKnowledgePoints.length,
          broken_chain: brokenBindings.length,
        },
        note: '仅输出脱敏计数；不会按标题、名称或 AI 相似度自动创建或修改 binding。',
      }
    }, { isolationLevel: 'RepeatableRead' })
    process.stdout.write(`${JSON.stringify(report)}\n`)
  } finally {
    await prisma.$disconnect()
  }
}

main().catch(error => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
