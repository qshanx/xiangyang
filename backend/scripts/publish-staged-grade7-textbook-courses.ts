import 'dotenv/config'

import { PrismaClient } from '@prisma/client'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { StagedTextbookCourseBootstrap } from '../src/courses-admin/staged-textbook-course-bootstrap'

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
  const report: { published: Array<Record<string, unknown>>; failed: Array<Record<string, string>> } = { published: [], failed: [] }
  try {
    const bootstrap = new StagedTextbookCourseBootstrap(prisma)
    for (const [index, target] of TARGETS.entries()) {
      try {
        const source = await prisma.knowledgeBase.findFirst({
          where: { name: target.name, grade: { name: '七年级' }, subject: { name: target.subject }, status: 1, isActive: 1 },
          select: { id: true },
          orderBy: { id: 'asc' },
        })
        if (!source) throw new Error('STAGED_TEXTBOOK_KNOWLEDGE_BASE_NOT_READY')
        const result = await bootstrap.run(
          source.id,
          target.name.replace(/^【教材】\s*/, ''),
          -100 + index,
          STAGED_SOURCE_ROOT,
          { allowUnstructuredFallback: true },
        )
        if (result.units < 1 || result.lessons < 1) throw new Error('STAGED_TEXTBOOK_COURSE_PUBLICATION_INVALID')
        report.published.push({ knowledgeBaseId: source.id, knowledgeBaseName: target.name, ...result })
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
  if (report.published.length !== TARGETS.length || report.failed.length > 0) process.exitCode = 1
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : '教材课程发布失败'}\n`)
    process.exitCode = 1
  })
}
