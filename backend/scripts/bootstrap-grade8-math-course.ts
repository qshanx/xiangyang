import { PrismaClient } from '@prisma/client'
import { CourseContentBindingService } from '../src/courses-admin/course-content-binding.service'
import { Grade8MathCourseBootstrap } from '../src/courses-admin/grade8-math-course-bootstrap'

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
  if (process.env.GRADE8_MATH_COURSE_BOOTSTRAP_ENABLED !== 'true') throw new Error('GRADE8_MATH_COURSE_BOOTSTRAP_DISABLED')
  const knowledgeBaseId = Number(argument('knowledge-base-id'))
  const actorId = Number(argument('actor-id'))
  const courseName = argument('course-name')
  const documentVersionRefs = (argument('document-version-refs') || '').split(',').filter(Boolean)
  if (!courseName) throw new Error('GRADE8_COURSE_INPUT_INVALID')
  const prisma = new PrismaClient()
  try {
    const bootstrap = new Grade8MathCourseBootstrap(prisma as any, new CourseContentBindingService(prisma))
    const result = await bootstrap.run({ knowledgeBaseId, actorId, courseName, documentVersionRefs })
    process.stdout.write(`${JSON.stringify(result)}\n`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'GRADE8_COURSE_BOOTSTRAP_FAILED'}\n`)
    process.exitCode = 1
  })
}
