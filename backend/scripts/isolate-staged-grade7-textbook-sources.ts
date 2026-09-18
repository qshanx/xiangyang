import 'dotenv/config'

import { PrismaClient } from '@prisma/client'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { StagedTextbookKnowledgeBaseIsolation } from '../src/courses-admin/staged-textbook-knowledge-base-isolation'

const STAGED_SOURCE_ROOT = '/data/xiangyang/backend/uploads/textbook_ingress/20260918-grade7'

const TARGETS = [
  { name: '【教材】七年级上册语文人教统编版（五·四学制）', subject: '语文' },
  { name: '【教材】七年级下册语文人教统编版（五·四学制）', subject: '语文' },
  { name: '【教材】七年级上册数学鲁教版（五·四学制）', subject: '数学' },
  { name: '【教材】七年级下册数学鲁教版（五·四学制）', subject: '数学' },
  { name: '【教材】七年级上册英语鲁教版（五·四学制）', subject: '英语' },
  { name: '【教材】七年级下册英语鲁教版（五·四学制）', subject: '英语' },
  { name: '【教材】七年级上册地理鲁教版（五·四学制）', subject: '地理' },
  { name: '【教材】七年级下册地理鲁教版（五·四学制）', subject: '地理' },
  { name: '【教材】七年级上册生物鲁教版（五·四学制）', subject: '生物' },
  { name: '【教材】七年级下册生物鲁教版（五·四学制）', subject: '生物' },
] as const

function argument(name: string) {
  const prefix = `--${name}=`
  return process.argv.slice(2).find(value => value.startsWith(prefix))?.slice(prefix.length)
}

async function main() {
  const prisma = new PrismaClient()
  const report: { isolated: Array<Record<string, unknown>>; failed: Array<Record<string, string>> } = { isolated: [], failed: [] }
  try {
    const isolation = new StagedTextbookKnowledgeBaseIsolation(prisma)
    for (const target of TARGETS) {
      try {
        const knowledgeBase = await prisma.knowledgeBase.findFirst({
          where: { name: target.name, grade: { name: '七年级' }, subject: { name: target.subject }, isActive: 1 },
          select: { id: true },
          orderBy: { id: 'asc' },
        })
        if (!knowledgeBase) throw new Error('STAGED_TEXTBOOK_KNOWLEDGE_BASE_NOT_FOUND')
        report.isolated.push(await isolation.run(knowledgeBase.id, STAGED_SOURCE_ROOT))
      } catch (error) {
        report.failed.push({ knowledgeBaseName: target.name, reason: error instanceof Error ? error.message : 'UNKNOWN_ERROR' })
      }
    }
  } finally {
    await prisma.$disconnect()
  }
  const output = JSON.stringify(report, null, 2)
  const reportPath = argument('report')
  if (reportPath) await writeFile(resolve(reportPath), `${output}\n`, 'utf8')
  process.stdout.write(`${output}\n`)
  if (report.isolated.length !== TARGETS.length || report.failed.length > 0) process.exitCode = 1
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : '教材知识库隔离失败'}\n`)
    process.exitCode = 1
  })
}
