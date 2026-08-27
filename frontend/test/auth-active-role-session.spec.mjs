import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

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

test('role switch UI replaces server credentials before reloading the new role side', () => {
  const layout = read('../src/layout/AppMainLayout.vue')

  assert.match(layout, /authStore\.switchActiveRole\(nextRole\)/)
  assert.match(layout, /window\.location\.assign\(getRoleHome\(authStore\.activeRole\)\)/)
  assert.match(layout, /authStore\.availableRoles/)
})
