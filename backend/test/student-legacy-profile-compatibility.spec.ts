import { HttpException } from '@nestjs/common'
import * as assert from 'node:assert/strict'
import { test } from 'node:test'
import { IdentitySelfAccountService, SelfAccountError } from '../src/identity-self-account/identity-self-account.service'
import { StudentController } from '../src/student/student.controller'

const request = { user: { id: 7 }, ip: '127.0.0.1' }
const accountStateVersion = 'A'.repeat(43)

function controller(legacyProfiles: { read: (...args: any[]) => Promise<unknown>; updateName: (...args: any[]) => Promise<void> }) {
  return new StudentController(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    undefined,
    undefined,
    undefined,
    undefined,
    legacyProfiles as any,
  )
}

function expectHttp(status: number, code: string) {
  return (error: unknown) => {
    assert.ok(error instanceof HttpException)
    assert.equal(error.getStatus(), status)
    const response = error.getResponse()
    assert.equal(typeof response === 'string' ? undefined : (response as { code?: string }).code, code)
    return true
  }
}

test('Identity compatibility projection preserves the exact legacy student profile fields', async () => {
  const createdAt = new Date('2026-08-01T00:00:00.000Z')
  const service = new IdentitySelfAccountService({
    $transaction: async (callback: (tx: any) => unknown) => callback({
      $executeRawUnsafe: async () => 0,
      $queryRawUnsafe: async (query: string) => query.includes('user_roles') ? [{ id: 4 }] : [{ id: 7 }],
      user: { findUnique: async () => ({
        id: 7,
        username: 'student-7',
        name: '原姓名',
        phone: '13800138000',
        status: 1,
        createdAt,
        updatedAt: new Date('2026-08-02T00:00:00.000Z'),
        studentProfile: {
          gradeId: 8,
          schoolName: '向阳中学',
          learningGoal: '数学',
          grade: { id: 8, isActive: 1 },
        },
        roles: [{ role: { name: 'student' } }],
      }) },
    }),
  } as any)

  const result = await service.read({ userId: 7, activeRole: 'student' }, { ipAddress: '127.0.0.1' })
  assert.equal(result.accountStateVersion.length, 43)
  assert.deepEqual(result.profile, {
    id: 7,
    username: 'student-7',
    name: '原姓名',
    phone: '13800138000',
    grade: 8,
    school: '向阳中学',
    learningGoal: '数学',
    createdAt,
    roles: ['student'],
  })
})

test('legacy student profile reads its frozen projection and delegates name CAS to Identity', async () => {
  const profile = {
    id: 7,
    username: 'student-7',
    name: '原姓名',
    phone: '13800138000',
    grade: 8,
    school: '向阳中学',
    learningGoal: '数学',
    createdAt: new Date('2026-08-01T00:00:00.000Z'),
    roles: ['student'],
  }
  const calls: Array<{ method: string; args: unknown[] }> = []
  const headers: Array<[string, string]> = []
  const subject = controller({
    read: async (...args) => { calls.push({ method: 'read', args }); return { accountStateVersion, profile } },
    updateName: async (...args) => { calls.push({ method: 'updateName', args }) },
  })

  const body = await subject.getProfile(request, { setHeader: (name: string, value: string) => headers.push([name, value]) } as any)
  assert.deepEqual(body, profile)
  assert.deepEqual(Object.keys(body), ['id', 'username', 'name', 'phone', 'grade', 'school', 'learningGoal', 'createdAt', 'roles'])
  assert.deepEqual(headers, [['ETag', accountStateVersion], ['Cache-Control', 'private, no-store']])
  assert.deepEqual(await subject.updateProfile({ name: '新姓名' }, accountStateVersion, 'legacy-name-1', request), { message: '资料更新成功' })
  assert.deepEqual(calls, [
    { method: 'read', args: [{ userId: 7, activeRole: 'student' }, { ipAddress: '127.0.0.1' }] },
    { method: 'updateName', args: [
      { userId: 7, activeRole: 'student' },
      { name: '新姓名', expectedAccountStateVersion: accountStateVersion },
      'legacy-name-1',
      { ipAddress: '127.0.0.1' },
    ] },
  ])
})

test('legacy student profile requires a version and retires every non-name field', async () => {
  let writes = 0
  const subject = controller({
    read: async () => ({}),
    updateName: async () => { writes += 1 },
  })

  await assert.rejects(() => subject.updateProfile({ name: '新姓名' }, undefined, 'legacy-name-2', request), expectHttp(428, 'account_version_required'))
  for (const retired of ['gradeId', 'school', 'learningGoal', 'settings', 'unknown']) {
    await assert.rejects(() => subject.updateProfile({ name: '新姓名', [retired]: 'x' }, accountStateVersion, 'legacy-name-3', request), expectHttp(410, 'legacy_student_profile_field_retired'))
  }
  assert.equal(writes, 0)
})

test('legacy student profile preserves Identity CAS and unavailable error codes', async () => {
  const conflict = controller({
    read: async () => ({}),
    updateName: async () => { throw new SelfAccountError('account_version_conflict') },
  })
  await assert.rejects(() => conflict.updateProfile({ name: '新姓名' }, accountStateVersion, 'legacy-name-4', request), expectHttp(409, 'account_version_conflict'))

  const unavailable = controller({
    read: async () => { throw new SelfAccountError('legacy_student_profile_unavailable') },
    updateName: async () => undefined,
  })
  await assert.rejects(() => unavailable.getProfile(request, { setHeader: () => undefined } as any), expectHttp(503, 'legacy_student_profile_unavailable'))
})
