<template>
  <div>
    <div class="role-selector">
      <div
        v-for="role in roles"
        :key="role.key"
        class="role-card"
        :class="{ 'role-active': modelValue === role.key }"
        @click="emit('update:modelValue', role.key)"
      >
        <span class="role-icon">{{ role.icon }}</span>
        <span class="role-label">{{ role.label }}</span>
      </div>
    </div>
    <p class="role-hint">管理员账号不开放注册，请联系系统管理员</p>
  </div>
</template>

<script setup lang="ts">
import type { UserRole } from '@/types'

defineProps<{ modelValue: UserRole }>()
const emit = defineEmits<{ 'update:modelValue': [value: UserRole] }>()

const roles = [
  { key: 'student' as UserRole, label: '我是学生', icon: '🧑‍🎓' },
  { key: 'parent' as UserRole, label: '我是家长', icon: '👨‍👩‍👧‍👦' },
  { key: 'teacher' as UserRole, label: '我是教师', icon: '👩‍🏫' },
]
</script>

<style scoped>
.role-selector {
  display: flex;
  gap: var(--space-sm);
  margin-bottom: var(--space-xs);
  width: 100%;
}

.role-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 12px 8px;
  background: var(--color-bg-card);
  border: 1px solid var(--color-border-light);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.role-card:hover { border-color: var(--color-primary); }

.role-active {
  background: var(--color-primary) !important;
  border-color: var(--color-primary) !important;
  color: var(--color-text-inverse);
}

.role-icon { font-size: 22px; }
.role-label { font-size: var(--font-size-xs); font-weight: var(--font-weight-medium); }

.role-hint {
  font-size: var(--font-size-xs);
  color: var(--color-text-secondary);
  margin-bottom: var(--space-lg);
  text-align: center;
}
</style>
