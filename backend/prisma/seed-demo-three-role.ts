/**
 * Local-only three-role demo identity.
 *
 * This command deliberately refuses every database except the dedicated demo
 * database so it cannot be used against a developer or production database.
 */
import { PrismaClient } from '@prisma/client'
import * as bcrypt from 'bcryptjs'
import { encrypt } from '../src/common/crypto.util'

const DEMO_DATABASE = 'xiangyang_demo_1900'
const DEMO_CONFIRMATION = 'three-role-auth-1900'
const DEMO_USERNAME = 'demo-1900'
const DEMO_PASSWORD = 'Demo1900!'
const DEMO_TASK_SOURCE_ID = 1900
const DEMO_TASK_DATE = new Date('2026-08-30T00:00:00.000Z')
const DEMO_MODEL_NAME = '本地演示 Gemma 4'
const DEMO_MODEL_ALIAS = 'ollama:gemma4:latest'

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

  const grade = await prisma.grade.upsert({
    where: { code: 'grade_7' },
    update: { name: '初一', sortOrder: 5 },
    create: { code: 'grade_7', name: '初一', sortOrder: 5 },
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
  ])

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
    allowStudentSelect: 1,
    isDefault: 1,
  }
  await (existingDemoModel
    ? prisma.aiModel.update({ where: { id: existingDemoModel.id }, data: demoModelData })
    : prisma.aiModel.create({ data: demoModelData }))

  // This is the ADR-0012 shared-self demonstration: do not create ParentChild.
  console.log(`Demo ready: ${DEMO_USERNAME} / ${DEMO_PASSWORD} (student, parent, teacher); studentId=${user.id} taskId=${demoTask.id} modelAlias=${DEMO_MODEL_ALIAS}`)
}

main()
  .catch(error => {
    console.error(error instanceof Error ? error.message : 'demo_seed_failed')
    process.exitCode = 1
  })
  .finally(async () => prisma.$disconnect())
