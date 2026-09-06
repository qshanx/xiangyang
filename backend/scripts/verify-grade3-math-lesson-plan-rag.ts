import 'dotenv/config'

import { Logger } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { EmbeddingService } from '../src/rag/embedding.service'
import { RetrievalService } from '../src/rag/retrieval.service'
import { OutlineService } from '../src/outline/outline.service'

const cases = [
  { chapter: 1, question: '观察物体时从不同位置看到的图形有什么不同？' },
  { chapter: 2, question: '没有括号的混合运算顺序是什么？' },
  { chapter: 3, question: '毫米、分米和千米之间的进率是什么？' },
  { chapter: 4, question: '曹冲称象用了什么方法？' },
  { chapter: 5, question: '多位数乘一位数怎样笔算？' },
  { chapter: 6, question: '数字编码可以表示哪些信息？' },
  { chapter: 7, question: '线段、射线和直线有什么特点？' },
  { chapter: 8, question: '同分母分数怎样相加减？' },
  { chapter: 9, question: '复习时怎样整理数与运算？' },
]

function argument(name: string): string | undefined {
  const values = process.argv.slice(2)
  const prefix = `--${name}=`
  const inline = values.find(value => value.startsWith(prefix))
  if (inline) return inline.slice(prefix.length)
  const index = values.indexOf(`--${name}`)
  const separated = index === -1 ? undefined : values[index + 1]
  return separated && !separated.startsWith('--') ? separated : undefined
}

async function main() {
  const knowledgeBaseId = Number(argument('knowledge-base-id'))
  if (!Number.isSafeInteger(knowledgeBaseId) || knowledgeBaseId < 1) throw new Error('必须传入 --knowledge-base-id=<正整数>')

  process.env.DOCUMENT_VERSION_RETRIEVAL_READ = 'enabled'
  Logger.overrideLogger(false)
  const prisma = new PrismaClient()
  try {
    const documents = await prisma.knowledgeDocument.findMany({
      where: { knowledgeBaseId, fileName: { startsWith: '【第' }, chunkStatus: 2 },
      select: { id: true, fileName: true },
    })
    const byChapter = new Map<number, number[]>()
    for (const document of documents) {
      const chapter = Number(document.fileName.match(/^【第(\d+)章】/)?.[1])
      if (Number.isSafeInteger(chapter)) byChapter.set(chapter, [...(byChapter.get(chapter) || []), document.id])
    }
    const embedding = new EmbeddingService(prisma, undefined, { provider: 'lexical', model: 'lexical-bigram-v1', dimension: 1024 })
    const retrieval = new RetrievalService(prisma, embedding, new OutlineService(prisma))
    const results = [] as Array<{ chapter: number; passed: boolean; hitCount: number }>
    for (const item of cases) {
      const documentIds = byChapter.get(item.chapter) || []
      const hits = documentIds.length ? await retrieval.retrieve(item.question, [knowledgeBaseId], 1, documentIds) : []
      results.push({ chapter: item.chapter, passed: hits.some(hit => documentIds.includes(hit.documentId)), hitCount: hits.length })
    }
    const ready = await embedding.areKnowledgeBasesReady([knowledgeBaseId])
    const report = { mode: 'lexical', ready, documents: documents.length, results, passed: ready && results.every(item => item.passed) }
    process.stdout.write(`${JSON.stringify(report)}\n`)
    if (!report.passed) process.exitCode = 1
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : '教案 RAG 验收失败'}\n`)
    process.exitCode = 1
  })
}
