import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { ReviewedLessonKnowledgePointCatalog } from '../src/courses-admin/reviewed-lesson-knowledge-point-catalog'

type Manifest = {
  schemaVersion: 1
  reviewStatus: 'approved' | 'pending_human_review'
  approvalRef?: string
  entries: Array<{
    sectionVersionRef: string
    name: string
    description: string
    difficulty: 1 | 2 | 3
    sortOrder: number
  }>
}

function argument(name: string): string | undefined {
  const values = process.argv.slice(2)
  const prefix = `--${name}=`
  const inline = values.find(value => value.startsWith(prefix))
  if (inline) return inline.slice(prefix.length)
  const index = values.indexOf(`--${name}`)
  const separated = index === -1 ? undefined : values[index + 1]
  return separated && !separated.startsWith('--') ? separated : undefined
}

export function assertReviewedKnowledgePointCatalogGate(input: { manifestFile?: string; lessonId?: string; actorId?: string; approvalRef?: string }, environment: Record<string, string | undefined> = process.env) {
  if (environment.REVIEWED_KNOWLEDGE_POINT_CATALOG_ENABLED !== 'true') throw new Error('REVIEWED_KNOWLEDGE_POINT_CATALOG_DISABLED')
  if (![input.manifestFile, input.lessonId, input.actorId, input.approvalRef].every(value => typeof value === 'string' && value.trim())) throw new Error('REVIEWED_KNOWLEDGE_POINT_CATALOG_ARGUMENT_REQUIRED')
  if (!/^approval:[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/.test(input.approvalRef!)) throw new Error('REVIEWED_KNOWLEDGE_POINT_CATALOG_APPROVAL_INVALID')
}

export async function applyReviewedKnowledgePointCatalog(input: Required<{ manifestFile: string; lessonId: string; actorId: string; approvalRef: string }>) {
  assertReviewedKnowledgePointCatalogGate(input)
  const lessonId = Number(input.lessonId)
  const actorId = Number(input.actorId)
  const manifest = JSON.parse(readFileSync(resolve(input.manifestFile), 'utf8')) as Manifest
  if (manifest.schemaVersion !== 1 || manifest.reviewStatus !== 'approved' || manifest.approvalRef !== input.approvalRef || !Array.isArray(manifest.entries)) {
    throw new Error('REVIEWED_KNOWLEDGE_POINT_CATALOG_MANIFEST_UNAPPROVED')
  }
  const prisma = new PrismaClient()
  try {
    const result = await new ReviewedLessonKnowledgePointCatalog(prisma as any).apply({
      actorId,
      approvalRef: input.approvalRef,
      entries: manifest.entries.map(entry => ({ ...entry, lessonId })),
    })
    process.stdout.write(`${JSON.stringify({ result })}\n`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  applyReviewedKnowledgePointCatalog({
    manifestFile: argument('manifest-file')!, lessonId: argument('lesson-id')!, actorId: argument('actor-id')!, approvalRef: argument('approval-ref')!,
  }).catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'REVIEWED_KNOWLEDGE_POINT_CATALOG_FAILED'}\n`)
    process.exitCode = 1
  })
}
