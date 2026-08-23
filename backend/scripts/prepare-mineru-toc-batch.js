const { PrismaClient } = require('@prisma/client')
const { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } = require('node:fs')
const { basename, dirname, resolve } = require('node:path')

function argument(name) {
  const prefix = `--${name}=`
  return process.argv.find(value => value.startsWith(prefix))?.slice(prefix.length)
}

async function main() {
  const reportPath = resolve(argument('report') || '')
  if (!reportPath || !existsSync(reportPath)) {
    throw new Error('必须传入存在的 --report=<dry-run-report.json>')
  }
  const inputDir = resolve(argument('input-dir') || 'reports/mineru-staging/full-toc-input')
  const manifestPath = resolve(argument('manifest') || 'reports/mineru-staging/full-toc-manifest.json')
  const report = JSON.parse(readFileSync(reportPath, 'utf8'))
  const documentIds = report.results.map(result => result.documentId)
  const prisma = new PrismaClient()
  try {
    const documents = await prisma.knowledgeDocument.findMany({
      where: { id: { in: documentIds } },
      select: {
        id: true,
        fileName: true,
        filePath: true,
        fileHash: true,
        totalPages: true,
        knowledgeBaseId: true,
      },
      orderBy: { id: 'asc' },
    })
    const byHash = new Map()
    for (const document of documents) {
      const current = byHash.get(document.fileHash) || []
      current.push(document)
      byHash.set(document.fileHash, current)
    }

    mkdirSync(inputDir, { recursive: true })
    const sources = []
    for (const [fileHash, hashDocuments] of byHash.entries()) {
      let sourceFilePath = hashDocuments.find(document => existsSync(document.filePath))?.filePath
      if (!sourceFilePath) {
        const localCopy = await prisma.knowledgeDocument.findFirst({
          where: { fileHash },
          select: { filePath: true },
          orderBy: { id: 'desc' },
        })
        if (localCopy && existsSync(localCopy.filePath)) sourceFilePath = localCopy.filePath
      }
      const canonical = hashDocuments[0]
      if (!sourceFilePath) {
        sources.push({
          status: 'MISSING_SOURCE',
          fileHash,
          documentIds: hashDocuments.map(document => document.id),
          fileNames: hashDocuments.map(document => document.fileName),
        })
        continue
      }

      const linkName = `${canonical.id}-${fileHash.slice(0, 12)}.pdf`
      const linkPath = resolve(inputDir, linkName)
      if (!existsSync(linkPath)) symlinkSync(sourceFilePath, linkPath)
      sources.push({
        status: 'READY',
        fileHash,
        sourceFilePath,
        stagedFileName: linkName,
        sourceBaseName: basename(sourceFilePath),
        totalPages: canonical.totalPages,
        documentIds: hashDocuments.map(document => document.id),
        knowledgeBaseIds: [...new Set(hashDocuments.map(document => document.knowledgeBaseId))],
        fileNames: hashDocuments.map(document => document.fileName),
      })
    }

    const manifest = {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      sourceReport: reportPath,
      inputDir,
      summary: {
        documentCount: documents.length,
        uniqueHashCount: byHash.size,
        ready: sources.filter(source => source.status === 'READY').length,
        missing: sources.filter(source => source.status === 'MISSING_SOURCE').length,
      },
      sources,
    }
    mkdirSync(dirname(manifestPath), { recursive: true })
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2))
    console.log(JSON.stringify({ manifestPath, inputDir, summary: manifest.summary }, null, 2))
  } finally {
    await prisma.$disconnect()
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
