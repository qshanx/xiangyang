<template>
  <div class="login-page">
    <div class="auth-brand">
      <img class="auth-brand-logo" :src="logoFull" alt="向阳学力 · 让成绩向上，让少年向阳" />
    </div>

    <RoleSelector v-model="selectedRole" />

    <PasswordLoginForm
      ref="passwordFormRef"
      :role="selectedRole"
      @clear-error="errorMsg = ''"
      @login="handlePasswordLogin"
    />

    <div class="register-entry">
      还没有账号？
      <router-link to="/register" class="register-link">立即注册</router-link>
    </div>
    <div class="admin-entry">
      <router-link to="/admin/login" class="admin-link">管理员登录</router-link>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { loginErrorMessage } from '@/utils/loginError'
import logoFull from '@/assets/brand/logo.png'
import type { UserRole } from '@/types'
import RoleSelector from './components/RoleSelector.vue'
import PasswordLoginForm from './components/PasswordLoginForm.vue'

const router = useRouter()
const route_ = useRoute()
const authStore = useAuthStore()

const selectedRole = ref<UserRole>('student')
const errorMsg = ref('')

const passwordFormRef = ref<InstanceType<typeof PasswordLoginForm> | null>(null)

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
      remember: params.remember,
    })
    router.push(getRedirectPath(authStore.activeRole))
  } catch (error) {
    passwordFormRef.value?.setError(loginErrorMessage(error))
    passwordFormRef.value?.setLoading(false)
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

.auth-brand-logo {
  width: 210px;
  height: auto;
  display: inline-block;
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

.admin-entry {
  margin-top: var(--space-md);
  text-align: center;
  font-size: var(--font-size-sm);
}

.admin-link {
  color: var(--color-text-secondary);
}

.admin-link:hover {
  color: var(--color-primary);
}
</style>
