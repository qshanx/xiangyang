/**
 * Local-only three-role demo identity.
 *
 * This command deliberately refuses every database except the dedicated demo
 * database so it cannot be used against a developer or production database.
 */
import { PrismaClient } from '@prisma/client'
import * as bcrypt from 'bcryptjs'
import { createHash, randomUUID } from 'node:crypto'
import { encrypt } from '../src/common/crypto.util'
import { PrismaGuardianRelationChanges } from '../src/learning-core/access/adapters/prisma/prisma-guardian-relation-changes'
import { canonicalReviewedQuestionContentHash } from '../src/learning-core/content/implementation/reviewed-question-content'

const DEMO_DATABASE = 'xiangyang_demo_1900'
const DEMO_CONFIRMATION = 'three-role-auth-1900'
const DEMO_USERNAME = 'demo-1900'
const DEMO_PASSWORD = 'Demo1900!'
const DEMO_PARENT_USERNAME = 'demo-parent-1900'
const DEMO_PARENT_PASSWORD = 'DemoParent1900!'
const DEMO_PARENT_RELATIONSHIP_LABEL = 'mother'
const DEMO_RELATION_OCCURRED_AT = '2026-08-30T10:00:00.000Z'
const DEMO_TASK_SOURCE_ID = 1900
const DEMO_TASK_DATE = new Date('2026-08-30T00:00:00.000Z')
const DEMO_MODEL_NAME = '本地演示 Gemma 4'
const DEMO_MODEL_ALIAS = 'ollama:gemma4:latest'
const DEMO_KNOWLEDGE_BASE_NAME = '19:00 演示数学知识库'
const DEMO_DOCUMENT_HASH = '15a998d88b7352ffb95a7f601d78e21dc14a04ac965104dce5dc9f4bc2b97284'
const DEMO_CHUNK_CONTENT = '加法基础：2+3=5'
const DEMO_COURSE_NAME = '19:00 演示数学课程'
const DEMO_LESSON_TITLE = '加法基础'
const DEMO_KNOWLEDGE_POINT_NAME = '两位数加法'
const DEMO_PROJECT_NAME = '19:00 三角色演示项目'

const prisma = new PrismaClient()

function assertDedicatedDemoDatabase(): void {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) throw new Error('demo_seed_requires_DATABASE_URL')

  let databaseName: string
  try {
    databaseName = new URL(databaseUrl).pathname.replace(/^\//, '')
  } catch {
    throw new Error('demo_seed_requires_valid_DATABASE_URL')
  }

  if (databaseName !== DEMO_DATABASE || process.env.DEMO_SEED_CONFIRM !== DEMO_CONFIRMATION) {
    throw new Error('demo_seed_requires_dedicated_database_and_explicit_confirmation')
  }
}

async function main() {
  assertDedicatedDemoDatabase()
  const encryptedLocalDemoToken = encrypt('ollama-local-demo-token')

  const roles = await Promise.all([
    ['student', '学生'],
    ['parent', '家长'],
    ['teacher', '教师'],
  ].map(async ([name, displayName]) => prisma.role.upsert({
    where: { name },
    update: { displayName, description: '本地演示角色', isSystem: 1 },
    create: { name, displayName, description: '本地演示角色', isSystem: 1 },
  })))
  const parentRole = roles.find(role => role.name === 'parent')
  const teacherRole = roles.find(role => role.name === 'teacher')
  if (!parentRole || !teacherRole) throw new Error('demo_seed_required_role_missing')
  const questionCreatePermission = await prisma.permission.upsert({
    where: { code: 'question:create' }, update: { name: '题库管理-创建', module: 'question', moduleName: '题库管理', action: 'create' },
    create: { code: 'question:create', name: '题库管理-创建', module: 'question', moduleName: '题库管理', action: 'create' },
  })
  await prisma.rolePermission.upsert({
    where: { roleId_permissionId: { roleId: teacherRole.id, permissionId: questionCreatePermission.id } }, update: {},
    create: { roleId: teacherRole.id, permissionId: questionCreatePermission.id },
  })

  const grade = await prisma.grade.upsert({
    where: { code: 'grade_7' },
    update: { name: '初一', sortOrder: 5 },
    create: { code: 'grade_7', name: '初一', sortOrder: 5 },
  })

  const subject = await prisma.subject.upsert({
    where: { code: 'math' },
    update: { name: '数学', sortOrder: 1, isActive: 1 },
    create: { code: 'math', name: '数学', sortOrder: 1, isActive: 1 },
  })

  const user = await prisma.user.upsert({
    where: { username: DEMO_USERNAME },
    update: {
      name: '向阳演示同学',
      phone: '13900001900',
      password: bcrypt.hashSync(DEMO_PASSWORD, 10),
      status: 1,
    },
    create: {
      username: DEMO_USERNAME,
      name: '向阳演示同学',
      phone: '13900001900',
      password: bcrypt.hashSync(DEMO_PASSWORD, 10),
      status: 1,
    },
  })

  const parent = await prisma.user.upsert({
    where: { username: DEMO_PARENT_USERNAME },
    update: {
      name: '向阳演示家长',
      phone: '13900001901',
      password: bcrypt.hashSync(DEMO_PARENT_PASSWORD, 10),
      status: 1,
    },
    create: {
      username: DEMO_PARENT_USERNAME,
      name: '向阳演示家长',
      phone: '13900001901',
      password: bcrypt.hashSync(DEMO_PARENT_PASSWORD, 10),
      status: 1,
    },
  })

  const existingDemoKnowledgeBase = await prisma.knowledgeBase.findFirst({
    where: { name: DEMO_KNOWLEDGE_BASE_NAME, createdById: user.id },
  })
  const demoKnowledgeBaseData = {
    description: '本地 19:00 三角色演示的只读数学资料。',
    gradeId: grade.id,
    subjectId: subject.id,
    isActive: 1,
    status: 1,
    parseStatus: 2,
    embeddingStatus: 2,
    totalChunks: 1,
    version: 'demo-1900',
    createdById: user.id,
  }
  const demoKnowledgeBase = await (existingDemoKnowledgeBase
    ? prisma.knowledgeBase.update({ where: { id: existingDemoKnowledgeBase.id }, data: demoKnowledgeBaseData })
    : prisma.knowledgeBase.create({ data: { name: DEMO_KNOWLEDGE_BASE_NAME, ...demoKnowledgeBaseData } }))

  const existingDemoDocument = await prisma.knowledgeDocument.findFirst({
    where: { knowledgeBaseId: demoKnowledgeBase.id, fileHash: DEMO_DOCUMENT_HASH },
  })
  const demoDocumentData = {
    fileName: '19-00-demo-math.txt',
    fileType: 'txt',
    fileSizeBytes: 20,
    filePath: 'demo://19-00/math-basics.txt',
    fileHash: DEMO_DOCUMENT_HASH,
    chunkStatus: 2,
    totalChunks: 1,
    qualityStatus: 1,
    uploadedById: user.id,
  }
  const demoDocument = await (existingDemoDocument
    ? prisma.knowledgeDocument.update({ where: { id: existingDemoDocument.id }, data: demoDocumentData })
    : prisma.knowledgeDocument.create({ data: { knowledgeBaseId: demoKnowledgeBase.id, ...demoDocumentData } }))

  await prisma.knowledgeChunk.upsert({
    where: { documentId_chunkIndex: { documentId: demoDocument.id, chunkIndex: 0 } },
    update: { content: DEMO_CHUNK_CONTENT, contentHash: DEMO_DOCUMENT_HASH, tokenCount: 8 },
    create: {
      documentId: demoDocument.id,
      chunkIndex: 0,
      content: DEMO_CHUNK_CONTENT,
      contentHash: DEMO_DOCUMENT_HASH,
      tokenCount: 8,
    },
  })

  await prisma.knowledgeBasePermission.upsert({
    where: {
      knowledgeBaseId_grantType_grantId: {
        knowledgeBaseId: demoKnowledgeBase.id,
        grantType: 'user',
        grantId: user.id,
      },
    },
    update: { permissionLevel: 'view', createdById: user.id },
    create: {
      knowledgeBaseId: demoKnowledgeBase.id,
      grantType: 'user',
      grantId: user.id,
      permissionLevel: 'view',
      createdById: user.id,
    },
  })

  await Promise.all([
    prisma.studentProfile.upsert({
      where: { userId: user.id },
      update: { gradeId: grade.id, schoolName: '向阳演示学校' },
      create: { userId: user.id, gradeId: grade.id, schoolName: '向阳演示学校' },
    }),
    prisma.parentProfile.upsert({
      where: { userId: user.id },
      update: { relation: 'other' },
      create: { userId: user.id, relation: 'other' },
    }),
    prisma.parentProfile.upsert({
      where: { userId: parent.id },
      update: { relation: DEMO_PARENT_RELATIONSHIP_LABEL },
      create: { userId: parent.id, relation: DEMO_PARENT_RELATIONSHIP_LABEL },
    }),
    prisma.teacherProfile.upsert({
      where: { userId: user.id },
      update: { employeeNo: 'DEMO-1900', department: '本地演示', title: '演示教师', subjects: '2' },
      create: { userId: user.id, employeeNo: 'DEMO-1900', department: '本地演示', title: '演示教师', subjects: '2' },
    }),
    ...roles.map(role => prisma.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      update: {},
      create: { userId: user.id, roleId: role.id },
    })),
    prisma.userRole.upsert({
      where: { userId_roleId: { userId: parent.id, roleId: parentRole.id } },
      update: {},
      create: { userId: parent.id, roleId: parentRole.id },
    }),
  ])

  await activateDemoGuardianRelation(parent.id, user.id)

  const demoClass = await prisma.class.findFirst({
    where: { name: '19:00 三角色演示班', gradeId: grade.id },
  }) ?? await prisma.class.create({
    data: { name: '19:00 三角色演示班', gradeId: grade.id, schoolYear: 'demo-1900', status: 1 },
  })

  await Promise.all([
    prisma.classStudent.upsert({
      where: { classId_studentId: { classId: demoClass.id, studentId: user.id } },
      update: { status: 1 },
      create: { classId: demoClass.id, studentId: user.id, status: 1 },
    }),
    prisma.classTeacher.upsert({
      where: { classId_teacherId: { classId: demoClass.id, teacherId: user.id } },
      update: { role: 'head_teacher' },
      create: { classId: demoClass.id, teacherId: user.id, role: 'head_teacher' },
    }),
  ])

  const demoCourse = await ensureDemoCourseScope({
    userId: user.id,
    gradeId: grade.id,
    subjectId: subject.id,
    knowledgeBaseId: demoKnowledgeBase.id,
    documentId: demoDocument.id,
    classId: demoClass.id,
  })
  await ensureDemoApprovedQuestions({
    userId: user.id,
    courseId: demoCourse.courseId,
    lessonId: demoCourse.lessonId,
    knowledgePointId: demoCourse.knowledgePointId,
    gradeId: grade.id,
    subjectId: subject.id,
  })

  const demoTask = await prisma.studyTasksDaily.upsert({
    where: {
      userId_taskDate_sourceType_sourceId: {
        userId: user.id,
        taskDate: DEMO_TASK_DATE,
        sourceType: 'recommendation',
        sourceId: DEMO_TASK_SOURCE_ID,
      },
    },
    update: {
      taskType: 'review',
      title: '完成今日数学复习',
      description: '用于本地三角色协作提醒演示。',
      status: 'pending',
      completedAt: null,
      learningLocalDate: '2026-08-30',
      learningTimezone: 'Asia/Shanghai',
      sortOrder: 1,
    },
    create: {
      userId: user.id,
      taskType: 'review',
      sourceType: 'recommendation',
      sourceId: DEMO_TASK_SOURCE_ID,
      title: '完成今日数学复习',
      description: '用于本地三角色协作提醒演示。',
      status: 'pending',
      taskDate: DEMO_TASK_DATE,
      learningLocalDate: '2026-08-30',
      learningTimezone: 'Asia/Shanghai',
      sortOrder: 1,
    },
  })

  // AiModel has no natural unique key, so use this dedicated identity for
  // repeatable demo-seed runs without touching other configured models.
  const existingDemoModel = await prisma.aiModel.findFirst({
    where: { name: DEMO_MODEL_NAME, provider: 'ollama', modelCode: 'gemma4:latest' },
  })
  const demoModelData = {
    name: DEMO_MODEL_NAME,
    displayName: '本地演示 · Gemma 4',
    provider: 'ollama',
    modelCode: 'gemma4:latest',
    encryptedApiKey: encryptedLocalDemoToken,
    apiEndpoint: null,
    maxTokensLimit: 2048,
    isActive: 1,
    connectionStatus: 1,
    allowStudentSelect: 1,
    isDefault: 1,
  }
  await (existingDemoModel
    ? prisma.aiModel.update({ where: { id: existingDemoModel.id }, data: demoModelData })
    : prisma.aiModel.create({ data: demoModelData }))

  console.log([
    `Demo ready: student=${DEMO_USERNAME} / ${DEMO_PASSWORD}; parent=${DEMO_PARENT_USERNAME} / ${DEMO_PARENT_PASSWORD}; studentId=${user.id} taskId=${demoTask.id} bindingRef=${demoCourse.bindingRef} modelAlias=${DEMO_MODEL_ALIAS}`,
    `Teacher → Student → Teacher: open /teacher/collaboration-reminders, send a start reminder to studentId=${user.id}, taskId=${demoTask.id}; switch to /student/collaboration-reminders and reply “马上开始”; then return to the teacher page and select “查看回执”.`,
  ].join('\n'))
}

async function ensureDemoCourseScope(input: {
  userId: number
  gradeId: number
  subjectId: number
  knowledgeBaseId: number
  documentId: number
  classId: number
}) {
  const courseData = { gradeId: input.gradeId, subjectId: input.subjectId, status: 1, description: '本地 19:00 三角色教师任务演示课程。' }
  const existingCourse = await prisma.course.findFirst({ where: { name: DEMO_COURSE_NAME, gradeId: input.gradeId, subjectId: input.subjectId } })
  const course = existingCourse
    ? await prisma.course.update({ where: { id: existingCourse.id }, data: courseData })
    : await prisma.course.create({ data: { name: DEMO_COURSE_NAME, ...courseData } })

  const lessonData = { courseId: course.id, gradeId: input.gradeId, subjectId: input.subjectId, title: DEMO_LESSON_TITLE, type: 'lesson', sortOrder: 1, content: DEMO_CHUNK_CONTENT }
  const existingLesson = await prisma.chapter.findFirst({ where: { courseId: course.id, title: DEMO_LESSON_TITLE, type: 'lesson' } })
  const lesson = existingLesson
    ? await prisma.chapter.update({ where: { id: existingLesson.id }, data: lessonData })
    : await prisma.chapter.create({ data: lessonData })

  const existingKnowledgePoint = await prisma.knowledgePoint.findFirst({ where: { chapterId: lesson.id, name: DEMO_KNOWLEDGE_POINT_NAME } })
  const knowledgePoint = await (existingKnowledgePoint
    ? prisma.knowledgePoint.update({ where: { id: existingKnowledgePoint.id }, data: { description: '掌握 2+3=5 的加法基础。', difficulty: 1, sortOrder: 1 } })
    : prisma.knowledgePoint.create({ data: { chapterId: lesson.id, name: DEMO_KNOWLEDGE_POINT_NAME, description: '掌握 2+3=5 的加法基础。', difficulty: 1, sortOrder: 1 } }))

  const versionRef = `document-version:${input.documentId}:1`
  const versionData = {
    documentId: input.documentId,
    generation: 1,
    idempotencyKey: `demo-1900-document-version:${input.documentId}`,
    canonicalInputFingerprint: demoScopeHash(`document-version-input:${input.documentId}`),
    attemptTokenHash: demoScopeHash(`document-version-attempt:${input.documentId}`),
    documentKind: 'textbook',
    retrievalMode: 'lexical',
    versionPolicyFingerprint: demoScopeHash('document-version-policy:demo-1900'),
    status: 'ready',
    sourceFileNameSnapshot: '19-00-demo-math.txt',
    sourceFileType: 'text/plain',
    sourceFileSizeBytes: 20,
    sourceFileHash: DEMO_DOCUMENT_HASH,
    createdById: input.userId,
    readyAt: DEMO_TASK_DATE,
  }
  const existingVersion = await prisma.knowledgeDocumentVersion.findUnique({ where: { versionRef } })
  if (existingVersion && existingVersion.documentId !== input.documentId) throw new Error('demo_seed_document_version_conflict')
  const documentVersion = existingVersion
    ? await prisma.knowledgeDocumentVersion.update({ where: { id: existingVersion.id }, data: versionData })
    : await prisma.knowledgeDocumentVersion.create({ data: { versionRef, ...versionData } })

  const scopeFingerprint = demoScopeHash(`course-content-scope:${lesson.id}:${documentVersion.versionRef}`)
  const existingBinding = await prisma.courseContentScopeBinding.findFirst({ where: { scopeFingerprint, generation: 1 } })
  const bindingData = {
    lessonId: lesson.id,
    documentVersionId: documentVersion.id,
    outlineVersionId: null,
    sectionVersionId: null,
    scopeFingerprint,
    generation: 1,
    status: 'active',
    createdById: input.userId,
    retiredById: null,
    retiredAt: null,
    retireReason: null,
  }
  const binding = existingBinding
    ? await prisma.courseContentScopeBinding.update({ where: { id: existingBinding.id }, data: bindingData })
    : await prisma.courseContentScopeBinding.create({ data: { bindingRef: `course-content-binding:${randomUUID()}`, ...bindingData } })

  const projectData = { description: '本地 19:00 三角色教师任务演示项目。', gradeId: input.gradeId, subjectId: input.subjectId, status: 1, createdById: input.userId }
  const existingProject = await prisma.project.findFirst({ where: { name: DEMO_PROJECT_NAME, createdById: input.userId } })
  const project = existingProject
    ? await prisma.project.update({ where: { id: existingProject.id }, data: projectData })
    : await prisma.project.create({ data: { name: DEMO_PROJECT_NAME, ...projectData } })

  await Promise.all([
    prisma.projectCourse.upsert({
      where: { projectId_courseId: { projectId: project.id, courseId: course.id } },
      update: { sortOrder: 1 },
      create: { projectId: project.id, courseId: course.id, sortOrder: 1 },
    }),
    prisma.projectKnowledgeBase.upsert({
      where: { projectId_knowledgeBaseId: { projectId: project.id, knowledgeBaseId: input.knowledgeBaseId } },
      update: { isPrimary: 1 },
      create: { projectId: project.id, knowledgeBaseId: input.knowledgeBaseId, isPrimary: 1 },
    }),
    prisma.projectClass.upsert({
      where: { projectId_classId: { projectId: project.id, classId: input.classId } },
      update: { status: 1 },
      create: { projectId: project.id, classId: input.classId, status: 1 },
    }),
  ])

  return { bindingRef: binding.bindingRef, courseId: course.id, lessonId: lesson.id, knowledgePointId: knowledgePoint.id }
}

async function ensureDemoApprovedQuestions(input: { userId: number; courseId: number; lessonId: number; knowledgePointId: number; gradeId: number; subjectId: number }): Promise<void> {
  const bank = await prisma.questionBank.upsert({
    where: { courseId: input.courseId },
    update: { name: '19:00 演示数学题库', status: 1, createdById: input.userId },
    create: { courseId: input.courseId, name: '19:00 演示数学题库', gradeId: input.gradeId, subjectId: input.subjectId, status: 1, createdById: input.userId },
  })
  const questions = [
    { title: '计算 24 + 18 的结果。', answer: '42', options: ['40', '41', '42', '43'] },
    { title: '计算 36 + 27 的结果。', answer: '63', options: ['53', '63', '73', '83'] },
    { title: '计算 45 + 29 的结果。', answer: '74', options: ['64', '73', '74', '75'] },
    { title: '计算 58 + 16 的结果。', answer: '74', options: ['64', '73', '74', '75'] },
    { title: '计算 67 + 25 的结果。', answer: '92', options: ['82', '91', '92', '93'] },
  ]
  for (const [index, item] of questions.entries()) {
    const sourceRef = `demo-1900-question:${index + 1}`
    const options = item.options.map((content, optionIndex) => ({ label: String.fromCharCode(65 + optionIndex), content, isCorrect: content === item.answer ? 1 : 0 }))
    const analysis = `把十位和个位分别相加，得到 ${item.answer}。`
    const contentHash = canonicalReviewedQuestionContentHash({ type: 'single_choice', title: item.title, correctAnswer: item.answer, analysis, difficulty: 1, chapterId: input.lessonId, knowledgePointId: input.knowledgePointId, origin: 'demo_seed', sourceLabel: '本地演示题库', options })
    const existing = await prisma.question.findFirst({ where: { sourceRef } })
    const questionData = {
      questionBankId: bank.id, type: 'single_choice', title: item.title, content: { format: 'plain_text_v1', stem: item.title },
      analysis, correctAnswer: item.answer, difficulty: 1, status: 1, origin: 'demo_seed', sourceRef, sourceLabel: '本地演示题库',
      reviewStatus: 'approved', reviewedById: input.userId, reviewedAt: DEMO_TASK_DATE, reviewVersion: 1, contentHash,
      authoringState: 'published_ready', contentVersion: 1, placementVersion: 1, chapterId: input.lessonId,
      knowledgePointId: input.knowledgePointId, gradeId: input.gradeId, subjectId: input.subjectId, createdById: input.userId,
    }
    const question = existing
      ? await prisma.question.update({ where: { id: existing.id }, data: questionData })
      : await prisma.question.create({ data: questionData })
    await prisma.questionOption.deleteMany({ where: { questionId: question.id } })
    await prisma.questionOption.createMany({ data: options.map((option, optionIndex) => ({ questionId: question.id, ...option, sortOrder: optionIndex + 1 })) })
    await prisma.questionKnowledgePoint.upsert({ where: { questionId_knowledgePointId: { questionId: question.id, knowledgePointId: input.knowledgePointId } }, update: {}, create: { questionId: question.id, knowledgePointId: input.knowledgePointId } })
  }
  await prisma.questionBank.update({ where: { id: bank.id }, data: { totalQuestions: questions.length } })
}

function demoScopeHash(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

async function activateDemoGuardianRelation(parentId: number, studentId: number): Promise<void> {
  const current = await prisma.guardianRelationState.findUnique({
    where: { parentId_childId: { parentId, childId: studentId } },
    select: { status: true, version: true },
  })
  if (current?.status === 'active') return

  const changes = new PrismaGuardianRelationChanges(prisma as any)
  const relationContext = (suffix: string) => ({
    requestId: `demo-parent-student-${suffix}`,
    idempotencyKey: `demo-parent-student-${suffix}`,
    correlationId: `demo-parent-student-${suffix}`,
    occurredAt: DEMO_RELATION_OCCURRED_AT,
  })
  if (current?.status !== 'pending') {
    const version = (current?.version ?? 0) + 1
    await changes.change({
      action: 'request_guardian_binding',
      actor: { actorId: `parent:${parentId}`, role: 'parent' },
      guardianRef: `parent:${parentId}`,
      learnerRef: `student:${studentId}`,
      relationshipLabel: DEMO_PARENT_RELATIONSHIP_LABEL,
      context: relationContext(`request-v${version}`),
    })
  }
  const pending = await prisma.guardianRelationState.findUnique({
    where: { parentId_childId: { parentId, childId: studentId } },
    select: { status: true, version: true },
  })
  if (pending?.status === 'pending') {
    await changes.change({
      action: 'confirm_guardian_binding',
      actor: { actorId: `student:${studentId}`, role: 'student' },
      guardianRef: `parent:${parentId}`,
      learnerRef: `student:${studentId}`,
      context: relationContext(`confirm-v${pending.version + 1}`),
    })
  }
}

main()
  .catch(error => {
    console.error(error instanceof Error ? error.message : 'demo_seed_failed')
    process.exitCode = 1
  })
  .finally(async () => prisma.$disconnect())
