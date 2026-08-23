import 'dotenv/config'

import { PrismaClient } from '@prisma/client'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

function argument(name: string): string | undefined {
  const prefix = `--${name}=`
  return process.argv.find(value => value.startsWith(prefix))?.slice(prefix.length)
}

async function main() {
  const apply = process.argv.includes('--apply')
  const backupPath = resolve(argument('database-backup') || '')
  const outputPath = resolve(argument('output') || '')
  if (process.env.EMBEDDING_PROVIDER !== 'lexical') throw new Error('EMBEDDING_PROVIDER 必须为 lexical')
  if (!backupPath || !existsSync(backupPath)) throw new Error('必须提供已存在的 --database-backup')
  if (!outputPath) throw new Error('必须提供 --output')
  if (apply && argument('confirm') !== 'DELETE_LEGACY_EMBEDDINGS') {
    throw new Error('写库必须传入 --confirm=DELETE_LEGACY_EMBEDDINGS')
  }

  const prisma = new PrismaClient()
  try {
    const before = await prisma.knowledgeEmbedding.groupBy({
      by: ['embeddingModel', 'dimension'],
      _count: { _all: true },
      orderBy: [{ embeddingModel: 'asc' }, { dimension: 'asc' }],
    })
    const totalBefore = before.reduce((sum, row) => sum + row._count._all, 0)
    let deleted = 0
    if (apply) {
      const usableKbIds = (await prisma.knowledgeChunk.findMany({
        where: { document: { qualityStatus: { not: 3 } } },
        distinct: ['documentId'],
        select: { document: { select: { knowledgeBaseId: true } } },
      })).map(item => item.document.knowledgeBaseId)
      const uniqueUsableKbIds = [...new Set(usableKbIds)]
      await prisma.$transaction(async tx => {
        deleted = (await tx.knowledgeEmbedding.deleteMany()).count
        await tx.knowledgeBase.updateMany({ data: { embeddingStatus: 0 } })
        if (uniqueUsableKbIds.length > 0) {
          await tx.knowledgeBase.updateMany({
            where: { id: { in: uniqueUsableKbIds } },
            data: { embeddingStatus: 2 },
          })
        }
      }, { maxWait: 30_000, timeout: 600_000 })
    }
    const remaining = await prisma.knowledgeEmbedding.count()
    const report = {
      schemaVersion: 1,
      reportType: 'LEXICAL_RETRIEVAL_ACTIVATION',
      generatedAt: new Date().toISOString(),
      mode: apply ? 'apply' : 'dry-run',
      databaseBackup: backupPath,
      before: before.map(row => ({ model: row.embeddingModel, dimension: row.dimension, count: row._count._all })),
      totalBefore,
      deleted,
      remaining,
      status: apply ? (remaining === 0 && deleted === totalBefore ? 'PASS' : 'FAIL') : 'READY',
    }
    mkdirSync(dirname(outputPath), { recursive: true })
    writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`)
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
    if (report.status === 'FAIL') process.exitCode = 1
  } finally {
    await prisma.$disconnect()
  }
}

main().catch(error => {
  process.stderr.write(`${error.stack || error.message}\n`)
  process.exitCode = 1
})
