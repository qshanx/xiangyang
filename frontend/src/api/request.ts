import axios from 'axios'
import { captureSessionEpoch, invalidateSessionEpoch, isSessionRequestAllowed } from '@/modules/auth-session'

// Ownership stays private to the transport; callers need no extra parameters.
const requestSessions = new WeakMap<object, { epoch: number; token: string | null }>()
const currentToken = () => localStorage.getItem('xy-token') || localStorage.getItem('token')
function ownsCurrentSession(config: object | undefined): boolean {
  const session = config && requestSessions.get(config)
  return !!session && session.epoch === captureSessionEpoch() && session.token === currentToken()
}

let redirectingToLogin = false
let sessionInvalidationHandler: (() => void) | undefined
let studentRoleForbiddenHandler: (() => void) | undefined

export function setSessionInvalidationHandler(handler: () => void) {
  sessionInvalidationHandler = handler
}

export function handleStudentRoleForbidden(handler: () => void) {
  studentRoleForbiddenHandler = handler
  return () => {
    if (studentRoleForbiddenHandler === handler) studentRoleForbiddenHandler = undefined
  }
}

export function isActiveRoleForbidden(status?: number, data?: { errorCode?: unknown } | null): boolean {
  return status === 403 && data?.errorCode === 'active_role_forbidden'
}

function clearLocalSession() {
  localStorage.removeItem('xy-token')
  localStorage.removeItem('token')
  localStorage.removeItem('xy-refresh-token')
  localStorage.removeItem('xy-role')
}

function redirectToLogin() {
  if (redirectingToLogin || window.location.pathname === '/login') return

  redirectingToLogin = true
  const redirect = `${window.location.pathname}${window.location.search}${window.location.hash}`
  window.location.replace(`/login?redirect=${encodeURIComponent(redirect)}`)
}

const request = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 120000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// 请求拦截器
request.interceptors.request.use(
  (config) => {
    if (!isSessionRequestAllowed(config.url)) {
      return Promise.reject(new Error('身份切换中，请稍候'))
    }

    const token = currentToken()
    requestSessions.set(config, { epoch: captureSessionEpoch(), token })
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error),
)

// 响应拦截器
request.interceptors.response.use(
  (response) => response.data,
  (error) => {
    // Credential rejection belongs to the login form, including in-page login.
    // Expired authenticated requests still invalidate the session and redirect.
    if (error?.response?.status === 401 && error.config?.url !== '/auth/login' && ownsCurrentSession(error.config)) {
      invalidateSessionEpoch()
      clearLocalSession()
      sessionInvalidationHandler?.()
      redirectToLogin()
    } else if (error.config?.url?.startsWith('/student/')
      && isActiveRoleForbidden(error.response?.status, error.response?.data) && ownsCurrentSession(error.config)) {
      studentRoleForbiddenHandler?.()
    }
    return Promise.reject(error)
  },
)

export default request

// Fetch exposes the response as soon as headers arrive; Axios resolves only after the JSON body.
export async function postJsonWithHeaderTime(url: string, body: unknown, signal: AbortSignal, onHeaders: () => void): Promise<any> {
  if (!isSessionRequestAllowed(url)) throw new Error('身份切换中，请稍候')
  const token = currentToken(), epoch = captureSessionEpoch()
  const controller = new AbortController()
  const abort = () => controller.abort(signal.reason)
  if (signal.aborted) abort()
  else signal.addEventListener('abort', abort, { once: true })
  const timeout = window.setTimeout(() => controller.abort(new Error('请求超时')), 100000)
  try {
    const response = await fetch(`${(import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')}${url}`, {
      method: 'POST', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    })
    onHeaders()
    const data = await response.json()
    if (response.ok) return data
    if (response.status === 401 && epoch === captureSessionEpoch() && token === currentToken()) {
      invalidateSessionEpoch()
      clearLocalSession()
      sessionInvalidationHandler?.()
      redirectToLogin()
    }
    throw Object.assign(new Error(data?.message || '请求失败'), { response: { status: response.status, data } })
  } finally {
    window.clearTimeout(timeout)
    signal.removeEventListener('abort', abort)
  }
}
