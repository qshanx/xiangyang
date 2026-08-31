import { PrismaClient } from '@prisma/client'
import { PrismaLearningEvidenceAdapter } from '../src/learning-core/evidence/adapters/prisma-learning-evidence'
import { PrismaLearnerInsightStore } from '../src/learning-core/insight/adapters/prisma/prisma-learner-insight-store'
import { LearnerInsightHandler } from '../src/learning-core/insight/implementation/learner-insight-handler'

const TAKE = 100

function cursorArgument(): number {
  const raw = process.argv.find(value => value.startsWith('--cursor='))?.slice('--cursor='.length)
  if (raw === undefined) return 0
  const cursor = Number(raw)
  if (!Number.isSafeInteger(cursor) || cursor < 0) throw new Error('cursor must be a non-negative integer')
  return cursor
}

async function main(): Promise<void> {
  const cursor = cursorArgument()
  const prisma = new PrismaClient()
  try {
    const learners = await prisma.learningEvidenceRecord.groupBy({
      by: ['learnerId'],
      where: { learnerId: { gt: cursor } },
      orderBy: { learnerId: 'asc' },
      take: TAKE,
    })
    const handler = new LearnerInsightHandler(
      new PrismaLearnerInsightStore(prisma as any),
      new PrismaLearningEvidenceAdapter(prisma as any),
    )
    let failed = false
    for (const learner of learners) {
      const learnerRef = `student:${learner.learnerId}`
      const startedAt = new Date().toISOString()
      const nextCursor = learner.learnerId
      try {
        const snapshot = await handler.rebuild({ learnerRef })
        process.stdout.write(`${JSON.stringify({ status: 'rebuilt', learnerRef, startedAt, completedAt: new Date().toISOString(), sourceVersion: snapshot.masteryThroughSourceVersion ?? null, nextCursor })}\n`)
      } catch (error) {
        failed = true
        process.stdout.write(`${JSON.stringify({ status: 'failed', learnerRef, startedAt, completedAt: new Date().toISOString(), error: error instanceof Error ? error.message : String(error), nextCursor })}\n`)
      }
    }
    process.stdout.write(`${JSON.stringify({ status: 'batch_complete', cursor, nextCursor: learners.length === TAKE ? learners.at(-1)!.learnerId : null })}\n`)
    if (failed) process.exitCode = 1
  } finally {
    await prisma.$disconnect()
  }
}

main().catch(error => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
