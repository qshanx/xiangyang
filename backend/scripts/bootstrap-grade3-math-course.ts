import 'dotenv/config'

import { PrismaClient } from '@prisma/client'
import { CourseContentBindingService } from '../src/courses-admin/course-content-binding.service'
import { Grade3MathCourseBootstrapService } from '../src/courses-admin/grade3-math-course-bootstrap.service'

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
  const courseName = argument('course-name') || '【教材】三年级上册数学·人教版'
  if (!Number.isSafeInteger(knowledgeBaseId) || knowledgeBaseId < 1) throw new Error('必须传入 --knowledge-base-id=<正整数>')

  const prisma = new PrismaClient()
  try {
    const knowledgeBase = await prisma.knowledgeBase.findUnique({
      where: { id: knowledgeBaseId },
      select: { id: true, createdById: true },
    })
    if (!knowledgeBase) throw new Error('知识库不存在')
    const bootstrap = new Grade3MathCourseBootstrapService(prisma as any, new CourseContentBindingService(prisma))
    const result = await bootstrap.run(knowledgeBase.id, courseName, knowledgeBase.createdById)
    process.stdout.write(`${JSON.stringify(result)}\n`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : '建课失败'}\n`)
    process.exitCode = 1
  })
}
