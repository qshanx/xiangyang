<template>
  <div class="register-page">
    <div class="auth-brand">
      <BrandLogo class="register-brand-logo" />
      <h1 class="auth-brand-title">加入向阳学力</h1>
      <p class="auth-brand-slogan">开启孩子的学习成长之旅</p>
    </div>

    <RegisterRoleSelector v-model="selectedRole" />

    <StudentRegisterForm
      v-if="selectedRole === 'student'"
      ref="studentFormRef"
      @submit="handleSubmit"
    />
    <TeacherRegisterForm
      v-else-if="selectedRole === 'teacher'"
      ref="teacherFormRef"
      @submit="handleSubmit"
    />

    <div class="login-entry">
      已有账号？
      <router-link :to="loginTarget" class="login-link">返回登录</router-link>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import type { UserRole } from '@/types'
import BrandLogo from '@/components/BrandLogo.vue'
import RegisterRoleSelector from './components/RegisterRoleSelector.vue'
import StudentRegisterForm from './components/StudentRegisterForm.vue'
import TeacherRegisterForm from './components/TeacherRegisterForm.vue'

const router = useRouter(), route = useRoute()
const loginTarget = route.query.homeCoach === 'continue' ? '/login?homeCoach=continue' : '/login'
const authStore = useAuthStore()
const selectedRole = ref<UserRole>('student')

const studentFormRef = ref<InstanceType<typeof StudentRegisterForm> | null>(null)
const teacherFormRef = ref<InstanceType<typeof TeacherRegisterForm> | null>(null)

async function handleSubmit(data: any) {
  try {
    const result = await authStore.register(data)
    if (result?.activeRole === 'student') {
      router.push(route.query.homeCoach === 'continue' ? (window.matchMedia('(max-width: 768px)').matches ? '/?tab=chat' : '/') : '/student/dashboard')
      return
    }
    router.push(loginTarget)
  } catch (error: any) {
    const message = error?.response?.data?.message || '注册失败，请检查填写内容'
    if (data.role === 'student') {
      studentFormRef.value?.setError(message)
      studentFormRef.value?.setLoading(false)
    } else {
      teacherFormRef.value?.setError(message)
      teacherFormRef.value?.setLoading(false)
    }
  }
}
</script>

<style scoped>
.register-brand-logo { --brand-logo-size: 40px; margin-bottom: 24px; }
@media (max-width: 640px) { .register-brand-logo { --brand-logo-size: 32px; } }
.register-page {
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

.auth-brand-icon-img {
  width: 64px;
  height: 64px;
  border-radius: 18px;
  object-fit: cover;
  box-shadow: 0 6px 16px rgba(255, 149, 0, 0.25);
}

.auth-brand-title {
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-bold);
  color: var(--color-brand-ink);
  margin-bottom: var(--space-xs);
}

.auth-brand-slogan {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.login-entry {
  text-align: center;
  margin-top: var(--space-lg);
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.login-link {
  color: var(--color-primary);
  font-weight: var(--font-weight-medium);
  transition: color var(--transition-fast);
}

.login-link:hover {
  color: var(--color-primary-dark);
  text-decoration: underline;
}
</style>
