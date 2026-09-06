import 'dotenv/config'

import { PrismaClient } from '@prisma/client'
import { readFile } from 'node:fs/promises'
import { CurriculumQuestionBankImportService } from '../src/courses-admin/curriculum-question-bank-import.service'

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
  const courseId = Number(argument('course-id'))
  const manifestPath = argument('manifest')
  if (!Number.isSafeInteger(courseId) || courseId < 1 || !manifestPath) {
    throw new Error('必须传入 --course-id=<正整数> 与 --manifest=<JSON>')
  }
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
  const prisma = new PrismaClient()
  try {
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { defaultKnowledgeBaseId: true },
    })
    if (!course?.defaultKnowledgeBaseId) throw new Error('课程没有绑定教材知识库')
    const knowledgeBase = await prisma.knowledgeBase.findUnique({
      where: { id: course.defaultKnowledgeBaseId },
      select: { createdById: true },
    })
    const actorId = knowledgeBase?.createdById
    if (typeof actorId !== 'number' || !Number.isSafeInteger(actorId) || actorId < 1) throw new Error('课程没有可用于受审核导入的教材管理员')
    const verifiedActorId = actorId
    const result = await new CurriculumQuestionBankImportService(prisma as any).import(courseId, verifiedActorId, manifest)
    process.stdout.write(`${JSON.stringify(result)}\n`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : '题库导入失败'}\n`)
    process.exitCode = 1
  })
}
