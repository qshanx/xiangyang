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

test('school organization manages independent appointments through authenticated HTTP and PostgreSQL', { skip: !isolated }, async () => {
  const db = new PrismaClient({ datasources: { db: { url } } })
  const fixture = randomUUID().slice(0, 8)
  const auth = await startSchoolOrganizationHttp(db)
  try {
    const roles = await Promise.all(['admin_super', 'teacher', 'student'].map(name => db.role.upsert({
      where: { name }, create: { name, displayName: name }, update: {},
    })))
    const password = 'synthetic-school-check'
    const passwordHash = await require('bcryptjs').hash(password, 4)
    const createUser = (label: string, roleNames: string[], status = 1) => db.user.create({ data: {
      username: `school-${fixture}-${label}`, name: `学校合成 ${label}`, password: passwordHash, status,
      roles: { create: roles.filter(role => roleNames.includes(role.name)).map(role => ({ roleId: role.id })) },
    } })
    const [admin, teacher, student, disabledTeacher] = await Promise.all([
      createUser('admin', ['admin_super', 'teacher']), createUser('teacher', ['teacher']),
      createUser('student', ['student']), createUser('disabled', ['teacher'], 0),
    ])
    const login = async (username: string, role: string) => {
      const response = await fetch(`${auth.origin}/api/auth/login`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password, role }),
      })
      const data = await response.json() as any
      assert.equal(response.status, 201, JSON.stringify(data))
      return data.accessToken as string
    }
    const adminToken = await login(admin.username, 'admin')
    const teacherContext = await login(admin.username, 'teacher')
    const studentToken = await login(student.username, 'student')
    const request = async (path: string, expected: number, options: { method?: string; token?: string | null; body?: object } = {}) => {
      const { method = 'GET', token = adminToken, body } = options
      const response = await fetch(`${auth.origin}/api/admin/school-organization${path}`, {
        method, headers: { 'content-type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body),
      })
      const data = await response.json() as any
      assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`)
      if (response.ok) assert.match(response.headers.get('cache-control') || '', /private, no-store/)
      return data
    }
    await request('/schools', 401, { token: null })
    await request('/schools', 403, { token: teacherContext })
    await request('/teachers', 403, { token: studentToken })
    await request('/schools', 403, { method: 'POST', token: teacherContext, body: { name: '越权建校', code: `${fixture}-denied` } })
    await request('/schools?page=-1', 400)
    await request('/schools', 400, { method: 'POST', body: { name: ' ', code: `${fixture}-invalid` } })
    const a = await request('/schools', 201, { method: 'POST', body: { name: ' 合成甲校 ', code: ` ${fixture}-a ` } })
    const b = await request('/schools', 201, { method: 'POST', body: { name: '合成乙校', code: `${fixture}-b` } })
    assert.deepEqual(Object.keys(a).sort(), ['code', 'createdAt', 'id', 'name', 'status', 'updatedAt'])
    assert.equal(a.name, '合成甲校')
    assert.equal(a.code, `${fixture}-a`)
    await request('/schools', 409, { method: 'POST', body: { name: '同编码学校', code: `${fixture}-a` } })
    await request(`/schools/${a.id}`, 409, { method: 'PATCH', body: { code: `${fixture}-b` } })
    await request(`/schools/${a.id}`, 200, { method: 'PATCH', body: { name: '合成甲校新版' } })
    const schools = await request(`/schools?query=${fixture}&page=1`, 200)
    assert.deepEqual(schools.items.map((school: any) => school.name), ['合成乙校', '合成甲校新版'])
    const teachers = await request(`/teachers?query=${fixture}`, 200)
    assert.deepEqual(new Set(teachers.items.map((entry: any) => entry.id)), new Set([teacher.id, admin.id]))
    assert.deepEqual(Object.keys(teachers.items[0]).sort(), ['displayName', 'id', 'username'])
    const at = (school: number, target = teacher.id) => `/schools/${school}/appointments/${target}`
    const appoint = (school: number, role: string, expected = 200, target = teacher.id) => request(at(school, target), expected, { method: 'PUT', body: { role } })
    await appoint(a.id, 'teacher', 400, student.id)
    await appoint(a.id, 'teacher', 400, disabledTeacher.id)
    await appoint(a.id, 'admin_super', 400)
    await request(at(a.id), 403, { method: 'PUT', token: teacherContext, body: { role: 'teacher' } })
    const repeated = await Promise.all([appoint(a.id, 'school_admin'), appoint(a.id, 'school_admin')])
    assert.deepEqual(repeated[0], repeated[1])
    await appoint(b.id, 'teacher')
    await request(`/schools/${a.id}`, 200, { method: 'PATCH', body: { status: 0 } })
    await appoint(a.id, 'teacher', 409)
    const left = await request(`${at(a.id)}/leave`, 200, { method: 'POST' })
    assert.deepEqual(await request(`${at(a.id)}/leave`, 200, { method: 'POST' }), left)
    assert.deepEqual([left.schoolId, left.teacherId, left.role, left.status], [a.id, teacher.id, 'school_admin', 0])
    const remaining = (await request(`/schools/${b.id}/appointments`, 200)).items
    assert.deepEqual(remaining.map((entry: any) => [entry.teacherId, entry.role, entry.status]), [[teacher.id, 'teacher', 1]])
    assert.equal((await request(`/schools/${a.id}/appointments?page=2`, 200)).items.length, 0)
    const rows = await db.schoolTeacher.findMany({ where: { teacherId: teacher.id }, orderBy: { schoolId: 'asc' }, select: { schoolId: true, role: true, status: true } })
    assert.deepEqual(rows, [{ schoolId: a.id, role: 'school_admin', status: 0 }, { schoolId: b.id, role: 'teacher', status: 1 }])
    if (new URL(url!).pathname === '/school_organization_test') {
      await assert.rejects(db.$executeRaw`UPDATE public.school_teachers SET role = 'admin_super' WHERE school_id = ${a.id} AND teacher_id = ${teacher.id}`, /school_teachers_role_check/)
    }
    assert.deepEqual((await db.userRole.findMany({ where: { userId: teacher.id }, include: { role: true } })).map(row => row.role.name), ['teacher'])
    assert.equal(await db.classTeacher.count({ where: { teacherId: teacher.id } }), 0)
    await request(`/schools/${a.id}`, 200, { method: 'PATCH', body: { status: 1 } })
    assert.equal((await appoint(a.id, 'teacher')).status, 1)
    assert.equal(await db.schoolTeacher.count({ where: { teacherId: teacher.id } }), 2)
  } finally { await auth.app.close(); await db.$disconnect() }
})
