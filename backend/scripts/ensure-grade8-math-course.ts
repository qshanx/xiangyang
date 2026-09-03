import 'dotenv/config'

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PrismaClient } from '@prisma/client'
import { CourseContentBindingService } from '../src/courses-admin/course-content-binding.service'
import { Grade8MathCourseBootstrapService } from '../src/courses-admin/grade8-math-course-bootstrap.service'
import { parseRequest } from './grade8-math-legacy-backfill'

function argument(name: string): string | undefined {
  const prefix = `--${name}=`
  const inline = process.argv.find(value => value.startsWith(prefix))
  if (inline) return inline.slice(prefix.length)
  const index = process.argv.indexOf(`--${name}`)
  const value = index === -1 ? undefined : process.argv[index + 1]
  return value && !value.startsWith('--') ? value : undefined
}

async function main() {
  const requestPath = argument('request-file')
  if (!requestPath) throw new Error('GRADE8_MATH_COURSE_REQUEST_REQUIRED')
  const request = parseRequest(JSON.parse(readFileSync(resolve(requestPath), 'utf8')))
  if (request.mode !== 'apply') throw new Error('GRADE8_MATH_COURSE_APPLY_REQUIRED')

  const prisma = new PrismaClient()
  try {
    const knowledgeBase = await prisma.knowledgeBase.findUnique({
      where: { id: request.knowledgeBaseId },
      select: { id: true, name: true },
    })
    if (!knowledgeBase) throw new Error('GRADE8_MATH_COURSE_KNOWLEDGE_BASE_NOT_FOUND')

    // The deployment is a controlled migration, not an impersonated browser
    // action.  Attribute resulting immutable bindings to the system's active
    // super administrator, and fail closed if that accountable owner is absent.
    const actor = await prisma.user.findFirst({
      where: { status: 1, roles: { some: { role: { name: 'admin_super' } } } },
      select: { id: true },
      orderBy: { id: 'asc' },
    })
    if (!actor) throw new Error('GRADE8_MATH_COURSE_OWNER_NOT_FOUND')

    const courseName = `【教材】${knowledgeBase.name.replace(/^【教材】/, '')}`
    const result = await new Grade8MathCourseBootstrapService(
      prisma,
      new CourseContentBindingService(prisma),
    ).run(knowledgeBase.id, courseName, actor.id)

    const [course, lessonCount, bindingCount] = await Promise.all([
      prisma.course.findUnique({ where: { id: result.courseId }, select: { id: true, status: true, defaultKnowledgeBaseId: true } }),
      prisma.chapter.count({ where: { courseId: result.courseId, type: 'lesson' } }),
      (prisma as any).courseContentScopeBinding.count({ where: { lesson: { courseId: result.courseId }, status: 'active' } }),
    ])
    if (!course || course.status !== 1 || course.defaultKnowledgeBaseId !== knowledgeBase.id || lessonCount < 1 || bindingCount !== lessonCount) {
      throw new Error('GRADE8_MATH_COURSE_PUBLICATION_INVALID')
    }
    process.stdout.write(`${JSON.stringify({ status: 'published', courseId: course.id, lessons: lessonCount, bindings: bindingCount })}\n`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'GRADE8_MATH_COURSE_FAILED'}\n`)
    process.exitCode = 1
  })
}
