import axios from 'axios'
import { invalidateSessionEpoch, isSessionRequestAllowed } from '@/modules/auth-session'

let redirectingToLogin = false
let sessionInvalidationHandler: (() => void) | undefined

export function setSessionInvalidationHandler(handler: () => void) {
  sessionInvalidationHandler = handler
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

    const token = localStorage.getItem('xy-token') || localStorage.getItem('token')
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
    if (error?.response?.status === 401 && error.config?.url !== '/auth/login') {
      invalidateSessionEpoch()
      clearLocalSession()
      sessionInvalidationHandler?.()
      redirectToLogin()
    }
    return Promise.reject(error)
  },
)

export default request
