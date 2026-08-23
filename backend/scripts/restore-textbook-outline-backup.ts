import 'reflect-metadata'
import { PrismaClient } from '@prisma/client'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

function argument(name: string): string | undefined {
  const prefix = `--${name}=`
  return process.argv.find(value => value.startsWith(prefix))?.slice(prefix.length)
}

async function main() {
  const backupPath = resolve(argument('backup') || '')
  const execute = process.argv.includes('--execute')
  if (!backupPath || !existsSync(backupPath)) {
    throw new Error('必须传入存在的 --backup=<document-backup.json>')
  }
  const backupBytes = readFileSync(backupPath)
  const backupSha256 = createHash('sha256').update(backupBytes).digest('hex')
  const backup = JSON.parse(backupBytes.toString('utf8'))
  const documentId = Number(argument('document-id'))
  if (!Number.isInteger(documentId) || documentId < 1 || backup.document?.id !== documentId) {
    throw new Error(`备份文档 ID 与 --document-id 不一致: backup=${backup.document?.id} argument=${documentId}`)
  }
  if (execute && argument('confirm') !== `RESTORE-${documentId}`) {
    throw new Error(`执行恢复必须传入 --confirm=RESTORE-${documentId}`)
  }

  const prisma = new PrismaClient()
  try {
    const document = await prisma.knowledgeDocument.findUnique({
      where: { id: documentId },
      select: { id: true, fileName: true, fileHash: true },
    })
    if (!document) throw new Error(`文档 ${documentId} 不存在`)
    if (document.fileHash !== backup.document.fileHash) {
      throw new Error(`备份文件哈希与当前文档不一致: backup=${backup.document.fileHash} db=${document.fileHash}`)
    }

    const currentChunks = await prisma.knowledgeChunk.findMany({
      where: { documentId },
      select: { id: true, chunkIndex: true },
      orderBy: { chunkIndex: 'asc' },
    })
    const backupChunks: any[] = Array.isArray(backup.chunkMetadata) ? backup.chunkMetadata : []
    const currentChunkIds = new Set<number>(currentChunks.map(chunk => chunk.id))
    const backupChunkIds = new Set<number>(backupChunks.map(chunk => Number(chunk.id)))
    const missingCurrentChunks = [...backupChunkIds].filter(id => !currentChunkIds.has(id))
    const missingBackupChunks = [...currentChunkIds].filter(id => !backupChunkIds.has(id))
    if (missingCurrentChunks.length > 0 || missingBackupChunks.length > 0) {
      throw new Error(
        `备份与当前 chunk 集合不一致: db缺=${missingCurrentChunks.join(',')} backup缺=${missingBackupChunks.join(',')}`,
      )
    }

    const preflight = {
      status: execute ? 'RESTORE_READY' : 'RESTORE_DRY_RUN_PASSED',
      backupPath,
      backupSha256,
      documentId,
      fileName: document.fileName,
      fileHash: document.fileHash,
      outlineCount: backup.outlines.length,
      sectionCount: backup.outlines.reduce(
        (total: number, outline: any) => total + (outline.sections?.length || 0),
        0,
      ),
      chunkMetadataCount: backupChunks.length,
    }
    if (!execute) {
      console.log(JSON.stringify(preflight, null, 2))
      return
    }

    await prisma.$transaction(async tx => {
      await tx.documentOutline.deleteMany({ where: { documentId } })
      for (const outline of backup.outlines) {
        const restoredOutline = await tx.documentOutline.create({
          data: {
            documentId,
            chapterNo: outline.chapterNo,
            chapterLabel: outline.chapterLabel,
            chapterTitle: outline.chapterTitle,
            chunkStartIndex: outline.chunkStartIndex,
            chunkEndIndex: outline.chunkEndIndex,
            pageStart: outline.pageStart,
            pageEnd: outline.pageEnd,
            sourceText: outline.sourceText,
            confidence: outline.confidence,
            sortOrder: outline.sortOrder,
          },
        })
        if (outline.sections?.length) {
          await tx.documentSection.createMany({
            data: outline.sections.map((section: any) => ({
              outlineId: restoredOutline.id,
              sectionNo: section.sectionNo,
              sectionTitle: section.sectionTitle,
              pageNumber: section.pageNumber,
              sortOrder: section.sortOrder,
            })),
          })
        }
      }
      for (const chunk of backupChunks) {
        await tx.knowledgeChunk.update({
          where: { id: chunk.id },
          data: { metadata: chunk.metadata },
        })
      }
    })

    console.log(JSON.stringify({ ...preflight, status: 'RESTORED' }, null, 2))
  } finally {
    await prisma.$disconnect()
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
