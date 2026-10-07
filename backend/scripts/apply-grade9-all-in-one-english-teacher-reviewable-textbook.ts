import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { config } from 'dotenv'
import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'

const SOURCE_SHA256 = '383051f1fbed0db9898105940cb335b46c0b3fe2261ab1b874e39725aed73c81'
const SOURCE_PAGE_COUNT = 222
const KNOWLEDGE_BASE_ID = 73
const COURSE_ID = 81
const TEXTBOOK_ID = 2
const SOURCE_NAME = '鲁教版 英语 九年级全一册高清电子课本.pdf'
const COURSE_NAME = '九年级全一册英语鲁教版（五·四学制）'
const PLACEHOLDER_UNIT = '教材知识库'
const PLACEHOLDER_LESSON = '教材导学'

function option(name: string) {
  const prefix = `--${name}=`
  const inline = process.argv.find(value => value.startsWith(prefix))
  if (inline) return inline.slice(prefix.length)
  const index = process.argv.indexOf(`--${name}`)
  const value = index < 0 ? undefined : process.argv[index + 1]
  return value && !value.startsWith('--') ? value : undefined
}

function digest(value: Buffer | string) { return createHash('sha256').update(value).digest('hex') }

async function atomicWrite(path: string, value: string) {
  const temporary = `${path}.${process.pid}.tmp`
  await writeFile(temporary, value, { encoding: 'utf8', flag: 'wx', mode: 0o600 })
  await rename(temporary, path)
}

function teacherReviewBody(title: string, pageStart: number, pageEnd: number) {
  return `教材正文已接入 AI 教练；知识点细化待教师复核。\n原书物理页：${pageStart}${pageEnd > pageStart ? `–${pageEnd}` : ''}\n对应栏目：${title}`
}

async function main() {
  if (!process.argv.includes('--apply')) throw new Error('GRADE9_ALL_IN_ONE_ENGLISH_APPLY_REQUIRED')
  const projectRoot = resolve(option('project-root') || '..')
  const envFile = resolve(option('staging-env') || join(projectRoot, '.local-staging/backend.env'))
  if (config({ path: envFile, override: true }).error) throw new Error('GRADE9_ALL_IN_ONE_ENGLISH_STAGING_ENV_MISSING')
  const sourceRoot = process.env.DOCUMENT_VERSION_SOURCE_ROOT
  const incomingRoot = process.env.DOCUMENT_VERSION_SOURCE_INCOMING_ROOT
  const databaseUrl = process.env.DATABASE_URL
  if (!sourceRoot || !incomingRoot || !databaseUrl || !databaseUrl.startsWith('postgresql://xiangyang_staging@127.0.0.1:') || !databaseUrl.includes('/xiangyang_staging?')) throw new Error('GRADE9_ALL_IN_ONE_ENGLISH_STAGING_ONLY')
  const sourcePath = resolve(option('source') || '')
  const manifestPath = resolve(option('manifest') || '')
  const backupPath = resolve(option('backup') || '')
  if (!option('source') || !option('manifest') || !option('backup')) throw new Error('GRADE9_ALL_IN_ONE_ENGLISH_INPUT_REQUIRED')
  const [sourceBytes, manifestBytes] = await Promise.all([readFile(sourcePath), readFile(manifestPath)])
  if (digest(sourceBytes) !== SOURCE_SHA256) throw new Error('GRADE9_ALL_IN_ONE_ENGLISH_SOURCE_HASH_INVALID')
  let manifest: any
  try { manifest = JSON.parse(manifestBytes.toString('utf8')) } catch { throw new Error('GRADE9_ALL_IN_ONE_ENGLISH_MANIFEST_INVALID') }
  if (manifest?.schemaVersion !== 1 || manifest?.source?.sha256 !== SOURCE_SHA256 || manifest?.source?.pageCount !== SOURCE_PAGE_COUNT
    || manifest?.source?.grade !== 9 || manifest?.source?.subject !== 'english' || manifest?.source?.volume !== 'all-in-one'
    || manifest?.review?.status !== 'pending' || !Array.isArray(manifest?.pages) || manifest.pages.length !== SOURCE_PAGE_COUNT
    || !Array.isArray(manifest?.outline) || manifest.outline.length !== 20) throw new Error('GRADE9_ALL_IN_ONE_ENGLISH_MANIFEST_SCOPE_INVALID')
  const expectedOutlines = manifest.outline.map((entry: any, index: number) => {
    if (!entry || entry.chapterNo !== index + 1 || typeof entry.chapterLabel !== 'string' || typeof entry.chapterTitle !== 'string'
      || !Number.isSafeInteger(entry.pageStart) || !Number.isSafeInteger(entry.pageEnd) || entry.pageStart < 1 || entry.pageEnd < entry.pageStart
      || !Array.isArray(entry.sections) || entry.sections.length !== 1 || !entry.sections[0]?.sectionRef && !entry.sections[0]?.sectionCode) throw new Error(`GRADE9_ALL_IN_ONE_ENGLISH_OUTLINE_INVALID:${index + 1}`)
    return entry
  })
  await mkdir(dirname(backupPath), { recursive: true, mode: 0o700 })
  const importId = `grade9-all-in-one-english-${Date.now()}`
  await mkdir(incomingRoot, { recursive: true, mode: 0o700 })
  // `sectionNo` is a database identifier (varchar(20)), while the original
  // candidate keeps human-readable appendix codes such as
  // `vocabulary_in_each_unit`.  There is exactly one section per outline here;
  // retain the original code as evidence and compact only that internal key.
  const runtimeManifest = structuredClone(manifest)
  for (const entry of runtimeManifest.outline) {
    const section = entry.sections[0]
    if (section.sectionNo.length > 20) section.sectionNo = 'content'
  }
  const incomingSource = join(incomingRoot, `${importId}.pdf`)
  const incomingManifest = join(incomingRoot, `${importId}.json`)
  await Promise.all([copyFile(sourcePath, incomingSource), writeFile(incomingManifest, `${JSON.stringify(runtimeManifest)}\n`, { encoding: 'utf8', flag: 'wx', mode: 0o600 })])
  const [{ DatabaseModule }, { KnowledgeAdminModule }, { VerifiedTextbookImportService }, { CourseContentBindingService }, { Grade8MathCourseBootstrap }] = await Promise.all([
    import('../src/database/database.module'),
    import('../src/knowledge-admin/knowledge-admin.module'),
    import('../src/knowledge-admin/verified-textbook-import.service'),
    import('../src/courses-admin/course-content-binding.service'),
    import('../src/courses-admin/grade8-math-course-bootstrap'),
  ])
  @Module({ imports: [ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }), DatabaseModule, KnowledgeAdminModule] })
  class Grade9AllInOneEnglishModule {}
  const app = await NestFactory.createApplicationContext(Grade9AllInOneEnglishModule, { logger: ['error', 'warn'] })
  try {
    const prisma: any = app.get('PRISMA')
    const identity = (await prisma.$queryRawUnsafe('SELECT current_database() AS database, inet_server_addr()::text AS host'))[0]
    if (identity?.database !== 'xiangyang_staging' || !['127.0.0.1', '127.0.0.1/32'].includes(identity?.host)) throw new Error('GRADE9_ALL_IN_ONE_ENGLISH_DATABASE_IDENTITY_INVALID')
    const before = await prisma.$transaction(async (tx: any) => {
      const [knowledgeBase, course] = await Promise.all([
        tx.knowledgeBase.findUnique({ where: { id: KNOWLEDGE_BASE_ID }, select: { id: true, name: true, isActive: true, gradeId: true, subjectId: true, textbookId: true, createdById: true } }),
        tx.course.findUnique({ where: { id: COURSE_ID }, select: { id: true, name: true, status: true, gradeId: true, subjectId: true, textbookId: true, defaultKnowledgeBaseId: true, templateType: true, chapters: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: { id: true, title: true, type: true, parentId: true, sortOrder: true, knowledgePoints: { select: { id: true, name: true, description: true, textbookReview: { select: { knowledgePointId: true } }, questions: { select: { questionId: true } }, children: { select: { id: true } } } }, contentScopeBindings: { select: { id: true } } } } } }),
      ])
      if (!knowledgeBase || knowledgeBase.name !== '鲁教版 英语 九年级全一册高清电子课本' || knowledgeBase.isActive !== 1 || knowledgeBase.gradeId !== 8 || knowledgeBase.subjectId !== 3 || !knowledgeBase.createdById || ![null, TEXTBOOK_ID].includes(knowledgeBase.textbookId)) throw new Error('GRADE9_ALL_IN_ONE_ENGLISH_KNOWLEDGE_BASE_INVALID')
      if (!course || !['鲁教版 英语 九年级全一册高清电子课本', COURSE_NAME].includes(course.name) || course.gradeId !== 8 || course.subjectId !== 3 || course.defaultKnowledgeBaseId !== KNOWLEDGE_BASE_ID || course.templateType !== 'whole_book' || ![null, TEXTBOOK_ID].includes(course.textbookId)) throw new Error('GRADE9_ALL_IN_ONE_ENGLISH_COURSE_INVALID')
      const placeholderPoint = course.chapters[1]?.knowledgePoints[0]
      const placeholder = course.chapters.length === 2 && course.chapters[0]?.type === 'unit' && course.chapters[0]?.title === PLACEHOLDER_UNIT
        && course.chapters[1]?.type === 'lesson' && course.chapters[1]?.title === PLACEHOLDER_LESSON && course.chapters.every((chapter: any) => chapter.contentScopeBindings.length === 0)
        && course.chapters[0]?.knowledgePoints.length === 0 && course.chapters[1]?.knowledgePoints.length === 1
        && placeholderPoint?.name === PLACEHOLDER_LESSON && placeholderPoint?.description === '由教材目录生成的学习主题。'
        && !placeholderPoint.textbookReview && placeholderPoint.questions.length === 0 && placeholderPoint.children.length === 0
      const emptyPrepared = course.name === COURSE_NAME && course.textbookId === TEXTBOOK_ID && course.chapters.length === 0
      const alreadyPrepared = course.name === COURSE_NAME && course.textbookId === TEXTBOOK_ID && course.chapters.length === expectedOutlines.length * 2
      if (!placeholder && !emptyPrepared && !alreadyPrepared) throw new Error('GRADE9_ALL_IN_ONE_ENGLISH_COURSE_NOT_SAFE_TO_REPLACE')
      const existingPdf = await tx.knowledgeDocument.findFirst({ where: { knowledgeBaseId: KNOWLEDGE_BASE_ID, fileType: 'pdf', fileHash: SOURCE_SHA256 }, select: { id: true } })
      return { knowledgeBase, course, placeholder, alreadyPrepared, existingPdfDocumentId: existingPdf?.id }
    }, { isolationLevel: 'RepeatableRead' })
    await atomicWrite(backupPath, `${JSON.stringify({ schemaVersion: 1, action: 'grade9_all_in_one_english_teacher_reviewable_textbook', createdAt: new Date().toISOString(), source: { sha256: SOURCE_SHA256, pageCount: SOURCE_PAGE_COUNT, manifestSha256: digest(manifestBytes) }, before: { knowledgeBase: { id: before.knowledgeBase.id, textbookId: before.knowledgeBase.textbookId }, course: { id: before.course.id, name: before.course.name, textbookId: before.course.textbookId, status: before.course.status, chapters: before.course.chapters.map((chapter: any) => ({ id: chapter.id, title: chapter.title, type: chapter.type, parentId: chapter.parentId, sortOrder: chapter.sortOrder })) } } }, null, 2)}\n`)
    const importer = app.get(VerifiedTextbookImportService)
    const [sourceStats, manifestStats] = await Promise.all([stat(incomingSource), stat(incomingManifest)])
    const imported = await importer.importTeacherReviewable({
      knowledgeBaseId: KNOWLEDGE_BASE_ID,
      actorId: before.knowledgeBase.createdById,
      source: { path: incomingSource, originalname: SOURCE_NAME, size: sourceStats.size } as Express.Multer.File,
      manifest: { path: incomingManifest, originalname: basename(manifestPath), size: manifestStats.size } as Express.Multer.File,
      ...(before.existingPdfDocumentId ? { targetDocumentId: before.existingPdfDocumentId } : {}),
    })
    if (imported.status !== 'ready' || !imported.versionRef) throw new Error('GRADE9_ALL_IN_ONE_ENGLISH_VERSION_NOT_READY')
    await prisma.$transaction(async (tx: any) => {
      const course = await tx.course.findUnique({ where: { id: COURSE_ID }, include: { chapters: { select: { id: true, type: true, parentId: true, knowledgePoints: { select: { id: true, name: true, description: true, textbookReview: { select: { knowledgePointId: true } }, questions: { select: { questionId: true } }, children: { select: { id: true } } } }, contentScopeBindings: { select: { id: true } } } } } })
      if (!course) throw new Error('GRADE9_ALL_IN_ONE_ENGLISH_COURSE_MISSING')
      const placeholderPoint = course.chapters.find((chapter: any) => chapter.type === 'lesson')?.knowledgePoints[0]
      const placeholder = course.chapters.length === 2 && course.chapters.every((chapter: any) => chapter.contentScopeBindings.length === 0)
        && course.chapters.find((chapter: any) => chapter.type === 'unit')?.knowledgePoints.length === 0
        && placeholderPoint?.name === PLACEHOLDER_LESSON && placeholderPoint?.description === '由教材目录生成的学习主题。'
        && !placeholderPoint.textbookReview && placeholderPoint.questions.length === 0 && placeholderPoint.children.length === 0
      if (placeholder) {
        await tx.knowledgePoint.delete({ where: { id: placeholderPoint.id } })
        await tx.chapter.deleteMany({ where: { courseId: COURSE_ID, type: 'lesson' } })
        await tx.chapter.deleteMany({ where: { courseId: COURSE_ID, type: 'unit' } })
      }
      await tx.knowledgeBase.update({ where: { id: KNOWLEDGE_BASE_ID }, data: { textbookId: TEXTBOOK_ID, parseStatus: 2, embeddingStatus: 2, description: '九年级全一册英语原书已接入教材与 AI 教练；内容和知识点仍可在教师复核页持续纠错。' } })
      await tx.course.update({ where: { id: COURSE_ID }, data: { name: COURSE_NAME, textbookId: TEXTBOOK_ID, status: 1, description: '九年级全一册英语教材与 AI 教练课程；每节原书来源可打开，知识点细化待教师复核。' } })
    }, { isolationLevel: 'Serializable' })
    const bootstrap = new Grade8MathCourseBootstrap(prisma, new CourseContentBindingService(prisma))
    const courseReceipt = await bootstrap.run({ knowledgeBaseId: KNOWLEDGE_BASE_ID, documentVersionRefs: [imported.versionRef], courseName: COURSE_NAME, actorId: before.knowledgeBase.createdById, courseStatus: 1 })
    if (courseReceipt.courseId !== COURSE_ID || courseReceipt.units !== expectedOutlines.length || courseReceipt.lessons !== expectedOutlines.length) throw new Error('GRADE9_ALL_IN_ONE_ENGLISH_BOOTSTRAP_INVALID')
    const points = await prisma.$transaction(async (tx: any) => {
      const lessons = await tx.chapter.findMany({ where: { courseId: COURSE_ID, type: 'lesson' }, orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], select: { id: true, title: true, sortOrder: true, knowledgePoints: { select: { id: true, name: true, description: true } } } })
      if (lessons.length !== expectedOutlines.length) throw new Error('GRADE9_ALL_IN_ONE_ENGLISH_LESSON_COUNT_INVALID')
      let created = 0
      for (const [index, lesson] of lessons.entries()) {
        const outline = expectedOutlines[index]
        const name = `${outline.chapterLabel} ${outline.chapterTitle}｜教材内容待复核`
        const description = teacherReviewBody(lesson.title, outline.pageStart, outline.pageEnd)
        if (lesson.knowledgePoints.length === 0) {
          const point = await tx.knowledgePoint.create({ data: { chapterId: lesson.id, name, description, difficulty: 1, sortOrder: 0 }, select: { id: true } })
          await tx.auditLog.create({ data: { userId: before.knowledgeBase.createdById, auditType: 'textbook_review_import', targetType: 'knowledge_point', targetId: point.id, action: 'g9_english_pending_anchor', beforeValue: null, afterValue: { lessonId: lesson.id, documentVersionRef: imported.versionRef, sourceSha256: SOURCE_SHA256, pageStart: outline.pageStart, pageEnd: outline.pageEnd, scoreable: false, reviewStatus: 'pending_human_review' }, ipAddress: 'server' } })
          created += 1
        } else if (lesson.knowledgePoints.length !== 1 || lesson.knowledgePoints[0].name !== name || lesson.knowledgePoints[0].description !== description) {
          throw new Error('GRADE9_ALL_IN_ONE_ENGLISH_KNOWLEDGE_POINT_CONFLICT')
        }
      }
      return { total: lessons.length, created }
    }, { isolationLevel: 'Serializable' })
    process.stdout.write(`${JSON.stringify({ action: 'grade9_all_in_one_english_teacher_reviewable_import', knowledgeBaseId: KNOWLEDGE_BASE_ID, documentId: imported.documentId, documentVersionRef: imported.versionRef, courseId: courseReceipt.courseId, units: courseReceipt.units, lessons: courseReceipt.lessons, knowledgePoints: points.total, createdKnowledgePoints: points.created, sourceSha256: SOURCE_SHA256, sourcePageCount: SOURCE_PAGE_COUNT, reviewStatus: 'pending_human_review', scoreableQuestions: 0, aiCoach: 'enabled_via_published_course_and_active_ready_source' })}\n`)
  } finally {
    await unlink(incomingSource).catch(() => undefined)
    await unlink(incomingManifest).catch(() => undefined)
    await app.close()
  }
}

if (require.main === module) {
  main().catch(error => {
    process.stderr.write(`${error instanceof Error ? error.message : 'GRADE9_ALL_IN_ONE_ENGLISH_IMPORT_FAILED'}\n`)
    process.exitCode = 1
  })
}
