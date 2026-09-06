import 'dotenv/config'

import { Logger } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { EmbeddingService } from '../src/rag/embedding.service'
import { RetrievalService } from '../src/rag/retrieval.service'
import { OutlineService } from '../src/outline/outline.service'

type Case = { key: string; question: string; pageStart: number; pageEnd: number }

const cases: Case[] = [
  { key: 'unit_1', question: '从不同位置观察物体时，看到的图形有什么不同？', pageStart: 6, pageEnd: 10 },
  { key: 'unit_2', question: '混合运算应该按照什么顺序计算？', pageStart: 11, pageEnd: 24 },
  { key: 'unit_3', question: '毫米、分米和千米之间怎样换算？', pageStart: 25, pageEnd: 35 },
  { key: 'practice_1', question: '曹冲称象的故事使用了什么思考方法？', pageStart: 36, pageEnd: 43 },
  { key: 'unit_4', question: '多位数乘一位数怎样计算？', pageStart: 44, pageEnd: 61 },
  { key: 'practice_2', question: '数字编码能够表示哪些信息？', pageStart: 62, pageEnd: 65 },
  { key: 'unit_5', question: '线段、直线和射线有什么特点？', pageStart: 66, pageEnd: 77 },
  { key: 'unit_6', question: '分数的初步认识包括什么？', pageStart: 78, pageEnd: 96 },
  { key: 'unit_7', question: '本册复习与关联怎样整理数与运算？', pageStart: 97, pageEnd: 108 },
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

function overlaps(result: { pageStart?: number; pageEnd?: number }, target: Case) {
  const start = result.pageStart
  const end = result.pageEnd ?? start
  return Number.isInteger(start) && Number.isInteger(end) && start! <= target.pageEnd && end! >= target.pageStart
}

async function main() {
  const knowledgeBaseId = Number(argument('knowledge-base-id'))
  const documentId = Number(argument('document-id'))
  if (!Number.isSafeInteger(knowledgeBaseId) || knowledgeBaseId < 1 || !Number.isSafeInteger(documentId) || documentId < 1) {
    throw new Error('必须传入 --knowledge-base-id=<正整数> 与 --document-id=<正整数>')
  }
  process.env.DOCUMENT_VERSION_RETRIEVAL_READ = 'enabled'
  Logger.overrideLogger(false)
  const prisma = new PrismaClient()
  try {
    const embedding = new EmbeddingService(prisma, undefined, { provider: 'lexical', model: 'lexical-bigram-v1', dimension: 1024 })
    const retrieval = new RetrievalService(prisma, embedding, new OutlineService(prisma))
    const results = [] as Array<{ key: string; passed: boolean; hits: Array<{ documentId: number; pageStart?: number; pageEnd?: number; sectionCode?: string }> }>
    for (const item of cases) {
      const hits = await retrieval.retrieve(item.question, [knowledgeBaseId], 3, [documentId])
      const publicHits = hits.map(hit => ({ documentId: hit.documentId, pageStart: hit.pageStart, pageEnd: hit.pageEnd, sectionCode: hit.sectionCode }))
      results.push({ key: item.key, passed: publicHits.some(hit => hit.documentId === documentId && overlaps(hit, item)), hits: publicHits })
    }
    const missing = await retrieval.retrieve('本教材是否介绍量子纠缠函数？', [knowledgeBaseId], 3, [documentId])
    const missingPassed = missing.length === 0
    const ready = await embedding.areKnowledgeBasesReady([knowledgeBaseId])
    const report = { mode: 'lexical', ready, results, missingPassed, missingHitCount: missing.length, passed: ready && missingPassed && results.every(item => item.passed) }
    process.stdout.write(`${JSON.stringify(report)}\n`)
    if (!report.passed) process.exitCode = 1
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'RAG 验收失败'}\n`)
    process.exitCode = 1
  })
}
