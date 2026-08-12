import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { UserRole } from '@/types'
import request from '@/api/request'

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string>(localStorage.getItem('xy-token') || '')
  const selectedRole = ref<UserRole>((localStorage.getItem('xy-role') as UserRole) || 'student')
  const rememberMe = ref<boolean>(false)

  const isLoggedIn = computed(() => !!token.value)

  function setToken(val: string) {
    token.value = val
    localStorage.setItem('xy-token', val)
  }

  function setSelectedRole(role: UserRole) {
    selectedRole.value = role
    localStorage.setItem('xy-role', role)
  }

  function setRememberMe(val: boolean) {
    rememberMe.value = val
  }

  async function login(params: { account: string; password: string; role: UserRole }) {
    const res = await request.post('/auth/login', {
      username: params.account,
      password: params.password,
      rememberMe: true,
    })
    // 响应拦截器已执行 response.data，res 是完整的包装对象
    // { code: 201, message: "操作成功", data: { accessToken: "...", ... } }
    const innerData = res.data
    if (!innerData || !innerData.accessToken) {
      throw new Error('登录返回数据异常')
    }
    token.value = innerData.accessToken
    localStorage.setItem('xy-token', innerData.accessToken)
    selectedRole.value = params.role
    localStorage.setItem('xy-role', params.role)
    return innerData
  }

  function logout() {
    token.value = ''
    selectedRole.value = 'student'
    localStorage.removeItem('xy-token')
    localStorage.removeItem('xy-role')
  }

  return {
    token,
    selectedRole,
    rememberMe,
    isLoggedIn,
    setToken,
    setSelectedRole,
    setRememberMe,
    login,
    logout,
  }
})
