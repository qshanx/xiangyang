import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { UserRole } from '@/types'
import request, { setSessionInvalidationHandler } from '@/api/request'
import {
  beginSessionTransition,
  captureSessionEpoch,
  commitSessionEpoch,
  completeSessionTransition,
  invalidateSessionEpoch,
  isSessionEpochCurrent,
  type SessionTransition,
} from '@/modules/auth-session'

type ServerSession = {
  permissions?: string[]
  user?: { permissions?: string[] }
  accessToken?: string
  refreshToken?: string
  activeRole: string
  availableRoles: string[]
}

function unwrapSession(response: any): ServerSession {
  const session = response?.data || response
  if (
    !session
    || typeof session.activeRole !== 'string'
    || !Array.isArray(session.availableRoles)
    || !session.availableRoles.includes(session.activeRole)
  ) {
    throw new Error('服务端登录角色状态无效')
  }
  return session
}

function toUserRole(role: string): UserRole {
  return role.startsWith('admin_') ? 'admin' : role as UserRole
}

const sessionStorageKeys = new Set(['xy-token', 'token', 'xy-refresh-token', 'xy-role'])

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem('xy-token') || '')
  const refreshToken = ref(localStorage.getItem('xy-refresh-token') || '')
  const activeRole = ref('')
  const permissions = ref<string[]>([])
  const availableRoles = ref<string[]>([])
  const sessionChecked = ref(false)
  const rememberMe = ref(false)

  const isLoggedIn = computed(() => !!token.value)
  const selectedRole = computed<UserRole>(() => toUserRole(activeRole.value))

  function clearSession() {
    invalidateSessionEpoch()
    token.value = ''
    refreshToken.value = ''
    activeRole.value = ''
    permissions.value = []
    availableRoles.value = []
    sessionChecked.value = true
    localStorage.removeItem('xy-token')
    localStorage.removeItem('token')
    localStorage.removeItem('xy-refresh-token')
    localStorage.removeItem('xy-role')
  }

  function applySession(response: any, epoch = captureSessionEpoch()) {
    const session = unwrapSession(response)
    const applied = commitSessionEpoch(epoch, () => writeSession(session))
    if (!applied) {
      throw new Error('会话已失效')
    }
    return session
  }

  function applyTransitionSession(response: any, transition: SessionTransition) {
    const session = unwrapSession(response)
    const applied = completeSessionTransition(transition, () => writeSession(session))
    if (!applied) {
      throw new Error('会话已失效')
    }
    return session
  }

  function writeSession(session: ServerSession) {
    if (session.accessToken) {
      token.value = session.accessToken
      localStorage.setItem('xy-token', session.accessToken)
    }
    if (session.refreshToken) {
      refreshToken.value = session.refreshToken
      localStorage.setItem('xy-refresh-token', session.refreshToken)
    }
    activeRole.value = session.activeRole
    permissions.value = (session.permissions || session.user?.permissions || []).filter(value => typeof value === 'string')
    availableRoles.value = session.availableRoles
    localStorage.setItem('xy-role', toUserRole(session.activeRole))
    sessionChecked.value = true
  }

  let externalSessionReloadPending = false
  function reloadAfterExternalSessionChange(event: StorageEvent) {
    if (
      externalSessionReloadPending
      || event.storageArea !== localStorage
      || (event.key !== null && !sessionStorageKeys.has(event.key))
    ) return

    externalSessionReloadPending = true
    invalidateSessionEpoch()
    window.location.reload()
  }

  window.addEventListener('storage', reloadAfterExternalSessionChange)

  setSessionInvalidationHandler(clearSession)

  function setRememberMe(value: boolean) { rememberMe.value = value }

  async function login(params: { account: string; password: string; role: UserRole; remember?: boolean }) {
    const epoch = captureSessionEpoch()
    const response = await request.post('/auth/login', {
      username: params.account,
      password: params.password,
      rememberMe: params.remember ?? rememberMe.value,
      role: params.role,
    })
    return applySession(response, epoch)
  }

  async function register(params: any) {
    const epoch = captureSessionEpoch()
    const response = await request.post('/auth/register', {
      username: params.phone,
      password: params.password,
      name: params.name,
      phone: params.phone,
      role: params.role,
      ...(params.gradeId ? { gradeId: params.gradeId } : {}),
      ...(params.role === 'teacher' ? {
        teacherInfo: {
          subjects: params.subjectId ? String(params.subjectId) : '',
          school: params.school || '',
          experience: params.experience || '',
        },
      } : {}),
    })
    const result = response?.data || response
    return result?.accessToken ? applySession(result, epoch) : result
  }

  async function restoreSession() {
    if (sessionChecked.value) return isLoggedIn.value && !!activeRole.value
    if (!token.value) {
      clearSession()
      return false
    }
    const epoch = captureSessionEpoch()
    try {
      applySession(await request.get('/auth/me'), epoch)
      return true
    } catch (error) {
      if (isSessionEpochCurrent(epoch)) clearSession()
      throw error
    }
  }

  async function recheckSession() {
    const epoch = captureSessionEpoch()
    const session = unwrapSession(await request.get('/auth/me'))
    if (!isSessionEpochCurrent(epoch)) throw new Error('会话已失效')
    return applySession(session, session.activeRole === activeRole.value ? epoch : invalidateSessionEpoch())
  }

  async function switchActiveRole(role: string) {
    const transition = beginSessionTransition()
    try {
      return applyTransitionSession(await request.post('/auth/active-role', { role }), transition)
    } catch (error) {
      clearSession()
      throw error
    }
  }

  function logout() { clearSession() }

  return {
    token,
    refreshToken,
    activeRole,
    permissions,
    availableRoles,
    selectedRole,
    sessionChecked,
    rememberMe,
    isLoggedIn,
    setRememberMe,
    login,
    register,
    restoreSession,
    recheckSession,
    switchActiveRole,
    logout,
  }
})
