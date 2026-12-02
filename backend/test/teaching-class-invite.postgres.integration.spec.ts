import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'
import { hash } from 'bcryptjs'
import { PrismaLearningAccessRelations } from '../src/learning-core/access/adapters/prisma/prisma-learning-access-relations'
import { startTeachingClassInviteHttp } from './fixtures/teaching-class-invite-http'

const databaseUrl = process.env.TEACHING_CLASS_INVITE_TEST_DATABASE_URL

test('教学班共享邀请码通过真实角色和 PostgreSQL 复用成员关系，预览后失效即拒绝加入', { skip: !databaseUrl }, async () => {
  const target = new URL(databaseUrl!)
  assert.equal(target.protocol, 'postgresql:')
  assert.equal(target.hostname, '127.0.0.1')
  assert.equal(target.pathname, '/teaching_class_invite_test')
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } })
  const suffix = randomUUID().slice(0, 8)
  const userIds: number[] = []
  const gradeIds: number[] = []
  let http: Awaited<ReturnType<typeof startTeachingClassInviteHttp>> | undefined

  try {
    await prisma.role.createMany({
      data: ['teacher', 'student', 'admin_super'].map(name => ({ name, displayName: name })),
      skipDuplicates: true,
    })
    const roles = await prisma.role.findMany({ where: { name: { in: ['teacher', 'student', 'admin_super'] } } })
    const password = 'teaching-class-invite-synthetic'
    const passwordHash = await hash(password, 4)
    async function grade(label: string) {
      const item = await prisma.grade.create({ data: { code: `tc505-${label}-${suffix}`, name: `合成年级 ${label}` } })
      gradeIds.push(item.id)
      return item
    }
    async function account(label: string, roleNames: string[], gradeId?: number) {
      const user = await prisma.user.create({ data: {
        name: `合成账号 ${label}`,
        username: `class505-${label}-${suffix}`,
        password: passwordHash,
        roles: { create: roles.filter(role => roleNames.includes(role.name)).map(role => ({ roleId: role.id })) },
      } })
      userIds.push(user.id)
      if (gradeId !== undefined) await prisma.studentProfile.create({ data: { userId: user.id, gradeId } })
      return user
    }

    const classGrade = await grade('a')
    const otherGrade = await grade('b')
    const owner = await account('owner', ['teacher', 'admin_super'])
    const otherTeacher = await account('other-teacher', ['teacher'])
    const learner = await account('learner', ['student'], classGrade.id)
    const crossGradeLearner = await account('cross-grade', ['student'], otherGrade.id)
    const staleLearner = await account('stale', ['student'], classGrade.id)
    http = await startTeachingClassInviteHttp(prisma)
    const { origin } = http

    async function login(username: string, role: 'teacher' | 'student' | 'admin') {
      const response = await fetch(`${origin}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username, password, role }),
      })
      assert.equal(response.status, 201, `synthetic ${role} login`)
      const result = await response.json() as { accessToken: string }
      assert.ok(result.accessToken, `synthetic ${role} token`)
      return result.accessToken
    }
    async function request(path: string, expected: number, token?: string, body?: object) {
      const method = body ? 'POST' : 'GET'
      const response = await fetch(`${origin}/api${path}`, {
        method,
        headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: body && JSON.stringify(body),
      })
      const data = await response.json()
      assert.equal(response.status, expected, `${method} ${path}`)
      if (response.ok && path.includes('/invitation')) assert.equal(response.headers.get('cache-control'), 'private, no-store')
      return data
    }

    const teacherToken = await login(owner.username, 'teacher')
    const adminToken = await login(owner.username, 'admin')
    const otherTeacherToken = await login(otherTeacher.username, 'teacher')
    const learnerToken = await login(learner.username, 'student')
    const crossGradeToken = await login(crossGradeLearner.username, 'student')
    const staleToken = await login(staleLearner.username, 'student')
    const classesPath = '/teacher/class-setup/classes'
    const invitationPath = '/student/teaching-classes/invitation'
    const name = `合成教学班 ${suffix}`
    const owned = await request(classesPath, 201, teacherToken, { name, gradeId: classGrade.id }) as { id: number }
    const other = await request(classesPath, 201, otherTeacherToken, { name, gradeId: classGrade.id }) as { id: number }
    const legacy = await prisma.class.create({ data: {
      name: `合成行政班 ${suffix}`,
      gradeId: classGrade.id,
      teachers: { create: { teacherId: owner.id, role: 'head_teacher' } },
    } })

    const ownerInvitePath = `${classesPath}/${owned.id}/invitation`
    const preview = `${invitationPath}/preview`
    const join = `${invitationPath}/join`
    const { code } = await request(ownerInvitePath, 200, teacherToken) as { code: string }
    assert.match(code, /^[0-9A-F]{20}$/u)
    assert.deepEqual(await request(ownerInvitePath, 200, teacherToken), { code })
    await request(ownerInvitePath, 401)
    await request(ownerInvitePath, 403, adminToken)
    await request(ownerInvitePath, 403, learnerToken)
    await request(ownerInvitePath, 404, otherTeacherToken)
    await request(`${classesPath}/${legacy.id}/invitation`, 404, teacherToken)
    assert.equal(legacy.teachingInviteCode, null)
    assert.ok(!JSON.stringify(await request(classesPath, 200, teacherToken)).includes(code))

    const confirm = { code, classId: owned.id }
    await request(preview, 401, undefined, { code })
    await request(preview, 403, teacherToken, { code })
    await request(join, 403, adminToken, confirm)
    const wrongCode = `${code[0] === 'A' ? 'B' : 'A'}${code.slice(1)}`
    const unavailable = await request(preview, 404, learnerToken, { code: wrongCode })
    assert.deepEqual(await request(join, 404, learnerToken, { ...confirm, classId: other.id }), unavailable)

    const unjoined = { classId: owned.id, name, gradeName: classGrade.name, teacherName: owner.name, joined: false }
    const joined = { ...unjoined, joined: true }
    assert.deepEqual(await request(preview, 200, learnerToken, { code }), unjoined)
    const formattedCode = code.toLowerCase().match(/.{5}/gu)!.join(' - ')
    assert.deepEqual(await request(preview, 200, crossGradeToken, { code: formattedCode }), unjoined)
    assert.equal(await prisma.classStudent.count({ where: { classId: owned.id } }), 0)

    assert.deepEqual(await request(join, 200, learnerToken, confirm), joined)
    const directAdd = `${classesPath}/${owned.id}/students`
    const selection = { studentIds: [crossGradeLearner.id] }
    const [selfJoin] = await Promise.all([
      request(join, 200, crossGradeToken, { ...confirm, code: formattedCode }),
      request(directAdd, 201, teacherToken, selection),
    ])
    assert.deepEqual(selfJoin, joined)
    assert.deepEqual(await request(join, 200, crossGradeToken, confirm), joined)
    assert.deepEqual(await request(preview, 200, crossGradeToken, { code }), joined)
    assert.deepEqual(await request(directAdd, 201, teacherToken, selection), { added: 0 })
    assert.deepEqual(await prisma.classStudent.findMany({
      where: { classId: owned.id }, orderBy: { studentId: 'asc' }, select: { studentId: true, status: true },
    }), [{ studentId: learner.id, status: 1 }, { studentId: crossGradeLearner.id, status: 1 }])
    const accessStore = prisma as unknown as ConstructorParameters<typeof PrismaLearningAccessRelations>[0]
    const roster = await new PrismaLearningAccessRelations(accessStore).captureAuthorizedClassRoster(`teacher:${owner.id}`, `class:${owned.id}`)
    assert.deepEqual(roster.learnerRefs, [`student:${learner.id}`, `student:${crossGradeLearner.id}`])
    assert.equal((await prisma.studentProfile.findUnique({ where: { userId: crossGradeLearner.id } }))?.gradeId, otherGrade.id)

    for (const invalidState of [{ teachingInvitePaused: true }, { status: 0 }]) {
      assert.deepEqual(await request(preview, 200, staleToken, { code }), unjoined)
      await prisma.class.update({ where: { id: owned.id }, data: invalidState })
      assert.deepEqual(await request(preview, 404, staleToken, { code }), unavailable)
      assert.deepEqual(await request(join, 404, staleToken, confirm), unavailable)
      await prisma.class.update({ where: { id: owned.id }, data: { teachingInvitePaused: false, status: 1 } })
    }
    await prisma.classTeacher.deleteMany({ where: { classId: owned.id, teacherId: owner.id, role: 'head_teacher' } })
    await request(ownerInvitePath, 404, teacherToken)
    assert.deepEqual(await request(preview, 404, staleToken, { code }), unavailable)
    assert.deepEqual(await request(join, 404, staleToken, confirm), unavailable)
    assert.equal(await prisma.classStudent.count({ where: { studentId: staleLearner.id } }), 0)
  } finally {
    try {
      await http?.app.close()
      await prisma.class.deleteMany({ where: { gradeId: { in: gradeIds } } })
      await prisma.loginLog.deleteMany({ where: { userId: { in: userIds } } })
      await prisma.user.deleteMany({ where: { id: { in: userIds } } })
      await prisma.grade.deleteMany({ where: { id: { in: gradeIds } } })
    } finally {
      await prisma.$disconnect()
    }
  }
})
