<template>
  <div class="login-page">
    <div class="auth-brand">
      <div class="auth-brand-icon">
        <svg viewBox="0 0 48 48" width="44" height="44"><circle cx="24" cy="24" r="20" fill="#FFB84D" opacity="0.15"/><circle cx="24" cy="24" r="16" fill="#FFD93D" opacity="0.3"/><circle cx="24" cy="24" r="11" fill="#FFB84D"/><circle cx="20" cy="20" r="3" fill="#FFEDB3" opacity="0.6"/><circle cx="28" cy="22" r="2" fill="#FFEDB3" opacity="0.5"/></svg>
      </div>
      <h1 class="auth-brand-title">向阳学力</h1>
      <p class="auth-brand-slogan">让成绩向上，让少年向阳</p>
    </div>

    <RoleSelector v-model="selectedRole" />

    <div class="login-methods">
      <span
        class="method-tab"
        :class="{ 'method-active': loginMethod === 'password' }"
        @click="loginMethod = 'password'"
      >📧 账号密码</span>
      <span
        class="method-tab"
        :class="{ 'method-active': loginMethod === 'sms' }"
        @click="loginMethod = 'sms'"
      >📱 手机验证码</span>
    </div>

    <PasswordLoginForm
      v-if="loginMethod === 'password'"
      ref="passwordFormRef"
      :role="selectedRole"
      @clear-error="errorMsg = ''"
      @login="handlePasswordLogin"
    />

    <SmsLoginForm
      v-else
      ref="smsFormRef"
      :role="selectedRole"
      @clear-error="errorMsg = ''"
      @login="handleSmsLogin"
    />

    <div class="register-entry">
      还没有账号？
      <router-link to="/register" class="register-link">立即注册</router-link>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import type { UserRole } from '@/types'
import RoleSelector from './components/RoleSelector.vue'
import PasswordLoginForm from './components/PasswordLoginForm.vue'
import SmsLoginForm from './components/SmsLoginForm.vue'

const router = useRouter()
const route_ = useRoute()
const authStore = useAuthStore()

const selectedRole = ref<UserRole>('student')
const loginMethod = ref<'password' | 'sms'>('password')
const errorMsg = ref('')

const passwordFormRef = ref<InstanceType<typeof PasswordLoginForm> | null>(null)
const smsFormRef = ref<InstanceType<typeof SmsLoginForm> | null>(null)

/** 根据角色和 redirect 参数计算登录后跳转地址 */
function getRedirectPath(role: string): string {
  // 优先使用 redirect 查询参数
  const redirect = route_.query.redirect as string | undefined
  if (redirect && redirect.startsWith('/')) return redirect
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
  try {
    await authStore.login({
      account: params.account,
      password: params.password,
      role: params.role,
    })
    router.push(getRedirectPath(params.role))
  } catch {
    passwordFormRef.value?.setError('账号信息需要再确认一下')
    passwordFormRef.value?.setLoading(false)
  }
}

async function handleSmsLogin(params: {
  phone: string
  code: string
  role: UserRole
}) {
  try {
    await authStore.login({
      account: params.phone,
      password: params.code,
      role: params.role,
    })
    router.push(getRedirectPath(params.role))
  } catch {
    smsFormRef.value?.setError('账号信息需要再确认一下')
  }
}
</script>

<style scoped>
.login-page {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.auth-brand {
  text-align: center;
  margin-bottom: var(--space-xl);
}

.auth-brand-icon {
  font-size: 40px;
  margin-bottom: var(--space-sm);
}

.auth-brand-title {
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-text-primary);
  margin-bottom: var(--space-xs);
}

.auth-brand-slogan {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.login-methods {
  display: flex;
  gap: var(--space-lg);
  margin-bottom: var(--space-lg);
  width: 100%;
  border-bottom: 1px solid var(--color-border-light);
  padding-bottom: var(--space-sm);
}

.method-tab {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  cursor: pointer;
  padding-bottom: var(--space-sm);
  border-bottom: 2px solid transparent;
  transition: all var(--transition-fast);
}

.method-tab:hover { color: var(--color-primary); }

.method-active {
  color: var(--color-primary) !important;
  border-bottom-color: var(--color-primary) !important;
  font-weight: var(--font-weight-medium);
}

.register-entry {
  text-align: center;
  margin-top: var(--space-lg);
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.register-link {
  color: var(--color-primary);
  font-weight: var(--font-weight-medium);
  transition: color var(--transition-fast);
}

.register-link:hover {
  color: var(--color-primary-dark);
  text-decoration: underline;
}
</style>
