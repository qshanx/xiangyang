import 'dotenv/config'

import { PrismaClient } from '@prisma/client'
import { matchUploadedQuestionKnowledgePoints, type UploadedQuestionKnowledgePoint } from '../src/student/uploaded-wrong-question-knowledge-matcher'

type CandidateQuestion = {
  id: number
  subjectId: number | null
  knowledgePointId: number | null
  content: unknown
  knowledgePoints: Array<{ knowledgePointId: number }>
}

function positiveIntegerArgument(name: string, fallback: number): number {
  const index = process.argv.indexOf(`--${name}`)
  const raw = index === -1 ? undefined : process.argv[index + 1]
  const value = raw === undefined ? fallback : Number(raw)
  if (!Number.isSafeInteger(value) || value < 1 || value > 1_000) throw new Error(`WRONGBOOK_KNOWLEDGE_${name.toUpperCase()}_INVALID`)
  return value
}

function labelsFromContent(content: unknown): string[] {
  if (!content || typeof content !== 'object' || Array.isArray(content)) return []
  const labels = (content as Record<string, unknown>).knowledgePoints
  return Array.isArray(labels)
    ? labels.filter((label): label is string => typeof label === 'string').map(label => label.trim()).filter(Boolean)
    : []
}

async function main() {
  const apply = process.argv.includes('--apply')
  const limit = positiveIntegerArgument('limit', 100)
  const prisma = new PrismaClient()
  try {
    const questions = await (prisma as any).question.findMany({
      where: {
        origin: 'student_uploaded',
        sourceRef: { startsWith: 'student-uploaded:' },
        knowledgePoints: { none: {} },
      },
      orderBy: { id: 'asc' },
      take: limit,
      select: { id: true, subjectId: true, knowledgePointId: true, content: true, knowledgePoints: { select: { knowledgePointId: true } } },
    }) as CandidateQuestion[]
    const subjectIds = [...new Set(questions.flatMap(question => question.subjectId === null ? [] : [question.subjectId]))]
    const knowledgePoints = subjectIds.length
      ? await (prisma as any).knowledgePoint.findMany({
        where: { chapter: { subjectId: { in: subjectIds } } },
        select: { id: true, name: true, chapterId: true, chapter: { select: { subjectId: true } } },
      })
      : []
    const catalog: UploadedQuestionKnowledgePoint[] = knowledgePoints.map((point: any) => ({
      id: point.id, name: point.name, chapterId: point.chapterId, subjectId: point.chapter.subjectId,
    }))
    const summary = { scanned: questions.length, matched: 0, unmatched: 0, ambiguous: 0, missingSubject: 0, missingLabels: 0, applied: 0 }

    for (const question of questions) {
      if (question.knowledgePointId || question.knowledgePoints.length) continue
      const match = matchUploadedQuestionKnowledgePoints({ subjectId: question.subjectId, labels: labelsFromContent(question.content), knowledgePoints: catalog })
      if (match.status === 'matched') summary.matched += 1
      else if (match.status === 'ambiguous') summary.ambiguous += 1
      else if (match.status === 'missing_subject') summary.missingSubject += 1
      else if (match.status === 'missing_labels') summary.missingLabels += 1
      else summary.unmatched += 1
      if (!apply || !match.matched.length) continue

      await (prisma as any).$transaction(async (tx: any) => {
        const current = await tx.question.findUnique({
          where: { id: question.id },
          select: { knowledgePointId: true, knowledgePoints: { select: { knowledgePointId: true } } },
        })
        if (!current || current.knowledgePointId || current.knowledgePoints.length) return
        await tx.questionKnowledgePoint.createMany({
          data: match.matched.map(point => ({ questionId: question.id, knowledgePointId: point.id })),
          skipDuplicates: true,
        })
        await tx.question.updateMany({
          where: { id: question.id, knowledgePointId: null },
          data: { knowledgePointId: match.matched[0].id, chapterId: match.matched[0].chapterId },
        })
        summary.applied += 1
      })
    }
    process.stdout.write(`${JSON.stringify({ mode: apply ? 'apply' : 'dry-run', limit, summary })}\n`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'WRONGBOOK_KNOWLEDGE_SCAN_FAILED'}\n`)
    process.exitCode = 1
  })
}
