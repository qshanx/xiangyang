<template>
  <div class="login-page">
    <div class="auth-brand"><BrandLogo /></div>
    <h1>欢迎回到向阳学力</h1>
    <p class="auth-subtitle">开启今天的学习成长之旅</p>
    <RoleSelector v-model="selectedRole" :disabled="submitting" />
    <p class="role-hint" aria-live="polite">{{ selectedRole === 'parent' ? '家长请使用学生账号，以家长身份登录' : '请选择你的身份，使用手机号和密码登录' }}</p>
    <PasswordLoginForm ref="passwordFormRef" :role="selectedRole" @login="handlePasswordLogin" />
    <p class="register-entry">还没有账号？ <router-link to="/register">立即注册</router-link></p>
    <router-link to="/admin/login" class="admin-entry">管理员登录 →</router-link>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import BrandLogo from '@/components/BrandLogo.vue'
import type { UserRole } from '@/types'
import RoleSelector from './components/RoleSelector.vue'
import PasswordLoginForm from './components/PasswordLoginForm.vue'

const router = useRouter()
const route_ = useRoute()
const authStore = useAuthStore()

const selectedRole = ref<UserRole>(route_.query.role === 'parent' ? 'parent' : route_.query.role === 'teacher' ? 'teacher' : 'student')
const submitting = ref(false)

const passwordFormRef = ref<InstanceType<typeof PasswordLoginForm> | null>(null)

/** 根据角色和 redirect 参数计算登录后跳转地址 */
function getRedirectPath(role: string): string {
  if (route_.query.homeCoach === 'continue') return role === 'parent' ? '/parent/dashboard' : role === 'student' && window.matchMedia('(max-width: 768px)').matches ? '/?tab=chat' : '/'
  if (route_.query.homeCoach === 'wrong') return role === 'student' ? '/student/wrong-book' : role === 'parent' ? '/parent/wrong-book' : '/teacher/students'
  // 优先使用 redirect 查询参数
  const redirect = route_.query.redirect
  if (typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//') && !redirect.includes('\\')) {
    const target = router.resolve(redirect)
    if (target.matched.length && !target.matched.some(record => record.meta.isPublic)) return redirect
  }
  // 回退到角色默认首页
  const defaults: Record<string, string> = {
    student: '/student/dashboard',
    parent: '/parent/dashboard',
    teacher: '/teacher/dashboard',
  }
  return defaults[role] || '/'
}

async function handlePasswordLogin(params: {
  account: string
  password: string
  role: UserRole
  remember: boolean
}) {
  if (submitting.value) return
  submitting.value = true
  try {
    await authStore.login({
      account: params.account,
      password: params.password,
      role: params.role,
      remember: params.remember,
    })
    await router.push(getRedirectPath(authStore.activeRole))
  } catch (error: unknown) {
    const failure = error as { response?: { status?: number }; code?: string }
    const message = failure.code === 'ECONNABORTED' || failure.code === 'ERR_NETWORK'
      ? '网络连接未完成，请稍后重试'
      : failure.response?.status && failure.response.status >= 500
        ? '服务暂时不可用，请稍后再试'
        : '账号信息需要再确认一下，请检查手机号、密码和登录身份'
    passwordFormRef.value?.setError(message)
  } finally {
    submitting.value = false
    passwordFormRef.value?.setLoading(false)
  }
}

</script>

<style scoped>
.login-page { width: 100%; display: flex; flex-direction: column; align-items: center; }
.auth-brand { --brand-logo-size: 43px; margin-bottom: 21px; }
h1 { color: #0b3375; font-size: 30px; font-weight: 750; letter-spacing: 1px; margin-bottom: 8px; }
.auth-subtitle { color: #748199; font-size: 16px; margin-bottom: 27px; }
.role-hint { font-size: 12px; color: #748199; text-align: center; margin: 16px 0 23px; }
.register-entry { font-size: 14px; color: #738199; margin-top: 22px; }.register-entry a { color: #e86d00; font-weight: 600; }.register-entry a:hover { text-decoration: underline; }
.admin-entry { font-size: 12px; color: #617da0; margin-top: 15px; }.admin-entry:hover { color: #0678f4; }
@media (max-width: 640px) { .auth-brand { --brand-logo-size: 33px; margin-bottom: 23px; } h1 { font-size: 24px; }.auth-subtitle { font-size: 14px; margin-bottom: 23px; }.role-hint { font-size: 11px; margin: 14px 0 20px; } }
</style>
