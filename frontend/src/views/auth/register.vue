<template>
  <div class="register-page">
    <div class="auth-brand">
      <div class="auth-brand-icon">
        <svg viewBox="0 0 48 48" width="44" height="44"><circle cx="24" cy="24" r="20" fill="#FFB84D" opacity="0.15"/><circle cx="24" cy="24" r="16" fill="#FFD93D" opacity="0.3"/><circle cx="24" cy="24" r="11" fill="#FFB84D"/><circle cx="20" cy="20" r="3" fill="#FFEDB3" opacity="0.6"/><circle cx="28" cy="22" r="2" fill="#FFEDB3" opacity="0.5"/></svg>
      </div>
      <h1 class="auth-brand-title">加入向阳学力</h1>
      <p class="auth-brand-slogan">开启孩子的学习成长之旅</p>
    </div>

    <RegisterRoleSelector v-model="selectedRole" />

    <StudentRegisterForm
      v-if="selectedRole === 'student'"
      ref="studentFormRef"
      @submit="handleSubmit"
    />
    <ParentRegisterForm
      v-else-if="selectedRole === 'parent'"
      ref="parentFormRef"
      @submit="handleSubmit"
    />
    <TeacherRegisterForm
      v-else-if="selectedRole === 'teacher'"
      ref="teacherFormRef"
      @submit="handleSubmit"
    />

    <div class="login-entry">
      已有账号？
      <router-link to="/login" class="login-link">返回登录</router-link>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import type { UserRole } from '@/types'
import RegisterRoleSelector from './components/RegisterRoleSelector.vue'
import StudentRegisterForm from './components/StudentRegisterForm.vue'
import ParentRegisterForm from './components/ParentRegisterForm.vue'
import TeacherRegisterForm from './components/TeacherRegisterForm.vue'

const router = useRouter()
const selectedRole = ref<UserRole>('student')

const studentFormRef = ref<InstanceType<typeof StudentRegisterForm> | null>(null)
const parentFormRef = ref<InstanceType<typeof ParentRegisterForm> | null>(null)
const teacherFormRef = ref<InstanceType<typeof TeacherRegisterForm> | null>(null)

function handleSubmit(data: any) {
  // 模拟注册，后续对接真实 API
  setTimeout(() => {
    router.push('/login')
  }, 1000)
}
</script>

<style scoped>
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
