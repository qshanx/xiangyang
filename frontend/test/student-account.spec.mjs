import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createStudentAccountResource, decodeStudentAccount } from '../src/modules/student-account.ts'

const account = {
  username: 'student1', name: '小明', maskedPhone: '138****8000', createdAt: '2026-08-01T08:00:00.000Z', accountStateVersion: 'A'.repeat(43),
  avatarPreset: 'rocket',
  capabilities: { canEditDisplayName: true, canChangePassword: true, canEditPhone: false, canEditEnrollment: false },
  enrollment: { status: 'available', gradeRef: 'grade:8', gradeName: '初二', schoolName: '向阳中学', enrollmentDate: null, viewVersion: 'B'.repeat(43) },
}

test('student account decoder accepts only the safe canonical projection including createdAt', () => {
  assert.deepEqual(decodeStudentAccount({ data: account }), account)
  assert.throws(() => decodeStudentAccount({ ...account, userId: 8 }))
  const { createdAt, ...withoutCreatedAt } = account
  assert.throws(() => decodeStudentAccount(withoutCreatedAt))
  assert.throws(() => decodeStudentAccount({ ...account, createdAt: '2026-08-01' }))
})

test('student account decoder defaults legacy account responses to the original avatar', () => {
  const { avatarPreset, ...legacyAccount } = account
  assert.equal(decodeStudentAccount({ data: legacyAccount }).avatarPreset, 'sun')
})

test('student account decoder accepts unavailable enrollment without a grade fallback', () => {
  assert.equal(decodeStudentAccount({
    ...account,
    enrollment: { status: 'unavailable', reasonCode: 'grade_reference_invalid', messageCode: 'student_enrollment_temporarily_unavailable', viewVersion: null },
  }).enrollment.status, 'unavailable')
})

test('student display-name retry reuses one idempotency key for the same version and input', async () => {
  const keys = []
  const resource = createStudentAccountResource({
    read: async () => ({ data: account }),
    updateDisplayName: async (_input, key) => { keys.push(key); throw new Error('network failure') },
    changePassword: async () => undefined,
  }, () => 'single-request-key')

  await resource.refresh()
  await resource.updateDisplayName('小明')
  await resource.updateDisplayName('小明')

  assert.deepEqual(keys, ['single-request-key', 'single-request-key'])
  resource.dispose()
})

test('top-level account version conflict refreshes and clears the pending idempotency key', async () => {
  const updatedAccount = { ...account, accountStateVersion: 'C'.repeat(43) }
  const keys = []
  let readCount = 0
  const resource = createStudentAccountResource({
    read: async () => ({ data: readCount++ === 0 ? account : updatedAccount }),
    updateDisplayName: async (_input, key) => {
      keys.push(key)
      throw { response: { data: { code: 'account_version_conflict' } } }
    },
    changePassword: async () => undefined,
  }, () => `request-${keys.length + 1}`)

  await resource.refresh()
  await resource.updateDisplayName('小明')
  assert.equal(resource.displayNameState.value.status, 'failed')
  assert.equal(resource.state.value.status, 'loaded')
  await resource.updateDisplayName('小明')

  assert.deepEqual(keys, ['request-1', 'request-2'])
  resource.dispose()
})

test('top-level current-password error keeps its recovery message', async () => {
  const resource = createStudentAccountResource({
    read: async () => ({ data: account }),
    updateDisplayName: async () => ({ data: { accountStateVersion: account.accountStateVersion } }),
    changePassword: async () => { throw { response: { data: { code: 'current_password_invalid' } } } },
  })

  await resource.changePassword('wrong-password', 'newPassword1')

  assert.deepEqual(resource.passwordState.value, { status: 'failed', message: '原密码不正确，请重新输入。' })
  resource.dispose()
})
