// ═════════════════════════════════════════════════════════════════════
// 向阳学力系统 - 种子数据脚本 v1.0
// 执行：npx ts-node prisma/seed.ts
// ═════════════════════════════════════════════════════════════════════

import { PrismaClient } from '@prisma/client'
import * as bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  console.log('☀️ 向阳学力系统 — 种子数据初始化开始\n')

  // ═══════════════════════════════════════════════════════════════
  // 1. 年级数据
  // 默认初始化当前业务范围：三年级~初四（7个年级）
  // 数据库 isActive 字段支持后台运营新增其他学段（如六年级）
  // ═══════════════════════════════════════════════════════════════
  const grades = [
    { code: 'grade_3', name: '三年级', sortOrder: 1 },
    { code: 'grade_4', name: '四年级', sortOrder: 2 },
    { code: 'grade_5', name: '五年级', sortOrder: 3 },
    { code: 'grade_7', name: '初一', sortOrder: 5 },
    { code: 'grade_8', name: '初二', sortOrder: 6 },
    { code: 'grade_9', name: '初三', sortOrder: 7 },
    { code: 'grade_10', name: '初四', sortOrder: 8 },
  ]
  for (const g of grades) {
    await prisma.grade.upsert({
      where: { code: g.code },
      update: g,
      create: g,
    })
  }
  console.log(`✅ 年级数据：${grades.length} 条`)

  // ═══════════════════════════════════════════════════════════════
  // 2. 学科数据
  // 默认初始化小学初中核心学科（7个），不含历史/政治
  // 数据库 isActive 字段支持后台运营新增其他学科
  // ═══════════════════════════════════════════════════════════════
  const subjects = [
    { code: 'chinese', name: '语文', sortOrder: 1 },
    { code: 'math', name: '数学', sortOrder: 2 },
    { code: 'english', name: '英语', sortOrder: 3 },
    { code: 'biology', name: '生物', sortOrder: 4 },
    { code: 'geography', name: '地理', sortOrder: 5 },
    { code: 'chemistry', name: '化学', sortOrder: 6 },
    { code: 'physics', name: '物理', sortOrder: 7 },
  ]
  for (const s of subjects) {
    await prisma.subject.upsert({
      where: { code: s.code },
      update: s,
      create: s,
    })
  }
  console.log(`✅ 学科数据：${subjects.length} 条`)

  // ═══════════════════════════════════════════════════════════════
  // 3. 教材版本数据
  // ═══════════════════════════════════════════════════════════════
  const textbooks = [
    { name: '通用教材', publisher: '通用' },
    { name: '鲁教版五四制', publisher: '山东教育出版社' },
    { name: '人教版', publisher: '人民教育出版社' },
    { name: '北师大版', publisher: '北京师范大学出版社' },
  ]
  for (const t of textbooks) {
    const existing = await prisma.textbook.findFirst({ where: { name: t.name } })
    if (!existing) {
      await prisma.textbook.create({ data: t })
    }
  }
  console.log(`✅ 教材版本数据：${textbooks.length} 条`)

  // ═══════════════════════════════════════════════════════════════
  // 4. 角色数据
  // ═══════════════════════════════════════════════════════════════
  const roles = [
    { name: 'student', displayName: '学生', description: '学生用户', isSystem: 1 },
    { name: 'parent', displayName: '家长', description: '家长用户', isSystem: 1 },
    { name: 'teacher', displayName: '教师', description: '教师用户', isSystem: 1 },
    { name: 'admin_super', displayName: '超级管理员', description: '超级管理员，拥有全部权限', isSystem: 1 },
    { name: 'admin_authorized', displayName: '授权管理员', description: '被授权的管理员，可维护指定资源', isSystem: 1 },
    { name: 'admin_regular', displayName: '普通管理员', description: '普通管理员，仅可查看统计', isSystem: 1 },
    { name: 'admin_quality_reviewer', displayName: '质量审核员', description: '仅可复核学生提交的 AI 回答质量反馈', isSystem: 1 },
  ]
  for (const r of roles) {
    await prisma.role.upsert({
      where: { name: r.name },
      update: r,
      create: r,
    })
  }
  console.log(`✅ 角色数据：${roles.length} 条`)

  // ═══════════════════════════════════════════════════════════════
  // 5. 权限数据
  // ═══════════════════════════════════════════════════════════════
  const modules: { mod: string; name: string }[] = [
    { mod: 'user', name: '用户管理' },
    { mod: 'role', name: '角色管理' },
    { mod: 'grade', name: '年级管理' },
    { mod: 'subject', name: '学科管理' },
    { mod: 'textbook', name: '教材管理' },
    { mod: 'course', name: '课程管理' },
    { mod: 'class', name: '班级管理' },
    { mod: 'knowledge_base', name: '知识库管理' },
    { mod: 'prompt', name: '指令管理' },
    { mod: 'project', name: '项目管理' },
    { mod: 'question', name: '题库管理' },
    { mod: 'ai_model', name: 'AI模型管理' },
    { mod: 'token', name: 'Token统计' },
    { mod: 'report', name: '报告管理' },
    { mod: 'audit_log', name: '审计日志' },
  ]
  const actions = ['view', 'create', 'edit', 'delete', 'approve', 'audit']

  const permissions: { code: string; name: string; module: string; moduleName: string; action: string }[] = []
  for (const m of modules) {
    for (const act of actions) {
      permissions.push({
        code: `${m.mod}:${act}`,
        name: `${m.name}-${getActionName(act)}`,
        module: m.mod,
        moduleName: m.name,
        action: act,
      })
    }
  }
  permissions.push({ code: 'tutor_feedback:review', name: 'AI 回答反馈-质量复核', module: 'tutor_feedback', moduleName: 'AI 回答反馈', action: 'review' })
  for (const p of permissions) {
    await prisma.permission.upsert({
      where: { code: p.code },
      update: p,
      create: p,
    })
  }
  console.log(`✅ 权限数据：${permissions.length} 条`)

  // ═══════════════════════════════════════════════════════════════
  // 6. 关联角色-权限（超级管理员分配全部权限）
  // ═══════════════════════════════════════════════════════════════
  const superRole = await prisma.role.findUnique({ where: { name: 'admin_super' } })
  if (superRole) {
    for (const p of permissions.filter(permission => permission.code !== 'tutor_feedback:review')) {
      const perm = await prisma.permission.findUnique({ where: { code: p.code } })
      if (perm) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: superRole.id, permissionId: perm.id } },
          update: {},
          create: { roleId: superRole.id, permissionId: perm.id },
        })
      }
    }
  }
  console.log(`✅ 超级管理员权限关联：${permissions.length - 1} 条`)

  const qualityReviewerRole = await prisma.role.findUnique({ where: { name: 'admin_quality_reviewer' } })
  const tutorFeedbackReviewPermission = await prisma.permission.findUnique({ where: { code: 'tutor_feedback:review' } })
  if (!qualityReviewerRole || !tutorFeedbackReviewPermission) throw new Error('tutor_feedback_review_permission_seed_missing')
  await prisma.rolePermission.upsert({
    where: { roleId_permissionId: { roleId: qualityReviewerRole.id, permissionId: tutorFeedbackReviewPermission.id } },
    update: {}, create: { roleId: qualityReviewerRole.id, permissionId: tutorFeedbackReviewPermission.id },
  })

  // 教师题目草稿仍会在 owner 内重验当前课程范围；这里只授予其最小创建能力。
  const teacherRole = await prisma.role.findUnique({ where: { name: 'teacher' } })
  const questionCreatePermission = await prisma.permission.findUnique({ where: { code: 'question:create' } })
  if (!teacherRole || !questionCreatePermission) throw new Error('teacher_question_create_permission_seed_missing')
  await prisma.rolePermission.upsert({
    where: { roleId_permissionId: { roleId: teacherRole.id, permissionId: questionCreatePermission.id } },
    update: {},
    create: { roleId: teacherRole.id, permissionId: questionCreatePermission.id },
  })

  // ═══════════════════════════════════════════════════════════════
  // 7. AI 模型占位数据
  // ═══════════════════════════════════════════════════════════════
  const aiModels = [
    { name: 'DeepSeek', provider: 'deepseek', modelCode: 'deepseek-chat', maxTokensLimit: 8192 },
    { name: 'OpenAI', provider: 'openai', modelCode: 'gpt-4o', maxTokensLimit: 16384 },
    { name: 'Claude', provider: 'claude', modelCode: 'claude-sonnet-4-6', maxTokensLimit: 8192 },
    { name: '通义千问', provider: 'alibaba', modelCode: 'qwen-plus', maxTokensLimit: 8192 },
    { name: '豆包', provider: 'bytedance', modelCode: 'doubao-pro', maxTokensLimit: 8192 },
    { name: 'Kimi', provider: 'moonshot', modelCode: 'kimi-v1', maxTokensLimit: 8192 },
  ]
  for (const m of aiModels) {
    const existing = await prisma.aiModel.findFirst({ where: { name: m.name } })
    if (!existing) {
      await prisma.aiModel.create({
        data: { ...m, encryptedApiKey: 'encrypted:placeholder-do-not-use-in-production' },
      })
    }
  }
  console.log(`✅ AI 模型占位数据：${aiModels.length} 条`)

  // ═══════════════════════════════════════════════════════════════
  // 8. 超级管理员测试账号
  // ═══════════════════════════════════════════════════════════════
  const adminUser = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      password: bcrypt.hashSync('123456wa', 10),
      name: '超级管理员',
      phone: '13800000000',
      status: 1,
    },
  })

  // 分配 admin_super 角色
  if (superRole) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: adminUser.id, roleId: superRole.id } },
      update: {},
      create: { userId: adminUser.id, roleId: superRole.id },
    })
  }
  console.log(`✅ 超级管理员账号：admin / 123456wa`)

  console.log('\n☀️ 向阳学力系统 — 种子数据初始化完成！')
}

main()
  .catch((e) => {
    console.error('❌ 种子数据初始化失败:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })

function getActionName(act: string): string {
  const map: Record<string, string> = {
    view: '查看', create: '创建', edit: '编辑',
    delete: '删除', approve: '审核', audit: '审计',
  }
  return map[act] || act
}
