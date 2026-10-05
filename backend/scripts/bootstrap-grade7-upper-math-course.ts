import 'dotenv/config'

import { PrismaClient } from '@prisma/client'

type LessonPlan = { title: string; knowledgePoint: string }
type UnitPlan = { title: string; lessons: LessonPlan[] }

const KNOWLEDGE_BASE_NAME = '【教材】七年级上册数学鲁教版（五·四学制）'
const COURSE_NAME = '七年级上册数学·鲁教版（五·四学制）'
const LEGACY_UNIT_TITLE = '教材知识库'
const LEGACY_LESSON_TITLE = '教材导学'

// This is the accepted table of contents recorded in
// docs/教材识别-七八年级数学英语-待入库.md.  It intentionally creates only
// the course tree and knowledge-point catalogue; PDF source binding is a
// separate, later workflow.
export const grade7UpperMathCoursePlan: UnitPlan[] = [
  { title: '第一章 三角形', lessons: ['认识三角形', '图形的全等', '探索三角形全等的条件', '利用三角形全等测距离'].map(title => ({ title, knowledgePoint: title })) },
  { title: '第二章 轴对称', lessons: ['轴对称及其性质', '简单的轴对称图形', '利用轴对称进行设计'].map(title => ({ title, knowledgePoint: title })) },
  { title: '第三章 勾股定理', lessons: ['探索勾股定理', '一定是直角三角形吗', '勾股定理的应用举例'].map(title => ({ title, knowledgePoint: title })) },
  { title: '第四章 实数', lessons: ['无理数', '平方根与立方根', '用计算器开方', '实数'].map(title => ({ title, knowledgePoint: title })) },
  { title: '第五章 位置与坐标', lessons: ['确定位置', '平面直角坐标系', '轴对称与坐标变化'].map(title => ({ title, knowledgePoint: title })) },
  { title: '第六章 一次函数', lessons: ['函数', '认识一次函数', '一次函数的图象', '一次函数的应用'].map(title => ({ title, knowledgePoint: title })) },
  { title: '综合与实践', lessons: ['制作万花筒', '设计自己的运算程序（二）'].map(title => ({ title, knowledgePoint: title })) },
  { title: '总复习', lessons: [{ title: '总复习题', knowledgePoint: '总复习题' }] },
]

function applying() {
  return process.argv.includes('--apply')
}

function expectedLessons() {
  return grade7UpperMathCoursePlan.reduce((total, unit) => total + unit.lessons.length, 0)
}

function legacyTree(rows: Array<{ id: number; parentId: number | null; title: string; type: string }>) {
  const unit = rows.find(row => row.parentId === null && row.type === 'unit' && row.title === LEGACY_UNIT_TITLE)
  return !!unit && rows.length === 2 && rows.some(row => row.parentId === unit.id && row.type === 'lesson' && row.title === LEGACY_LESSON_TITLE)
}

async function main() {
  if (!applying()) throw new Error('GRADE7_UPPER_MATH_COURSE_APPLY_REQUIRED')
  const prisma = new PrismaClient()
  try {
    const result = await prisma.$transaction(async tx => {
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', 'grade7-upper-math-course-v1')
      const source = await tx.knowledgeBase.findFirst({
        where: { name: KNOWLEDGE_BASE_NAME, grade: { name: '七年级' }, subject: { name: '数学' }, isActive: 1, status: 1 },
        select: { id: true, gradeId: true, subjectId: true, textbookId: true, documents: { select: { id: true, totalChunks: true }, orderBy: { id: 'asc' } } },
        orderBy: { id: 'asc' },
      })
      if (!source || !source.gradeId || !source.subjectId || !source.documents.some(document => document.totalChunks > 0)) {
        throw new Error('GRADE7_UPPER_MATH_COURSE_RAG_NOT_READY')
      }

      let course = await tx.course.findFirst({
        where: { defaultKnowledgeBaseId: source.id, status: { not: 2 } },
        select: { id: true, name: true, status: true, chapters: { select: { id: true, parentId: true, title: true, type: true } } },
      })
      if (!course) {
        course = await tx.course.create({
          data: { name: COURSE_NAME, templateType: 'whole_book', gradeId: source.gradeId, subjectId: source.subjectId, textbookId: source.textbookId, defaultKnowledgeBaseId: source.id, status: 0, sortOrder: -97, description: '七年级上册数学教材学习课程；章节与知识点来自已验收的教材目录。' },
          select: { id: true, name: true, status: true, chapters: { select: { id: true, parentId: true, title: true, type: true } } },
        })
      }
      if (course.name !== COURSE_NAME) await tx.course.update({ where: { id: course.id }, data: { name: COURSE_NAME, sortOrder: -97 } })

      let rows = course.chapters
      if (legacyTree(rows)) {
        const chapterIds = rows.map(row => row.id)
        await tx.knowledgePoint.deleteMany({ where: { chapterId: { in: chapterIds } } })
        await tx.chapter.deleteMany({ where: { courseId: course.id } })
        rows = []
      }

      const existingUnits = rows.filter(row => row.parentId === null && row.type === 'unit')
      const existingLessons = rows.filter(row => row.parentId !== null && row.type === 'lesson')
      if (rows.length && (existingUnits.length !== grade7UpperMathCoursePlan.length || existingLessons.length !== expectedLessons())) {
        throw new Error('GRADE7_UPPER_MATH_COURSE_EXISTING_TREE_DRIFT')
      }

      const lessonIds: number[] = []
      for (const [unitOrder, unitPlan] of grade7UpperMathCoursePlan.entries()) {
        let unit = existingUnits.find(row => row.title === unitPlan.title)
        if (!unit) unit = await tx.chapter.create({ data: { courseId: course.id, title: unitPlan.title, type: 'unit', sortOrder: unitOrder }, select: { id: true, parentId: true, title: true, type: true } })
        for (const [lessonOrder, lessonPlan] of unitPlan.lessons.entries()) {
          let lesson = existingLessons.find(row => row.parentId === unit!.id && row.title === lessonPlan.title)
          if (!lesson) lesson = await tx.chapter.create({
            data: { courseId: course.id, parentId: unit.id, title: lessonPlan.title, type: 'lesson', sortOrder: lessonOrder, durationMinutes: 45, content: `本课学习主题：${lessonPlan.title}。\n\n可在 AI 学习教练中基于本册数学教材继续学习。` },
            select: { id: true, parentId: true, title: true, type: true },
          })
          lessonIds.push(lesson.id)
          const points = await tx.knowledgePoint.findMany({ where: { chapterId: lesson.id }, select: { id: true, name: true }, orderBy: { sortOrder: 'asc' } })
          if (!points.length) await tx.knowledgePoint.create({ data: { chapterId: lesson.id, name: lessonPlan.knowledgePoint, description: `对应教材课时：${lessonPlan.title}。`, difficulty: 1, sortOrder: 0 } })
          else if (points.length !== 1 || points[0].name !== lessonPlan.knowledgePoint) throw new Error('GRADE7_UPPER_MATH_COURSE_KNOWLEDGE_POINT_DRIFT')
        }
      }
      const knowledgePoints = await tx.knowledgePoint.count({ where: { chapterId: { in: lessonIds } } })
      if (lessonIds.length !== expectedLessons() || knowledgePoints !== expectedLessons()) throw new Error('GRADE7_UPPER_MATH_COURSE_COUNT_MISMATCH')
      await tx.course.update({ where: { id: course.id }, data: { status: 1, defaultKnowledgeBaseId: source.id } })
      return { courseId: course.id, knowledgeBaseId: source.id, units: grade7UpperMathCoursePlan.length, lessons: lessonIds.length, knowledgePoints }
    })
    process.stdout.write(`${JSON.stringify({ action: 'grade7_upper_math_course_bootstrap', ...result })}\n`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'GRADE7_UPPER_MATH_COURSE_FAILED'}\n`)
    process.exitCode = 1
  })
}
