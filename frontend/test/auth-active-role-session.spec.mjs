import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createSessionEpochGate } from '../src/modules/auth-session.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('coach late responses are stale during and after an identity transition', () => {
  const gate = createSessionEpochGate()
  const before = gate.capture()
  assert.equal(gate.isCurrent(before), true)
  gate.invalidate()
  assert.equal(gate.isCurrent(before), false)
  const transition = gate.beginTransition()
  const during = gate.capture()
  assert.equal(gate.isCurrent(during), false, 'even a newly captured request cannot apply during a role switch')
  assert.equal(gate.completeTransition(transition, () => {}), true)
  assert.equal(gate.isCurrent(during), false, 'late responses from the previous identity cannot enter either coach')
  assert.equal(gate.isCurrent(gate.capture()), true)
})

test('auth store treats server activeRole as authority across login, restore and switch', () => {
  const source = read('../src/stores/auth.ts')

  assert.match(source, /role: params\.role/)
  assert.match(source, /request\.get\('\/auth\/me'\)/)
  assert.match(source, /request\.post\('\/auth\/active-role'/)
  assert.match(source, /activeRole\.value = session\.activeRole/)
  assert.match(source, /availableRoles\.value = session\.availableRoles/)
  assert.doesNotMatch(source, /activeRole = ref<[^>]+>\(localStorage\.getItem/)
  assert.doesNotMatch(source, /function setSelectedRole/)
})

test('router restores the server session before checking exact active role', () => {
  const source = read('../src/router/guard.ts')

  assert.match(source, /await authStore\.restoreSession\(\)/)
  assert.match(source, /authStore\.activeRole/)
  assert.doesNotMatch(source, /roleToBackendRoles/)
  assert.doesNotMatch(source, /authStore\.selectedRole/)
})

test('401 invalidation clears both browser credentials and live auth state', () => {
  const requestSource = read('../src/api/request.ts')
  const storeSource = read('../src/stores/auth.ts')

  assert.match(requestSource, /xy-refresh-token/)
  assert.match(requestSource, /sessionInvalidationHandler\?\.\(\)/)
  assert.match(storeSource, /setSessionInvalidationHandler\(clearSession\)/)
})

test('ordinary registration no longer offers an independent parent account', () => {
  const selector = read('../src/views/auth/components/RegisterRoleSelector.vue')
  const register = read('../src/views/auth/register.vue')

  assert.doesNotMatch(selector, /key: 'parent'/)
  assert.doesNotMatch(register, /ParentRegisterForm/)
})

test('登录和注册页面不再提供短信验证码流程', () => {
  const login = read('../src/views/auth/login.vue')
  const passwordLogin = read('../src/views/auth/components/PasswordLoginForm.vue')
  const studentRegister = read('../src/views/auth/components/StudentRegisterForm.vue')
  const teacherRegister = read('../src/views/auth/components/TeacherRegisterForm.vue')

  assert.match(login, /PasswordLoginForm/)
  assert.doesNotMatch(login, /SmsLoginForm|手机验证码|handleSmsLogin/)
  assert.match(passwordLogin, /placeholder="手机号"/)
  assert.doesNotMatch(studentRegister, /验证码|获取验证码|form\.code|sendCode/)
  assert.doesNotMatch(teacherRegister, /验证码|获取验证码|form\.code|sendCode|短信通知/)
})

test('role switch UI replaces server credentials before reloading the new role side', () => {
  const layout = read('../src/layout/AppMainLayout.vue')

  assert.match(layout, /authStore\.switchActiveRole\(nextRole\)/)
  assert.match(layout, /window\.location\.assign\(getRoleHome\(authStore\.activeRole\)\)/)
  assert.match(layout, /authStore\.availableRoles/)
})

test('角色切换有禁用与读屏状态，修改密码统一走 authStore 登出', () => {
  const layout = read('../src/layout/AppMainLayout.vue')
  const profile = read('../src/views/student/Profile.vue')

  assert.match(layout, /:disabled="switchingRole"/)
  assert.match(layout, /:aria-busy="switchingRole"/)
  assert.match(layout, /role="status" aria-live="polite"/)
  assert.match(profile, /authStore\.logout\(\)/)
  assert.doesNotMatch(profile, /localStorage\.removeItem/)
})

test('会话失效后，较早的 restore、login 或角色切换响应都不能重新写回凭据', async () => {
  const gate = createSessionEpochGate()
  const pending = []
  const session = { token: '', activeRole: '' }

  async function applyAfterRequest(kind) {
    const epoch = gate.capture()
    const response = await new Promise(resolve => pending.push(resolve))
    return gate.commit(epoch, () => {
      session.token = `${kind}:${response.token}`
      session.activeRole = response.activeRole
    })
  }

  const restore = applyAfterRequest('restore')
  const login = applyAfterRequest('login')
  const roleSwitch = applyAfterRequest('switch')
  gate.invalidate()

  pending[0]({ token: 'old-restore', activeRole: 'parent' })
  pending[1]({ token: 'old-login', activeRole: 'student' })
  pending[2]({ token: 'old-switch', activeRole: 'parent' })

  assert.deepEqual(await Promise.all([restore, login, roleSwitch]), [false, false, false])
  assert.deepEqual(session, { token: '', activeRole: '' })
})

test('角色切换 transition 阻断切换前和切换中资源，只有成功的新会话可提交', () => {
  const gate = createSessionEpochGate()
  const session = { token: 'old-token', activeRole: 'parent' }
  const beforeSwitch = gate.capture()
  const transition = gate.beginTransition()
  const duringSwitch = gate.capture()

  assert.equal(gate.isTransitioning(), true)
  assert.equal(gate.commit(beforeSwitch, () => { session.token = 'before-switch-response' }), false)
  assert.equal(gate.commit(duringSwitch, () => { session.token = 'during-switch-response' }), false)

  gate.invalidate()
  assert.equal(gate.completeTransition(transition, () => { session.token = 'late-switch-response' }), false)
  assert.deepEqual(session, { token: 'old-token', activeRole: 'parent' })

  const successfulTransition = gate.beginTransition()
  const resourceStartedDuringSuccessfulTransition = gate.capture()
  assert.equal(gate.completeTransition(successfulTransition, () => {
    session.token = 'new-token'
    session.activeRole = 'student'
  }), true)
  assert.equal(gate.isTransitioning(), false)
  assert.equal(gate.commit(resourceStartedDuringSuccessfulTransition, () => { session.token = 'during-success-response' }), false)
  assert.equal(gate.commit(gate.capture(), () => { session.token = 'new-session-resource' }), true)
  assert.deepEqual(session, { token: 'new-session-resource', activeRole: 'student' })
})

test('epoch gate 在 transition 和失效的同一调用栈同步通知订阅者', () => {
  const gate = createSessionEpochGate()
  const events = []
  const unsubscribe = gate.subscribe(() => {
    events.push({ epoch: gate.capture(), transitioning: gate.isTransitioning() })
  })

  const transition = gate.beginTransition()
  assert.deepEqual(events, [{ epoch: transition.epoch, transitioning: true }])

  gate.invalidate()
  assert.deepEqual(events, [
    { epoch: transition.epoch, transitioning: true },
    { epoch: transition.epoch + 1, transitioning: false },
  ])

  const successfulTransition = gate.beginTransition()
  assert.equal(gate.completeTransition(successfulTransition, () => {}), true)
  assert.deepEqual(events.slice(-2), [
    { epoch: successfulTransition.epoch, transitioning: true },
    { epoch: successfulTransition.epoch + 1, transitioning: false },
  ])

  unsubscribe()
  gate.invalidate()
  assert.equal(events.length, 4)
})

test('角色切换 transition 只允许 active-role 请求，完成或失效后普通请求恢复', () => {
  const gate = createSessionEpochGate()

  const transition = gate.beginTransition()
  assert.equal(gate.isRequestAllowed('/student/dashboard'), false)
  assert.equal(gate.isRequestAllowed('/parent/children/1/tasks', 'post'), false)
  assert.equal(gate.isRequestAllowed('/auth/active-role', 'post'), true)
  assert.equal(gate.isRequestAllowed('https://untrusted.example/auth/active-role', 'post'), false)

  assert.equal(gate.completeTransition(transition, () => {}), true)
  assert.equal(gate.isRequestAllowed('/student/dashboard'), true)
  assert.equal(gate.isRequestAllowed('/parent/children/1/tasks', 'post'), true)

  gate.beginTransition()
  gate.invalidate()
  assert.equal(gate.isRequestAllowed('/student/dashboard'), true)
  assert.equal(gate.isRequestAllowed('/parent/children/1/tasks', 'post'), true)
})
