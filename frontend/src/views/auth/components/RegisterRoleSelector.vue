<template>
  <div>
    <div class="role-selector">
      <button
        type="button"
        v-for="role in roles"
        :key="role.key"
        class="role-card"
        :class="{ 'role-active': modelValue === role.key }"
        :aria-pressed="modelValue === role.key"
        @click="emit('update:modelValue', role.key)"
      >
        <AuthRoleArt :role="role.key" />
        <span class="role-label">{{ role.label }}</span>
      </button>
    </div>
    <p class="role-hint">家长请使用学生账号登录后切换角色；管理员账号不开放注册</p>
  </div>
</template>

<script setup lang="ts">
import type { UserRole } from '@/types'
import AuthRoleArt from './AuthRoleArt.vue'

defineProps<{ modelValue: UserRole }>()
const emit = defineEmits<{ 'update:modelValue': [value: UserRole] }>()

const roles = [
  { key: 'student' as UserRole, label: '我是学生' },
  { key: 'teacher' as UserRole, label: '我是教师' },
]
</script>

<style scoped>
.role-selector { display: flex; gap: 16px; width: 100%; margin-bottom: 16px; }
.role-card { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 15px 12px; border: 1px solid #e3e9f2; background: #fff; border-radius: 20px; color: #0c3475; box-shadow: 0 5px 16px #29487507; }
.role-active { border-color: #ff9000; background: #fff9f0; color: #e77600; }.role-card:hover { border-color: #ffad51; }.role-card:focus-visible { outline: 3px solid #147df2; outline-offset: 3px; }
.role-label { font-size: 17px; font-weight: 600; }.role-hint { color: #72819a; font-size: 12px; line-height: 1.7; text-align: center; margin-bottom: 12px; }
@media (max-width: 640px) { .role-card { --role-art-size: 70px; }.role-label { font-size: 15px; } }
</style>
