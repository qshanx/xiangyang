import * as assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { PrismaClient } from '@prisma/client'
import { startSchoolOrganizationHttp } from './fixtures/school-organization-http'

const url = process.env.SCHOOL_ORGANIZATION_TEST_DATABASE_URL ?? process.env.DATABASE_URL
const isolated = (() => {
  if (!url) return false
  const target = new URL(url)
  return target.hostname === '127.0.0.1' && ['/school_organization_test', '/xiangyang_regression'].includes(target.pathname)
})()

test('administrative class school round-trips through the real route and leaves teaching classes and enrollment untouched', { skip: !isolated }, async () => {
  const db = new PrismaClient({ datasources: { db: { url } } })
  const prefix = 'class-school-' + randomUUID().slice(0, 8)
  const password = 'administrative-class-school-synthetic'
  const passwordHash = await require('bcryptjs').hash(password, 4)
  const roles = await Promise.all(['admin_super', 'teacher', 'student'].map(name => db.role.upsert({
    where: { name }, update: {}, create: { name, displayName: name },
  })))
  const actor = (suffix: string, roleNames: string[]) => db.user.create({
    data: {
      username: prefix + '-' + suffix, name: '合成 ' + suffix, password: passwordHash,
      roles: { create: roles.filter(role => roleNames.includes(role.name)).map(role => ({ roleId: role.id })) },
    },
  })
  const auth = await startSchoolOrganizationHttp(db)
  try {
    const [admin, student, grade] = await Promise.all([
      actor('admin', ['admin_super', 'teacher']),
      actor('student', ['student']),
      db.grade.create({ data: { code: prefix.slice(-19), name: '合成行政班年级' } }),
    ])
    const [legacy, teaching, school, disabled] = await Promise.all([
      db.class.create({ data: { name: prefix + '-legacy', gradeId: grade.id, schoolYear: '2026' } }),
      db.class.create({ data: { name: prefix + '-teaching', gradeId: grade.id, teachingOwnerId: admin.id } }),
      db.school.create({ data: { name: '合成启用学校', code: prefix + '-open' } }),
      db.school.create({ data: { name: '合成停用学校', code: prefix + '-closed', status: 0 } }),
    ])
    const enrollment = await db.classStudent.create({ data: { classId: legacy.id, studentId: student.id } })
    const appointment = await db.classTeacher.create({ data: { classId: legacy.id, teacherId: admin.id, role: 'head_teacher' } })
    const login = async (role: string) => {
      const response = await fetch(auth.origin + '/api/auth/login', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: admin.username, password, role }),
      })
      const body = await response.json() as { accessToken: string }
      assert.equal(response.status, 201, JSON.stringify(body))
      return body.accessToken
    }
    const adminToken = await login('admin')
    const teacherToken = await login('teacher')
    const request = async (path: string, code: number, { method = 'GET', token = adminToken, body }: {
      method?: string; token?: string | null; body?: unknown
    } = {}) => {
      const response = await fetch(auth.origin + '/api' + path, {
        method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      const result = await response.json() as any
      assert.equal(response.status, code, method + ' ' + path + ' ' + JSON.stringify(result))
      if (response.ok && path.endsWith('/school')) assert.match(response.headers.get('cache-control') || '', /private, no-store/)
      return result
    }
    const path = `/classes/${legacy.id}/school`
    const teachingPath = `/classes/${teaching.id}/school`
    const put = (schoolId: number | null) => request(path, 200, { method: 'PUT', body: { schoolId } })
    assert.deepEqual(await request(path, 200), { school: null })
    const listed = await request('/classes?keyword=' + prefix, 200)
    assert.deepEqual(listed.list.map((row: { id: number }) => row.id), [legacy.id])
    assert.equal((await request(`/classes/${legacy.id}`, 200)).students[0].id, student.id)
    await request(path, 401, { token: null })
    await request(path, 403, { token: teacherToken })
    await request(path, 403, { token: teacherToken, method: 'PUT', body: { schoolId: school.id } })
    await request(teachingPath, 404)
    await request(teachingPath, 404, { method: 'PUT', body: { schoolId: school.id } })
    await request('/classes/2147483647/school', 404, { method: 'PUT', body: { schoolId: school.id } })
    for (const body of [{}, [], null, { schoolId: '1' }, { schoolId: 0 }, { schoolId: 2147483648 },
      { schoolId: school.id, teachingOwnerId: null }, { schoolId: disabled.id }, { schoolId: 2147483647 }]) {
      await request(path, 400, { method: 'PUT', body })
    }
    assert.equal((await db.class.findUniqueOrThrow({ where: { id: legacy.id } })).schoolId, null)
    const summary = { id: school.id, name: school.name, code: school.code, status: 1 }
    const [first, replay] = await Promise.all([put(school.id), put(school.id)])
    assert.deepEqual(first, { school: summary })
    assert.deepEqual(replay, first)
    const after = await db.class.findUniqueOrThrow({ where: { id: legacy.id } })
    assert.equal(after.schoolId, school.id)
    assert.equal(after.schoolYear, '2026')
    assert.deepEqual(await put(school.id), first)
    assert.equal((await db.class.findUniqueOrThrow({ where: { id: legacy.id } })).updatedAt.valueOf(), after.updatedAt.valueOf())
    assert.deepEqual(await request(path, 200, { token: await login('admin') }), first)

    const changed = await request(`/classes/${legacy.id}`, 200, { method: 'PATCH', body: { description: '原班级编辑入口' } })
    assert.equal(changed.description, '原班级编辑入口')
    assert.equal(Object.prototype.hasOwnProperty.call(changed, 'schoolId'), false)
    assert.deepEqual(await request(path, 200), first)
    await request(`/classes/${legacy.id}`, 400, { method: 'PATCH', body: { schoolId: disabled.id } })

    await request(`/admin/school-organization/schools/${school.id}`, 200, { method: 'PATCH', body: { status: 0 } })
    const disabledSummary = { school: { ...summary, status: 0 } }
    assert.deepEqual(await request(path, 200), disabledSummary)
    assert.deepEqual(await put(school.id), disabledSummary)
    await assert.rejects(
      db.$executeRaw`UPDATE public.classes SET school_id = ${school.id} WHERE id = ${teaching.id}`,
      /classes_.*school.*check/,
    )
    assert.deepEqual(await put(null), { school: null })
    assert.deepEqual(await put(null), { school: null })
    await request(path, 400, { method: 'PUT', body: { schoolId: school.id } })
    assert.deepEqual(await request(path, 200), { school: null })
    assert.equal((await db.class.findUniqueOrThrow({ where: { id: teaching.id } })).schoolId, null)
    assert.deepEqual(await db.classStudent.findUnique({ where: { id: enrollment.id } }), enrollment)
    assert.deepEqual(await db.classTeacher.findUnique({ where: { id: appointment.id } }), appointment)
    assert.equal(await db.schoolTeacher.count({ where: { schoolId: { in: [school.id, disabled.id] } } }), 0)
  } finally {
    await auth.app.close()
    await db.$disconnect()
  }
})
